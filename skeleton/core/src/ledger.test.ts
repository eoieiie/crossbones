import { createHash } from 'node:crypto';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  EVENT_TYPES,
  GENESIS_HASH,
  actionBlockedEvent,
  actionExecutedEvent,
  actionProposedEvent,
  appendEvent,
  appendEvents,
  approvalCreatedEvent,
  createHandoff,
  evidenceAddedEvent,
  eventCompensatedEvent,
  exportLedger,
  handoffAcceptedEvent,
  handoffCompletedEvent,
  handoffCreatedEvent,
  handoffDeclinedEvent,
  learnRule,
  overrideRecordedEvent,
  passageWithheldEvents,
  projectState,
  projectVerifiedState,
  reopenHandoff,
  verifyChain,
  workspaceReadOnlyEvent,
  workspaceStatus,
} from './index';
import type { ActionIntent, Approval, Hasher, LedgerEvent, LedgerEventDraft } from './index';

const hasher: Hasher = {
  hash: (d) => createHash('sha256').update(d).digest('hex'),
  fingerprint: (d) => createHash('sha256').update(d).digest('hex').slice(0, 8),
};
const H = 'c'.repeat(64);

const draft = (n = 1): LedgerEventDraft => ({
  type: 'HandoffDeclined',
  timestamp: n,
  actorId: 'alice',
  payload: { handoffId: `h${n}` },
});

function build(drafts: LedgerEventDraft[]): LedgerEvent[] {
  const r = appendEvents([], drafts, hasher);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

const arbDraft = fc.record({
  type: fc.constantFrom(...EVENT_TYPES),
  timestamp: fc.integer({ min: 0, max: 1e9 }),
  actorId: fc.string({ minLength: 1 }),
  payload: fc.dictionary(
    fc.string(),
    fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null))
  ),
});

const tamper = (l: LedgerEvent[], i: number, patch: Partial<LedgerEvent>): LedgerEvent[] =>
  l.map((e, j) => (j === i ? { ...e, ...patch } : { ...e }));

describe('LEDG: appending', () => {
  it('LEDG-01: event appended to ledger', () => {
    const r = appendEvent([], draft(), hasher);
    expect(r.ok && r.value.length).toBe(1);
  });

  it('LEDG-01: appendEvent does not modify the input ledger', () => {
    const l = build([draft()]);
    appendEvent(l, draft(2), hasher);
    expect(l).toHaveLength(1);
  });

  it('LEDG-02: event hash includes previous hash', () => {
    const l = build([draft(1), draft(2)]);
    expect(l[0]?.previousHash).toBe(GENESIS_HASH);
    expect(l[1]?.previousHash).toBe(l[0]?.hash);
    const alone = build([draft(2)]);
    expect(alone[0]?.hash).not.toBe(l[1]?.hash);
  });

  it('LEDG-11: all event types defined', () => {
    expect([...EVENT_TYPES].sort()).toEqual(
      [
        'HandoffCreated',
        'HandoffAccepted',
        'HandoffCompleted',
        'HandoffDeclined',
        'HandoffReopened',
        'EvidenceAdded',
        'ApprovalCreated',
        'ActionProposed',
        'ActionExecuted',
        'ActionBlocked',
        'OverrideRecorded',
        'EventCompensated',
        'WorkspaceReadOnly',
        'RuleLearned',
        'PassageWithheld',
        'FingerprintVerified',
        'BodyPartServed',
        'ActionRejected',
        'ActionApproved',
      ].sort()
    );
  });

  it('LEDG-12: event includes type, timestamp, actor, payload', () => {
    const e = build([draft()])[0] as LedgerEvent;
    expect(e).toMatchObject({
      type: 'HandoffDeclined',
      timestamp: 1,
      actorId: 'alice',
      payload: { handoffId: 'h1' },
    });
  });

  it('LEDG-14: invalid schema rejected', () => {
    const bad = [
      { ...draft(), type: 'Nope' },
      { ...draft(), timestamp: Number.NaN },
      { ...draft(), actorId: '' },
      { ...draft(), payload: undefined },
      null,
    ];
    for (const b of bad) {
      const r = appendEvent([], b as unknown as LedgerEventDraft, hasher);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.ruleId).toBe('LEDG-14');
    }
  });
});

