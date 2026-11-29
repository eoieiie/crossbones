// The real-agent loop: link an action to the right handoff, see its receipt, finish "Done".
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { sha256Hasher } from './hasher';
import { MemoryStorageAdapter } from './storage/memory';
import { api, startFixture, testConfig, type Fixture } from './test-support';
import { Workspace, type Identity } from './workspace';

const alice: Identity = { id: 'alice', type: 'human', principalId: 'alice' };
const bob: Identity = { id: 'bob', type: 'human', principalId: 'bob' };
const bobAgent: Identity = { id: 'bob-agent', type: 'agent', principalId: 'bob' };
const aliceAgent: Identity = { id: 'alice-agent', type: 'agent', principalId: 'alice' };

function must<T>(
  r: { ok: true; value: T } | { ok: false; error: { ruleId: string; message: string } }
): T {
  if (!r.ok) throw new Error(`${r.error.ruleId}: ${r.error.message}`);
  return r.value;
}

async function open(): Promise<Workspace> {
  return Workspace.open({ config: testConfig, storage: new MemoryStorageAdapter() });
}

/** Alice sends a handoff; bob's agent reads and accepts it. */
async function accepted(ws: Workspace, body: string, summary = 'Task'): Promise<string> {
  const h = must(await ws.sendHandoff(alice, { to: 'bob', summary, body }));
  must(await ws.readHandoff(bobAgent, h.id, 1));
  must(await ws.acceptHandoff(bobAgent, h.id, sha256Hasher.fingerprint(body)));
  return h.id;
}

describe('POLICY-10, POLICY-11: propose_action finds the handoff', () => {
  test('POLICY-10: without handoffId, the one Accepted handoff of the agent is linked', async () => {
    const ws = await open();
    const id = await accepted(ws, 'Please mail it');
    const a = must(
      await ws.proposeAction(bobAgent, { actionType: 'request_review', content: 'Mail it' })
    );
    expect(a.handoffId).toBe(id);
    expect(a.requesterId).toBe('alice');
    expect(a.ownerId).toBe('bob');
  });

  test('POLICY-10: a handoff that is New, Declined or sent by the agent is not a candidate', async () => {
    const ws = await open();
    must(await ws.sendHandoff(alice, { to: 'bob', summary: 'New one', body: 'Still new' }));
    must(await ws.sendHandoff(bob, { to: 'alice', summary: 'Mine', body: 'From bob' }));
    const a = must(
      await ws.proposeAction(bobAgent, { actionType: 'request_review', content: 'Mail it' })
    );
    expect(a.handoffId).toBeUndefined();
    expect(a.requesterId).toBe('bob');
  });

  test('POLICY-11: with several Accepted handoffs the proposal is refused and lists them', async () => {
    const ws = await open();
    const first = await accepted(ws, 'First job', 'First');
    const second = await accepted(ws, 'Second job', 'Second');
    const r = await ws.proposeAction(bobAgent, { actionType: 'request_review', content: 'Mail' });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.ruleId).toBe('POLICY-11');
    const text = `${r.error.message} ${r.error.hint ?? ''}`;
    expect(text).toContain(first);
    expect(text).toContain(second);
    expect(text).toContain('handoff_id');
    expect((await ws.listActions()).ok && must(await ws.listActions()).length).toBe(0);
    const ok = await ws.proposeAction(bobAgent, {
      actionType: 'request_review',
      content: 'Mail',
      handoffId: second,
    });
    expect(ok.ok).toBe(true);
  });

  test('POLICY-10: an explicit handoffId still wins over the single Accepted handoff', async () => {
    const ws = await open();
    await accepted(ws, 'Only accepted job');
    const own = must(await ws.sendHandoff(bob, { to: 'alice', summary: 'Mine', body: 'From bob' }));
    const a = must(
      await ws.proposeAction(bobAgent, {
        actionType: 'request_review',
        content: 'Mail',
        handoffId: own.id,
      })
    );
    expect(a.handoffId).toBe(own.id);
    expect(a.requesterId).toBe('bob');
  });

  test('POLICY-10: a human proposing without handoffId is not linked', async () => {
    const ws = await open();
    await accepted(ws, 'Only accepted job');
    const a = must(
      await ws.proposeAction(bob, { actionType: 'request_review', content: 'Mail it' })
    );
    expect(a.handoffId).toBeUndefined();
  });
});

