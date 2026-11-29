// Preservation tests for the guarantee-holes bugfix: behavior outside the bug conditions.
// These pass on the unfixed code and must keep passing after the fix.
import { describe, expect, test } from 'vitest';
import {
  appendEvents,
  type ActionIntent,
  type Connector,
  type Evidence,
  type LedgerEventDraft,
} from '@crossbones/core';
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

async function open(storage = new MemoryStorageAdapter()) {
  const connector = new CountingConnector();
  const ws = await Workspace.open({ config: testConfig, storage, connector });
  return { ws, connector };
}

function must<T>(
  r: { ok: true; value: T } | { ok: false; error: { ruleId: string; message: string } }
): T {
  if (!r.ok) throw new Error(`${r.error.ruleId}: ${r.error.message}`);
  return r.value;
}

const BODY3 = 'abcdefghij'.repeat(10);

async function send(ws: Workspace, body: string): Promise<{ id: string; fp: string }> {
  const s = must(await ws.sendHandoff(alice, { to: 'bob', summary: 'Task', body }));
  return { id: s.id, fp: sha256Hasher.fingerprint(body) };
}

async function readAll(ws: Workspace, who: Identity, id: string, n: number): Promise<void> {
  for (let i = 1; i <= n; i++) must(await ws.readHandoff(who, id, i));
}

describe('preservation: handoff accept (3.1, 3.2)', () => {
  test('TEXT-07: accept with all parts read and the matching fingerprint succeeds', async () => {
    const { ws } = await open();
    const { id, fp } = await send(ws, BODY3);
    await readAll(ws, bobAgent, id, 3);
    expect(must(await ws.acceptHandoff(bobAgent, id, fp)).state).toBe('Accepted');
  });

  test('TEXT-08: wrong fingerprint is rejected without revealing the expected value', async () => {
    const { ws } = await open();
    const { id, fp } = await send(ws, BODY3);
    await readAll(ws, bobAgent, id, 3);
    const r = await ws.acceptHandoff(bobAgent, id, 'deadbeef');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.ruleId).toBe('TEXT-08');
      expect(JSON.stringify(r.error)).not.toContain(fp);
    }
  });

  test('TEXT-10: attempts are logged without the fingerprint', async () => {
    const { ws } = await open();
    const { id, fp } = await send(ws, BODY3);
    await readAll(ws, bobAgent, id, 3);
    await ws.acceptHandoff(bobAgent, id, 'deadbeef');
    await ws.acceptHandoff(bobAgent, id, fp);
    const attempts = (await ws.events()).filter((e) => e.type === 'FingerprintVerified');
    expect(attempts.map((e) => (e.payload as { matched: boolean }).matched)).toEqual([false, true]);
    expect(JSON.stringify(attempts)).not.toContain(fp);
  });

  test('TEXT-13: a human accepts without any read requirement', async () => {
    const { ws } = await open();
    const { id, fp } = await send(ws, BODY3);
    expect(must(await ws.acceptHandoff(bob, id, fp)).state).toBe('Accepted');
  });

  test('HAND-04: a recipient human rejecting a handoff declines it', async () => {
    const { ws } = await open();
    const { id } = await send(ws, 'decline me');
    expect(must(await ws.reject(bob, { subjectId: id })).result).toBe('declined');
  });
});

describe('preservation: actions (3.3, 3.4)', () => {
  test('GATE-05: an approved, unrejected action executes exactly once', async () => {
    const { ws, connector } = await open();
    const a = must(await ws.proposeAction(aliceAgent, { actionType: 'publish', content: 'Post' }));
    for (const who of [alice, bob]) {
      must(await ws.approve(who, { subjectId: a.id, subjectHash: a.contentHash }));
    }
    must(await ws.executeAction(alice, a.id));
    const again = await ws.executeAction(alice, a.id);
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.error.ruleId).toBe('GATE-05');
    expect(connector.calls).toBe(1);
  });

  test('GATE-08: executed actions cannot be rejected, edited or undone', async () => {
    const { ws } = await open();
    const a = must(await ws.proposeAction(aliceAgent, { actionType: 'publish', content: 'Post' }));
    for (const who of [alice, bob]) {
      must(await ws.approve(who, { subjectId: a.id, subjectHash: a.contentHash }));
    }
    must(await ws.executeAction(alice, a.id));
    const events = await ws.events();
    const idx = events.findIndex((e) => e.type === 'ActionExecuted');
    const rej = await ws.reject(alice, { subjectId: a.id });
    const rev = await ws.reviseAction(alice, { actionId: a.id, content: 'Other' });
    const und = await ws.undo(alice, { targetIndex: idx, reason: 'oops' });
    for (const r of [rej, rev, und]) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.ruleId).toBe('GATE-08');
    }
  });

  test('APPR-08: revision makes earlier approvals stale', async () => {
    const { ws } = await open();
    const a = must(await ws.proposeAction(aliceAgent, { actionType: 'publish', content: 'Post' }));
    must(await ws.approve(alice, { subjectId: a.id, subjectHash: a.contentHash }));
    must(await ws.reviseAction(alice, { actionId: a.id, content: 'Post v2' }));
    const gate = must(await ws.gateStatus(a.id));
    expect(gate.approvedBy).toEqual([]);
    expect(gate.staleBy).toEqual(['alice']);
    expect(gate.allowed).toBe(false);
  });
});

