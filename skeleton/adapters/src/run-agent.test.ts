import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { findToken, kiroAgentName, resolveKiroCli } from '../../../scripts/run-agent.mjs';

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
