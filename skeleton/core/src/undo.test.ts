import { createHash } from 'node:crypto';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  approvalCreatedEvent,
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
const jun = { id: 'jun', type: 'human' } as const;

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
  const r = undoEvent(l, i, reason, 30, jun);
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
      const r = undoEvent(l, bad, 'why', 30, jun);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.ruleId).toBe('HAND-09');
    }
    const undone = build([...l, undo(l, 1)]);
    const again = undoEvent(undone, 1, 'again', 31, jun);
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.error.ruleId).toBe('HAND-09');

    const executed = build([
      { type: 'ActionExecuted', timestamp: 5, actorId: 'sys', payload: { actionId: 'a1' } },
    ]);
    const blocked = undoEvent(executed, 0, 'oops', 6, jun);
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
      const r = undoEvent(l, 1, reason, 30, jun);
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

describe('HAND-12, APPR-13, PRIV-23: authorship (core)', () => {
  const mina = { id: 'mina', type: 'human' } as const;
  const approval = {
    id: 'ap1',
    approverId: 'jun',
    subjectId: 'a1',
    subjectHash: HASH,
    timestamp: 5,
    stale: false,
  };
  const rule = (owner: string): LedgerEventDraft => ({
    type: 'RuleLearned',
    timestamp: 6,
    actorId: owner,
    payload: { owner, recipient: 'jun', phrase: 'x', time: 6 },
  });

  it('HAND-12: a human cannot undo another actor event', () => {
    const l = base();
    const r = undoEvent(l, 0, 'not mine', 30, { id: 'jun', type: 'human' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('HAND-12');
  });

  it('APPR-13: a human cannot undo another person approval', () => {
    const l = build([approvalCreatedEvent(approval)]);
    const r = undoEvent(l, 0, 'drop', 30, mina);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('APPR-13');
    expect(undoEvent(l, 0, 'mine', 30, jun).ok).toBe(true);
  });

  it('PRIV-23: a human cannot undo another owner disclosure rule or its removal', () => {
    const l = build([rule('mina')]);
    const r = undoEvent(l, 0, 'drop', 30, jun);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('PRIV-23');
    const owner = { id: 'mina', type: 'human' } as const;
    const removal = undoEvent(l, 0, 'removed', 31, owner);
    expect(removal.ok).toBe(true);
    if (!removal.ok) return;
    const l2 = build([rule('mina'), removal.value]);
    const r2 = undoEvent(l2, 1, 'restore', 32, jun);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error.ruleId).toBe('PRIV-23');
  });

  it('APPR-04: agents cannot undo', () => {
    const r = undoEvent(base(), 1, 'x', 30, { id: 'jun-agent', type: 'agent' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('APPR-04');
  });

  it('PROP-HAND-12: undo succeeds only for the actor own non-ActionExecuted events and a failed undo leaves the ledger unchanged', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom('mina', 'jun', 'ana'), { minLength: 1, maxLength: 6 }),
        fc.constantFrom('mina', 'jun', 'ana'),
        fc.nat(7),
        (actors, who, rawIndex) => {
          const l = build(actors.map((a, i) => handoffDeclinedEvent(`h${i}`, i, a)));
          const before = JSON.stringify(l);
          const r = undoEvent(l, rawIndex, 'why', 99, { id: who, type: 'human' });
          const expected = rawIndex < l.length && actors[rawIndex] === who;
          return r.ok === expected && JSON.stringify(l) === before;
        }
      )
    );
  });
});
