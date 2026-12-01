// @vitest-environment happy-dom
// GG-85 to GG-91. The cause of each key moment is visible in Group Gate.
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { sha256Hasher } from '@crossbones/adapters/browser';
import type { Identity } from '@crossbones/adapters/browser';
import { appConfig } from '../app.config';
import { buildSeed } from '../demo/seed';
import { STORY } from '../demo/story';
import { mountApp, mountClient, openTestClient, runStory } from './test-support';

afterEach(cleanup);

const gate = (): ReturnType<typeof within> =>
  within(screen.getByRole('region', { name: 'Submission gate' }));

const human = (id: string): Identity => ({ id, type: 'human', principalId: id });
const agent = (id: string): Identity => ({ id: `${id}-agent`, type: 'agent', principalId: id });

describe("GG-85: Theo's one-word edit is visible", () => {
  test('GG-85: the comment shows "Thank you" struck and "Thanks" inserted', async () => {
    const client = await openTestClient();
    await runStory(client, 7);
    mountClient(client);
    const comment = await screen.findByLabelText('Submission comment text');
    expect(comment.querySelector('del')?.textContent).toBe('Thank you');
    expect(comment.querySelector('ins')?.textContent).toBe('Thanks');
  });

  test('GG-85: every "Changed after approval" row adds "1 word changed", Theo\'s row does not', async () => {
    const client = await openTestClient();
    await runStory(client, 7);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    for (const id of ['ana', 'ben', 'chloe']) {
      const row = gate()
        .getByRole('list', { name: 'Approvals' })
        .querySelector(`[data-person="${id}"]`);
      expect(row?.textContent).toContain('Changed after approval');
      expect(row?.textContent).toContain('1 word changed');
    }
    const theo = gate()
      .getByRole('list', { name: 'Approvals' })
      .querySelector('[data-person="theo"]');
    expect(theo?.textContent).not.toContain('word changed');
  });

  test('GG-85: before the edit and after the new approvals the comment has no marks', async () => {
    const before = await openTestClient();
    await runStory(before, 6);
    mountClient(before);
    const c1 = await screen.findByLabelText('Submission comment text');
    expect(c1.querySelector('del, ins')).toBeNull();
    cleanup();
    const after = await openTestClient();
    await runStory(after, 8);
    mountClient(after);
    const c2 = await screen.findByLabelText('Submission comment text');
    expect(c2.querySelector('del, ins')).toBeNull();
    expect(document.body.textContent).not.toContain('word changed');
  });
});

describe('GG-86: nothing is dated 2025 and the ledger speaks plainly', () => {
  const NOW = Date.UTC(2031, 4, 2, 12, 0, 0);

  test('GG-86: every seed event is dated shortly before now', () => {
    const seed = buildSeed(appConfig, sha256Hasher, NOW);
    expect(seed.length).toBeGreaterThan(0);
    for (const e of seed) {
      expect(e.timestamp).toBeLessThan(NOW);
      expect(e.timestamp).toBeGreaterThan(NOW - 24 * 3_600_000);
    }
    expect(buildSeed(appConfig, sha256Hasher, NOW)).toEqual(
      buildSeed(appConfig, sha256Hasher, NOW)
    );
  });

  test('GG-86: with proof on and the whole story run, no text shows 2025', async () => {
    const client = await openTestClient();
    await runStory(client, STORY.length);
    mountClient(client);
    await screen.findByRole('heading', { name: 'Group Gate' });
    expect(document.body.textContent).not.toMatch(/2025/);
  });

  test('GG-86: the ledger timeline uses plain event labels', async () => {
    await mountApp();
    const ledger = (await screen.findAllByRole('region', { name: 'Ledger' }))[0] as HTMLElement;
    expect(within(ledger).getAllByText('Rule learned').length).toBeGreaterThan(0);
    expect(within(ledger).getAllByText('Handoff sent').length).toBeGreaterThan(0);
    expect(within(ledger).queryByText('RuleLearned')).toBeNull();
  });
});

