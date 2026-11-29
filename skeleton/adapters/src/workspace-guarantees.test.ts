// Regression tests for the guarantee holes (see .kiro/specs/guarantee-holes). Workspace level.
import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import type { ActionIntent, Connector, Evidence, LedgerEvent } from '@crossbones/core';
import { sha256Hasher } from './hasher';
import { testConfig } from './test-support';
import { MemoryStorageAdapter } from './storage/memory';
import { Workspace, type Identity } from './workspace';

const alice: Identity = { id: 'alice', type: 'human', principalId: 'alice' };
const bob: Identity = { id: 'bob', type: 'human', principalId: 'bob' };
const aliceAgent: Identity = { id: 'alice-agent', type: 'agent', principalId: 'alice' };
const bobAgent: Identity = { id: 'bob-agent', type: 'agent', principalId: 'bob' };

class CountingConnector implements Connector {
  readonly label = 'Counting';
  calls = 0;
  async execute(_action: ActionIntent): Promise<Evidence> {
    this.calls += 1;
    return { type: 'connector_receipt', receiptId: `r-${this.calls}`, timestamp: 1 };
  }
}

async function open(): Promise<{ ws: Workspace; connector: CountingConnector }> {
  const connector = new CountingConnector();
  const ws = await Workspace.open({
    config: testConfig,
    storage: new MemoryStorageAdapter(),
    connector,
  });
  return { ws, connector };
}

function must<T>(
  r: { ok: true; value: T } | { ok: false; error: { ruleId: string; message: string } }
): T {
  if (!r.ok) throw new Error(`${r.error.ruleId}: ${r.error.message}`);
  return r.value;
}

async function send(ws: Workspace, body: string): Promise<{ id: string; fp: string }> {
  const s = must(await ws.sendHandoff(alice, { to: 'bob', summary: 'Task', body }));
  return { id: s.id, fp: sha256Hasher.fingerprint(body) };
}

async function propose(
  ws: Workspace,
  who: Identity,
  actionType: string,
  content: string,
  extra: Record<string, unknown> = {}
): Promise<ActionIntent> {
  const input: Record<string, unknown> = { actionType, content, ...extra };
  return must(await ws.proposeAction(who, input));
}

const hashOf = (s: string): string => sha256Hasher.hash(s);

function indexOf(events: LedgerEvent[], pred: (e: LedgerEvent) => boolean): number {
  return events.findIndex(pred);
}

const THREE_PARTS = 'abcdefghij'.repeat(10);

describe('TEXT-15 to TEXT-17: accept needs a full read (hole 1)', () => {
  test('TEXT-15: accept after reading only the last part is rejected', async () => {
    const { ws } = await open();
    const { id, fp } = await send(ws, THREE_PARTS);
    must(await ws.readHandoff(bobAgent, id, 3));
    const r = await ws.acceptHandoff(bobAgent, id, fp);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.ruleId).toBe('TEXT-15');
    expect(JSON.stringify(r.error)).not.toContain(fp);
    expect(r.error.message + (r.error.hint ?? '')).toMatch(/1/);
    // No fingerprint attempt was recorded and the handoff is still New.
    expect((await ws.events()).some((e) => e.type === 'FingerprintVerified')).toBe(false);
    for (const n of [1, 2]) must(await ws.readHandoff(bobAgent, id, n));
    expect((await ws.acceptHandoff(bobAgent, id, fp)).ok).toBe(true);
  });

  test('TEXT-16: accept without any read is rejected for an agent, single part body counts once read', async () => {
    const { ws } = await open();
    const { id, fp } = await send(ws, 'short body');
    const r = await ws.acceptHandoff(bobAgent, id, fp);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('TEXT-15');
    must(await ws.readHandoff(bobAgent, id, 1));
    expect((await ws.acceptHandoff(bobAgent, id, fp)).ok).toBe(true);
  });

  test('TEXT-17: first serve of a part appends one BodyPartServed event without body text', async () => {
    const { ws } = await open();
    const { id } = await send(ws, THREE_PARTS);
    const before = (await ws.events()).length;
    must(await ws.readHandoff(bobAgent, id, 1));
    must(await ws.readHandoff(bobAgent, id, 1));
    must(await ws.readHandoff(bobAgent, id, 2));
    const added = (await ws.events()).slice(before);
    expect(added.map((e) => e.type)).toEqual(['BodyPartServed', 'BodyPartServed']);
    expect(added.every((e) => e.actorId === 'bob-agent')).toBe(true);
    const p = added[0]?.payload as Record<string, unknown>;
    expect(p).toMatchObject({ handoffId: id, part: 1, totalParts: 3 });
    expect(p.bodyHash).toBe(hashOf(THREE_PARTS));
    expect(JSON.stringify(added)).not.toContain('abcdefghij');
  });
});