describe('LEDG: verification and read-only', () => {
  it('LEDG-03: chain verification checks all hashes', () => {
    const l = build([draft(1), draft(2)]);
    expect(verifyChain(l, hasher)).toEqual({ ok: true, value: null });
    expect(verifyChain([], hasher)).toEqual({ ok: true, value: null });
  });

  it('LEDG-04: broken chain returns index', () => {
    const l = build([draft(1), draft(2), draft(3)]);
    expect(verifyChain(tamper(l, 1, { actorId: 'mallory' }), hasher)).toEqual({
      ok: true,
      value: 1,
    });
    expect(verifyChain([l[0] as LedgerEvent, l[2] as LedgerEvent], hasher)).toEqual({
      ok: true,
      value: 1,
    });
  });

  it('LEDG-05: chain break sets read-only', () => {
    const l = build([draft(1), draft(2)]);
    const t = tamper(l, 0, { timestamp: 99 });
    expect(workspaceStatus(t, hasher)).toMatchObject({ readOnly: true, brokenIndex: 0 });
    expect(projectVerifiedState(t, hasher).readOnly).toBe(true);
    expect(projectVerifiedState(l, hasher).readOnly).toBe(false);
  });

  it('LEDG-05: WorkspaceReadOnly event projects to readOnly', () => {
    const l = build([workspaceReadOnlyEvent(2, 5, 'system')]);
    expect(projectState(l).readOnly).toBe(true);
  });

  it('LEDG-06: read-only rejects writes', () => {
    const t = tamper(build([draft()]), 0, { actorId: 'mallory' });
    const r = appendEvent(t, draft(2), hasher);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('LEDG-06');
  });

  it('LEDG-07: read-only allows reads', () => {
    const t = tamper(build([draft()]), 0, { actorId: 'mallory' });
    expect(() => projectState(t)).not.toThrow();
    expect(verifyChain(t, hasher).ok).toBe(true);
    expect(exportLedger(t)).toContain('mallory');
  });

  it('LEDG-08: broken entry index displayed', () => {
    const t = tamper(build([draft(1), draft(2)]), 1, { timestamp: 5 });
    expect(workspaceStatus(t, hasher).message).toContain('entry 1');
  });

  it('LEDG-09: ledger exported as JSONL', () => {
    const l = build([draft(1), draft(2)]);
    const lines = exportLedger(l).trimEnd().split('\n');
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[1] as string)).toEqual(l[1]);
    expect(exportLedger([])).toBe('');
  });
});

