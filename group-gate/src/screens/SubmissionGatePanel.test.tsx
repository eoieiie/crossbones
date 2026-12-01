// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import type { BrowserWorkspaceClient } from '@crossbones/ui';
import { SUBMIT_ACTION_ID } from '../../app.config';
import { DEADLINE, EDITED_COMMENT } from '../../demo/seed';
import { nextFridayDeadline } from '../countdown';
import { approvalsLine } from './SubmissionGatePanel';
import { mountClient, openTestClient, runStory } from '../test-support';

afterEach(cleanup);

const gate = (): ReturnType<typeof within> =>
  within(screen.getByRole('region', { name: 'Submission gate' }));

async function approve(client: BrowserWorkspaceClient, ids: string[]): Promise<void> {
  const s = await client.workspace.gateStatus(SUBMIT_ACTION_ID);
  if (!s.ok) throw new Error(s.error.message);
  for (const id of ids) {
    const r = await client.workspace.approve(client.humanIdentity(id), {
      subjectId: SUBMIT_ACTION_ID,
      subjectHash: s.value.contentHash,
    });
    if (!r.ok) throw new Error(r.error.message);
  }
}

/** Evidence on every row and a comment without meta-language: no blockers. */
async function cleanClient(): Promise<BrowserWorkspaceClient> {
  const client = await openTestClient();
  await runStory(client, 4);
  return client;
}

const submit = (): HTMLButtonElement =>
  screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement;

describe('GG-07: seeded gate', () => {
  test('GG-07: seeded gate is closed with Submit disabled', async () => {
    mountClient(await openTestClient());
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().getByRole('status').textContent).toBe('Closed');
    expect(submit().disabled).toBe(true);
  });
});

describe('GG-09: META blocker', () => {
  test('GG-09: the META hit is a blocker badge in the gate', async () => {
    mountClient(await openTestClient());
    const blockers = await screen.findByRole('list', { name: "Can't submit yet" });
    expect(within(blockers).getByText('META-01')).toBeTruthy();
    expect(within(blockers).getAllByText('EVID-01')).toHaveLength(3);
  });
});

describe('GG-17: approvals', () => {
  test('GG-17: label and avatars show approvals on the current hash', async () => {
    const client = await openTestClient();
    await approve(client, ['ben', 'chloe']);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().getByText(approvalsLine(2, 3))).toBeTruthy();
    const states = Object.fromEntries(
      within(gate().getByRole('list', { name: 'Approvals' }))
        .getAllByRole('listitem')
        .map((li) => [li.getAttribute('data-person'), li.getAttribute('data-state')])
    );
    expect(states).toEqual({
      ana: 'pending',
      ben: 'approved',
      chloe: 'approved',
      theo: 'pending',
    });
  });
});

describe('GG-18: fingerprint', () => {
  test('GG-18: fingerprint chip shows 8 hex characters', async () => {
    const client = await openTestClient();
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    const status = await client.gateStatus(SUBMIT_ACTION_ID);
    if (!status.ok) throw new Error('no status');
    const chip = gate().getByText(/^Submission version /);
    expect(chip.textContent).toMatch(/^Submission version [0-9a-f]{8}$/);
    expect(chip.textContent).toBe(`Submission version ${status.value.contentHash.slice(0, 8)}`);
  });
});

describe('GG-19: leader required', () => {
  test('GG-19: gate stays closed without the leader', async () => {
    const client = await cleanClient();
    await approve(client, ['ben', 'chloe', 'theo']);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().getByText(approvalsLine(3, 3))).toBeTruthy();
    expect(gate().getByRole('status').textContent).toBe('Closed');
    expect(submit().disabled).toBe(true);
  });
});

describe('GG-20: blockers', () => {
  test('GG-20: blocker keeps Submit disabled with quorum met', async () => {
    const client = await openTestClient();
    await approve(client, ['ana', 'ben', 'chloe']);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().getByText(approvalsLine(3, 3, true))).toBeTruthy();
    expect(gate().getByText('Approvals 3/3 · leader approved')).toBeTruthy();
    expect(gate().getByText('META-01')).toBeTruthy();
    expect(gate().getByRole('status').textContent).toBe('Closed');
    expect(submit().disabled).toBe(true);
  });
});

describe('GG-21: open gate', () => {
  test('GG-21: gate opens with quorum and no blockers', async () => {
    const client = await cleanClient();
    await approve(client, ['ana', 'ben', 'theo']);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().getByRole('status').textContent).toBe('Open');
    expect(submit().disabled).toBe(false);
    expect(gate().queryByRole('list', { name: "Can't submit yet" })).toBeNull();
  });
});

describe('GG-22: agent approval', () => {
  test('GG-22: agent approval is refused and count unchanged', async () => {
    const client = await openTestClient();
    await approve(client, ['ben']);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try to approve as an agent' }));
    });
    const refusal = await screen.findAllByText('APPR-04');
    expect(refusal.length).toBeGreaterThan(0);
    expect(gate().getByText(approvalsLine(1, 3))).toBeTruthy();
  });
});

describe('GG-23: stale approvals', () => {
  test('GG-23: an edit shows a new fingerprint and marks earlier approvals stale', async () => {
    const client = await openTestClient();
    await approve(client, ['ana', 'ben']);
    const before = await client.gateStatus(SUBMIT_ACTION_ID);
    await client.workspace.reviseAction(client.humanIdentity('ben'), {
      actionId: SUBMIT_ACTION_ID,
      content: EDITED_COMMENT,
    });
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    const chip = gate()
      .getByText(/^Submission version /)
      .textContent?.replace('Submission version ', '');
    if (!before.ok) throw new Error('no status');
    expect(chip).not.toBe(before.value.contentHash.slice(0, 8));
    const li = (id: string): string | null =>
      gate()
        .getByRole('list', { name: 'Approvals' })
        .querySelector(`[data-person="${id}"]`)
        ?.getAttribute('data-state') ?? null;
    expect(li('ana')).toBe('stale');
    expect(li('ben')).toBe('stale');
    expect(li('chloe')).toBe('pending');
  });

  test('GG-24: while all approvals are stale the count is 0 of 4 and the gate is closed', async () => {
    const client = await cleanClient();
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().getByText(approvalsLine(0, 3))).toBeTruthy();
    expect(gate().getByRole('status').textContent).toBe('Closed');
  });
});