describe('HAND-13: Done waits for a linked action to run', () => {
  test('HAND-13: pending and approved linked actions refuse Done; the receipt then completes it', async () => {
    const ws = await open();
    const id = await accepted(ws, 'Please mail it');
    const a = must(
      await ws.proposeAction(bobAgent, { actionType: 'request_review', content: 'Mail it' })
    );
    const pending = await ws.completeHandoff(bobAgent, id, [
      { type: 'link', url: 'https://example.com/draft' },
    ]);
    expect(pending.ok).toBe(false);
    if (!pending.ok) {
      expect(pending.error.ruleId).toBe('HAND-13');
      expect(pending.error.message).toContain(a.id);
    }
    must(await ws.approve(alice, { subjectId: a.id, subjectHash: a.contentHash }));
    const approved = await ws.completeHandoff(bobAgent, id, [
      { type: 'link', url: 'https://example.com/draft' },
    ]);
    expect(approved.ok).toBe(false);
    if (!approved.ok) expect(approved.error.ruleId).toBe('HAND-13');
    const ran = must(await ws.executeAction(alice, a.id));
    const done = await ws.completeHandoff(bobAgent, id, [
      { type: 'connector_receipt', receiptId: ran.evidence.receiptId },
    ]);
    expect(done.ok).toBe(true);
  });

  test('HAND-13: a rejected linked action does not hold the handoff back', async () => {
    const ws = await open();
    const id = await accepted(ws, 'Please mail it');
    const a = must(
      await ws.proposeAction(bobAgent, { actionType: 'request_review', content: 'Mail it' })
    );
    must(await ws.reject(alice, { subjectId: a.id }));
    const done = await ws.completeHandoff(bobAgent, id, [
      { type: 'link', url: 'https://example.com/why' },
    ]);
    expect(done.ok).toBe(true);
  });

  test('HAND-13: refused completion records nothing on the ledger', async () => {
    const ws = await open();
    const id = await accepted(ws, 'Please mail it');
    must(await ws.proposeAction(bobAgent, { actionType: 'request_review', content: 'Mail it' }));
    const before = (await ws.events()).length;
    await ws.completeHandoff(bobAgent, id, [{ type: 'link', url: 'https://example.com/x' }]);
    expect((await ws.events()).length).toBe(before);
  });
});

describe('EVID-12: evidence status view', () => {
  test('EVID-12: stored evidence of a link keeps its fields; marking is derived, not stored', async () => {
    const ws = await open();
    const id = await accepted(ws, 'Please do it');
    must(await ws.addEvidence(bobAgent, id, { type: 'link', url: 'https://example.com/a' }));
    const snap = must(await ws.snapshot()) as {
      handoffs: Array<{ evidence: Array<Record<string, unknown>> }>;
    };
    expect(Object.keys(snap.handoffs[0]?.evidence[0] ?? {}).sort()).toEqual([
      'timestamp',
      'type',
      'url',
    ]);
  });
});