describe('LEDG: projection from section 2-7 drafts', () => {
  const created = createHandoff('h1', 'mina', 'jun', 'sum', 'body', H, 10);
  if (!created.ok) throw new Error('setup');
  const handoff = created.value;
  const approval: Approval = {
    id: 'ap1',
    approverId: 'mina',
    subjectId: 'act1',
    subjectHash: H,
    timestamp: 12,
    stale: false,
  };
  const action: ActionIntent = {
    id: 'act1',
    actionType: 'send',
    content: 'hi',
    contentHash: H,
    requesterId: 'jun',
    status: 'pending',
    createdAt: 11,
  };
  const guards = { passed: true } as never;

  it('LEDG-10: state projected from events', () => {
    const l = build([
      handoffCreatedEvent(handoff, 'mina'),
      handoffAcceptedEvent('h1', handoff.fingerprint, 20, 'jun'),
      evidenceAddedEvent('h1', { type: 'link', timestamp: 21, url: 'https://x.test' }, 21, 'jun'),
      handoffCompletedEvent(
        'h1',
        [{ type: 'file', timestamp: 22, fileName: 'a', fileHash: H }],
        22,
        'jun'
      ),
      approvalCreatedEvent(approval),
      actionProposedEvent(action, 'jun-agent'),
      overrideRecordedEvent({
        id: 'o1',
        ruleId: 'META-07',
        contentHash: H,
        reason: 'r',
        approverId: 'mina',
        timestamp: 30,
      }),
    ]);
    const s = projectState(l);
    expect(s.handoffs.get('h1')).toMatchObject({ state: 'Done', updatedAt: 22 });
    expect(s.handoffs.get('h1')?.evidence).toHaveLength(2);
    expect(s.approvals.get('ap1')).toEqual(approval);
    expect(s.actions.get('act1')?.status).toBe('pending');
    expect(s.overrides.get('o1')?.ruleId).toBe('META-07');
  });

  it('LEDG-13: projection reconstructs current state', () => {
    const reopened = reopenHandoff({ ...handoff, state: 'Done' }, 40, 'jun');
    if (!reopened.ok) throw new Error('setup');
    const l = build([
      handoffCreatedEvent(handoff, 'mina'),
      handoffCompletedEvent('h1', [], 22, 'jun'),
      reopened.value.event,
      actionProposedEvent(action, 'jun-agent'),
      actionExecutedEvent(
        action,
        { type: 'connector_receipt', timestamp: 50, receiptId: 'r1' },
        guards,
        50,
        'mina'
      ),
      handoffCreatedEvent({ ...handoff, id: 'h2' }, 'mina'),
      handoffDeclinedEvent('h2', 60, 'jun'),
    ]);
    const s = projectState(l);
    expect(s.handoffs.get('h1')?.state).toBe('Accepted');
    expect(s.handoffs.get('h2')?.state).toBe('Declined');
    expect(s.actions.get('act1')?.status).toBe('executed');
  });

  it('LEDG-13: ActionBlocked is a record of a failed attempt and leaves the status alone (GATE-21)', () => {
    const l = build([
      actionProposedEvent(action, 'jun-agent'),
      actionBlockedEvent(
        action,
        { allowed: false, ruleId: 'GATE-02', reason: 'no approval' },
        guards,
        15,
        'mina'
      ),
    ]);
    expect(projectState(l).actions.get('act1')?.status).toBe('pending');
  });

  it('LEDG-13: disclosure rules and withheld passages are projected', () => {
    const rule = learnRule(
      new Map(),
      'mina',
      'jun',
      'my moving',
      { type: 'human', id: 'mina' },
      70
    );
    if (!rule.ok) throw new Error('setup');
    const withheld = passageWithheldEvents(
      {
        text: 'x',
        withheldPassages: [
          {
            sentence: 'my moving is high.',
            recipient: 'jun',
            matchedRule: { phrase: 'my moving', addedBy: 'mina', timestamp: 70 },
          },
        ],
      } as never,
      'mina',
      80
    );
    const s = projectState(build([rule.value.event, ...withheld]));
    expect(s.disclosureRules.get('mina')?.get('jun')).toEqual([
      { phrase: 'my moving', addedBy: 'mina', timestamp: 70 },
    ]);
    expect(s.withheld).toEqual([
      {
        owner: 'mina',
        recipient: 'jun',
        sentence: 'my moving is high.',
        phrase: 'my moving',
        timestamp: 80,
      },
    ]);
  });

  it('LEDG-13: compensating event undoes its target, and can itself be undone', () => {
    const base = [handoffCreatedEvent(handoff, 'mina'), handoffDeclinedEvent('h1', 20, 'jun')];
    const undone = build([...base, eventCompensatedEvent(1, 'declined by mistake', 30, 'jun')]);
    expect(projectState(undone).handoffs.get('h1')?.state).toBe('New');
    expect(undone).toHaveLength(3);
    const redone = build([
      ...base,
      eventCompensatedEvent(1, 'mistake', 30, 'jun'),
      eventCompensatedEvent(2, 'undo the undo', 31, 'jun'),
    ]);
    expect(projectState(redone).handoffs.get('h1')?.state).toBe('Declined');
  });

  it('PROP-LEDG-03: projection is deterministic', () => {
    fc.assert(
      fc.property(fc.array(arbDraft, { maxLength: 15 }), (ds) => {
        const l = build(ds);
        expect(projectState(l)).toEqual(projectState(l));
      })
    );
  });
});

describe('LEDG: properties', () => {
  it('PROP-LEDG-01: ledger chain always verifies after any sequence of valid operations', () => {
    fc.assert(
      fc.property(fc.array(arbDraft, { maxLength: 25 }), (ds) => {
        const l = build(ds);
        expect(l).toHaveLength(ds.length);
        expect(verifyChain(l, hasher)).toEqual({ ok: true, value: null });
        expect(workspaceStatus(l, hasher).readOnly).toBe(false);
      })
    );
  });

  it('PROP-LEDG-02: tampering with any event is detected at that index', () => {
    const flip = (s: string): string => s.replace(/./, (c) => (c === 'a' ? 'b' : 'a'));
    fc.assert(
      fc.property(
        fc.array(arbDraft, { minLength: 1, maxLength: 15 }),
        fc.nat(),
        fc.constantFrom('timestamp', 'actorId', 'payload', 'type', 'hash', 'previousHash'),
        (ds, pick, field) => {
          const l = build(ds);
          const i = pick % l.length;
          const e = l[i] as LedgerEvent;
          const patch: Record<string, Partial<LedgerEvent>> = {
            timestamp: { timestamp: e.timestamp + 1 },
            actorId: { actorId: e.actorId + 'x' },
            payload: { payload: { tampered: true } },
            type: { type: e.type === 'HandoffDeclined' ? 'HandoffAccepted' : 'HandoffDeclined' },
            hash: { hash: flip(e.hash) },
            previousHash: { previousHash: flip(e.previousHash) },
          };
          expect(verifyChain(tamper(l, i, patch[field] as Partial<LedgerEvent>), hasher)).toEqual({
            ok: true,
            value: i,
          });
        }
      )
    );
  });
});

