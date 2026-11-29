// AUTH-06 to AUTH-08: local mode hands the UI one human token and never ships tokens in the bundle.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fc from 'fast-check';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import * as http from './http';
import { testConfig } from './test-support';
import { MemoryStorageAdapter } from './storage/memory';

let dir: string;
let running: http.RunningServer;
let tokens: Map<string, string>;
const base = (): string => `http://127.0.0.1:${running.port}`;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'cb-session-'));
  const tokensFile = join(dir, '.local', 'tokens.json');
  const opts = {
    config: testConfig,
    storage: new MemoryStorageAdapter(),
    tokensFile,
    port: 0,
    localSession: { allow: ['alice'] },
  };
  running = await http.startLocalServer(opts);
  const file = JSON.parse(await readFile(tokensFile, 'utf8')) as {
    tokens: Array<{ id: string; token: string }>;
  };
  tokens = new Map(file.tokens.map((t) => [t.id, t.token]));
});
afterAll(async () => {
  await running.close();
  await rm(dir, { recursive: true, force: true });
});

const exchange = async (
  as: unknown,
  headers: Record<string, string> = {}
): Promise<{ status: number; json: Record<string, unknown>; text: string }> => {
  const res = await fetch(`${base()}/auth/session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ as }),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // not json
  }
  return { status: res.status, json, text };
};

describe('AUTH-06, AUTH-07: session exchange', () => {
  test('AUTH-06: session exchange returns only the allowed person token', async () => {
    const r = await exchange('alice');
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ personId: 'alice', token: tokens.get('alice') });
    for (const [id, t] of tokens) if (id !== 'alice') expect(r.text).not.toContain(t);
    const denied = await exchange('bob');
    expect(denied.status).toBe(400);
    expect(denied.json.ruleId).toBe('AUTH-06');
    expect(denied.text).not.toContain(tokens.get('bob') as string);
    expect((await exchange('alice-agent')).json.ruleId).toBe('AUTH-06');
    expect((await exchange(42)).json.ruleId).toBe('AUTH-06');
  });

  test('AUTH-07: session exchange refuses a non-loopback socket address', async () => {
    expect(http.isLoopbackAddress('127.0.0.1')).toBe(true);
    expect(http.isLoopbackAddress('::ffff:127.0.0.1')).toBe(true);
    for (const a of ['192.168.1.5', '10.0.0.2', '::ffff:10.0.0.2', '', undefined]) {
      expect(http.isLoopbackAddress(a), String(a)).toBe(false);
    }
    const foreign = await exchange('alice', { origin: 'http://evil.example' });
    expect(foreign.status).toBe(400);
    expect(foreign.json.ruleId).toBe('AUTH-07');
    expect((await exchange('alice', { origin: base() })).status).toBe(200);
  });
});

describe('PROP-AUTH-07: session exchange', () => {
  test('PROP-AUTH-07: for any person id and origin the exchange returns exactly the allowed person token from loopback and an error otherwise', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(
          fc.constantFrom('alice', 'bob', 'alice-agent', 'bob-agent', ''),
          fc.string({ maxLength: 8 })
        ),
        fc.constantFrom(undefined, base(), 'http://localhost:5173', 'http://evil.example', 'null'),
        async (as, origin) => {
          const r = await exchange(as, origin === undefined ? {} : { origin });
          const loopbackOrigin =
            origin === undefined || (!origin.includes('evil') && origin !== 'null');
          if (as === 'alice' && loopbackOrigin) {
            return r.status === 200 && r.json.token === tokens.get('alice');
          }
          const leaked = [...tokens.values()].some((t) => r.text.includes(t));
          return r.status === 400 && !leaked;
        }
      ),
      { numRuns: 30 }
    );
  });
});

describe('AUTH-08: local scripts keep tokens out of the UI bundle', () => {
  test.each(['duo-relay', 'group-gate', 'skeleton/app-template'])(
    'AUTH-08: %s scripts/local.mjs does not set VITE_CROSSBONES_TOKENS',
    (app) => {
      const script = readFileSync(
        new URL(`../../../${app}/scripts/local.mjs`, import.meta.url),
        'utf8'
      );
      expect(script).not.toContain('VITE_CROSSBONES_TOKENS');
      expect(script).not.toMatch(/readFileSync\([^)]*tokens/);
      const main = readFileSync(new URL(`../../../${app}/src/main.tsx`, import.meta.url), 'utf8');
      expect(main).not.toContain('VITE_CROSSBONES_TOKENS');
    }
  );
});
