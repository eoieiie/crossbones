// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { MemoryStorageAdapter, sha256Hasher } from '@crossbones/adapters/browser';
import { verifyChain } from '@crossbones/core';
import { REQUEST_BODY, STORY, type StepOutcome } from '../demo/story';
import { openDemoClient } from './demo-client';
import { mountApp } from './test-support';

afterEach(cleanup);

async function next(): Promise<void> {
  const button = screen.getByRole('button', { name: 'Next' });
  await act(async () => {
    fireEvent.click(button);
  });
  // Reset is off only while a step runs.
  const reset = screen.getByRole('button', { name: 'Reset' }) as HTMLButtonElement;
  await waitFor(() => expect(reset.disabled).toBe(false));
}

async function runStory(k: number): Promise<{
  outcomes: StepOutcome[];
  snapshot: Record<string, unknown>;
  ledger: Awaited<ReturnType<Awaited<ReturnType<typeof openDemoClient>>['ledger']>>;
}> {
  const client = await openDemoClient(new MemoryStorageAdapter());
  const outcomes: StepOutcome[] = [];
  for (const step of STORY.slice(0, k)) outcomes.push(await step.run(client.workspace));
  const snap = await client.snapshot();
  if (!snap.ok) throw new Error('snapshot');
  return {
    outcomes,
    snapshot: snap.value as unknown as Record<string, unknown>,
    ledger: await client.ledger(),
  };
}

describe('DUO-19: scripted demo agent', () => {
  test('DUO-19: Next performs the next step and the top bar labels the demo "Scripted demo"', async () => {
    const m = await mountApp();
    await screen.findByRole('heading', { name: 'Duo Relay' });
    expect(screen.getAllByText('Scripted demo')).toHaveLength(1);
    await next();
    expect((await screen.findByTestId('step-caption')).textContent).toContain(STORY[0]?.caption);
    expect(m.stepStore.get()).toBe(1);
    expect(screen.getByText(/Step 1 of 11/)).toBeTruthy();
  });
});