describe('GATE-19 to GATE-21: a rejection is final for its hash (hole 2)', () => {
  test('GATE-19: a rejected action is not executed even with valid approvals', async () => {
    const { ws, connector } = await open();
    const a = await propose(ws, aliceAgent, 'send_email', 'Hello Bob');
    must(await ws.reject(alice, { subjectId: a.id, reason: 'no' }));
    await ws.approve(alice, { subjectId: a.id, subjectHash: a.contentHash });
    const r = await ws.executeAction(alice, a.id);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('GATE-19');
    expect(connector.calls).toBe(0);
    const gate = must(await ws.gateStatus(a.id));
    expect(gate.allowed).toBe(false);
    expect(gate.blockers.map((b) => b.ruleId)).toContain('GATE-19');
  });

  test('GATE-20: revising a rejected action allows approval and execution again', async () => {
    const { ws, connector } = await open();
    const a = await propose(ws, aliceAgent, 'send_email', 'Hello Bob');
    must(await ws.reject(alice, { subjectId: a.id }));
    expect(must(await ws.gateStatus(a.id)).status).toBe('rejected');
    const revised = must(await ws.reviseAction(alice, { actionId: a.id, content: 'Hello Bob v2' }));
    expect(must(await ws.gateStatus(a.id)).status).toBe('pending');
    must(await ws.approve(alice, { subjectId: a.id, subjectHash: revised.contentHash }));
    expect(must(await ws.gateStatus(a.id)).status).toBe('approved');
    must(await ws.executeAction(alice, a.id));
    expect(connector.calls).toBe(1);
  });

  test('GATE-21: status is approved once approvals satisfy the policy, and a failed gate check does not change it', async () => {
    const { ws } = await open();
    const p1 = await propose(ws, aliceAgent, 'publish', 'First post');
    must(await ws.approve(alice, { subjectId: p1.id, subjectHash: p1.contentHash }));
    expect(must(await ws.gateStatus(p1.id)).status).toBe('pending');
    must(await ws.approve(bob, { subjectId: p1.id, subjectHash: p1.contentHash }));
    expect(must(await ws.gateStatus(p1.id)).status).toBe('approved');
    // A failed attempt (policy not met) leaves the status alone.
    const p2 = await propose(ws, aliceAgent, 'publish', 'Second post');
    must(await ws.approve(alice, { subjectId: p2.id, subjectHash: p2.contentHash }));
    const failed = await ws.executeAction(alice, p2.id);
    expect(failed.ok).toBe(false);
    expect(must(await ws.gateStatus(p2.id)).status).toBe('pending');
  });
});

