// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { MemoryStorageAdapter } from '@crossbones/adapters/browser';
import {
  createApproval,
  DEFAULT_META_PHRASES,
  DEFAULT_PII_DETECTION,
  type AppConfig,
} from '@crossbones/core';
import { BrowserWorkspaceClient, HttpWorkspaceClient, startLocalSession } from './index';

const config: AppConfig = {
  people: [
    { id: 'alice', name: 'Alice', role: 'founder', privateTopics: [] },
    { id: 'bob', name: 'Bob', role: 'founder', privateTopics: [] },
  ],
  actions: { send_email: { type: 'owner' } },
  metaLanguagePhrases: DEFAULT_META_PHRASES,
  piiDetection: DEFAULT_PII_DETECTION,
  contentSizeThreshold: 4000,
};

describe('STOR-03: browser client', () => {
  it('STOR-03: a handoff sent by an agent persists and is visible after reopening', async () => {
    const storage = new MemoryStorageAdapter();
    const c1 = await BrowserWorkspaceClient.open({ config, humanId: 'bob', storage });
    const sent = await c1.agentSend('alice-agent', { to: 'bob', summary: 'Hi', body: 'Hello Bob' });
    expect(sent.ok).toBe(true);
    const c2 = await BrowserWorkspaceClient.open({ config, humanId: 'bob', storage });
    const snap = await c2.snapshot();
    expect(snap.ok && snap.value.handoffs.map((h) => h.summary)).toEqual(['Hi']);
  });

  it('TEXT-06: the human accepts with the fingerprint', async () => {
    const c = await BrowserWorkspaceClient.open({
      config,
      humanId: 'bob',
      storage: new MemoryStorageAdapter(),
    });
    await c.agentSend('alice-agent', { to: 'bob', summary: 'Hi', body: 'Hello Bob' });
    const snap = await c.snapshot();
    const h = snap.ok ? snap.value.handoffs[0] : undefined;
    const bad = await c.accept(h?.id ?? '', 'zzzzzzzz');
    expect(!bad.ok && bad.error.ruleId).toBe('TEXT-08');
    const good = await c.accept(h?.id ?? '', h?.fingerprint ?? '');
    expect(good.ok && good.value.state).toBe('Accepted');
  });

  it('LEDG-03: verify reports a valid chain', async () => {
    const c = await BrowserWorkspaceClient.open({
      config,
      humanId: 'alice',
      storage: new MemoryStorageAdapter(),
    });
    const v = await c.verify();
    expect(v.ok && v.value.valid).toBe(true);
  });

  it('APPR-04: core refuses agent approvals and the client has no agent approve method', async () => {
    const r = createApproval('x', 'alice-agent', 'agent', 's', 'h', 'h', 1);
    expect(!r.ok && r.error.ruleId).toBe('APPR-04');
    const c = await BrowserWorkspaceClient.open({
      config,
      humanId: 'alice',
      storage: new MemoryStorageAdapter(),
    });
    expect('agentApprove' in c).toBe(false);
  });

  it('AUTH-05: an unknown agent is rejected', async () => {
    const c = await BrowserWorkspaceClient.open({
      config,
      humanId: 'alice',
      storage: new MemoryStorageAdapter(),
    });
    const r = await c.agentInbox('nobody-agent');
    expect(!r.ok && r.error.ruleId).toBe('AUTH-05');
  });
});

describe('HTTP-08: http client', () => {
  it('HTTP-08: sends the human bearer token', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ handoffs: [] }), { status: 200 }));
    const c = new HttpWorkspaceClient({
      token: 'tok-a',
      humanId: 'alice',
      fetch: fetchMock,
    });
    await c.snapshot();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/state');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer tok-a');
  });

  it('HTTP-07: maps a 400 with a rule ID to a Result error', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ruleId: 'TEXT-08', reason: 'Fingerprint mismatch' }), {
        status: 400,
      })
    );
    const c = new HttpWorkspaceClient({
      token: 't',
      humanId: 'alice',
      fetch: fetchMock,
    });
    const r = await c.accept('h1', 'bad');
    expect(!r.ok && r.error.ruleId).toBe('TEXT-08');
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1].body)).toEqual({ fingerprint: 'bad' });
  });

  it('AUTH-05: holds no agent tokens, so the console is empty', async () => {
    const c = new HttpWorkspaceClient({ token: '', humanId: 'alice', fetch: vi.fn() });
    expect(c.agents).toEqual([]);
    const r = await c.agentSend();
    expect(!r.ok && r.error.ruleId).toBe('AUTH-05');
    const noToken = await c.snapshot();
    expect(!noToken.ok && noToken.error.ruleId).toBe('AUTH-05');
  });

  it('HTTP-01: a network failure becomes an error result', async () => {
    const c = new HttpWorkspaceClient({
      token: 't',
      humanId: 'alice',
      fetch: vi.fn().mockRejectedValue(new Error('refused')),
    });
    const r = await c.verify();
    expect(!r.ok && r.error.ruleId).toBe('HTTP-01');
  });
});

describe('AUTH-06: local session client', () => {
  it('AUTH-06: exchanges a person name for one token and refuses to switch person', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ personId: 'alice', token: 'tok' }), { status: 200 })
      );
    const s = await startLocalSession('alice', { fetch: fetchMock });
    expect(s.ok && s.value).toEqual({ personId: 'alice', token: 'tok' });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/auth/session');
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1].body)).toEqual({ as: 'alice' });
    const c = new HttpWorkspaceClient({ token: 'tok', humanId: 'alice', fetch: vi.fn() });
    expect(c.setHuman('alice').ok).toBe(true);
    const other = c.setHuman('bob');
    expect(!other.ok && other.error.ruleId).toBe('AUTH-06');
    expect(c.humanId).toBe('alice');
  });

  it('AUTH-06: a refused session is an error result with the rule ID', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ ruleId: 'AUTH-06', reason: 'no session' }), { status: 400 })
      );
    const s = await startLocalSession('bob', { fetch: fetchMock });
    expect(!s.ok && s.error.ruleId).toBe('AUTH-06');
  });

  it('PRIV-25: the filtered ledger is returned as sent, without chain verification', async () => {
    const line = JSON.stringify({
      type: 'RuleLearned',
      timestamp: 1,
      actorId: 'a',
      payload: {},
      redacted: true,
      hash: 'x',
      previousHash: 'y',
    });
    const c = new HttpWorkspaceClient({
      token: 't',
      humanId: 'bob',
      fetch: vi.fn().mockResolvedValue(new Response(`${line}\n`, { status: 200 })),
    });
    const r = await c.ledger();
    expect(r.ok && r.value.length).toBe(1);
  });
});