describe('DUO-20: the eleven steps', () => {
  test('DUO-20: the steps run in the specified order', () => {
    expect(STORY.map((s) => s.id)).toEqual([
      'send-update',
      'withhold',
      'request',
      'meta',
      'claim',
      'gate',
      'approve',
      'edit',
      'reapprove',
      'connector',
      'done',
    ]);
  });

  test('DUO-20: guards fire at the right steps with core rule IDs and fix hints', async () => {
    const { outcomes } = await runStory(STORY.length);
    const ids = outcomes.map((o) => o.hits.map((h) => h.ruleId));
    expect(ids[0]).toEqual([]);
    expect(ids[1]).toEqual([]);
    expect(ids[2]).toEqual(['PRIV-01']);
    expect(ids[3]).toEqual(['META-01']);
    expect(ids[4]).toEqual(['CLAIM-01']);
    expect(ids[5]).toEqual(['GATE-01']);
    expect(ids[6]).toEqual([]);
    expect(ids[7]).toEqual(['GATE-02']);
    for (const o of outcomes) for (const h of o.hits) expect(h.hint ?? h.message).toBeTruthy();
  });

  test('DUO-20: step 1 withholds a sentence and learns a Jun -> Mina rule', async () => {
    const { snapshot } = await runStory(2);
    const withheld = snapshot.withheld as Array<{ sentence: string }>;
    expect(withheld).toHaveLength(2);
    const rules = (snapshot.disclosureRules as Array<{ rules: unknown[] }>)[0]?.rules;
    expect(rules).toHaveLength(2);
  });

  test('DUO-20: step 2 sends a long request, Jun accepts with the fingerprint', async () => {
    const { snapshot } = await runStory(3);
    const handoffs = snapshot.handoffs as Array<{ summary: string; state: string; body: string }>;
    const request = handoffs.find((h) => h.summary === 'Pilot terms request');
    expect(request?.state).toBe('Accepted');
    expect(new TextEncoder().encode(request?.body ?? '').length).toBeGreaterThan(1200);
  });

  test('DUO-20: step 7 turns the approval stale and step 8 approves the new text', async () => {
    const before = await runStory(8);
    const a = (
      before.snapshot.actions as Array<{ id: string; contentHash: string; content: string }>
    )[0];
    const approvals = before.snapshot.approvals as Array<{ subjectHash: string }>;
    expect(a?.content).toContain('45 days');
    expect(approvals.every((p) => p.subjectHash !== a?.contentHash)).toBe(true);
    const after = await runStory(9);
    const a2 = (after.snapshot.actions as Array<{ contentHash: string }>)[0];
    expect(
      (after.snapshot.approvals as Array<{ subjectHash: string }>).some(
        (p) => p.subjectHash === a2?.contentHash
      )
    ).toBe(true);
  });

  test('DUO-20: steps 9 and 10 end with a Done handoff that holds the receipt as evidence', async () => {
    const { snapshot } = await runStory(STORY.length);
    const request = (
      snapshot.handoffs as Array<{
        summary: string;
        state: string;
        evidence: Array<{ type: string; receiptId?: string }>;
      }>
    ).find((h) => h.summary === 'Pilot terms request');
    expect(request?.state).toBe('Done');
    expect(request?.evidence.map((e) => e.type)).toEqual(['connector_receipt']);
    expect(request?.evidence[0]?.receiptId).toBeTruthy();
    const action = (snapshot.actions as Array<{ status: string }>)[0];
    expect(action?.status).toBe('executed');
  });

  test('DUO-20: the story in the UI reaches Done and shows the receipt with the simulation notice', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Duo Relay' });
    for (let i = 0; i < STORY.length; i++) await next();
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: /Pilot terms request/ }));
    const detail = await screen.findByRole('article', { name: 'Handoff detail' });
    expect(within(detail.closest('li') as HTMLElement).getByText('Done')).toBeTruthy();
    expect(within(detail).getByText('Simulated, nothing left this browser')).toBeTruthy();
  });
});

describe('DUO-21: phone number', () => {
  test('DUO-21: the story request carries a phone number that core blocks, then masks', async () => {
    expect(REQUEST_BODY).toContain('415-555-0134');
    const { outcomes, snapshot } = await runStory(3);
    expect(outcomes[2]?.hits[0]?.ruleId).toBe('PRIV-01');
    const request = (snapshot.handoffs as Array<{ summary: string; body: string }>).find(
      (h) => h.summary === 'Pilot terms request'
    );
    expect(request?.body).not.toContain('415-555-0134');
    expect(request?.body).toContain('[masked:phone]');
  });
});

describe('DUO-22: no invented numbers', () => {
  test('DUO-22: the stepper shows only step counts, no metrics or user counts', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Duo Relay' });
    const stepper = screen.getByRole('region', { name: 'Demo steps' });
    expect(stepper.textContent).not.toMatch(/\d+\s*(users|people|%|ms|seconds)/i);
  });
});

describe('PROP-DUO-02: stepper uses guards', () => {
  test('PROP-DUO-02: for any prefix the ledger verifies and no action ran without an approval at its hash', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: STORY.length }), async (k) => {
        const { snapshot, ledger } = await runStory(k);
        if (!ledger.ok) throw new Error('ledger');
        expect(verifyChain(ledger.value, sha256Hasher).ok).toBe(true);
        const approvals = snapshot.approvals as Array<{
          subjectId: string;
          subjectHash: string;
          stale: boolean;
        }>;
        for (const a of snapshot.actions as Array<{
          id: string;
          status: string;
          contentHash: string;
        }>) {
          if (a.status !== 'executed') continue;
          expect(
            approvals.some(
              (p) => p.subjectId === a.id && p.subjectHash === a.contentHash && !p.stale
            )
          ).toBe(true);
        }
      }),
      { numRuns: 11 }
    );
  });
});
