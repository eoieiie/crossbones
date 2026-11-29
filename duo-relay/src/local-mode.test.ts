import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { validateConfig } from '@crossbones/core';
import { MCP_TOOL_NAMES, MemoryStorageAdapter, startLocalServer } from '@crossbones/adapters';

import defaultConfig from '../app.config';

const root = resolve(__dirname, '..', '..');

describe('DUO-26: local mode', () => {
  test('DUO-26: the local server binds 127.0.0.1, serves REST and MCP, and has no approve tool', async () => {
    // server-main loads app.config.ts and uses its default export, validated by the core parser.
    const loaded = validateConfig(defaultConfig);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const dir = await mkdtemp(join(tmpdir(), 'duo-local-'));
    const tokensFile = join(dir, '.local', 'tokens.json');
    const running = await startLocalServer({
      config: loaded.value,
      storage: new MemoryStorageAdapter(),
      tokensFile,
      port: 0,
    });
    try {
      const tokens = JSON.parse(await readFile(tokensFile, 'utf8')) as {
        tokens: Array<{ id: string; token: string }>;
      };
      expect(tokens.tokens.map((t) => t.id).sort()).toEqual([
        'jun',
        'jun-agent',
        'mina',
        'mina-agent',
      ]);
      const token = tokens.tokens.find((t) => t.id === 'mina')?.token ?? '';
      const api = await fetch(`http://127.0.0.1:${running.port}/api/state`, {
        headers: { authorization: `Bearer ${token}` },
      });
      expect(api.status).toBe(200);
      const mcp = await fetch(`http://127.0.0.1:${running.port}/mcp`, { method: 'POST' });
      expect(mcp.status).toBe(401);
      expect(MCP_TOOL_NAMES.some((n) => /approve/i.test(n))).toBe(false);
    } finally {
      await running.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('DUO-26: npm run local starts the server from this app on 127.0.0.1 only', () => {
    const pkg = JSON.parse(readFileSync(resolve(__dirname, '..', 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts.local).toBe('node scripts/local.mjs');
    const script = readFileSync(resolve(__dirname, '..', 'scripts', 'local.mjs'), 'utf8');
    expect(script).toContain("resolve('app.config.ts')");
    expect(script).not.toMatch(/0\.0\.0\.0/);
  });
});

describe('DUO-27: Kiro agents', () => {
  const file = (who: string): string =>
    readFileSync(join(root, '.kiro', 'agents', `crossbones-${who}-agent.md`), 'utf8');

  test.each([
    ['mina', 'jun'],
    ['jun', 'mina'],
  ])('DUO-27: the %s agent exists and names only its own person', (me, other) => {
    const text = file(me);
    expect(text).toContain(`name: crossbones-${me}-agent`);
    expect(text).toContain(`You are ${me[0]?.toUpperCase()}${me.slice(1)}'s AI.`);
    expect(text).toContain('Bearer ${CROSSBONES_AGENT_TOKEN}');
    expect(text).toContain('http://127.0.0.1:4317/mcp');
    expect(text).not.toContain(`${other}-agent token`);
    expect(text).toContain(`${me}-agent token`);
  });

  test('DUO-27: the agents are limited to the Crossbones server and ignore other MCP config', () => {
    for (const who of ['mina', 'jun']) {
      const text = file(who);
      expect(text).toContain('includeMcpJson: false');
      expect(text).toMatch(/tools:\n\s+- "@crossbones"/);
    }
  });
});
