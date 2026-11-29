import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { sha256Hasher } from './hasher';
import { MCP_TOOL_NAMES } from './mcp';
import { api, startFixture, type Fixture } from './test-support';

let f: Fixture;
const clients: Client[] = [];

beforeAll(async () => {
  f = await startFixture();
});
afterAll(async () => {
  await Promise.all(clients.map((c) => c.close().catch(() => undefined)));
  await f.close();
});

async function connect(token: string): Promise<Client> {
  const client = new Client({ name: 'test', version: '0.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(`${f.base}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);
  clients.push(client);
  return client;
}

interface ToolOut {
  isError: boolean;
  text: string;
}

async function call(c: Client, name: string, args: Record<string, unknown> = {}): Promise<ToolOut> {
  const r = (await c.callTool({ name, arguments: args })) as {
    isError?: boolean;
    content: Array<{ type: string; text: string }>;
  };
  return { isError: r.isError === true, text: r.content.map((x) => x.text).join('\n') };
}

const parse = (o: ToolOut): Record<string, unknown> =>
  JSON.parse(o.text) as Record<string, unknown>;

async function sendBody(alice: Client, body: string, summary = 'Task'): Promise<string> {
  const out = await call(alice, 'send_handoff', { to: 'bob', summary, body });
  expect(out.isError).toBe(false);
  return parse(out).id as string;
}

async function readAll(c: Client, id: string): Promise<string[]> {
  const first = await call(c, 'read_handoff', { handoff_id: id });
  const total = Number(/Part 1 of (\d+)/.exec(first.text)?.[1]);
  const parts = [first.text];
  for (let n = 2; n <= total; n++)
    parts.push((await call(c, 'read_handoff', { handoff_id: id, part: n })).text);
  return parts;
}

const fingerprintOf = (last: string): string =>
  /\nFingerprint: ([0-9a-f]{8})$/.exec(last)?.[1] ?? '';

describe('MCP server', () => {
  test('AUTH-01: MCP requires bearer token', async () => {
    const client = new Client({ name: 'x', version: '0' });
    await expect(
      client.connect(new StreamableHTTPClientTransport(new URL(`${f.base}/mcp`)))
    ).rejects.toThrow();
    const raw = await fetch(`${f.base}/mcp`, {
      method: 'POST',
      body: '{}',
      headers: { 'content-type': 'application/json' },
    });
    expect(raw.status).toBe(401);
  });

  test('AUTH-03: invalid token rejected', async () => {
    await expect(connect('not-a-token')).rejects.toThrow();
    // A human token is not an agent token.
    await expect(connect(f.token('alice'))).rejects.toThrow();
  });

  test('AUTH-02: tokens map to agent identities', async () => {
    const aliceAgent = await connect(f.token('alice-agent'));
    const bobAgent = await connect(f.token('bob-agent'));
    const id = await sendBody(aliceAgent, 'For bob only');
    const bobInbox = JSON.parse((await call(bobAgent, 'inbox')).text) as Array<
      Record<string, unknown>
    >;
    const aliceInbox = JSON.parse((await call(aliceAgent, 'inbox')).text) as Array<
      Record<string, unknown>
    >;
    expect(bobInbox.map((h) => h.id)).toContain(id);
    expect(aliceInbox.map((h) => h.id)).not.toContain(id);
    expect(bobInbox[0]).not.toHaveProperty('body');
    expect(bobInbox[0]).not.toHaveProperty('fingerprint');
  });

  test('AUTH-04: valid token sets context', async () => {
    const bobAgent = await connect(f.token('bob-agent'));
    const out = await call(bobAgent, 'send_handoff', {
      to: 'alice',
      summary: 's',
      body: 'From bob',
    });
    expect(parse(out).fromPrincipal).toBe('bob');
    // Sending to yourself is rejected, so the principal came from the token.
    const self = await call(bobAgent, 'send_handoff', { to: 'bob', summary: 's', body: 'x' });
    expect(self.isError).toBe(true);
    expect(self.text.startsWith('HAND-01')).toBe(true);
  });

  test('MCP-12: agents cannot approve (exactly nine tools, none for approve, override or rules)', async () => {
    const agent = await connect(f.token('alice-agent'));
    const names = (await agent.listTools()).tools.map((t) => t.name).sort();
    expect(names).toEqual([...MCP_TOOL_NAMES].sort());
    expect(names).toHaveLength(9);
    for (const n of ['approve', 'override', 'add_rule', 'execute_action', 'undo']) {
      const out = await call(agent, n, {}).catch((e: unknown) => ({
        isError: true,
        text: String(e),
      }));
      expect(out.isError).toBe(true);
    }
  });

  test('MCP-01: inbox returns handoffs', async () => {
    const alice = await connect(f.token('alice-agent'));
    const bob = await connect(f.token('bob-agent'));
    const id = await sendBody(alice, 'Inbox item', 'Inbox summary');
    const rows = JSON.parse((await call(bob, 'inbox')).text) as Array<Record<string, unknown>>;
    const row = rows.find((r) => r.id === id);
    expect(row).toMatchObject({ summary: 'Inbox summary', state: 'New', fromPrincipal: 'alice' });
  });

  test('MCP-02: read_handoff returns full content', async () => {
    const alice = await connect(f.token('alice-agent'));
    const bob = await connect(f.token('bob-agent'));
    const id = await sendBody(alice, 'Short body');
    const out = await call(bob, 'read_handoff', { handoff_id: id });
    expect(out.isError).toBe(false);
    expect(out.text).toContain('Short body');
    expect(out.text).toMatch(/Part 1 of 1/);
    expect(out.text.endsWith(`\nFingerprint: ${sha256Hasher.fingerprint('Short body')}`)).toBe(
      true
    );
    expect(out.text.indexOf('Fingerprint:')).toBeGreaterThan(out.text.indexOf('Short body'));
    const bad = await call(bob, 'read_handoff', { handoff_id: 'nope' });
    expect(bad.isError).toBe(true);
    // The sender's agent can read too; a stranger has no access to unknown ids.
    expect((await call(alice, 'read_handoff', { handoff_id: id })).isError).toBe(false);
  });

  test('MCP-03: send_handoff creates handoff', async () => {
    const alice = await connect(f.token('alice-agent'));
    const out = await call(alice, 'send_handoff', { to: 'bob', summary: 'Sum', body: 'Body text' });
    expect(parse(out)).toMatchObject({ state: 'New', summary: 'Sum', toPrincipal: 'bob' });
    const unknown = await call(alice, 'send_handoff', { to: 'carol', summary: 'x', body: 'y' });
    expect(unknown.isError).toBe(true);
    expect(unknown.text.startsWith('HAND-01')).toBe(true);
  });

  test('MCP-04: accept_handoff requires fingerprint', async () => {
    const alice = await connect(f.token('alice-agent'));
    const bob = await connect(f.token('bob-agent'));
    const id = await sendBody(alice, 'Accept me');
    const unread = await call(bob, 'accept_handoff', { handoff_id: id });
    expect(unread.isError).toBe(true);
    expect(unread.text.startsWith('TEXT-15')).toBe(true);
    const read = await call(bob, 'read_handoff', { handoff_id: id });
    const missing = await call(bob, 'accept_handoff', { handoff_id: id });
    expect(missing.isError).toBe(true);
    expect(missing.text.startsWith('TEXT-08')).toBe(true);
    expect(missing.text).toMatch(/read all parts/i);
    const ok = await call(bob, 'accept_handoff', {
      handoff_id: id,
      fingerprint: fingerprintOf(read.text),
    });
    expect(parse(ok).state).toBe('Accepted');
    // The sender cannot accept.
    const id2 = await sendBody(alice, 'Not yours');
    const wrongSide = await call(alice, 'accept_handoff', { handoff_id: id2, fingerprint: 'x' });
    expect(wrongSide.isError).toBe(true);
    expect(wrongSide.text.startsWith('HAND-06')).toBe(true);
  });

  test('MCP-05: decline_handoff rejects', async () => {
    const alice = await connect(f.token('alice-agent'));
    const bob = await connect(f.token('bob-agent'));
    const id = await sendBody(alice, 'Decline me');
    expect(parse(await call(bob, 'decline_handoff', { handoff_id: id })).state).toBe('Declined');
    const again = await call(bob, 'decline_handoff', { handoff_id: id });
    expect(again.isError).toBe(true);
    expect(again.text.startsWith('HAND-06')).toBe(true);
  });

  async function accepted(alice: Client, bob: Client, body: string): Promise<string> {
    const id = await sendBody(alice, body);
    const parts = await readAll(bob, id);
    const r = await call(bob, 'accept_handoff', {
      handoff_id: id,
      fingerprint: fingerprintOf(parts[parts.length - 1] as string),
    });
    expect(r.isError).toBe(false);
    return id;
  }

  test('MCP-06: add_evidence attaches', async () => {
    const alice = await connect(f.token('alice-agent'));
    const bob = await connect(f.token('bob-agent'));
    const id = await accepted(alice, bob, 'Needs evidence');
    const out = await call(bob, 'add_evidence', {
      handoff_id: id,
      type: 'test_result',
      command: 'npm test',
      exitCode: 0,
    });
    expect(out.isError).toBe(false);
    const status = parse(await call(bob, 'status', { id }));
    expect(status.evidenceCount).toBe(1);
    const bad = await call(bob, 'add_evidence', { handoff_id: id, type: 'link', url: 'ftp://x' });
    expect(bad.isError).toBe(true);
    expect(bad.text.startsWith('EVID-02')).toBe(true);
    const notAccepted = await sendBody(alice, 'Still new');
    expect(
      (
        await call(bob, 'add_evidence', {
          handoff_id: notAccepted,
          type: 'link',
          url: 'https://x.io',
        })
      ).text.startsWith('HAND-06')
    ).toBe(true);
  });

  test('MCP-07: complete_handoff marks Done', async () => {
    const alice = await connect(f.token('alice-agent'));
    const bob = await connect(f.token('bob-agent'));
    const id = await accepted(alice, bob, 'Finish me');
    const none = await call(bob, 'complete_handoff', { handoff_id: id });
    expect(none.isError).toBe(true);
    expect(none.text.startsWith('EVID-01')).toBe(true);
    const done = await call(bob, 'complete_handoff', {
      handoff_id: id,
      evidence: [{ type: 'link', url: 'https://example.com/result' }],
    });
    expect(parse(done).state).toBe('Done');
  });

  test('MCP-08: propose_action creates intent', async () => {
    const alice = await connect(f.token('alice-agent'));
    const out = await call(alice, 'propose_action', {
      action_type: 'send_email',
      content: 'Please review',
    });
    expect(parse(out)).toMatchObject({
      actionType: 'send_email',
      status: 'pending',
      requesterId: 'alice',
    });
    const bad = await call(alice, 'propose_action', { action_type: 'wire_money', content: 'x' });
    expect(bad.isError).toBe(true);
    expect(bad.text.startsWith('POLICY-07')).toBe(true);
    // The intent is not executed: a human token is required and no approval exists.
    const run = await api(f, 'alice', 'POST', `/api/actions/${parse(out).id}/execute`);
    expect(run.json.ruleId).toBe('GATE-01');
    const claim = await call(alice, 'propose_action', {
      action_type: 'send_email',
      content: 'The email was sent and delivered.',
    });
    expect(claim.isError).toBe(true);
    expect(claim.text).toMatch(/^CLAIM-/);
  });

  test('MCP-09: status returns state', async () => {
    const alice = await connect(f.token('alice-agent'));
    const bob = await connect(f.token('bob-agent'));
    const id = await accepted(alice, bob, 'Status please');
    const s = parse(await call(alice, 'status', { id })) as {
      handoff: { state: string };
      history: Array<Record<string, unknown>>;
    };
    expect(s.handoff.state).toBe('Accepted');
    expect(s.history.map((h) => h.type)).toEqual([
      'HandoffCreated',
      'BodyPartServed',
      'FingerprintVerified',
      'HandoffAccepted',
    ]);
    expect(s.history[2]).toMatchObject({ matched: true });
    const overview = parse(await call(alice, 'status')) as {
      handoffs: unknown[];
      actions: unknown[];
    };
    expect(overview.handoffs.length).toBeGreaterThan(0);
    expect((await call(alice, 'status', { id: 'nope' })).isError).toBe(true);
  });

  test('MCP-10: violations return rule ID', async () => {
    const alice = await connect(f.token('alice-agent'));
    const cases: Array<[Record<string, unknown>, RegExp]> = [
      [{ to: 'bob', summary: 's', body: 'As an AI, here is the text.' }, /^META-\d+: .*Fix: /],
      [{ to: 'bob', summary: 's', body: 'Call me on jane@example.com' }, /^PRIV-\d+: /],
      [{ to: 'bob', summary: 's', body: 'it is about travel plans' }, /^PRIV-11: .*Fix: /],
      [{ to: 'bob', summary: 's', body: 'This is done and finished.' }, /^CLAIM-\d+: /],
    ];
    for (const [args, re] of cases) {
      const out = await call(alice, 'send_handoff', args);
      expect(out.isError).toBe(true);
      expect(out.text).toMatch(re);
    }
  });

  test('TEXT-05: an MCP read of a 3-part handoff has the trailer only in part 3', async () => {
    const alice = await connect(f.token('alice-agent'));
    const bob = await connect(f.token('bob-agent'));
    const body = 'klmnopqrst'.repeat(10);
    const id = await sendBody(alice, body);
    const fp = sha256Hasher.fingerprint(body);
    const parts = await readAll(bob, id);
    expect(parts).toHaveLength(3);
    expect(parts[0]).toMatch(/Part 1 of 3/);
    expect(parts[1]).toMatch(/Part 2 of 3/);
    expect(parts[0]).not.toContain(fp);
    expect(parts[1]).not.toContain(fp);
    expect(parts[2]?.endsWith(`\nFingerprint: ${fp}`)).toBe(true);
    const raw = (await bob.callTool({
      name: 'read_handoff',
      arguments: { handoff_id: id, part: 1 },
    })) as Record<string, unknown>;
    expect(JSON.stringify(raw)).not.toContain(fp);
    expect(JSON.stringify(raw)).not.toContain('"fingerprint"');
    const badPart = await call(bob, 'read_handoff', { handoff_id: id, part: 9 });
    expect(badPart.text.startsWith('TEXT-05')).toBe(true);
  });

  test('TEXT-10: a wrong fingerprint after reading every part is logged without the fingerprint', async () => {
    const alice = await connect(f.token('alice-agent'));
    const bob = await connect(f.token('bob-agent'));
    const body = 'uvwxyzabcd'.repeat(10);
    const id = await sendBody(alice, body);
    const fp = sha256Hasher.fingerprint(body);
    for (const part of [1, 2, 3]) await call(bob, 'read_handoff', { handoff_id: id, part });
    const wrong = await call(bob, 'accept_handoff', { handoff_id: id, fingerprint: 'abcdef12' });
    expect(wrong.isError).toBe(true);
    expect(wrong.text.startsWith('TEXT-08')).toBe(true);
    expect(wrong.text).not.toContain(fp);
    const status = await call(bob, 'status', { id });
    expect(status.text).not.toContain(fp);
    expect(status.text).not.toContain(sha256Hasher.hash(body));
    const history = (parse(status) as { history: Array<Record<string, unknown>> }).history;
    expect(history.filter((h) => h.type === 'FingerprintVerified')).toEqual([
      expect.objectContaining({ matched: false }),
    ]);
    const parts = await readAll(bob, id);
    const ok = await call(bob, 'accept_handoff', {
      handoff_id: id,
      fingerprint: fingerprintOf(parts[2] as string),
    });
    expect(ok.isError).toBe(false);
    const after = (
      parse(await call(bob, 'status', { id })) as { history: Array<Record<string, unknown>> }
    ).history;
    expect(after.filter((h) => h.type === 'FingerprintVerified').map((h) => h.matched)).toEqual([
      false,
      true,
    ]);
  }, 20_000);
});
