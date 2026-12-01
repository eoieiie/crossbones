// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { LEADER_ID, QUORUM_K, appConfig, labels, relationshipRule, rubric } from '../app.config';
import { STORY } from '../demo/story';
import { formatDeadline } from './countdown';
import { rubricStatus } from './gate-view';
import { approvalsLine } from './screens/SubmissionGatePanel';
import { SCRIPTED_NOTE } from './screens/MemberLanes';
import { mountApp, mountClient, openTestClient, runStory } from './test-support';

afterEach(cleanup);

const gate = (): ReturnType<typeof within> =>
  within(screen.getByRole('region', { name: 'Submission gate' }));

describe('GG-61: subtitle, scripted note and one counter line', () => {
  test('GG-61: the subtitle sits under the app name and the note says each AI agent is scripted', async () => {
    await mountApp();
    const subtitle = await screen.findByTestId('subtitle');
    expect(subtitle.textContent).toBe(
      'Four students, four AIs. Nothing is submitted until three of you, including the leader, approve the same final version.'
    );
    expect(labels.subtitle).toBe(subtitle.textContent);
    // VIS-11: the app name is in the top bar; the subtitle opens the main column under it.
    expect(screen.getByRole('banner').textContent).toContain('Group Gate');
    expect(subtitle.parentElement?.tagName).toBe('MAIN');
    expect(subtitle.previousElementSibling).toBeNull();
    // VIS-07: the scripted note moved to the top bar as "Scripted demo".
    expect(screen.queryByText(SCRIPTED_NOTE)).toBeNull();
    expect(within(screen.getByRole('banner')).getByText('Scripted demo')).toBeTruthy();
  });

  test('GG-61: the gate has one counter line, "Approvals 0/3 · leader required"', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(approvalsLine(0, 3)).toBe('Approvals 0/3 · leader required');
    expect(gate().getAllByLabelText('Approved count')).toHaveLength(1);
    expect(gate().getByText('Approvals 0/3 · leader required')).toBeTruthy();
    expect(gate().queryByText('3 of 4 approvals incl. leader')).toBeNull();
    expect(QUORUM_K).toBe(3);
  });

  test('GG-70: once the quorum is met the counter reads "Approvals 3/3 · leader approved"', () => {
    expect(approvalsLine(3, 3, true)).toBe('Approvals 3/3 · leader approved');
    expect(approvalsLine(2, 3, false)).toBe('Approvals 2/3 · leader required');
  });

  test('GG-61: a fourth approval reads "Approvals 4 (3 needed) · leader required"', () => {
    expect(approvalsLine(4, 3)).toBe('Approvals 4 (3 needed) · leader required');
  });

  test('GG-61: Approve and Submit come right after the counter, before the submission version and the deadline', async () => {
    await mountApp();
    const panel = await screen.findByRole('region', { name: 'Submission gate' });
    const cards = [...panel.children].filter((c) => c.classList.contains('cb-card'));
    expect(cards[0]?.textContent).toContain('Approvals 0/3');
    expect(cards[1]?.querySelector('.gg-actions')).toBeTruthy();
    expect(cards[2]?.textContent).toContain('Submission version');
  });
});

describe('GG-62: rubric items and people use working words', () => {
  test('GG-62: a row without evidence needs evidence, a row with evidence is ready, a flagged row is blocked', () => {
    expect(rubricStatus({ evidenceCount: 0 })).toBe('Needs evidence');
    expect(rubricStatus({ evidenceCount: 1 })).toBe('Ready');
    expect(rubricStatus({ evidenceCount: 1, blocked: true })).toBe('Blocked');
  });

  test('GG-62: no rubric row reads Accepted or Done while the gate is closed', async () => {
    await mountApp();
    const board = await screen.findByRole('region', { name: 'Rubric board' });
    expect(board.textContent).not.toMatch(/Accepted|Done|New/);
    expect(gate().getByRole('status').textContent).toBe('Closed');
  });

  test('GG-62: people show what they are working on', async () => {
    await mountApp();
    const strip = await screen.findByRole('list', { name: 'Who is doing what' });
    const cards = within(strip).getAllByRole('listitem');
    expect(cards[0]?.textContent).toContain('Working on Peer review');
    expect(cards[1]?.textContent).toContain('Finished Report');
    expect(cards[2]?.textContent).toContain('Working on Slides');
    expect(cards[3]?.textContent).toContain('Working on Demo video');
    expect(strip.textContent).not.toMatch(/Accepted|New/);
  });
});

