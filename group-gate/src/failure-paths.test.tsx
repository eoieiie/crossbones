// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { MemoryStorageAdapter } from '@crossbones/adapters/browser';
import { openDemoClient } from './demo-client';
import { approvalsLine } from './screens/SubmissionGatePanel';
import { mountClient, openTestClient, runStory } from './test-support';

afterEach(cleanup);

const gate = (): ReturnType<typeof within> =>
  within(screen.getByRole('region', { name: 'Submission gate' }));
const button = (name: string): HTMLButtonElement =>
  screen.getByRole('button', { name }) as HTMLButtonElement;

async function approvalCount(client: Awaited<ReturnType<typeof openTestClient>>): Promise<number> {
  const r = await client.workspace.listApprovals();
  if (!r.ok) throw new Error(r.error.message);
  return r.value.length;
}

class FlakyStorage extends MemoryStorageAdapter {
  failing = false;
  protected override async appendText(text: string): Promise<void> {
    if (this.failing) throw new Error('quota exceeded');
    return super.appendText(text);
  }
}

describe('GG-55: double click', () => {
  test('GG-55: double-clicking Approve records one approval', async () => {
    const client = await openTestClient('ana');
    await runStory(client, 4);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    const approve = gate().getByRole('button', { name: 'Approve' });
    await act(async () => {
      fireEvent.click(approve);
      fireEvent.click(approve);
    });
    await waitFor(() => expect(gate().getByText(approvalsLine(1, 3))).toBeTruthy());
    expect(await approvalCount(client)).toBe(1);
    // The same person cannot approve the same content again from the button.
    expect(button('Approve').disabled).toBe(true);
  });
});

describe('GG-56: non-member', () => {
  test('GG-56: a person outside the group cannot approve and nothing is recorded', async () => {
    const client = await openTestClient('ana');
    await runStory(client, 4);
    client.setHuman('mallory');
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    await act(async () => {
      fireEvent.click(gate().getByRole('button', { name: 'Approve' }));
    });
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('APPR-03')).toBeTruthy();
    expect(await approvalCount(client)).toBe(0);
    expect(gate().getByText(approvalsLine(0, 3))).toBeTruthy();
  });
});

describe('GG-57: Submit says why it is disabled', () => {
  test('GG-57: with blockers Submit is disabled and the blockers are named', async () => {
    mountClient(await openTestClient());
    await screen.findByRole('region', { name: 'Submission gate' });
    const submit = button('Submit');
    expect(submit.disabled).toBe(true);
    const why = document.getElementById(submit.getAttribute('aria-describedby') ?? '');
    expect(why?.textContent).toContain('AI note left in the text');
    expect(why?.textContent).toContain('Slides needs a link or file');
    expect(why?.textContent).toContain('Needs 3 approvals including the leader');
  });

  test('GG-57: after the comment is fixed and evidence is added only the quorum row is left', async () => {
    const client = await openTestClient();
    await runStory(client, 4);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    const note = screen.getByRole('list', { name: "Can't submit yet" }).textContent ?? '';
    expect(note).not.toContain('needs a link or file');
    expect(note).not.toContain('AI note left in the text');
    expect(note).toContain('Needs 3 approvals including the leader');
  });
});

describe('GG-58: invalid evidence URL', () => {
  test('GG-58: a link that is not http or https shows EVID-02 with the fix hint', async () => {
    const client = await openTestClient('chloe');
    mountClient(client);
    await screen.findByRole('region', { name: 'Rubric board' });
    fireEvent.change(screen.getByLabelText('Evidence link for Slides'), {
      target: { value: 'ftp://nope' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add link for Slides' }));
    });
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('EVID-02')).toBeTruthy();
    expect(within(alert).getByText('Provide url starting with http:// or https://')).toBeTruthy();
    const snap = await client.snapshot();
    expect(snap.ok && snap.value.handoffs.find((h) => h.id === 'r-slides')?.evidence).toHaveLength(
      0
    );
  });
});

describe('GG-59: storage failure', () => {
  test('GG-59: a failed write shows "Couldn\'t save. Try again." and changes nothing', async () => {
    const storage = new FlakyStorage();
    const client = await openDemoClient(storage, undefined, 'ana');
    await runStory(client, 4);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    const before = await storage.exportLedger();
    storage.failing = true;
    await act(async () => {
      fireEvent.click(gate().getByRole('button', { name: 'Approve' }));
    });
    expect((await screen.findByRole('alert')).textContent).toContain("Couldn't save. Try again.");
    expect(await storage.exportLedger()).toBe(before);
    expect(await approvalCount(client)).toBe(0);
    expect(gate().getByText(approvalsLine(0, 3))).toBeTruthy();

    // Trying again after the storage recovers records one approval.
    storage.failing = false;
    await act(async () => {
      fireEvent.click(gate().getByRole('button', { name: 'Approve' }));
    });
    await waitFor(() => expect(gate().getByText(approvalsLine(1, 3))).toBeTruthy());
    expect(await approvalCount(client)).toBe(1);
  });
});

describe('GG-54: action row', () => {
  test('GG-54: Approve and Submit share one size and the agent button is renamed', async () => {
    mountClient(await openTestClient());
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(button('Approve').classList.contains('gg-action')).toBe(true);
    expect(button('Submit').classList.contains('gg-action')).toBe(true);
    expect(button('Try to approve as an agent')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try approval as agent' })).toBeNull();
  });

  test('GG-54: the agent refusal shows its rule ID', async () => {
    mountClient(await openTestClient());
    await screen.findByRole('region', { name: 'Submission gate' });
    await act(async () => {
      fireEvent.click(button('Try to approve as an agent'));
    });
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('APPR-04')).toBeTruthy();
  });
});
