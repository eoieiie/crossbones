import { describe, expect, test } from 'vitest';
import { testConfig } from './test-support';
import { MemoryStorageAdapter } from './storage/memory';
import { Workspace, type Identity } from './workspace';

const alice: Identity = { id: 'alice', type: 'human', principalId: 'alice' };
const aliceAgent: Identity = { id: 'alice-agent', type: 'agent', principalId: 'alice' };

async function open(): Promise<Workspace> {
  return Workspace.open({ config: testConfig, storage: new MemoryStorageAdapter() });
}

describe('APPR-08: reviseAction', () => {
  test('APPR-08: editing an action makes an earlier approval stale at the gate', async () => {
    const ws = await open();
    const proposed = await ws.proposeAction(aliceAgent, {
      actionType: 'send_email',
      content: 'v1',
    });
    if (!proposed.ok) throw new Error(proposed.error.message);
    const first = await ws.approve(alice, {
      subjectId: proposed.value.id,
      subjectHash: proposed.value.contentHash,
    });
    expect(first.ok).toBe(true);
    const revised = await ws.reviseAction(alice, { actionId: proposed.value.id, content: 'v2' });
    expect(revised.ok).toBe(true);
    const run = await ws.executeAction(alice, proposed.value.id);
    expect(run.ok).toBe(false);
    if (!run.ok) expect(run.error.ruleId).toBe('GATE-02');
  });

  test('APPR-04: agents cannot edit an action', async () => {
    const ws = await open();
    const proposed = await ws.proposeAction(aliceAgent, {
      actionType: 'send_email',
      content: 'v1',
    });
    if (!proposed.ok) throw new Error(proposed.error.message);
    const r = await ws.reviseAction(aliceAgent, { actionId: proposed.value.id, content: 'v2' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('APPR-04');
  });

  test('GATE-08: an executed action cannot be edited', async () => {
    const ws = await open();
    const proposed = await ws.proposeAction(aliceAgent, {
      actionType: 'send_email',
      content: 'v1',
    });
    if (!proposed.ok) throw new Error(proposed.error.message);
    await ws.approve(alice, {
      subjectId: proposed.value.id,
      subjectHash: proposed.value.contentHash,
    });
    const ran = await ws.executeAction(alice, proposed.value.id);
    expect(ran.ok).toBe(true);
    const r = await ws.reviseAction(alice, { actionId: proposed.value.id, content: 'v2' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('GATE-08');
  });
});
