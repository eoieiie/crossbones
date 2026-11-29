import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  appendEvent,
  appendEvents,
  createHandoff,
  exportLedger,
  handoffAcceptedEvent,
  handoffCreatedEvent,
  handoffDeclinedEvent,
  projectState,
  undoEvent,
  verifyChain,
} from './index';
import type { Hasher, LedgerEvent, LedgerEventDraft } from './index';

const hasher: Hasher = {
  hash: (d) => createHash('sha256').update(d).digest('hex'),
  fingerprint: (d) => createHash('sha256').update(d).digest('hex').slice(0, 8),
};
const HASH = 'ab'.repeat(32);

const created = createHandoff('h1', 'mina', 'jun', 'sum', 'body', HASH, 10);
if (!created.ok) throw new Error('setup');
const handoff = created.value;

function build(drafts: LedgerEventDraft[]): LedgerEvent[] {
  const r = appendEvents([], drafts, hasher);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

const base = (): LedgerEvent[] =>
  build([
    handoffCreatedEvent(handoff, 'mina'),
    handoffAcceptedEvent('h1', handoff.fingerprint, 20, 'jun'),
  ]);

function undo(l: LedgerEvent[], i: number, reason = 'accepted by mistake'): LedgerEventDraft {
  const r = undoEvent(l, i, reason, 30, 'jun');
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

describe('HAND: undo by compensating event', () => {
  it('HAND-09: undo creates EventCompensated', () => {
    const l = base();
    const d = undo(l, 1);
    expect(d.type).toBe('EventCompensated');
    expect(d.actorId).toBe('jun');
    expect(d.timestamp).toBe(30);
    expect((d.payload as { targetIndex: number }).targetIndex).toBe(1);
    const next = appendEvent(l, d, hasher);
    if (!next.ok) throw new Error('setup');
    expect(next.value).toHaveLength(3);
    expect(next.value.slice(0, 2)).toEqual(l);
  });

  it('HAND-09: undo rejects an unknown target, an already undone target and an executed action', () => {
    const l = base();
    for (const bad of [-1, 2, 1.5, Number.NaN]) {
      const r = undoEvent(l, bad, 'why', 30, 'jun');
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.ruleId).toBe('HAND-09');
    }
    const undone = build([...l, undo(l, 1)]);
    const again = undoEvent(undone, 1, 'again', 31, 'jun');
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.error.ruleId).toBe('HAND-09');

    const executed = build([
      { type: 'ActionExecuted', timestamp: 5, actorId: 'sys', payload: { actionId: 'a1' } },
    ]);
    const blocked = undoEvent(executed, 0, 'oops', 6, 'jun');
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error.ruleId).toBe('GATE-08');
  });

  it('HAND-10: undo records reason', () => {
    const l = base();
    const d = undo(l, 1, 'wrong fingerprint source');
    expect((d.payload as { reason: string }).reason).toBe('wrong fingerprint source');
    const full = build([...l, d]);
    expect(exportLedger(full)).toContain('wrong fingerprint source');
    for (const reason of ['', '  ', undefined as unknown as string]) {
      const r = undoEvent(l, 1, reason, 30, 'jun');
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.ruleId).toBe('HAND-10');
    }
  });

  it('HAND-11: projection applies undo correctly', () => {
    const l = base();
    expect(projectState(l).handoffs.get('h1')?.state).toBe('Accepted');

    const undone = build([...l, undo(l, 1)]);
    expect(projectState(undone).handoffs.get('h1')?.state).toBe('New');
    expect(verifyChain(undone, hasher)).toEqual({ ok: true, value: null });

    const redone = build([...undone, undo(undone, 2, 'accepting was right')]);
    expect(projectState(redone).handoffs.get('h1')?.state).toBe('Accepted');

    const declined = build([...l.slice(0, 1), handoffDeclinedEvent('h1', 25, 'jun')]);
    const restored = build([...declined, undo(declined, 1, 'declined by mistake')]);
    expect(projectState(restored).handoffs.get('h1')?.state).toBe('New');
    expect(restored).toHaveLength(3);
  });
});
