// Tests that name criteria which earlier suites covered only in comments: CONFIG-08, MCP-11, PRIV-09.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { loadConfigFile } from './config-file';
import { MemoryStorageAdapter } from './storage/memory';
import { startFixture, testConfig } from './test-support';
import { Workspace, type Identity } from './workspace';

describe('CONFIG-08: file loading of app.config', () => {
  test('CONFIG-08: loads .json and .mjs config files and validates them', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cb-config-'));
    try {
      await writeFile(join(dir, 'app.config.json'), JSON.stringify(testConfig));
      const json = await loadConfigFile(join(dir, 'app.config.json'));
      expect(json.ok).toBe(true);
      if (json.ok) expect(json.value.people.map((p) => p.id)).toEqual(['alice', 'bob']);

      await writeFile(
        join(dir, 'app.config.mjs'),
        `export default ${JSON.stringify(testConfig)};\n`
      );
      const mjs = await loadConfigFile(join(dir, 'app.config.mjs'));
      expect(mjs.ok).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('CONFIG-08: a missing file and an invalid config return a CONFIG error', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cb-config-'));
    try {
      const missing = await loadConfigFile(join(dir, 'nope.json'));
      expect(missing.ok).toBe(false);
      if (!missing.ok) expect(missing.error.ruleId).toBe('CONFIG-06');
      await writeFile(join(dir, 'bad.json'), JSON.stringify({ people: [] }));
      const bad = await loadConfigFile(join(dir, 'bad.json'));
      expect(bad.ok).toBe(false);
      if (!bad.ok) expect(bad.error.ruleId).toMatch(/^CONFIG-/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('MCP-11: agents authenticate with per-agent tokens', () => {
  test('MCP-11: each agent token opens a session as that agent only', async () => {
    const f = await startFixture();
    const clients: Client[] = [];
    try {
      expect(f.token('alice-agent')).not.toBe(f.token('bob-agent'));
      const connect = async (token: string): Promise<Client> => {
        const c = new Client({ name: 't', version: '0' });
        await c.connect(
          new StreamableHTTPClientTransport(new URL(`${f.base}/mcp`), {
            requestInit: { headers: { Authorization: `Bearer ${token}` } },
          })
        );
        clients.push(c);
        return c;
      };
      const aliceAgent = await connect(f.token('alice-agent'));
      const bobAgent = await connect(f.token('bob-agent'));
      const sent = (await aliceAgent.callTool({
        name: 'send_handoff',
        arguments: { to: 'bob', summary: 'Hi', body: 'For bob' },
      })) as { content: Array<{ text: string }> };
      const id = (JSON.parse(sent.content[0]?.text ?? '{}') as { id: string }).id;
      const inbox = (await bobAgent.callTool({ name: 'inbox', arguments: {} })) as {
        content: Array<{ text: string }>;
      };
      expect(inbox.content[0]?.text).toContain(id);
      const own = (await aliceAgent.callTool({ name: 'inbox', arguments: {} })) as {
        content: Array<{ text: string }>;
      };
      expect(own.content[0]?.text).not.toContain(id);
      await expect(connect('wrong-token')).rejects.toThrow();
    } finally {
      await Promise.all(clients.map((c) => c.close().catch(() => undefined)));
      await f.close();
    }
  });
});

describe('PRIV-09: private topics come from the principal configuration', () => {
  test('PRIV-09: the topics listed for a person in the config block that person content', async () => {
    const ws = await Workspace.open({ config: testConfig, storage: new MemoryStorageAdapter() });
    const aliceAgent: Identity = { id: 'alice-agent', type: 'agent', principalId: 'alice' };
    const bobAgent: Identity = { id: 'bob-agent', type: 'agent', principalId: 'bob' };
    const blocked = await ws.sendHandoff(aliceAgent, {
      to: 'bob',
      summary: 'Plan',
      body: 'Notes on my travel plans for June',
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error.ruleId).toBe('PRIV-11');
    const other = await ws.sendHandoff(bobAgent, {
      to: 'alice',
      summary: 'Plan',
      body: 'Notes on my travel plans for June',
    });
    expect(other.ok).toBe(true);
  });
});
