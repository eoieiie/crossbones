// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Identity } from '@crossbones/adapters/browser';
import { STORY } from '../demo/story';
import { Receipt } from './Receipt';
import { NeedsYou } from './screens/NeedsYou';
import { mountApp, type Mounted } from './test-support';

afterEach(cleanup);

async function runSteps(m: Mounted, count: number): Promise<void> {
  for (const step of STORY.slice(0, count)) await step.run(m.client.workspace);
}

async function switchTo(name: 'Mina' | 'Jun'): Promise<void> {
  const button = await screen.findByRole('button', { name });
  await act(async () => {
    fireEvent.click(button);
  });
  await waitFor(() =>
    expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true')
  );
}

const jun: Identity = { id: 'jun', type: 'human', principalId: 'jun' };

describe('DUO-12: thread cards', () => {
  test('DUO-12: a card shows sender icon, title, status dot with one word and a monospace fingerprint', async () => {
    const m = await mountApp();
    await m.client.workspace.sendHandoff(jun, {
      to: 'mina',
      summary: 'By hand',
      body: 'Typed by Jun.',
    });
    await switchTo('Mina');
    await switchTo('Jun');
    const thread = await screen.findByRole('region', { name: 'Thread' });
    const agentCard = within(thread).getByRole('button', { name: /Weekly update/ });
    expect(within(agentCard).getByRole('img', { name: 'Agent' })).toBeTruthy();
    expect(within(agentCard).getByText('New')).toBeTruthy();
    expect(agentCard.querySelector('.cb-dot')).toBeTruthy();
    const chip = agentCard.querySelector('code.cb-chip');
    expect(chip?.textContent).toMatch(/^[0-9a-f]{8}$/);
    const humanCard = within(thread).getByRole('button', { name: /By hand/ });
    expect(within(humanCard).getByRole('img', { name: 'Human' })).toBeTruthy();
  });
});

describe('DUO-14: handoff detail', () => {
  test('DUO-14: shows the full body verbatim, its fingerprint and an evidence list with rule badges', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, STORY.length);
    await switchTo('Jun');
    await switchTo('Mina');
    fireEvent.click(await screen.findByRole('button', { name: /Pilot terms request/ }));
    const detail = await screen.findByRole('article', { name: 'Handoff detail' });
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const h = snap.value.handoffs.find((x) => x.summary === 'Pilot terms request');
    expect(within(detail).getByTestId('handoff-body').textContent).toBe(h?.body);
    expect(within(detail).getByLabelText(`Fingerprint ${h?.fingerprint}`)).toBeTruthy();
    const list = within(detail).getByRole('list', { name: 'Evidence' });
    expect(within(list).getByText('EVID-07')).toBeTruthy();
  });

  test('DUO-14: a handoff without evidence says so', async () => {
    await mountApp();
    const detail = await screen.findByRole('article', { name: 'Handoff detail' });
    expect(within(detail).getByText('No evidence.')).toBeTruthy();
  });
});

describe('DUO-15: approval card', () => {
  test('DUO-15: shows action, recipient, full text, fingerprint, required approver and equal Approve and Reject', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 5);
    await switchTo('Jun');
    await switchTo('Mina');
    const card = await screen.findByRole('article', { name: 'Approval send_email' });
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const action = snap.value.actions[0];
    expect(within(card).getByRole('heading', { name: 'send_email' })).toBeTruthy();
    expect(card.textContent).toContain('To: Dana (Northwind)');
    expect(card.textContent).toContain('Required approver: Mina');
    expect(within(card).getByTestId('action-text').textContent).toBe(action?.content);
    expect(
      within(card).getByLabelText(`Fingerprint ${action?.contentHash.slice(0, 8)}`)
    ).toBeTruthy();
    const approve = within(card).getByRole('button', { name: 'Approve' });
    const reject = within(card).getByRole('button', { name: 'Reject' });
    expect(approve.parentElement).toBe(reject.parentElement);
    expect(approve.parentElement?.className).toContain('duo-actions');
  });

  test('DUO-15: Mina approves the exact text and can then run the simulated send with a receipt', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 5);
    await switchTo('Jun');
    await switchTo('Mina');
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Run simulated send' }));
    });
    const executed = await screen.findByLabelText('Executed send_email');
    expect(within(executed).getByText('Simulated, nothing left this browser')).toBeTruthy();
  });
});

describe('DUO-16: stale approval', () => {
  test('DUO-16: shows "Stale · content changed after approval", the rule ID and Approve again', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 7);
    await switchTo('Jun');
    await switchTo('Mina');
    const stale = await screen.findByTestId('stale-state');
    expect(stale.textContent).toContain('Stale · content changed after approval');
    expect(within(stale).getByText('APPR-08')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Approve again' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Run simulated send' })).toBeNull();
  });
});

describe('DUO-17: who can approve', () => {
  test('DUO-17: Jun is not the approver of send_email, so Approve and Reject are disabled and name Mina', async () => {
    const m = await mountApp({ viewer: 'jun' });
    await runSteps(m, 5);
    await switchTo('Mina');
    await switchTo('Jun');
    const card = await screen.findByRole('article', { name: 'Approval send_email' });
    for (const b of within(card).getAllByRole('button', { name: /approve|reject/i })) {
      expect((b as HTMLButtonElement).disabled).toBe(true);
    }
    expect(card.textContent).toContain('Waiting for Mina');
    expect(card.textContent).toContain('Only Mina can approve');
  });

  test('DUO-17: the agent console has no approve control', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 5);
    fireEvent.click(await screen.findByRole('button', { name: 'Act as an agent' }));
    const consoleEl = await screen.findByRole('region', { name: 'Act as an agent' });
    expect(within(consoleEl).queryByRole('button', { name: /approve|reject/i })).toBeNull();
  });
});

describe('DUO-18: guard badge', () => {
  test('DUO-18: a blocked action shows the core rule ID and the fix hint', () => {
    render(
      <NeedsYou
        viewer="mina"
        names={{ mina: 'Mina', jun: 'Jun' }}
        actions={[]}
        approvals={[]}
        events={[]}
        error={{
          ruleId: 'GATE-01',
          message: 'No approval exists for this action',
          hint: 'Ask the approver',
        }}
        onApprove={vi.fn()}
        onReject={vi.fn()}
        onRun={vi.fn()}
      />
    );
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText('GATE-01')).toBeTruthy();
    expect(within(alert).getByText('Ask the approver')).toBeTruthy();
  });

  test('DUO-18: a run that core rejects shows its rule ID in the app', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 6);
    await switchTo('Jun');
    await switchTo('Mina');
    const run = await screen.findByRole('button', { name: 'Run simulated send' });
    // Jun edits the text after the screen loaded: the approval no longer matches.
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const revised = await m.client.workspace.reviseAction(jun, {
      actionId: snap.value.actions[0]?.id,
      content: 'To: Dana (Northwind)\nSubject: Pilot terms\n\nChanged after approval.',
    });
    expect(revised.ok).toBe(true);
    await act(async () => {
      fireEvent.click(run);
    });
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('GATE-02')).toBeTruthy();
  });
});

describe('DUO-22: receipts', () => {
  test('DUO-22: every receipt is shown with "Simulated, nothing left this browser"', () => {
    render(<Receipt receiptId="simulated-abc" />);
    expect(screen.getByText('simulated-abc')).toBeTruthy();
    expect(screen.getByText('Simulated, nothing left this browser')).toBeTruthy();
  });
});
