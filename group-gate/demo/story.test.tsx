// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { verifyChain } from '@crossbones/core';
import { sha256Hasher } from '@crossbones/adapters';
import { localStepStore, memoryStepStore, STEP_KEY } from '../src/demo-client';
import { mountApp, mountClient, openTestClient } from '../src/test-support';
import { STORY } from './story';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const gate = (): ReturnType<typeof within> =>
  within(screen.getByRole('region', { name: 'Submission gate' }));

describe('GG-41: stepper', () => {
  test('GG-41: stepper runs all story steps in order and ends with a receipt', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(STORY.map((s) => s.id)).toEqual([
      'seed-review',
      'meta-rewrite',
      'claim-rejected',
      'comment-and-evidence',
      'quorum-approvals',
      'agent-approval-refused',
      'one-word-edit',
      'reapprove',
      'submit',
    ]);
    for (let i = 0; i < STORY.length; i++) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      });
      await screen.findByText(`Step ${i + 1} of 9`);
    }
    expect(await gate().findByText(/^lms-sim-/)).toBeTruthy();
    expect(gate().queryByText('Simulated, nothing left this browser')).toBeNull();
  });

  test('GG-41: each step has the outcome the story promises', async () => {
    const client = await openTestClient();
    const outcomes: Record<string, string | null> = {};
    for (const step of STORY) {
      const r = await step.run(client.workspace);
      outcomes[step.id] = r.ok ? null : r.error.ruleId;
      expect(outcomes[step.id]).toBe(step.rejects ?? null);
    }
    expect(outcomes['meta-rewrite']).toBe('META-01');
    expect(outcomes['claim-rejected']).toBe('CLAIM-01');
    expect(outcomes['agent-approval-refused']).toBe('APPR-04');
  });

  test('GG-41: the step position is kept in localStorage', () => {
    const store = new Map<string, string>();
    const s = localStepStore({
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => void store.set(k, v),
    });
    expect(s.get()).toBe(0);
    s.set(4);
    expect(store.get(STEP_KEY)).toBe('4');
    expect(s.get()).toBe(4);
    expect(memoryStepStore().get()).toBe(0);
  });
});

describe('GG-42: act as an agent', () => {
  test('GG-42: console submits an agent action as a chosen member', async () => {
    const client = await openTestClient();
    mountClient(client);
    const section = await screen.findByRole('region', { name: 'Act as an agent' });
    const q = within(section);
    fireEvent.change(q.getByRole('combobox', { name: 'Agent' }), {
      target: { value: 'chloe-agent' },
    });
    fireEvent.change(q.getByRole('combobox', { name: 'To' }), { target: { value: 'ana' } });
    fireEvent.change(q.getByLabelText('Summary'), { target: { value: 'Slides check' } });
    fireEvent.change(q.getByLabelText('Body'), { target: { value: 'The slides need a review.' } });
    await act(async () => {
      fireEvent.click(q.getByRole('button', { name: 'Send handoff' }));
    });
    await q.findByText('Handoff sent as New');
    const snap = await client.snapshot();
    if (!snap.ok) throw new Error('no snapshot');
    const sent = snap.value.handoffs.find((h) => h.summary === 'Slides check');
    expect(sent?.fromPrincipal).toBe('chloe');
    expect(sent?.toPrincipal).toBe('ana');
  });
});

describe('GG-40: demo mode', () => {
  test('GG-40: demo mode uses localStorage and makes no network calls', async () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error('no network in demo mode')));
    vi.stubGlobal('fetch', fetchSpy);
    await mountApp();
    await screen.findByRole('region', { name: 'Submission gate' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    const main = readFileSync(resolve(__dirname, '..', 'src', 'demo-client.ts'), 'utf8');
    expect(main).toContain('LocalStorageAdapter');
    expect(main).not.toMatch(/fetch\(|XMLHttpRequest/);
  });
});

describe('GG-43: local mode', () => {
  test('GG-43: local script binds 127.0.0.1', async () => {
    const pkg = JSON.parse(readFileSync(resolve(__dirname, '..', 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts.local).toBe('node scripts/local.mjs');
    const local = readFileSync(resolve(__dirname, '..', 'scripts', 'local.mjs'), 'utf8');
    const serve = readFileSync(resolve(__dirname, '..', 'scripts', 'serve.ts'), 'utf8');
    expect(local + serve).not.toMatch(/0\.0\.0\.0/);
    expect(serve).toContain('SimulatedLmsConnector');
    expect(serve).toContain('127.0.0.1');
  });
});

describe('LEDG-01: full story', () => {
  test('LEDG-01: ledger chain verifies after the full story', async () => {
    const client = await openTestClient();
    for (const step of STORY) await step.run(client.workspace);
    const events = await client.ledger();
    if (!events.ok) throw new Error('no ledger');
    const r = verifyChain(events.value, sha256Hasher);
    expect(r.ok && r.value === null).toBe(true);
    const v = await client.verify();
    expect(v.ok && v.value.valid).toBe(true);
  });
});
