// Shared fixture for integration tests: a real server on a random free port, stopped by the caller.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_META_PHRASES, DEFAULT_PII_DETECTION, type AppConfig } from '@crossbones/core';
import { startLocalServer, type RunningServer } from './http';
import { MemoryStorageAdapter } from './storage/memory';

export const testConfig: AppConfig = {
  people: [
    { id: 'alice', name: 'Alice', role: 'founder', privateTopics: ['travel plans'] },
    { id: 'bob', name: 'Bob', role: 'founder', privateTopics: [] },
  ],
  actions: {
    send_email: { type: 'owner' },
    publish: { type: 'list', principals: ['alice', 'bob'] },
    request_review: { type: 'requester' },
  },
  metaLanguagePhrases: DEFAULT_META_PHRASES,
  piiDetection: DEFAULT_PII_DETECTION,
  contentSizeThreshold: 40,
};

export interface Fixture {
  port: number;
  base: string;
  tokensFile: string;
  storage: MemoryStorageAdapter;
  tokens: Map<string, string>;
  token(id: string): string;
  close(): Promise<void>;
}

export async function startFixture(): Promise<Fixture> {
  const dir = await mkdtemp(join(tmpdir(), 'cb-server-'));
  const tokensFile = join(dir, '.local', 'tokens.json');
  const storage = new MemoryStorageAdapter();
  const running: RunningServer = await startLocalServer({
    config: testConfig,
    storage,
    tokensFile,
    port: 0,
  });
  const file = JSON.parse(await readFile(tokensFile, 'utf8')) as {
    tokens: Array<{ id: string; token: string }>;
  };
  const tokens = new Map(file.tokens.map((t) => [t.id, t.token]));
  return {
    port: running.port,
    base: `http://127.0.0.1:${running.port}`,
    tokensFile,
    storage,
    tokens,
    token(id: string): string {
      const t = tokens.get(id);
      if (!t) throw new Error(`no token for ${id}`);
      return t;
    },
    async close(): Promise<void> {
      await running.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

export async function api(
  f: Fixture,
  tokenId: string | null,
  method: string,
  path: string,
  body?: unknown,
  rawToken?: string
): Promise<{ status: number; json: Record<string, unknown>; text: string }> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  const token = rawToken ?? (tokenId ? f.token(tokenId) : undefined);
  if (token) headers.authorization = `Bearer ${token}`;
  const init: { method: string; headers: Record<string, string>; body?: string } = {
    method,
    headers,
  };
  if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
  const res = await fetch(`${f.base}${path}`, init);
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // ndjson or plain text
  }
  return { status: res.status, json, text };
}
