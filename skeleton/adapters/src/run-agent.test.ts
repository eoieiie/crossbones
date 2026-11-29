import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildLaunch,
  findToken,
  kiroAgentName,
  resolveKiroCli,
} from '../../../scripts/run-agent.mjs';

describe('DEV-05: run-agent token lookup', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  function tokensFile(): string {
    const d = mkdtempSync(join(tmpdir(), 'cb-tokens-'));
    dirs.push(d);
    const f = join(d, 'tokens.json');
    const tokens = [
      { id: 'alice', token: 'tok-human' },
      { id: 'alice-agent', token: 'tok-alice-agent' },
      { id: 'bob-agent', token: 'tok-bob-agent' },
    ];
    writeFileSync(f, JSON.stringify({ version: 1, tokens }));
    return f;
  }

  it('DEV-05: finds the token whose id equals the agent id', () => {
    const f = tokensFile();
    expect(findToken(f, 'alice-agent') === 'tok-alice-agent').toBe(true);
    expect(findToken(f, 'bob-agent') === 'tok-bob-agent').toBe(true);
  });

  it('DEV-05: unknown id throws and the message holds no token', () => {
    const f = tokensFile();
    let message = '';
    try {
      findToken(f, 'carol-agent');
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('carol-agent');
    expect(message.includes('tok-')).toBe(false);
  });

  it('DEV-05: maps agent id to the Kiro agent name', () => {
    expect(kiroAgentName('alice-agent')).toBe('crossbones-alice-agent');
  });
});

describe('DEV-05: run-agent kiro-cli lookup', () => {
  it('DEV-05: uses kiro-cli from PATH when present', () => {
    const d = mkdtempSync(join(tmpdir(), 'cb-bin-'));
    const bin = join(d, 'kiro-cli');
    writeFileSync(bin, '#!/bin/sh\n', { mode: 0o755 });
    try {
      expect(resolveKiroCli({ PATH: d, KIRO_CLI: '/x/kiro' }, '/home/u')).toBe('kiro-cli');
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  it('DEV-05: falls back to KIRO_CLI when not on PATH', () => {
    expect(resolveKiroCli({ PATH: '/nonexistent', KIRO_CLI: '/x/kiro' }, '/home/u')).toBe(
      '/x/kiro'
    );
  });

  it('DEV-05: falls back to ~/.local/bin/kiro-cli last', () => {
    expect(resolveKiroCli({ PATH: '/nonexistent' }, '/home/u')).toBe('/home/u/.local/bin/kiro-cli');
  });
});

describe('RUN-01: run-agent launch plan', () => {
  const root = '/repo';
  const has =
    (...files: string[]) =>
    (p: string) =>
      files.includes(p);

  it('RUN-01: kiro-cli always runs with cwd = repository root, whatever the caller cwd is', () => {
    const plan = buildLaunch({
      argv: ['mina-agent', 'hello', 'there'],
      env: { PATH: '' },
      root,
      exists: has('/repo/.local/tokens.json'),
      readToken: () => 'tok',
    });
    expect(plan.cwd).toBe(root);
    expect(plan.args.at(-1)).toBe('hello there');
    expect(plan.args).toContain('crossbones-mina-agent');
    expect(plan.env.CROSSBONES_AGENT_TOKEN).toBe('tok');
    expect(plan.tokensFile).toBe('/repo/.local/tokens.json');
  });

  it('RUN-01: CROSSBONES_TOKENS wins over the root file', () => {
    const plan = buildLaunch({
      argv: ['mina-agent', 'x'],
      env: { CROSSBONES_TOKENS: '/elsewhere/t.json' },
      root,
      exists: has('/repo/.local/tokens.json'),
      readToken: (f) => f,
    });
    expect(plan.tokensFile).toBe('/elsewhere/t.json');
    expect(plan.env.CROSSBONES_AGENT_TOKEN).toBe('/elsewhere/t.json');
  });

  it('RUN-01: --app falls back to <app>/.local/tokens.json when the root file is missing', () => {
    const argv = ['--app', 'duo-relay', 'jun-agent', 'x'];
    const withApp = buildLaunch({
      argv,
      env: {},
      root,
      exists: has('/repo/duo-relay/.local/tokens.json'),
      readToken: () => 't',
    });
    expect(withApp.tokensFile).toBe('/repo/duo-relay/.local/tokens.json');
    expect(withApp.cwd).toBe(root);
    const rootWins = buildLaunch({
      argv,
      env: {},
      root,
      exists: has('/repo/.local/tokens.json', '/repo/duo-relay/.local/tokens.json'),
      readToken: () => 't',
    });
    expect(rootWins.tokensFile).toBe('/repo/.local/tokens.json');
  });

  it('RUN-01: without --app a missing root file is not replaced by an app file', () => {
    const plan = buildLaunch({
      argv: ['jun-agent', 'x'],
      env: {},
      root,
      exists: has('/repo/duo-relay/.local/tokens.json'),
      readToken: () => 't',
    });
    expect(plan.tokensFile).toBe('/repo/.local/tokens.json');
  });
});
