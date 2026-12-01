// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Identity } from '@crossbones/adapters/browser';
import { displayText, ProofProvider } from '@crossbones/ui';
import { STORY } from '../demo/story';
import { Receipt } from './Receipt';
import { NeedsYou } from './screens/NeedsYou';
import { Thread } from './screens/Thread';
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
  test('DUO-12: a card shows who sent it, title, status icon with words and a monospace fingerprint', async () => {
    const m = await mountApp({ steps: 1 });
    await m.client.workspace.sendHandoff(jun, {
      to: 'mina',
      summary: 'By hand',
      body: 'Typed by Jun.',
    });
    await switchTo('Mina');
    await switchTo('Jun');
    const thread = await screen.findByRole('region', { name: 'Thread' });
    const agentCard = within(thread).getByRole('button', { name: /Weekly update/ });
    // VIS-16: words instead of a sender glyph.
    expect(agentCard.textContent).toContain("Jun's AI → Mina");
    expect(within(agentCard).getByText("Sent · Mina's AI hasn't opened it")).toBeTruthy();
    expect(agentCard.querySelector('.cb-dot')).toBeTruthy();
    const chip = agentCard.querySelector('code.cb-chip');
    expect(chip?.textContent).toMatch(/^Fingerprint · [0-9a-f]{8}$/);
    const humanCard = within(thread).getByRole('button', { name: /By hand/ });
    expect(humanCard.textContent).toContain('Jun → Mina');
    expect(humanCard.textContent).not.toContain("Jun's AI");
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
    // UIL-12: the stored marker is shown as "•••• (phone hidden)"; the stored text keeps it.
    expect(within(detail).getByTestId('handoff-body').textContent).toBe(displayText(h?.body ?? ''));
    expect(
      within(detail.closest('li') as HTMLElement).getByText(`Read in full · ${h?.fingerprint}`)
    ).toBeTruthy();
    const list = within(detail).getByRole('list', { name: 'Evidence' });
    expect(within(list).getByText('EVID-07')).toBeTruthy();
  });

  test('DUO-14: a handoff without evidence shows no empty Evidence heading (VIS-05)', async () => {
    await mountApp({ steps: 1 });
    const detail = await screen.findByRole('article', { name: 'Handoff detail' });
    expect(within(detail).queryByRole('heading', { name: 'Evidence' })).toBeNull();
    expect(within(detail).queryByText('No evidence.')).toBeNull();
  });
});

describe('DUO-15: approval card', () => {
  test('DUO-15: shows action, recipient, full text, fingerprint, required approver and equal Approve and Reject', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 6);
    await switchTo('Jun');
    await switchTo('Mina');
    const card = await screen.findByRole('article', { name: 'Approval Email to Dana (Northwind)' });
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const action = snap.value.actions[0];
    expect(within(card).getByRole('heading', { name: 'Email to Dana (Northwind)' })).toBeTruthy();
    expect(card.textContent).toContain('To: Dana (Northwind)');
    expect(card.textContent).toContain('Mina approves');
    expect(within(card).getByTestId('action-text').textContent).toBe(action?.content);
    expect(within(card).getByText(`Version ${action?.contentHash.slice(0, 8)}`)).toBeTruthy();
    const approve = within(card).getByRole('button', { name: 'Approve' });
    const reject = within(card).getByRole('button', { name: 'Reject' });
    expect(approve.parentElement).toBe(reject.parentElement);
    // VIS-19: the shared approval box gives both buttons one row of equal columns.
    expect(approve.parentElement?.className).toContain('cb-approval-actions');
    expect(approve.parentElement?.style.gridTemplateColumns).toBe('1fr 1fr');
  });

  test('DUO-15: Mina approves the exact text and can then run the simulated send with a receipt', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 6);
    await switchTo('Jun');
    await switchTo('Mina');
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Run simulated send' }));
    });
    const executed = await screen.findByLabelText('Executed Email to Dana (Northwind)');
    expect(within(executed).getByText('Simulated, nothing left this browser')).toBeTruthy();
  });
});

describe('DUO-16: stale approval', () => {
  test('DUO-16: shows "Changed after Mina approved. Needs a new approval", the rule ID and Approve again', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 8);
    await switchTo('Jun');
    await switchTo('Mina');
    const stale = await screen.findByTestId('stale-state');
    expect(stale.textContent).toContain('Changed after Mina approved. Needs a new approval');
    expect(within(stale).getByText('APPR-08')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Approve again' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Run simulated send' })).toBeNull();
  });
});