describe('preservation: undo and rules (3.5)', () => {
  test('HAND-09: a human can undo their own event with a reason', async () => {
    const { ws } = await open();
    await send(ws, 'mine');
    const i = (await ws.events()).findIndex((e) => e.type === 'HandoffCreated');
    expect((await ws.undo(alice, { targetIndex: i, reason: 'mistake' })).ok).toBe(true);
    expect((await ws.undo(alice, { targetIndex: i, reason: 'again' })).ok).toBe(false);
  });

  test('PRIV-22: the owner can add and remove their own rules', async () => {
    const { ws } = await open();
    const rule = { owner: 'alice', recipient: 'bob', phrase: 'runway' };
    expect((await ws.addDisclosureRule(alice, rule)).ok).toBe(true);
    expect((await ws.addDisclosureRule(bob, rule)).ok).toBe(false);
    expect((await ws.removeDisclosureRule(bob, rule)).ok).toBe(false);
    expect((await ws.removeDisclosureRule(alice, rule)).ok).toBe(true);
    expect((must(await ws.snapshot()).disclosureRules as unknown[]).length).toBe(0);
  });

  test('APPR-04: agents cannot undo', async () => {
    const { ws } = await open();
    await send(ws, 'mine');
    const r = await ws.undo(aliceAgent, { targetIndex: 0, reason: 'x' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('APPR-04');
  });
});

describe('preservation: reads and evidence (3.6, 3.8)', () => {
  test('PRIV-19: the owner still receives their own withheld list and rules', async () => {
    const { ws } = await open();
    must(await ws.addDisclosureRule(alice, { owner: 'alice', recipient: 'bob', phrase: 'runway' }));
    must(
      await ws.sendHandoff(alice, {
        to: 'bob',
        summary: 'Plan',
        body: 'Hello. Our runway is short. See the deck.',
      })
    );
    const snap = must(await ws.snapshot());
    expect((snap.withheld as unknown[]).length).toBe(1);
    expect((snap.disclosureRules as unknown[]).length).toBe(1);
  });

  test('TEXT-12: parties still receive delivered text, and LEDG-03 verify reports the full chain', async () => {
    const { ws } = await open();
    const { id } = await send(ws, 'delivered text');
    expect(must(await ws.humanHandoffDetail(bob, id)).body).toBe('delivered text');
    const v = await ws.verifyLedger();
    expect(v.readOnly).toBe(false);
    expect(v.length).toBe((await ws.events()).length);
  });

  test('EVID-02: link, file and passing test evidence are accepted; EVID-01: Done needs one item', async () => {
    const { ws } = await open();
    const h = await send(ws, 'task');
    await readAll(ws, bobAgent, h.id, 1);
    must(await ws.acceptHandoff(bobAgent, h.id, h.fp));
    const none = await ws.completeHandoff(bobAgent, h.id);
    expect(none.ok).toBe(false);
    for (const e of [
      { type: 'link', url: 'https://example.com/x' },
      { type: 'file', fileName: 'a.pdf', fileHash: 'a'.repeat(64) },
      { type: 'test_result', command: 'npm test', exitCode: 0 },
    ]) {
      expect((await ws.addEvidence(bobAgent, h.id, e)).ok, e.type).toBe(true);
    }
    expect((await ws.completeHandoff(bobAgent, h.id)).ok).toBe(true);
  });

  test('GATE-07: the connector receipt at execution is validated without a ledger lookup', async () => {
    const { ws } = await open();
    const a = must(await ws.proposeAction(aliceAgent, { actionType: 'publish', content: 'Post' }));
    for (const who of [alice, bob]) {
      must(await ws.approve(who, { subjectId: a.id, subjectHash: a.contentHash }));
    }
    const done = must(await ws.executeAction(alice, a.id));
    expect(done.evidence.type).toBe('connector_receipt');
    expect(done.action.status).toBe('executed');
  });
});

describe('preservation: old ledgers (3.9)', () => {
  test('LEDG-13: a ledger with old actor fields and intents without proposedBy replays and verifies', async () => {
    const content = 'Old style action';
    const draft: LedgerEventDraft = {
      type: 'ActionProposed',
      timestamp: 1000,
      actorId: 'alice',
      payload: {
        id: 'a-old',
        actionType: 'send_email',
        content,
        contentHash: sha256Hasher.hash(content),
        requesterId: 'bob',
        status: 'pending',
        createdAt: 1000,
      },
    };
    const ledger = must(appendEvents([], [draft], sha256Hasher));
    const storage = new MemoryStorageAdapter();
    await storage.append(ledger);
    const { ws } = await open(storage);
    expect((await ws.verifyLedger()).readOnly).toBe(false);
    // Owner policy falls back to the requester (bob) for an intent without ownerId.
    must(await ws.approve(alice, { subjectId: 'a-old', subjectHash: sha256Hasher.hash(content) }));
    must(await ws.approve(bob, { subjectId: 'a-old', subjectHash: sha256Hasher.hash(content) }));
    expect(must(await ws.gateStatus('a-old')).quorumMet).toBe(true);
  });
});