describe('GG-63: the agent control lives in the console and the refusal sits on its person', () => {
  test('GG-63: the gate has no "Try to approve as an agent" button; the console has it', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().queryByRole('button', { name: 'Try to approve as an agent' })).toBeNull();
    const consoleEl = screen.getByRole('region', { name: 'Act as an agent' });
    expect(
      within(consoleEl).getByRole('button', { name: 'Try to approve as an agent' })
    ).toBeTruthy();
  });

  test("GG-63: the refusal is shown on the acting person's row with its rule ID", async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Submission gate' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try to approve as an agent' }));
    });
    const refusal = await screen.findByTestId('agent-refusal');
    expect(refusal.closest('li')?.getAttribute('data-person')).toBe('ana');
    expect(refusal.textContent).toContain('APPR-04');
    expect(refusal.textContent).toContain('AI agents cannot approve');
    expect(screen.getAllByTestId('agent-refusal')).toHaveLength(1);
  });

  test('GG-63: a refused completion claim is shown on the Submission comment row', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Rubric board' });
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      });
      await screen.findByText(`Step ${i + 1} of 9`);
    }
    const row = screen.getByRole('article', { name: 'Rubric Submission comment' });
    const alert = await within(row).findByRole('alert');
    expect(within(alert).getByText("Blocked a false 'sent'")).toBeTruthy();
    expect(within(alert).getByText('CLAIM-01')).toBeTruthy();
  });
});

describe('GG-64: the shared stepper', () => {
  test('GG-64: the stepper is right under the header and starts at "Step 0 of 9 · ready"', async () => {
    await mountApp();
    const header = await screen.findByRole('banner');
    // VIS-11: the demo bar is the row right under the top bar; the stepper opens it.
    const bar = header.nextElementSibling;
    expect(bar?.className).toContain('cb-frame-demo');
    expect(bar?.firstElementChild?.getAttribute('aria-label')).toBe('Demo steps');
    expect(screen.getByTestId('step-counter').textContent).toBe('Step 0 of 9 · ready');
  });

  test('GG-64: after a step the caption of that step is shown and Back is on', async () => {
    await mountApp();
    await screen.findByRole('banner');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    });
    await screen.findByText('Step 1 of 9');
    expect(screen.getByTestId('step-caption').textContent).toBe(
      "Just now: Theo's AI read the gate"
    );
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Back' }) as HTMLButtonElement).disabled).toBe(
        false
      )
    );
  });

  test('GG-64: every story step has a caption', () => {
    for (const s of STORY) expect(s.caption.length).toBeGreaterThan(5);
  });
});

describe('GG-65: Theo, and evidence a student would have', () => {
  test('GG-65: the fourth student is Theo and no person is called Dev', () => {
    expect(appConfig.people.map((p) => p.name)).toEqual(['Ana', 'Ben', 'Chloe', 'Theo']);
    expect(relationshipRule.owner).toBe('theo');
    expect(rubric.some((r) => r.owner === 'theo')).toBe(true);
  });

  test('GG-65: the Viewing as menu lists Theo', async () => {
    await mountApp({ wide: false });
    const select = (await screen.findByRole('combobox', {
      name: 'Viewing as',
    })) as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual(['Ana', 'Ben', 'Chloe', 'Theo']);
  });

  test('GG-65: seeded and story evidence are links or files, never commands', async () => {
    const client = await openTestClient();
    await runStory(client, STORY.length);
    const snap = await client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const types = snap.value.handoffs.flatMap((h) => h.evidence.map((e) => e.type));
    expect(types.length).toBeGreaterThan(0);
    for (const t of types) expect(['link', 'file', 'connector_receipt']).toContain(t);
    const text = JSON.stringify(snap.value.handoffs);
    expect(text).not.toContain('npm ');
  });

  test('GG-65: the leader is still Ana', () => {
    expect(LEADER_ID).toBe('ana');
  });
});

describe('GG-66: plain language first, codes second', () => {
  test('GG-66: blockers read in words with the code beside them', async () => {
    await mountApp();
    const blockers = await screen.findByRole('list', { name: "Can't submit yet" });
    expect(within(blockers).getByText('AI note left in the text')).toBeTruthy();
    expect(within(blockers).getByText('META-01')).toBeTruthy();
    expect(within(blockers).getByText('Slides needs a link or file')).toBeTruthy();
    expect(within(blockers).getAllByText('EVID-01')).toHaveLength(3);
  });

  test('GG-66: the submission receipt id is behind Details and the chip explains the fingerprint', async () => {
    const client = await openTestClient();
    await runStory(client, STORY.length);
    mountClient(client);
    const panel = await screen.findByRole('region', { name: 'Submission gate' });
    const code = await within(panel).findByText(/^lms-sim-/);
    expect(code.closest('details')?.open).toBe(false);
    const chip = within(panel).getByText(/^Submission version /);
    expect(chip.getAttribute('title')).toContain('first 8 characters of the text');
  });
});

describe('GG-67: dates use en-US in the viewer time zone', () => {
  test('GG-67: the deadline is formatted as en-US whatever the machine locale is', () => {
    expect(formatDeadline('2030-01-10T12:00:00.000Z')).toMatch(
      /^Jan (9|10|11), 2030, \d{1,2}:\d{2}\s?(AM|PM)$/
    );
  });

  test('GG-67: the deadline on screen is en-US', async () => {
    await mountApp({
      deadline: '2030-01-10T12:00:00.000Z',
      now: Date.parse('2030-01-01T00:00:00Z'),
    });
    const time = await screen.findByText(/^Jan (9|10|11), 2030/);
    expect(time.tagName.toLowerCase()).toBe('time');
  });
});
