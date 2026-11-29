import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  actionExecutedEvent,
  actionProposedEvent,
  checkActionGate,
  checkActionUndo,
  createConnectorReceipt,
  executeAction,
  markStaleApprovals,
  proposeAction,
  runAction,
} from './index';
import type {
  ActionIntent,
  Approval,
  ApprovalPolicy,
  Connector,
  GateContext,
  GuardResult,
} from './index';

const H = 'c'.repeat(64);
const OTHER = 'd'.repeat(64);
const policy: ApprovalPolicy = { type: 'owner' };
const ctx: GateContext = {
  owner: 'own',
  people: [
    { id: 'own', role: 'lead' },
    { id: 'req', role: 'dev' },
  ],
};
const okGuards: GuardResult = { passed: true };

const action = (): ActionIntent => proposeAction('act1', 'send', 'body', H, 'req', 5);
const approval = (who = 'own', hash = H, stale = false): Approval => ({
  id: 'ap1',
  approverId: who,
  subjectId: 'act1',
  subjectHash: hash,
  timestamp: 6,
  stale,
});
const check = (a: Approval[], g = okGuards, executed = false, act = action()) =>
  checkActionGate(act, a, policy, g, executed, ctx);

function counting(): Connector & { calls: number } {
  const c = {
    calls: 0,
    async execute() {
      c.calls += 1;
      return createConnectorReceipt('rcpt-1', 9);
    },
  };
  return c;
}

describe('GATE: proposal', () => {
  it('GATE-13: proposed action has status pending', () => {
    expect(action().status).toBe('pending');
  });
  it('GATE-14: action stores content and requester', () => {
    const a = action();
    expect([a.actionType, a.content, a.requesterId]).toEqual(['send', 'body', 'req']);
  });
  it('GATE-15: action computes content hash', () => {
    expect(action().contentHash).toBe(H);
  });
  it('GATE-18: ActionProposed event recorded', () => {
    const e = actionProposedEvent(action());
    expect([e.type, e.actorId, e.timestamp]).toEqual(['ActionProposed', 'req', 5]);
  });
});

describe('GATE: checks', () => {
  it('GATE-01: gate requires approval', () => {
    expect(check([])).toMatchObject({ allowed: false, ruleId: 'GATE-01' });
  });
  it('GATE-02: gate requires matching hash', () => {
    expect(check([approval('own', OTHER)])).toMatchObject({ allowed: false, ruleId: 'GATE-02' });
  });
  it('GATE-03: gate requires allowed approver', () => {
    expect(check([approval('req')])).toMatchObject({ allowed: false, ruleId: 'GATE-03' });
    expect(check([approval('own')]).allowed).toBe(true);
  });
  it('GATE-04: gate requires guards pass', () => {
    const r = check([approval()], { passed: false, ruleId: 'META-03', reason: 'meta' });
    expect(r).toMatchObject({ allowed: false, ruleId: 'META-03' });
  });
  it('GATE-05: gate blocks if already executed', () => {
    expect(check([approval()], okGuards, true).ruleId).toBe('GATE-05');
    expect(check([approval()], okGuards, false, { ...action(), status: 'executed' }).ruleId).toBe(
      'GATE-05'
    );
  });
  it('GATE-06: gate blocks with rule ID', () => {
    const r = check([]);
    expect(r.ruleId).toBeTruthy();
    expect(r.reason).toBeTruthy();
  });
  it('APPR-11: stale approval blocks gate', () => {
    const stale = markStaleApprovals([approval()], 'act1', OTHER);
    const changed = { ...action(), contentHash: OTHER };
    expect(check(stale, okGuards, false, changed)).toMatchObject({
      allowed: false,
      ruleId: 'APPR-11',
    });
  });
  it('GATE-02: gate recomputes content hash with injected hasher', () => {
    const hasher = { hash: () => OTHER, fingerprint: () => OTHER.slice(0, 8) };
    const r = checkActionGate(action(), [approval()], policy, okGuards, false, { ...ctx, hasher });
    expect(r.ruleId).toBe('GATE-02');
  });
});

describe('GATE: execution', () => {
  it('GATE-07: executed action recorded with receipt', async () => {
    const c = counting();
    const r = await runAction(action(), [approval()], policy, okGuards, false, ctx, c, 9);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(c.calls).toBe(1);
    expect(r.value.action.status).toBe('executed');
    expect(r.value.evidence).toMatchObject({ type: 'connector_receipt', receiptId: 'rcpt-1' });
    expect(r.value.event.type).toBe('ActionExecuted');
  });
  it('GATE-12: guard results recorded in the execution event', () => {
    const e = actionExecutedEvent(action(), createConnectorReceipt('r', 1), okGuards, 9);
    expect(e.payload).toMatchObject({ guards: okGuards });
  });
  it('GATE-07: executeAction refuses a blocked gate or non-receipt evidence', () => {
    expect(
      executeAction(
        action(),
        { allowed: false, ruleId: 'GATE-01', reason: 'x' },
        createConnectorReceipt('r', 1)
      ).ok
    ).toBe(false);
    expect(
      executeAction(action(), { allowed: true }, { type: 'link', timestamp: 1, url: 'https://x.y' })
        .ok
    ).toBe(false);
  });
  it('GATE-05: second run does not call the connector again', async () => {
    const c = counting();
    const first = await runAction(action(), [approval()], policy, okGuards, false, ctx, c, 9);
    if (!first.ok) throw new Error('setup');
    const second = await runAction(
      first.value.action,
      [approval()],
      policy,
      okGuards,
      false,
      ctx,
      c,
      10
    );
    expect(second.ok).toBe(false);
    expect(c.calls).toBe(1);
  });
  it('GATE-07: connector failure leaves the action unexecuted', async () => {
    const bad: Connector = { execute: () => Promise.reject(new Error('down')) };
    const r = await runAction(action(), [approval()], policy, okGuards, false, ctx, bad, 9);
    expect(r.ok).toBe(false);
  });
  it('GATE-08: executed action cannot be undone', () => {
    const r = checkActionUndo({ ...action(), status: 'executed' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('GATE-08');
    expect(checkActionUndo(action()).ok).toBe(true);
  });

  it('PROP-GATE-01: a hash mismatch means zero connector calls', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1 }),
        fc.string({ minLength: 1 }),
        fc.boolean(),
        async (actionHash, approvedHash, stale) => {
          fc.pre(actionHash !== approvedHash);
          const c = counting();
          const act = { ...action(), contentHash: actionHash };
          const r = await runAction(
            act,
            [approval('own', approvedHash, stale)],
            policy,
            okGuards,
            false,
            ctx,
            c,
            1
          );
          return !r.ok && c.calls === 0;
        }
      )
    );
  });

  it('PROP-GATE-02: gate blocks stale approvals', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1 }), fc.string({ minLength: 1 }), (h1, h2) => {
        fc.pre(h1 !== h2);
        const a: Approval = { ...approval('own', h1) };
        const changed = { ...action(), contentHash: h2 };
        const marked = markStaleApprovals([a], 'act1', h2);
        return !check(marked, okGuards, false, changed).allowed;
      })
    );
  });

  it('PROP-GATE-03: no approval or failing guard means zero connector calls', async () => {
    await fc.assert(
      fc.asyncProperty(fc.boolean(), async (guardFails) => {
        const c = counting();
        const g: GuardResult = guardFails ? { passed: false, ruleId: 'PRIV-01' } : okGuards;
        const approvals = guardFails ? [approval()] : [];
        const r = await runAction(action(), approvals, policy, g, false, ctx, c, 1);
        return !r.ok && c.calls === 0;
      })
    );
  });
});