describe('HAND-12, APPR-13, PRIV-23: undo only your own events (hole 3)', () => {
  test('HAND-12: a human cannot undo another actor event', async () => {
    const { ws } = await open();
    const { id } = await send(ws, 'made by alice');
    const events = await ws.events();
    const i = indexOf(events, (e) => e.type === 'HandoffCreated' && e.actorId === 'alice');
    const before = events.length;
    const r = await ws.undo(bob, { targetIndex: i, reason: 'not mine' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('HAND-12');
    expect((await ws.events()).length).toBe(before);
    expect((await ws.listHandoffs(bobAgent)).ok).toBe(true);
    expect((await ws.undo(alice, { targetIndex: i, reason: 'mine' })).ok).toBe(true);
    expect(id).toBeTruthy();
  });

  test('APPR-13: a human cannot undo another person approval', async () => {
    const { ws } = await open();
    const a = await propose(ws, aliceAgent, 'publish', 'Post');
    must(await ws.approve(alice, { subjectId: a.id, subjectHash: a.contentHash }));
    const events = await ws.events();
    const i = indexOf(events, (e) => e.type === 'ApprovalCreated');
    const r = await ws.undo(bob, { targetIndex: i, reason: 'remove it' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('APPR-13');
    expect((await ws.events()).length).toBe(events.length);
  });

  test('PRIV-23: a human cannot undo another owner disclosure rule through generic undo', async () => {
    const { ws } = await open();
    must(await ws.addDisclosureRule(alice, { owner: 'alice', recipient: 'bob', phrase: 'runway' }));
    const events = await ws.events();
    const i = indexOf(events, (e) => e.type === 'RuleLearned');
    const r = await ws.undo(bob, { targetIndex: i, reason: 'drop the rule' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('PRIV-23');
    const snap = must(await ws.snapshot());
    expect((snap.disclosureRules as unknown[]).length).toBe(1);
  });
});

describe('EVID-11: a connector receipt must come from an executed action of that handoff (hole 5)', () => {
  test('EVID-11: connector_receipt without a matching ActionExecuted for that handoff is not evidence', async () => {
    const { ws } = await open();
    const h1 = await send(ws, 'first');
    const h2 = await send(ws, 'second');
    for (const h of [h1, h2]) {
      must(await ws.readHandoff(bobAgent, h.id, 1));
      must(await ws.acceptHandoff(bobAgent, h.id, h.fp));
    }
    const bogus = await ws.addEvidence(bobAgent, h1.id, {
      type: 'connector_receipt',
      receiptId: 'bogus',
    });
    expect(bogus.ok).toBe(false);
    if (!bogus.ok) expect(bogus.error.ruleId).toBe('EVID-11');
    const a = await propose(ws, bobAgent, 'publish', 'Post for h1', { handoffId: h1.id });
    for (const who of [alice, bob]) {
      must(await ws.approve(who, { subjectId: a.id, subjectHash: a.contentHash }));
    }
    const ran = must(await ws.executeAction(bob, a.id));
    const receiptId = ran.evidence.receiptId as string;
    const other = await ws.addEvidence(bobAgent, h2.id, { type: 'connector_receipt', receiptId });
    expect(other.ok).toBe(false);
    if (!other.ok) expect(other.error.ruleId).toBe('EVID-11');
    expect(
      (await ws.addEvidence(bobAgent, h1.id, { type: 'connector_receipt', receiptId })).ok
    ).toBe(true);
    expect((await ws.completeHandoff(bobAgent, h1.id)).ok).toBe(true);
    const bogusDone = await ws.completeHandoff(bobAgent, h2.id, [
      { type: 'connector_receipt', receiptId: 'x' },
    ]);
    expect(bogusDone.ok).toBe(false);
    if (!bogusDone.ok) expect(bogusDone.error.ruleId).toBe('EVID-11');
  });

  test('EVID-10: a failing test run does not complete a handoff', async () => {
    const { ws } = await open();
    const h = await send(ws, 'task');
    must(await ws.readHandoff(bobAgent, h.id, 1));
    must(await ws.acceptHandoff(bobAgent, h.id, h.fp));
    const r = await ws.completeHandoff(bobAgent, h.id, [
      { type: 'test_result', command: 'npm test', exitCode: 1 },
    ]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('EVID-10');
    const ok0 = await ws.completeHandoff(bobAgent, h.id, [
      { type: 'test_result', command: 'npm test', exitCode: 0 },
    ]);
    expect(ok0.ok).toBe(true);
  });
});

describe('GATE-22 to GATE-24, POLICY-08: real actor and real owner (hole 6)', () => {
  test('GATE-22: ActionProposed records the proposing agent as actor', async () => {
    const { ws } = await open();
    const a = await propose(ws, aliceAgent, 'send_email', 'Hello');
    const ev = (await ws.events()).find((e) => e.type === 'ActionProposed');
    expect(ev?.actorId).toBe('alice-agent');
    expect(a.requesterId).toBe('alice');
    expect(a).toMatchObject({ proposedBy: 'alice-agent', ownerId: 'alice' });
  });

  test('GATE-23: ActionExecuted records the executing human as actor', async () => {
    const { ws } = await open();
    const a = await propose(ws, aliceAgent, 'publish', 'Post');
    for (const who of [alice, bob]) {
      must(await ws.approve(who, { subjectId: a.id, subjectHash: a.contentHash }));
    }
    must(await ws.executeAction(bob, a.id));
    const ev = (await ws.events()).find((e) => e.type === 'ActionExecuted');
    expect(ev?.actorId).toBe('bob');
  });

  test('GATE-24: rejection, revision and blocked attempts record the human who did them', async () => {
    const { ws } = await open();
    const a = await propose(ws, aliceAgent, 'publish', 'Post');
    // blocked attempt by bob (no approvals yet)
    expect((await ws.executeAction(bob, a.id)).ok).toBe(false);
    let events = await ws.events();
    expect(events[events.length - 1]?.type).toBe('ActionBlocked');
    expect(events[events.length - 1]?.actorId).toBe('bob');
    must(await ws.reviseAction(bob, { actionId: a.id, content: 'Post v2' }));
    events = await ws.events();
    expect(events[events.length - 1]?.type).toBe('ActionProposed');
    expect(events[events.length - 1]?.actorId).toBe('bob');
    must(await ws.reject(bob, { subjectId: a.id, reason: 'no' }));
    events = await ws.events();
    expect(events[events.length - 1]?.actorId).toBe('bob');
  });

  test('POLICY-08: owner policy resolves to the human owner of the proposing agent, not people[0]', async () => {
    const { ws } = await open();
    const a = await propose(ws, bobAgent, 'send_email', 'From bob');
    must(await ws.approve(alice, { subjectId: a.id, subjectHash: a.contentHash }));
    expect(must(await ws.gateStatus(a.id)).quorumMet).toBe(false);
    must(await ws.approve(bob, { subjectId: a.id, subjectHash: a.contentHash }));
    expect(must(await ws.gateStatus(a.id)).quorumMet).toBe(true);
  });
});

describe('property tests over workspace operations', () => {
  test('PROP-TEXT-15: accept with the correct fingerprint succeeds iff every part was served to that identity, and errors never contain the fingerprint', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.subarray([1, 2, 3], { minLength: 0, maxLength: 3 }),
        fc.constantFrom('bob-agent', 'other-agent'),
        async (read, reader) => {
          const { ws } = await open();
          const { id, fp } = await send(ws, THREE_PARTS);
          const identity: Identity =
            reader === 'bob-agent' ? bobAgent : { ...bobAgent, id: 'bob-agent-2' };
          for (const n of read) must(await ws.readHandoff(identity, id, n));
          const r = await ws.acceptHandoff(identity, id, fp);
          const full = read.length === 3;
          if (r.ok) return full;
          return !full && r.error.ruleId === 'TEXT-15' && !JSON.stringify(r.error).includes(fp);
        }
      ),
      { numRuns: 25 }
    );
  });

  test('PROP-GATE-21: status approved holds iff valid approvals satisfy the policy and the action is neither rejected nor executed', async () => {
    type Op = 'alice' | 'bob' | 'reject' | 'revise' | 'execute';
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom<Op>('alice', 'bob', 'reject', 'revise', 'execute'), {
          maxLength: 7,
        }),
        async (ops) => {
          const { ws, connector } = await open();
          const a = await propose(ws, aliceAgent, 'publish', 'Post 0');
          let n = 0;
          for (const op of ops) {
            const cur = must(await ws.gateStatus(a.id));
            if (op === 'reject') await ws.reject(alice, { subjectId: a.id });
            else if (op === 'revise')
              await ws.reviseAction(alice, { actionId: a.id, content: `Post ${++n}` });
            else if (op === 'execute') await ws.executeAction(alice, a.id);
            else
              await ws.approve(op === 'alice' ? alice : bob, {
                subjectId: a.id,
                subjectHash: cur.contentHash,
              });
            const g = must(await ws.gateStatus(a.id));
            const state = must(await ws.snapshot());
            const action = (state.actions as ActionIntent[]).find(
              (x) => x.id === a.id
            ) as ActionIntent;
            const executed = action.status === 'executed';
            const rejected = action.status === 'rejected';
            // GATE-19: never executed while rejected, connector called at most once.
            if (connector.calls > 1) return false;
            if (executed && g.status !== 'executed') return false;
            if (g.status === 'approved' && (!g.quorumMet || rejected || executed)) return false;
            if (!executed && !rejected && g.quorumMet && g.status !== 'approved') return false;
          }
          return true;
        }
      ),
      { numRuns: 25 }
    );
  });

  test('PROP-GATE-19: an action is never executed while rejected for its current hash, and the connector is not called', async () => {
    type Op = 'alice' | 'bob' | 'reject' | 'revise' | 'execute';
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom<Op>('alice', 'bob', 'reject', 'revise', 'execute'), {
          maxLength: 8,
        }),
        async (ops) => {
          const { ws, connector } = await open();
          const a = await propose(ws, aliceAgent, 'publish', 'Post 0');
          let n = 0;
          let rejected = false;
          for (const op of ops) {
            const hash = must(await ws.gateStatus(a.id)).contentHash;
            const calls = connector.calls;
            if (op === 'reject') {
              if ((await ws.reject(alice, { subjectId: a.id })).ok) rejected = true;
            } else if (op === 'revise') {
              if ((await ws.reviseAction(alice, { actionId: a.id, content: `Post ${++n}` })).ok) {
                rejected = false;
              }
            } else if (op === 'execute') {
              const r = await ws.executeAction(alice, a.id);
              if (rejected && (r.ok || connector.calls !== calls)) return false;
            } else {
              await ws.approve(op === 'alice' ? alice : bob, {
                subjectId: a.id,
                subjectHash: hash,
              });
            }
          }
          return true;
        }
      ),
      { numRuns: 25 }
    );
  });

  test('PROP-GATE-22: every appended event has the actor id of the identity that performed the operation', async () => {
    type Op = 'propose-a' | 'propose-b' | 'approve' | 'reject' | 'revise' | 'execute' | 'send';
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.tuple(
            fc.constantFrom<Op>(
              'propose-a',
              'propose-b',
              'approve',
              'reject',
              'revise',
              'execute',
              'send'
            ),
            fc.constantFrom(alice, bob)
          ),
          { minLength: 1, maxLength: 8 }
        ),
        async (ops) => {
          const { ws } = await open();
          let last: ActionIntent | undefined;
          for (const [op, who] of ops) {
            const before = (await ws.events()).length;
            let expected: Array<[string, string]> = [];
            if (op === 'propose-a' || op === 'propose-b') {
              const agent = op === 'propose-a' ? aliceAgent : bobAgent;
              const r = await ws.proposeAction(agent, {
                actionType: 'publish',
                content: `x ${before}`,
              });
              if (r.ok) {
                last = r.value;
                expected = [['ActionProposed', agent.id]];
              }
            } else if (!last) continue;
            else if (op === 'approve') {
              const r = await ws.approve(who, {
                subjectId: last.id,
                subjectHash: must(await ws.gateStatus(last.id)).contentHash,
              });
              if (r.ok) expected = [['ApprovalCreated', who.id]];
            } else if (op === 'reject') {
              if ((await ws.reject(who, { subjectId: last.id })).ok)
                expected = [['ActionRejected', who.id]];
            } else if (op === 'revise') {
              if (
                (await ws.reviseAction(who, { actionId: last.id, content: `rev ${before}` })).ok
              ) {
                expected = [['ActionProposed', who.id]];
              }
            } else if (op === 'execute') {
              const r = await ws.executeAction(who, last.id);
              expected = [[r.ok ? 'ActionExecuted' : 'ActionBlocked', who.id]];
              if (!r.ok && r.error.ruleId === 'GATE-19') expected = [];
            } else {
              const r = await ws.sendHandoff(who, {
                to: who.id === 'alice' ? 'bob' : 'alice',
                summary: 's',
                body: 'b',
              });
              if (r.ok) expected = [['HandoffCreated', who.id]];
            }
            const added = (await ws.events())
              .slice(before)
              .filter((e) => e.type !== 'ActionApproved');
            const got = added.map((e) => [e.type, e.actorId]);
            if (JSON.stringify(got) !== JSON.stringify(expected)) return false;
          }
          return true;
        }
      ),
      { numRuns: 25 }
    );
  });
});
