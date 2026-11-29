import { describe, expect, test } from 'vitest';
import type { ActionIntent, Connector, Evidence } from '@crossbones/core';
import { MemoryStorageAdapter } from './storage/memory';
import { testConfig } from './test-support';
import { Workspace, type Identity } from './workspace';

const alice: Identity = { id: 'alice', type: 'human', principalId: 'alice' };
const bob: Identity = { id: 'bob', type: 'human', principalId: 'bob' };
const aliceAgent: Identity = { id: 'alice-agent', type: 'agent', principalId: 'alice' };
const bobAgent: Identity = { id: 'bob-agent', type: 'agent', principalId: 'bob' };

class CountingConnector implements Connector {
  readonly label = 'Counting';
  calls = 0;
  async execute(_a: ActionIntent): Promise<Evidence> {
    this.calls += 1;
    return { type: 'connector_receipt', receiptId: 'r-1', timestamp: 1 };
  }
}

function must<T>(r: { ok: true; value: T } | { ok: false; error: { message: string } }): T {
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

/** The expected text is the note plus the evidence count of the handoff "task". */
async function open(connector: Connector): Promise<Workspace> {
  return Workspace.open({
    config: testConfig,
    storage: new MemoryStorageAdapter(),
    connector,
    expectedContent: (action, handoffs) => {
      const h = handoffs.find((x) => x.id === action.handoffId);
      return h ? `${action.content.split('\n')[0]}\nevidence: ${h.evidence.length}` : undefined;
    },
  });
}

describe('GATE-25: content that no longer matches the current evidence', () => {
  test('GATE-25: status and execute are blocked after an agent adds evidence, until a human updates the text', async () => {
    const connector = new CountingConnector();
    const ws = await open(connector);
    const h = must(
      await ws.sendHandoff(alice, { to: 'bob', summary: 'Task', body: 'Please do it' })
    );
    const read = must(await ws.readHandoff(bobAgent, h.id, 1));
    const fp = /Fingerprint: ([0-9a-f]{8})/.exec(read.text)?.[1];
    must(await ws.acceptHandoff(bobAgent, h.id, fp));
    const action = must(
      await ws.proposeAction(aliceAgent, {
        actionType: 'publish',
        content: 'Note\nevidence: 0',
        handoffId: h.id,
      })
    );
    for (const who of [alice, bob]) {
      must(await ws.approve(who, { subjectId: action.id, subjectHash: action.contentHash }));
    }
    expect(must(await ws.gateStatus(action.id)).blockers).toEqual([]);

    must(await ws.addEvidence(bobAgent, h.id, { type: 'link', url: 'https://example.com/proof' }));
    const status = must(await ws.gateStatus(action.id));
    expect(status.blockers.map((b) => b.ruleId)).toEqual(['GATE-25']);
    expect(status.blockers[0]?.reason).toBe('Evidence changed after approval');
    expect(status.allowed).toBe(false);

    const run = await ws.executeAction(alice, action.id);
    expect(run.ok).toBe(false);
    if (!run.ok) {
      expect(run.error.ruleId).toBe('GATE-25');
      expect(run.error.message).toBe('Evidence changed after approval');
    }
    expect(connector.calls).toBe(0);

    // A human updates the version: the earlier approvals are stale and the blocker is gone.
    must(await ws.reviseAction(alice, { actionId: action.id, content: 'Note\nevidence: 1' }));
    const after = must(await ws.gateStatus(action.id));
    expect(after.blockers).toEqual([]);
    expect(after.approvedBy).toEqual([]);
    expect(after.staleBy.sort()).toEqual(['alice', 'bob']);
  });

  test('GATE-25: without an expectedContent function nothing changes', async () => {
    const ws = await Workspace.open({ config: testConfig, storage: new MemoryStorageAdapter() });
    const action = must(
      await ws.proposeAction(aliceAgent, { actionType: 'publish', content: 'x' })
    );
    expect(must(await ws.gateStatus(action.id)).blockers).toEqual([]);
  });
});
