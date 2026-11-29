// POLICY-09: the requester of an action linked to a handoff is the human who sent the handoff.
import { describe, expect, test } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { MemoryStorageAdapter } from './storage/memory';
import { api, startFixture, testConfig } from './test-support';
import { Workspace, type Identity } from './workspace';

const alice: Identity = { id: 'alice', type: 'human', principalId: 'alice' };
const bob: Identity = { id: 'bob', type: 'human', principalId: 'bob' };
const bobAgent: Identity = { id: 'bob-agent', type: 'agent', principalId: 'bob' };

function must<T>(
  r: { ok: true; value: T } | { ok: false; error: { ruleId: string; message: string } }
): T {
  if (!r.ok) throw new Error(`${r.error.ruleId}: ${r.error.message}`);
  return r.value;
}

describe('POLICY-09: requester of a handoff-linked action', () => {
  test('POLICY-09: workspace sets requester to the handoff sender, owner stays the proposing agent human', async () => {
    const ws = await Workspace.open({ config: testConfig, storage: new MemoryStorageAdapter() });
    const h = must(
      await ws.sendHandoff(alice, { to: 'bob', summary: 'Task', body: 'Please mail it' })
    );
    const linked = must(
      await ws.proposeAction(bobAgent, {
        actionType: 'request_review',
        content: 'Mail to the vendor',
        handoffId: h.id,
      })
    );
    expect(linked.requesterId).toBe('alice');
    expect(linked.ownerId).toBe('bob');
    expect(linked.proposedBy).toBe('bob-agent');

    must(await ws.approve(bob, { subjectId: linked.id, subjectHash: linked.contentHash }));
    expect(must(await ws.gateStatus(linked.id)).approvedBy).toEqual([]);
    must(await ws.approve(alice, { subjectId: linked.id, subjectHash: linked.contentHash }));
    expect(must(await ws.gateStatus(linked.id)).approvedBy).toEqual(['alice']);
  });

  test('POLICY-09: without a handoff the requester is the proposing agent human', async () => {
    const ws = await Workspace.open({ config: testConfig, storage: new MemoryStorageAdapter() });
    const a = must(
      await ws.proposeAction(bobAgent, { actionType: 'request_review', content: 'Mail it' })
    );
    expect(a.requesterId).toBe('bob');
    expect(a.ownerId).toBe('bob');
  });

  test('POLICY-09: MCP propose_action with handoff_id sets the handoff sender as requester', async () => {
    const f = await startFixture();
    const client = new Client({ name: 'test', version: '0.0.0' });
    try {
      await client.connect(
        new StreamableHTTPClientTransport(new URL(`${f.base}/mcp`), {
          requestInit: { headers: { Authorization: `Bearer ${f.token('bob-agent')}` } },
        })
      );
      const sent = await api(f, 'alice', 'POST', '/api/handoffs', {
        to: 'bob',
        summary: 'Task',
        body: 'Please mail it',
      });
      const out = (await client.callTool({
        name: 'propose_action',
        arguments: {
          action_type: 'request_review',
          content: 'Mail to the vendor',
          handoff_id: sent.json.id,
        },
      })) as { content: Array<{ text: string }> };
      const action = JSON.parse(out.content[0]?.text ?? '{}') as Record<string, unknown>;
      expect(action.requesterId).toBe('alice');
      expect(action.ownerId).toBe('bob');
    } finally {
      await client.close().catch(() => undefined);
      await f.close();
    }
  });

  test('POLICY-09: HTTP POST /api/actions with handoffId sets the handoff sender as requester', async () => {
    const f = await startFixture();
    try {
      const sent = await api(f, 'alice', 'POST', '/api/handoffs', {
        to: 'bob',
        summary: 'Task',
        body: 'Please mail it',
      });
      const linked = await api(f, 'bob-agent', 'POST', '/api/actions', {
        actionType: 'request_review',
        content: 'Mail to the vendor',
        handoffId: sent.json.id,
      });
      expect(linked.status).toBe(201);
      expect(linked.json.requesterId).toBe('alice');
      expect(linked.json.ownerId).toBe('bob');
      const plain = await api(f, 'bob-agent', 'POST', '/api/actions', {
        actionType: 'request_review',
        content: 'Mail it',
      });
      expect(plain.json.requesterId).toBe('bob');
    } finally {
      await f.close();
    }
  });
});