describe('GG-87: the card says what to do next', () => {
  test('GG-87: after a step the changed card shows "Press Next to continue"', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Group Gate' });
    expect(screen.queryByText('Press Next to continue')).toBeNull();
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      });
      const reset = screen.getByRole('button', { name: 'Reset' }) as HTMLButtonElement;
      await waitFor(() => expect(reset.disabled).toBe(false));
    }
    const hint = await screen.findByText('Press Next to continue');
    expect(hint.closest('[data-focus-key]')?.getAttribute('data-focus-key')).toBe('board');
    expect(screen.getAllByText('Press Next to continue')).toHaveLength(1);
  });

  test('GG-87: at the last step the hint is gone', async () => {
    const client = await openTestClient();
    await runStory(client, STORY.length);
    mountClient(client);
    await screen.findByRole('heading', { name: 'Group Gate' });
    expect(screen.queryByText('Press Next to continue')).toBeNull();
  });
});

describe('GG-88: Submitted looks different from Open', () => {
  test('GG-88: Open shows the open padlock, Submitted a closed padlock with a check', async () => {
    const open = await openTestClient();
    await runStory(open, 8);
    mountClient(open);
    await screen.findByRole('region', { name: 'Submission gate' });
    const openLock = document.querySelector('.cb-card .gg-lock');
    expect(openLock?.getAttribute('data-lock')).toBe('open');
    expect(openLock?.querySelector('[data-check]')).toBeNull();
    cleanup();
    const done = await openTestClient();
    await runStory(done, STORY.length);
    mountClient(done);
    await screen.findByRole('region', { name: 'Submission gate' });
    const lock = document.querySelector('.cb-card .gg-lock');
    expect(lock?.getAttribute('data-lock')).toBe('submitted');
    expect(lock?.querySelector('[data-check]')).toBeTruthy();
  });

  test('GG-88: once Submitted, Theo\'s row reads "Not needed" in neutral grey; before it reads "Pending"', async () => {
    const before = await openTestClient();
    await runStory(before, 8);
    mountClient(before);
    await screen.findByRole('region', { name: 'Submission gate' });
    const theoBefore = document.querySelector('[data-person="theo"].gg-avatar');
    expect(theoBefore?.textContent).toContain('Pending');
    cleanup();
    const done = await openTestClient();
    await runStory(done, STORY.length);
    mountClient(done);
    await screen.findByRole('region', { name: 'Submission gate' });
    const theo = document.querySelector('[data-person="theo"].gg-avatar') as HTMLElement;
    expect(theo.textContent).toContain('Not needed');
    expect(theo.textContent).not.toContain('Pending');
    const status = theo.querySelector('.cb-status') as HTMLElement;
    expect(status.getAttribute('data-tone')).toBe('neutral');
    // VIS-02/VIS-08: a member who is not needed gets the neutral icon.
    expect((status.querySelector('.cb-dot') as HTMLElement).getAttribute('data-icon-tone')).toBe(
      'neutral'
    );
  });
});

describe('GG-89: one vocabulary', () => {
  test('GG-89: the top bar reads "Scripted demo" and wide "Viewing as" is a group of buttons', async () => {
    await mountApp({ wide: true });
    const group = await screen.findByRole('group', { name: 'Viewing as' });
    expect(
      within(group)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['Ana', 'Ben', 'Chloe', 'Theo']);
    // VIS-07: one plain-text disclosure in the top bar instead of a badge in the stepper.
    expect(within(screen.getByRole('banner')).getByText('Scripted demo')).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'Demo steps' })).queryByText(/scripted demo/i)
    ).toBeNull();
    expect(screen.queryByLabelText('Acting as')).toBeNull();
  });

  test('GG-89: below 900 px "Viewing as" is a dropdown that switches the person', async () => {
    await mountApp({ wide: false });
    const select = (await screen.findByRole('combobox', {
      name: 'Viewing as',
    })) as HTMLSelectElement;
    expect(select.value).toBe('ana');
    await act(async () => {
      fireEvent.change(select, { target: { value: 'theo' } });
    });
    await waitFor(() =>
      expect(
        (screen.getByRole('combobox', { name: 'Viewing as' }) as HTMLSelectElement).value
      ).toBe('theo')
    );
  });
});

