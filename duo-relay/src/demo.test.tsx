// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import fc from 'fast-check';
import { MemoryStorageAdapter } from '@crossbones/adapters/browser';
import { verifyChain } from '@crossbones/core';
import { sha256Hasher } from '@crossbones/adapters/browser';
import { buildSeed } from '../demo/seed';
import { STORY } from '../demo/story';
import { openDemoClient, resetDemoLedger } from './demo-client';
import { mountApp } from './test-support';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function advance(n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    const button = screen.getByRole('button', { name: 'Next' });
    // Reset is off only while a step runs.
    const reset = screen.getByRole('button', { name: 'Reset' }) as HTMLButtonElement;
    await waitFor(() => expect(reset.disabled).toBe(false));
    await act(async () => {
      fireEvent.click(button);
    });
    await waitFor(() => expect(reset.disabled).toBe(false));
  }
}

describe('DUO-24: demo mode', () => {
  test('DUO-24: runs the whole story with no network call', async () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error('network is not allowed in demo mode')));
    vi.stubGlobal('fetch', fetchSpy);
    await mountApp();
    await screen.findByRole('heading', { name: 'Duo Relay' });
    await advance(STORY.length);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  test('DUO-24: the demo needs no login, API key or backend', () => {
    const main = readFileSync(resolve(__dirname, 'main.tsx'), 'utf8');
    expect(main).not.toMatch(/apiKey|api_key|login|OPENAI|ANTHROPIC/i);
  });

  test('DUO-24: the Act as an agent console is part of the demo', async () => {
    await mountApp();
    expect(await screen.findByRole('button', { name: 'Act as an agent' })).toBeTruthy();
  });
});

describe('DUO-23: reset', () => {
  test('DUO-23: at the last step Next is off and Reset calls the reset', async () => {
    const onReset = vi.fn(async () => undefined);
    const m = await mountApp({ onReset });
    await screen.findByRole('heading', { name: 'Duo Relay' });
    await advance(STORY.length);
    expect((screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    });
    await waitFor(() => expect(onReset).toHaveBeenCalledTimes(1));
    expect(m.stepStore.get()).toBe(0);
    expect(screen.getByText(/Step 0 of 11 · ready/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(
      false
    );
  });
});

describe('PROP-DUO-03: reset restores the seed', () => {
  test('PROP-DUO-03: after any number of steps a reset yields the seeded ledger', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: STORY.length }), async (k) => {
        const storage = new MemoryStorageAdapter();
        const client = await openDemoClient(storage);
        for (const step of STORY.slice(0, k)) await step.run(client.workspace);
        await resetDemoLedger(storage);
        const loaded = await storage.loadEvents();
        expect(loaded.ok).toBe(true);
        if (loaded.ok) expect(loaded.value).toEqual(buildSeed());
      }),
      { numRuns: 6 }
    );
  });

  test('PROP-DUO-03: the seed is deterministic and its chain verifies', () => {
    expect(buildSeed()).toEqual(buildSeed());
    expect(verifyChain(buildSeed(), sha256Hasher).ok).toBe(true);
  });
});