describe('LEDG-15: events for served parts, rejection and approval of actions', () => {
  const proposed = (
    hash = 'a'.repeat(64),
    extra: Record<string, unknown> = {}
  ): LedgerEventDraft => ({
    type: 'ActionProposed',
    timestamp: 1,
    actorId: 'jun-agent',
    payload: {
      id: 'a1',
      actionType: 'send',
      content: 'x',
      contentHash: hash,
      requesterId: 'jun',
      status: 'pending',
      createdAt: 1,
      ...extra,
    },
  });
  const act = (
    type: LedgerEventDraft['type'],
    payload: unknown,
    actorId = 'mina'
  ): LedgerEventDraft => ({
    type,
    timestamp: 2,
    actorId,
    payload,
  });
  const build = (drafts: LedgerEventDraft[]): LedgerEvent[] => {
    const r = appendEvents([], drafts, hasher);
    if (!r.ok) throw new Error(r.error.message);
    return r.value;
  };

  it('LEDG-15: new event types validate and chain', () => {
    for (const t of ['BodyPartServed', 'ActionRejected', 'ActionApproved'] as const) {
      expect(EVENT_TYPES).toContain(t);
    }
    const l = build([
      proposed(),
      act('BodyPartServed', { handoffId: 'h', part: 1, totalParts: 2, bodyHash: H }, 'bob-agent'),
      act('ActionRejected', { actionId: 'a1', contentHash: 'a'.repeat(64), reason: 'no' }),
      act('ActionApproved', { actionId: 'a1', contentHash: 'a'.repeat(64) }),
    ]);
    expect(verifyChain(l, hasher)).toEqual({ ok: true, value: null });
  });

  it('LEDG-15: old ledgers without the new fields still project', () => {
    const l = build([proposed()]);
    const a = projectState(l).actions.get('a1');
    expect(a?.status).toBe('pending');
    expect(a?.ownerId).toBeUndefined();
    expect(a?.proposedBy).toBeUndefined();
    const withBlocked = build([
      proposed(),
      act('ActionBlocked', { actionId: 'a1', ruleId: 'GATE-01', reason: 'x' }),
    ]);
    expect(projectState(withBlocked).actions.get('a1')?.status).toBe('pending');
  });

  it('LEDG-15: projection of rejected, approved and revised actions', () => {
    const h1 = 'a'.repeat(64);
    const h2 = 'b'.repeat(64);
    const approved = build([
      proposed(h1),
      act('ActionApproved', { actionId: 'a1', contentHash: h1 }),
    ]);
    expect(projectState(approved).actions.get('a1')?.status).toBe('approved');
    const stale = build([proposed(h1), act('ActionApproved', { actionId: 'a1', contentHash: h2 })]);
    expect(projectState(stale).actions.get('a1')?.status).toBe('pending');
    const rejected = build([
      proposed(h1),
      act('ActionRejected', { actionId: 'a1', contentHash: h1, reason: 'no' }),
    ]);
    const r = projectState(rejected).actions.get('a1');
    expect(r?.status).toBe('rejected');
    expect(r?.rejectedHash).toBe(h1);
    const revised = build([
      proposed(h1),
      act('ActionRejected', { actionId: 'a1', contentHash: h1 }),
      { ...proposed(h2), timestamp: 3, actorId: 'mina' },
    ]);
    const v = projectState(revised).actions.get('a1');
    expect(v?.status).toBe('pending');
    expect(v?.rejectedHash).toBeUndefined();
    const served = build([
      act('BodyPartServed', { handoffId: 'h', part: 1, totalParts: 1, bodyHash: H }, 'bob-agent'),
    ]);
    expect(projectState(served).handoffs.size).toBe(0);
  });
});