describe('MCP-13, MCP-14: an agent finishes "Done with the receipt" over MCP', () => {
  let f: Fixture;
  let client: Client;
  beforeAll(async () => {
    f = await startFixture();
    client = new Client({ name: 'test', version: '0.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${f.base}/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${f.token('bob-agent')}` } },
      })
    );
  });
  afterAll(async () => {
    await client.close().catch(() => undefined);
    await f.close();
  });

  async function call(
    name: string,
    args: Record<string, unknown> = {}
  ): Promise<{ isError: boolean; text: string }> {
    const r = (await client.callTool({ name, arguments: args })) as {
      isError?: boolean;
      content: Array<{ text: string }>;
    };
    return { isError: r.isError === true, text: r.content.map((c) => c.text).join('\n') };
  }

  test('MCP-13: status of a handoff lists each linked action with id, status and, once run, receipt id', async () => {
    const sent = await api(f, 'alice', 'POST', '/api/handoffs', {
      to: 'bob',
      summary: 'Mail job',
      body: 'Please mail it',
    });
    const id = sent.json.id as string;
    const read = await call('read_handoff', { handoff_id: id });
    const fp = /Fingerprint: ([0-9a-f]{8})$/.exec(read.text)?.[1];
    expect((await call('accept_handoff', { handoff_id: id, fingerprint: fp })).isError).toBe(false);

    const proposed = await call('propose_action', {
      action_type: 'request_review',
      content: 'Mail to the vendor',
    });
    expect(proposed.isError).toBe(false);
    const action = JSON.parse(proposed.text) as { id: string; contentHash: string };

    const before = JSON.parse((await call('status', { id })).text) as {
      actions: Array<{ id: string; status: string; receiptId?: string }>;
    };
    expect(before.actions).toHaveLength(1);
    expect(before.actions[0]).toMatchObject({ id: action.id, status: 'pending' });
    expect(before.actions[0]?.receiptId).toBeUndefined();

    // MCP-14: Done is refused while the action has not run.
    const early = await call('complete_handoff', {
      handoff_id: id,
      evidence: [{ type: 'link', url: 'https://example.com/draft' }],
    });
    expect(early.isError).toBe(true);
    expect(early.text.startsWith('HAND-13:')).toBe(true);

    await api(f, 'alice', 'POST', '/api/approvals', {
      subjectId: action.id,
      subjectHash: action.contentHash,
    });
    const run = await api(f, 'alice', 'POST', `/api/actions/${action.id}/execute`);
    expect(run.status).toBe(200);

    const after = JSON.parse((await call('status', { id })).text) as {
      actions: Array<{ id: string; status: string; receiptId?: string }>;
    };
    expect(after.actions[0]?.status).toBe('executed');
    const receiptId = after.actions[0]?.receiptId;
    expect(typeof receiptId).toBe('string');

    // The overview and the action view carry the receipt too.
    const overview = JSON.parse((await call('status')).text) as {
      actions: Array<{ id: string; receiptId?: string }>;
    };
    expect(overview.actions.find((a) => a.id === action.id)?.receiptId).toBe(receiptId);
    const single = JSON.parse((await call('status', { id: action.id })).text) as {
      action: { receiptId?: string };
    };
    expect(single.action.receiptId).toBe(receiptId);

    // MCP-14: the receipt completes the handoff.
    const done = await call('complete_handoff', {
      handoff_id: id,
      evidence: [{ type: 'connector_receipt', receiptId }],
    });
    expect(done.isError).toBe(false);
    expect((JSON.parse(done.text) as { state: string }).state).toBe('Done');
  });

  test('MCP-14: complete_handoff is refused with HAND-13 until the linked action has run, then takes the receipt id from status', async () => {
    const sent = await api(f, 'alice', 'POST', '/api/handoffs', {
      to: 'bob',
      summary: 'Second mail job',
      body: 'Please mail the second one',
    });
    const id = sent.json.id as string;
    const read = await call('read_handoff', { handoff_id: id });
    const fp = /Fingerprint: ([0-9a-f]{8})$/.exec(read.text)?.[1];
    await call('accept_handoff', { handoff_id: id, fingerprint: fp });
    const action = JSON.parse(
      (await call('propose_action', { action_type: 'request_review', content: 'Mail two' })).text
    ) as { id: string; contentHash: string; handoffId: string };
    expect(action.handoffId).toBe(id);

    const early = await call('complete_handoff', { handoff_id: id });
    expect(early.isError).toBe(true);
    expect(early.text).toMatch(/^HAND-13: .*Fix: /);

    await api(f, 'alice', 'POST', '/api/approvals', {
      subjectId: action.id,
      subjectHash: action.contentHash,
    });
    await api(f, 'alice', 'POST', `/api/actions/${action.id}/execute`);
    const status = JSON.parse((await call('status', { id })).text) as {
      actions: Array<{ receiptId?: string }>;
    };
    const receiptId = status.actions[0]?.receiptId;
    expect(receiptId).toMatch(/^simulated-/);
    const done = await call('complete_handoff', {
      handoff_id: id,
      evidence: [{ type: 'connector_receipt', receiptId }],
    });
    expect(done.isError).toBe(false);
    expect((JSON.parse(done.text) as { state: string }).state).toBe('Done');
  });

  test('MCP-13: status of an unknown handoff is an error, not an empty action list', async () => {
    const r = await call('status', { id: 'no-such-id' });
    expect(r.isError).toBe(true);
  });

  test('MCP-13: the sending side sees the same linked actions for its own handoff', async () => {
    const ws = await open();
    const id = await accepted(ws, 'Please mail it');
    const a = must(
      await ws.proposeAction(bobAgent, { actionType: 'request_review', content: 'Mail it' })
    );
    const st = must(await ws.status(aliceAgent, id)) as { actions: Array<{ id: string }> };
    expect(st.actions.map((x) => x.id)).toEqual([a.id]);
  });
});

describe('POLICY-12: an action type in unlinkedActions is never auto-linked or refused', () => {
  test('POLICY-12: with several Accepted handoffs, a listed action type is recorded unlinked', async () => {
    const ws = await Workspace.open({
      config: { ...testConfig, unlinkedActions: ['publish'] },
      storage: new MemoryStorageAdapter(),
    });
    await accepted(ws, 'First job', 'First');
    await accepted(ws, 'Second job', 'Second');
    const a = must(await ws.proposeAction(bobAgent, { actionType: 'publish', content: 'Post' }));
    expect(a.handoffId).toBeUndefined();
    expect(a.requesterId).toBe('bob');
    const other = await ws.proposeAction(bobAgent, { actionType: 'request_review', content: 'x' });
    expect(other.ok).toBe(false);
    if (!other.ok) expect(other.error.ruleId).toBe('POLICY-11');
  });

  test('POLICY-12: a listed action type is not linked even when there is exactly one Accepted handoff', async () => {
    const ws = await Workspace.open({
      config: { ...testConfig, unlinkedActions: ['publish'] },
      storage: new MemoryStorageAdapter(),
    });
    await accepted(ws, 'Only job');
    const a = must(await ws.proposeAction(bobAgent, { actionType: 'publish', content: 'Post' }));
    expect(a.handoffId).toBeUndefined();
  });
});