describe('GG-90: the agent is a separate chip, not a badge on the student', () => {
  test('GG-90: each person card has an "<Name>\'s AI" chip and the avatar has no AI badge', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Group Gate' });
    const strip = screen.getByRole('list', { name: 'Who is doing what' });
    expect(strip.querySelectorAll('.gg-agent-badge')).toHaveLength(0);
    for (const card of within(strip).getAllByRole('listitem')) {
      const name = card.querySelector('strong')?.textContent ?? '';
      const chip = within(card as HTMLElement).getByText(`${name}'s AI`);
      expect(chip.className).toContain('gg-agent-chip');
      expect(card.querySelector('.gg-person-avatar')?.textContent).toBe(name.slice(0, 1));
    }
  });
});

describe('GG-91: evidence says who added it', () => {
  test('GG-91: a person adds a link on Slides, an agent adds one on Demo video', async () => {
    const client = await openTestClient();
    await runStory(client, 3);
    const byPerson = await client.workspace.addEvidence(human('chloe'), 'r-slides', {
      type: 'link',
      url: 'https://example.com/by-person',
    });
    expect(byPerson.ok).toBe(true);
    const byAgent = await client.workspace.addEvidence(agent('theo'), 'r-video', {
      type: 'link',
      url: 'https://example.com/by-agent',
    });
    expect(byAgent.ok).toBe(true);
    mountClient(client);
    const slides = await screen.findByRole('article', { name: 'Rubric Slides' });
    expect(within(slides).getByText('Added by Chloe')).toBeTruthy();
    expect(within(slides).queryByText('Agent-reported')).toBeNull();
    const video = screen.getByRole('article', { name: 'Rubric Demo video' });
    expect(within(video).getByText('Agent-reported')).toBeTruthy();
    expect(within(video).queryByText(/^Added by/)).toBeNull();
  });

  test('GG-91: the seeded and story evidence added by owners reads "Added by <Name>"', async () => {
    const client = await openTestClient();
    await runStory(client, 4);
    mountClient(client);
    const report = await screen.findByRole('article', { name: 'Rubric Report' });
    expect(within(report).getByText('Added by Ben')).toBeTruthy();
    expect(screen.queryByText('Agent-reported')).toBeNull();
  });
});

describe('GG-96: gate rows show the status on one line and the change count under it', () => {
  test('GG-96: "Changed after approval" and "1 word changed" are separate lines in the same layout for every stale row', async () => {
    const client = await openTestClient();
    await runStory(client, 7);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    for (const id of ['ana', 'ben', 'chloe']) {
      const row = gate()
        .getByRole('list', { name: 'Approvals' })
        .querySelector(`[data-person="${id}"]`) as HTMLElement;
      const status = row.querySelector('[data-testid="row-status"]');
      const note = row.querySelector('[data-testid="row-note"]');
      expect(status?.textContent).toBe('Changed after approval');
      expect(note?.textContent).toBe('1 word changed');
      expect(note?.classList.contains('cb-muted')).toBe(true);
      expect(status?.parentElement).toBe(note?.parentElement);
    }
  });

  test('GG-96: the status text never wraps and the note sits on its own line', () => {
    const css = readFileSync(resolve(__dirname, 'theme.css'), 'utf8');
    expect(css).toMatch(/\.gg-status-line[^{]*\{[^}]*white-space:\s*nowrap/s);
    expect(css).toMatch(/\.gg-status-note[^{]*\{[^}]*display:\s*block/s);
  });
});
