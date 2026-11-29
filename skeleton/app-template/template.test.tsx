// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryStorageAdapter, sha256Hasher } from '@crossbones/adapters/browser';
import { appendEvents, projectVerifiedState, validateConfig } from '@crossbones/core';
import { BrowserWorkspaceClient } from '@crossbones/ui';
import { appConfig } from './app.config';
import { App } from './src/App';
import { SIMULATED_NOTICE, SimulatedBrowserConnector } from './src/connector';
import { buildSeed } from './demo/seed';

afterEach(cleanup);

const dir = resolve(process.cwd(), 'skeleton/app-template');
const read = (f: string): string => readFileSync(join(dir, f), 'utf8');

describe('TMPL-01: template files', () => {
  it('TMPL-01: template has dependencies', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(Object.keys(pkg.dependencies)).toEqual(
      expect.arrayContaining([
        '@crossbones/core',
        '@crossbones/adapters',
        '@crossbones/ui',
        'react',
      ])
    );
  });

  it('TMPL-02: template has app.config.ts with two people that validates', () => {
    expect(appConfig.people).toHaveLength(2);
    expect(validateConfig(appConfig).ok).toBe(true);
  });

  it('TMPL-03: template has screens', () => {
    expect(existsSync(join(dir, 'src/screens/Inbox.tsx'))).toBe(true);
    expect(existsSync(join(dir, 'src/screens/ApprovalQueue.tsx'))).toBe(true);
  });

  it('TMPL-04: template has simulated connector with an honest receipt', async () => {
    const c = new SimulatedBrowserConnector({ now: () => 5 }, { next: () => 'id1' });
    const ev = await c.execute({
      id: 'a',
      actionType: 'send_email',
      content: 'x',
      contentHash: 'h',
      requesterId: 'alice',
      status: 'approved',
      createdAt: 1,
    });
    expect(ev.type).toBe('connector_receipt');
    expect(ev.receiptId).toContain('Simulated, nothing left this browser');
    expect(SIMULATED_NOTICE).toBe('Simulated, nothing left this browser');
  });

  it('TMPL-05: template has local mode scripts', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(Object.keys(pkg.scripts)).toEqual(
      expect.arrayContaining(['dev', 'build', 'preview', 'local'])
    );
    expect(existsSync(join(dir, 'scripts/local.mjs'))).toBe(true);
  });

  it('TMPL-10: the template builds with vite build', () => {
    const out = mkdtempSync(join(tmpdir(), 'cb-build-'));
    try {
      const r = spawnSync('npx', ['vite', 'build', '--outDir', out, '--emptyOutDir'], {
        cwd: dir,
        encoding: 'utf8',
        timeout: 90_000,
      });
      expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);
      expect(existsSync(join(out, 'index.html'))).toBe(true);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 100_000);
});

describe('DEMO-01: seeded demo workspace', () => {
  it('DEMO-01: demo directory has seed code built from core functions', () => {
    const src = read('demo/seed.ts');
    expect(src).toContain('createHandoff');
    expect(src).toContain('appendEvents');
  });

  it('DEMO-02: seed has fictional principals from the config', () => {
    const ledger = buildSeed();
    const actors = new Set(ledger.map((e) => e.actorId));
    expect(actors.has('alice') && actors.has('bob')).toBe(true);
  });

  it('DEMO-03: seed has handoffs in all four states', () => {
    const state = projectVerifiedState(buildSeed(), sha256Hasher);
    const states = new Set([...state.handoffs.values()].map((h) => h.state));
    expect([...states].sort()).toEqual(['Accepted', 'Declined', 'Done', 'New']);
  });

  it('DEMO-04: seed has approvals and actions, one executed and one pending', () => {
    const state = projectVerifiedState(buildSeed(), sha256Hasher);
    expect(state.approvals.size).toBe(1);
    expect([...state.actions.values()].map((a) => a.status).sort()).toEqual([
      'executed',
      'pending',
    ]);
    expect(state.withheld).toHaveLength(1);
  });

  it('LEDG-01: seed chain verifies and is deterministic', () => {
    const a = buildSeed();
    expect(a.map((e) => e.hash)).toEqual(buildSeed().map((e) => e.hash));
    expect(projectVerifiedState(a, sha256Hasher).readOnly).toBe(false);
    expect(appendEvents(a, [], sha256Hasher).ok).toBe(true);
  });

  it('DEMO-05: demo mode loads from the seed once and keeps later events', async () => {
    const storage = new MemoryStorageAdapter();
    const seed = buildSeed();
    const c1 = await BrowserWorkspaceClient.open({
      config: appConfig,
      humanId: 'alice',
      seed,
      storage,
    });
    await c1.agentSend('alice-agent', { to: 'bob', summary: 'Later', body: 'Added after seeding' });
    const c2 = await BrowserWorkspaceClient.open({
      config: appConfig,
      humanId: 'alice',
      seed,
      storage,
    });
    const ledger = await c2.ledger();
    expect(ledger.ok && ledger.value.length).toBeGreaterThan(seed.length);
    const snap = await c2.snapshot();
    expect(snap.ok && snap.value.handoffs).toHaveLength(6);
  });

  it('DEMO-06: the app labels simulated and scripted parts', async () => {
    const client = await BrowserWorkspaceClient.open({
      config: appConfig,
      humanId: 'alice',
      seed: buildSeed(),
      storage: new MemoryStorageAdapter(),
    });
    render(<App client={client} />);
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Inbox' })).toBeTruthy());
    expect(screen.getByText('Simulated, nothing left this browser')).toBeTruthy();
    expect(screen.getAllByText(/scripted demo agent/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: 'Approvals' }));
    expect(screen.getByText(/Simulated Email Connector/)).toBeTruthy();
  });

  it('TEXT-06: accepting a New handoff in the app with its fingerprint works', async () => {
    const client = await BrowserWorkspaceClient.open({
      config: appConfig,
      humanId: 'bob',
      seed: buildSeed(),
      storage: new MemoryStorageAdapter(),
    });
    render(<App client={client} />);
    await waitFor(() => screen.getByText('Review the landing page copy'));
    fireEvent.click(screen.getByText('Review the landing page copy'));
    const snap = await client.snapshot();
    const fp = snap.ok ? (snap.value.handoffs.find((h) => h.id === 'h-3')?.fingerprint ?? '') : '';
    fireEvent.change(screen.getByLabelText('Fingerprint'), { target: { value: fp } });
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull());
    const after = await client.snapshot();
    expect(after.ok && after.value.handoffs.find((h) => h.id === 'h-3')?.state).toBe('Accepted');
  });
});