describe('GG-26: submit', () => {
  test('GG-26: submit shows receipt id and simulated notice', async () => {
    const client = await cleanClient();
    await approve(client, ['ana', 'ben', 'theo']);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    await act(async () => {
      fireEvent.click(submit());
    });
    const receipt = await gate().findByText(/^lms-sim-/);
    expect(receipt.textContent).toMatch(/^lms-sim-\S+$/);
    expect(gate().queryByText('Simulated, nothing left this browser')).toBeNull();
    expect(
      gate().getAllByText('Sends to Simulated LMS. Nothing leaves this browser.')
    ).toHaveLength(1);
    expect(gate().getByRole('status').textContent).toBe('Submitted');
    // VIS-09: after the one submission the Approve and Submit buttons are gone, not just greyed out.
    expect(gate().queryByRole('button', { name: 'Submit' })).toBeNull();
    expect(gate().queryByRole('button', { name: 'Approve' })).toBeNull();
  });
});

// Wednesday 9 January 2030, 10:00 in the runtime's local time zone.
const WED = new Date(2030, 0, 9, 10, 0, 0).getTime();

describe('GG-28: deadline', () => {
  test('GG-28: the deadline is shown in a time element with the ISO value', async () => {
    mountClient(await openTestClient(), { now: WED });
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(
      gate()
        .getByText((_text: string, el: Element | null) => el?.tagName === 'TIME')
        .getAttribute('datetime')
    ).toBe(nextFridayDeadline(WED));
  });
});

describe('GG-29: countdown', () => {
  test('GG-29: remaining time shows days, hours and minutes', async () => {
    mountClient(await openTestClient(), { now: WED });
    await screen.findByRole('region', { name: 'Submission gate' });
    // Wednesday 10:00 to Friday 23:59 local.
    expect(gate().getByRole('timer').textContent).toBe('2d 13h 59m left');
  });
});

describe('GG-30: past deadline', () => {
  test('GG-30: shows Past deadline after the deadline', async () => {
    mountClient(await openTestClient(), { now: Date.parse(DEADLINE) + 1, deadline: DEADLINE });
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().getByRole('timer').textContent).toBe('Past deadline');
  });
});

describe('GG-50: demo deadline is relative to now', () => {
  test('GG-50: with an injected clock the deadline is the next Friday 23:59 local and not 2035', async () => {
    mountClient(await openTestClient(), { now: WED });
    await screen.findByRole('region', { name: 'Submission gate' });
    const iso = gate()
      .getByText((_t: string, el: Element | null) => el?.tagName === 'TIME')
      .getAttribute('datetime') as string;
    const d = new Date(iso);
    expect([d.getDay(), d.getHours(), d.getMinutes()]).toEqual([5, 23, 59]);
    expect(d.getFullYear()).toBe(2030);
    expect(gate().getByRole('timer').textContent).not.toMatch(/\d{4}d/);
  });
});

describe('GG-25: approvals on the new version open the gate', () => {
  test('GG-25: after the one-word edit, new approvals on the new version open the gate', async () => {
    const { STORY } = await import('../../demo/story');
    const client = await openTestClient();
    await runStory(client, 7);
    const closed = await client.gateStatus(SUBMIT_ACTION_ID);
    if (!closed.ok) throw new Error(closed.error.message);
    expect(closed.value.approvedBy).toEqual([]);
    expect(closed.value.staleBy.length).toBe(3);
    expect(closed.value.allowed).toBe(false);

    const reapprove = STORY.find((s) => s.id === 'reapprove');
    const r = await reapprove?.run(client.workspace);
    expect(r?.ok).toBe(true);
    const open = await client.gateStatus(SUBMIT_ACTION_ID);
    if (!open.ok) throw new Error(open.error.message);
    expect(open.value.approvedBy.sort()).toEqual(['ana', 'ben', 'chloe']);
    expect(open.value.quorumMet).toBe(true);
    expect(open.value.blockers).toEqual([]);
    expect(open.value.allowed).toBe(true);

    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().getByRole('status').textContent).toBe('Open');
    expect(submit().disabled).toBe(false);
  });
});

describe('GG-38: the gate shows badges and one-line labels, not paragraphs', () => {
  test('GG-38: each blocker row is a rule badge plus a short label and the gate has no paragraph of prose', async () => {
    mountClient(await openTestClient());
    const list = await screen.findByRole('list', { name: "Can't submit yet" });
    const items = within(list).getAllByRole('listitem');
    expect(items.length).toBeGreaterThan(0);
    for (const li of items) {
      expect(li.querySelector('code.cb-badge')?.textContent).toMatch(/^[A-Z]+-\d+$/);
      const label = li.querySelector('.cb-rule-label')?.textContent ?? '';
      expect(label.split(/\s+/).length).toBeLessThanOrEqual(8);
      expect(label).not.toMatch(/[.!?]/);
    }
    const prose = Array.from(
      screen.getByRole('region', { name: 'Submission gate' }).querySelectorAll('p')
    ).filter((p) => (p.textContent ?? '').split(/\s+/).length > 12);
    expect(prose).toEqual([]);
  });
});