describe('DUO-17: who can approve', () => {
  test('DUO-17: Jun is not the approver of the email, so it waits under "Waiting on Mina" with no buttons', async () => {
    const m = await mountApp({ viewer: 'jun' });
    await runSteps(m, 6);
    await switchTo('Mina');
    await switchTo('Jun');
    // DUO-54: nothing here is for Jun, and no card shows a button he cannot use.
    const needs = await screen.findByRole('region', { name: 'Needs you' });
    expect(within(needs).getByText('Nothing needs you right now.')).toBeTruthy();
    const waiting = within(needs).getByRole('region', { name: 'Waiting on others' });
    expect(within(waiting).getByRole('heading', { name: 'Waiting on Mina' })).toBeTruthy();
    expect(within(waiting).queryAllByRole('button')).toHaveLength(0);
    expect(within(needs).queryByRole('article', { name: /^Approval / })).toBeNull();
    expect(waiting.textContent).toContain('Waiting for Mina');
  });

  test('DUO-17: the agent console has no approve control', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 6);
    fireEvent.click(await screen.findByRole('button', { name: 'Act as an agent' }));
    const consoleEl = await screen.findByRole('region', { name: 'Act as an agent' });
    expect(within(consoleEl).queryByRole('button', { name: /approve|reject/i })).toBeNull();
  });
});

describe('DUO-18: guard badge', () => {
  test('DUO-18: a blocked action shows the core rule ID and the fix hint', () => {
    render(
      <ProofProvider initial={true}>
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
      </ProofProvider>
    );
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText('GATE-01')).toBeTruthy();
    expect(within(alert).getByText('Ask the approver')).toBeTruthy();
  });

  test('DUO-18: a run that core rejects shows its rule ID in the app', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 7);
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
    // DUO-53: the id sits behind a Details disclosure.
    expect(screen.getByText('simulated-abc').closest('details')).toBeTruthy();
    expect(screen.getByText('Simulated, nothing left this browser')).toBeTruthy();
  });
});

describe('EVID-12: duo relay labels evidence', () => {
  test('EVID-12: the receipt of the demo story is not labelled Agent-reported', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, STORY.length);
    await switchTo('Jun');
    await switchTo('Mina');
    fireEvent.click(await screen.findByRole('button', { name: /Pilot terms request/ }));
    const detail = await screen.findByRole('article', { name: 'Handoff detail' });
    const list = within(detail).getByRole('list', { name: 'Evidence' });
    expect(within(list).getByText('EVID-07')).toBeTruthy();
    expect(within(list).queryByTestId('agent-reported')).toBeNull();
  });

  test('EVID-12: link, file and test evidence is labelled Agent-reported, a receipt is not', () => {
    const h = {
      id: 'h1',
      state: 'Done',
      fromPrincipal: 'mina',
      toPrincipal: 'jun',
      summary: 'Task',
      body: 'Do it',
      bodyHash: 'a'.repeat(64),
      fingerprint: 'aaaaaaaa',
      createdAt: 1,
      updatedAt: 2,
      evidence: [
        { type: 'link', timestamp: 1, url: 'https://example.com/a' },
        { type: 'test_result', timestamp: 1, command: 'npm test', exitCode: 0 },
        { type: 'connector_receipt', timestamp: 1, receiptId: 'r-1' },
      ],
    } as unknown as Parameters<typeof Thread>[0]['handoffs'][number];
    render(
      <ProofProvider>
        <Thread
          viewer="mina"
          opened={new Set(['h1'])}
          handoffs={[h]}
          names={{ mina: 'Mina', jun: 'Jun' }}
          createdBy={{ h1: 'mina' }}
          selectedId="h1"
          onSelect={() => undefined}
        />
      </ProofProvider>
    );
    const list = screen.getByRole('list', { name: 'Evidence' });
    expect(within(list).getAllByTestId('agent-reported')).toHaveLength(2);
    expect(within(list).getAllByText('Agent-reported')).toHaveLength(2);
    expect(within(list).getByText('r-1')).toBeTruthy();
  });
});
