// @vitest-environment happy-dom
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { SUBMIT_ACTION_ID } from '../app.config';
import { mountClient, openTestClient, runStory } from './test-support';

afterEach(cleanup);

const gate = (): ReturnType<typeof within> =>
  within(screen.getByRole('region', { name: 'Submission gate' }));

describe('GG-68: the gate panel lists each reason once', () => {
  test('GG-68: "Can\'t submit yet" sits under Approve and Submit with one row per reason and a chip', async () => {
    mountClient(await openTestClient());
    await screen.findByRole('region', { name: 'Submission gate' });
    const heading = gate().getByRole('heading', { name: "Can't submit yet" });
    const submit = gate().getByRole('button', { name: 'Submit' });
    expect(submit.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const list = gate().getByRole('list', { name: "Can't submit yet" });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(5);
    expect(within(list).getByText('AI note left in the text')).toBeTruthy();
    expect(within(list).getByText('META-01')).toBeTruthy();
    expect(within(list).getAllByText('EVID-01')).toHaveLength(3);
    expect(within(list).getByText('Needs 3 approvals including the leader')).toBeTruthy();
  });

  test('POLICY-04: the quorum row carries POLICY-04 (quorum k of n), not POLICY-01', async () => {
    mountClient(await openTestClient());
    await screen.findByRole('region', { name: 'Submission gate' });
    const list = gate().getByRole('list', { name: "Can't submit yet" });
    const row = within(list)
      .getAllByRole('listitem')
      .find((r) =>
        r.textContent?.includes('Needs 3 approvals including the leader')
      ) as HTMLElement;
    expect(within(row).getByText('POLICY-04')).toBeTruthy();
    expect(within(row).queryByText('POLICY-01')).toBeNull();
  });

  test('GG-68: there is no "Submit is disabled" sentence and the Submission version card keeps only the fingerprint', async () => {
    mountClient(await openTestClient());
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(screen.queryByText(/Submit is disabled/)).toBeNull();
    const bundle = gate()
      .getByText(/^Submission version /)
      .closest('.cb-card') as HTMLElement;
    expect(bundle.textContent).toMatch(/^Submission version [0-9a-f]{8}$/);
    expect(bundle.querySelector('.cb-rule, .cb-badge, ul')).toBeNull();
    expect(bundle.textContent).not.toContain('No blockers');
  });

  test('GG-68: one line under the buttons says where Submit sends and that nothing leaves the browser', async () => {
    mountClient(await openTestClient());
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(
      gate().getAllByText('Sends to Simulated LMS. Nothing leaves this browser.')
    ).toHaveLength(1);
    expect(screen.queryByText('Simulated LMS Connector')).toBeNull();
  });

  test('GG-68: Submit points at the reasons list as its explanation', async () => {
    mountClient(await openTestClient());
    await screen.findByRole('region', { name: 'Submission gate' });
    const submit = gate().getByRole('button', { name: 'Submit' });
    const why = document.getElementById(submit.getAttribute('aria-describedby') ?? '');
    expect(why?.getAttribute('aria-label') ?? why?.textContent).toContain("Can't submit yet");
  });
});

describe('GG-71: the simulated notice shows once in the gate panel', () => {
  test('GG-71: after Submit the gate shows the Simulated LMS line once and no second notice', async () => {
    const client = await openTestClient();
    await runStory(client, 9);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    await gate().findByText(/^lms-sim-/);
    expect(
      gate().getAllByText('Sends to Simulated LMS. Nothing leaves this browser.')
    ).toHaveLength(1);
    expect(gate().queryByText('Simulated, nothing left this browser')).toBeNull();
  });
});

describe('UIL-09: a submitted gate has nothing red', () => {
  test('UIL-09: after Submit the receipt is done-toned, GATE-05 is info-toned and no blocked tone is left', async () => {
    const client = await openTestClient();
    await runStory(client, 9);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    const panel = screen.getByRole('region', { name: 'Submission gate' });
    expect(panel.getAttribute('data-state')).toBe('submitted');
    expect(panel.querySelector('[data-tone="blocked"]')).toBeNull();
    expect(panel.querySelector('[data-tone="done"]')?.textContent).toContain('EVID-07');
    const info = panel.querySelector('[data-tone="info"]');
    expect(info?.textContent).toContain("Submitted once. It can't be sent twice.");
    expect(info?.textContent).toContain('GATE-05');
    expect(panel.textContent).not.toContain('Already sent');
    // Ben's earlier approval is still stale, shown neutral.
    const stale = panel.querySelectorAll('[data-state="stale"]');
    for (const s of stale) expect(s.querySelector('[data-tone="blocked"]')).toBeNull();
  });

  test('UIL-09: the receipt on the Submission comment row has the done tone', async () => {
    const client = await openTestClient();
    await runStory(client, 9);
    mountClient(client);
    const list = await screen.findByRole('list', { name: 'Evidence for Submission comment' });
    expect(list.querySelector('[data-tone="done"]')?.textContent).toContain('EVID-07');
    expect(list.querySelector('[data-tone="blocked"]')).toBeNull();
    expect(SUBMIT_ACTION_ID).toBeTruthy();
  });
});

describe('GG-69, GG-79: the compact gate summary is one line', () => {
  test('GG-69: lock, "Closed", then the counter words "Approvals 0/3 · leader required" (GG-79)', async () => {
    mountClient(await openTestClient(), { wide: false });
    await screen.findByRole('heading', { name: 'Group Gate' });
    const bar = document.querySelector('.gg-gatebar') as HTMLElement;
    expect(bar.querySelector('svg')).toBeTruthy();
    expect(bar.querySelector('strong')?.textContent).toBe('Closed');
    expect(bar.textContent).toBe('ClosedApprovals 0/3 · leader required');
    expect(bar.textContent).not.toContain('Gate');
  });

  test('GG-69: the summary does not wrap', async () => {
    const css = (await import('node:fs')).readFileSync(
      (await import('node:path')).resolve(__dirname, 'theme.css'),
      'utf8'
    );
    expect(/\.gg-gatebar\s*\{[^}]*white-space:\s*nowrap/.test(css)).toBe(true);
  });

  test('GG-69: Open and Submitted follow the same pattern', async () => {
    const client = await openTestClient();
    await runStory(client, 9);
    mountClient(client, { wide: false });
    await screen.findByRole('heading', { name: 'Group Gate' });
    const bar = document.querySelector('.gg-gatebar') as HTMLElement;
    expect(bar.querySelector('strong')?.textContent).toBe('Submitted');
    expect(bar.textContent).toContain('Approvals 3/3 · leader approved');
  });
});
