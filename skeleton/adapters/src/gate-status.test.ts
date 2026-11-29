import { describe, expect, test } from 'vitest';
import {
  actionProposedEvent,
  appendEvents,
  proposeAction,
  type ActionIntent,
  type Connector,
  type Evidence,
} from '@crossbones/core';
import { sha256Hasher } from './hasher';
import { testConfig } from './test-support';
import { MemoryStorageAdapter } from './storage/memory';
import { Workspace, type Identity } from './workspace';

const alice: Identity = { id: 'alice', type: 'human', principalId: 'alice' };
const bob: Identity = { id: 'bob', type: 'human', principalId: 'bob' };
const aliceAgent: Identity = { id: 'alice-agent', type: 'agent', principalId: 'alice' };

class CountingConnector implements Connector {
  readonly label = 'Counting';
  calls = 0;
  async execute(_action: ActionIntent): Promise<Evidence> {
    this.calls += 1;
    return { type: 'connector_receipt', receiptId: 'r-1', timestamp: 1 };
  }
}

async function open(connector: Connector): Promise<Workspace> {
  return Workspace.open({ config: testConfig, storage: new MemoryStorageAdapter(), connector });
}

const HIT = "Weekly note. I've used 90% of my session limit.";

/** A ledger that already holds an action with a meta-language hit, as a seed would. */
async function openWithHit(connector: Connector): Promise<Workspace> {
  const storage = new MemoryStorageAdapter();
  const action = proposeAction('a-1', 'publish', HIT, sha256Hasher.hash(HIT), 'alice', 1000);
  const ledger = appendEvents([], [actionProposedEvent(action, 'alice')], sha256Hasher);
  if (!ledger.ok) throw new Error(ledger.error.message);
  await storage.append(ledger.value);
  return Workspace.open({ config: testConfig, storage, connector });
}

describe('GATE-02: gate status', () => {
  test('GATE-02: gate status lists blockers without executing', async () => {
    const connector = new CountingConnector();
    const ws = await openWithHit(connector);
    for (const who of [alice, bob]) {
      await ws.approve(who, { subjectId: 'a-1', subjectHash: sha256Hasher.hash(HIT) });
    }
    const before = (await ws.events()).length;
    const status = await ws.gateStatus('a-1');
    if (!status.ok) throw new Error(status.error.message);
    expect(status.value.quorumMet).toBe(true);
    expect(status.value.blockers.map((b) => b.ruleId)).toEqual(['META-01']);
    expect(status.value.allowed).toBe(false);
    expect((await ws.events()).length).toBe(before);
    expect(connector.calls).toBe(0);
    expect(status.value.status).toBe('approved');
  });

  test('GATE-02: an allowed action has no blockers and is not executed by the read', async () => {
    const connector = new CountingConnector();
    const ws = await open(connector);
    const proposed = await ws.proposeAction(aliceAgent, { actionType: 'publish', content: 'Hi' });
    if (!proposed.ok) throw new Error(proposed.error.message);
    for (const who of [alice, bob]) {
      await ws.approve(who, {
        subjectId: proposed.value.id,
        subjectHash: proposed.value.contentHash,
      });
    }
    const status = await ws.gateStatus(proposed.value.id);
    if (!status.ok) throw new Error(status.error.message);
    expect(status.value.blockers).toEqual([]);
    expect(status.value.allowed).toBe(true);
    expect(connector.calls).toBe(0);
  });

  test('GATE-02: an unknown action is an error', async () => {
    const ws = await open(new CountingConnector());
    const r = await ws.gateStatus('nope');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('GATE-01');
  });

  test('META-05: reading the status does not count as a rewrite attempt', async () => {
    const ws = await open(new CountingConnector());
    const clean = await ws.proposeAction(aliceAgent, { actionType: 'publish', content: 'Hello' });
    if (!clean.ok) throw new Error(clean.error.message);
    const hit = await ws.proposeAction(aliceAgent, { actionType: 'publish', content: HIT });
    expect(hit.ok).toBe(false);
    for (let i = 0; i < 3; i++) {
      const s = await ws.gateStatus(clean.value.id);
      if (!s.ok) throw new Error(s.error.message);
      expect(s.value.metaRewrites['alice-agent|action']).toBe(1);
    }
  });
});

describe('APPR-10: stale approvals', () => {
  test('APPR-10: stale approvals are excluded from the approved set', async () => {
    const ws = await open(new CountingConnector());
    const proposed = await ws.proposeAction(aliceAgent, { actionType: 'publish', content: 'v1' });
    if (!proposed.ok) throw new Error(proposed.error.message);
    const id = proposed.value.id;
    await ws.approve(alice, { subjectId: id, subjectHash: proposed.value.contentHash });
    await ws.approve(bob, { subjectId: id, subjectHash: proposed.value.contentHash });
    const first = await ws.gateStatus(id);
    if (!first.ok) throw new Error(first.error.message);
    expect(first.value.approvedBy.sort()).toEqual(['alice', 'bob']);
    const revised = await ws.reviseAction(alice, { actionId: id, content: 'v2' });
    expect(revised.ok).toBe(true);
    const after = await ws.gateStatus(id);
    if (!after.ok) throw new Error(after.error.message);
    expect(after.value.approvedBy).toEqual([]);
    expect(after.value.staleBy.sort()).toEqual(['alice', 'bob']);
    expect(after.value.quorumMet).toBe(false);
    expect(after.value.allowed).toBe(false);
  });
});
