// @vitest-environment happy-dom
// DUO-69 to DUO-76. The cause of each key moment is visible in Duo Relay.
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { sha256Hasher } from '@crossbones/adapters/browser';
import type { Identity } from '@crossbones/adapters/browser';
import { appConfig } from '../app.config';
import { buildSeed } from '../demo/seed';
import { STORY } from '../demo/story';
import { mountApp } from './test-support';

afterEach(cleanup);

async function next(): Promise<void> {
  await screen.findByRole('heading', { name: 'Duo Relay' });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  });
  const reset = screen.getByRole('button', { name: 'Reset' }) as HTMLButtonElement;
  await waitFor(() => expect(reset.disabled).toBe(false));
}

const human = (id: string): Identity => ({ id, type: 'human', principalId: id });
const agent = (id: string): Identity => ({ id: `${id}-agent`, type: 'agent', principalId: id });

describe("DUO-69: Jun's one-line edit is visible", () => {
  test('DUO-69: after Jun edits, the email shows "30" struck and "45" inserted and "1 word changed"', async () => {
    await mountApp({ steps: 8, viewer: 'jun' });
    const card = await screen.findByRole('article', { name: /^Waiting Email to Dana/ });
    const text = within(card).getByTestId('action-text');
    expect(text.querySelector('del')?.textContent).toBe('30');
    expect(text.querySelector('ins')?.textContent).toBe('45');
    expect(within(card).getByTestId('stale-state').textContent).toContain('1 word changed');
  });

  test('DUO-69: Mina sees the same change on the card she must approve again', async () => {
    await mountApp({ steps: 8, viewer: 'mina' });
    const card = await screen.findByRole('article', { name: /^Approval Email to Dana/ });
    const text = within(card).getByTestId('action-text');
    expect(text.querySelector('del')?.textContent).toBe('30');
    expect(text.querySelector('ins')?.textContent).toBe('45');
    expect(within(card).getByTestId('stale-state').textContent).toContain('1 word changed');
  });

  test('DUO-69: before the edit and after the new approval the text has no marks', async () => {
    await mountApp({ steps: 7, viewer: 'mina' });
    const before = await screen.findByRole('article', { name: /^Approval Email to Dana/ });
    expect(before.querySelector('del, ins')).toBeNull();
    cleanup();
    await mountApp({ steps: 9, viewer: 'mina' });
    await screen.findByRole('heading', { name: 'Duo Relay' });
    expect(document.querySelector('[data-testid="action-text"] del')).toBeNull();
  });
});

describe('DUO-70: the fingerprint chip tells the truth', () => {
  test('DUO-70: a message still New reads "Fingerprint · <fp>", not "Read in full"', async () => {
    const { client } = await mountApp({ steps: 1, viewer: 'jun' });
    const snap = await client.snapshot();
    if (!snap.ok) throw new Error('no snapshot');
    const weekly = snap.value.handoffs.find((h) => h.summary === 'Weekly update');
    expect(weekly?.state).toBe('New');
    const list = await screen.findByRole('list', { name: 'Relay thread' });
    expect(within(list).getByText(`Fingerprint · ${weekly?.fingerprint}`)).toBeTruthy();
    expect(within(list).queryByText(/^Read in full/)).toBeNull();
  });

  test('DUO-70: a request Mina\'s counterpart accepted after reading every part reads "Read in full · <fp>"', async () => {
    const { client } = await mountApp({ steps: 3, viewer: 'mina' });
    const snap = await client.snapshot();
    if (!snap.ok) throw new Error('no snapshot');
    const req = snap.value.handoffs.find((h) => h.summary === 'Pilot terms request');
    expect(req?.state).toBe('Accepted');
    const list = await screen.findByRole('list', { name: 'Relay thread' });
    expect(within(list).getByText(`Read in full · ${req?.fingerprint}`)).toBeTruthy();
  });
});

describe('DUO-71: nothing is dated 2025', () => {
  const NOW = Date.UTC(2031, 4, 2, 12, 0, 0);

  test('DUO-71: every seed event is dated shortly before now', () => {
    const seed = buildSeed(appConfig, sha256Hasher, NOW);
    expect(seed.length).toBeGreaterThan(0);
    for (const e of seed) {
      expect(e.timestamp).toBeLessThan(NOW);
      expect(e.timestamp).toBeGreaterThan(NOW - 24 * 3_600_000);
    }
  });

  test('DUO-71: the same now gives the same seed', () => {
    expect(buildSeed(appConfig, sha256Hasher, NOW)).toEqual(
      buildSeed(appConfig, sha256Hasher, NOW)
    );
  });

  test('DUO-71: with proof on and the whole story run, no text shows 2025', async () => {
    await mountApp({ steps: STORY.length, viewer: 'mina' });
    await screen.findByRole('heading', { name: 'Duo Relay' });
    expect(document.body.textContent).not.toMatch(/2025/);
    expect(screen.getAllByRole('region', { name: 'Ledger' }).length).toBeGreaterThan(0);
  });
});

describe("DUO-72: Mina's AI has opened Jun's messages by the end", () => {
  test('DUO-72: no handoff is New and no status says "hasn\'t opened it" after the last step', async () => {
    const { client } = await mountApp({ steps: STORY.length, viewer: 'jun' });
    const snap = await client.snapshot();
    if (!snap.ok) throw new Error('no snapshot');
    expect(snap.value.handoffs.filter((h) => h.state === 'New')).toEqual([]);
    await screen.findByRole('list', { name: 'Relay thread' });
    expect(document.body.textContent).not.toContain("hasn't opened it");
    cleanup();
    await mountApp({ steps: STORY.length, viewer: 'mina' });
    await screen.findByRole('list', { name: 'Relay thread' });
    expect(
      within(screen.getByRole('list', { name: 'Relay thread' })).queryByText('New')
    ).toBeNull();
  });

  test('DUO-72: the weekly update and the checklist are opened by the request step, not before', async () => {
    const { client } = await mountApp({ steps: 2, viewer: 'jun' });
    const before = await client.snapshot();
    if (!before.ok) throw new Error('no snapshot');
    expect(
      before.value.handoffs.filter((h) => h.toPrincipal === 'mina').every((h) => h.state === 'New')
    ).toBe(true);
    cleanup();
    const after = await mountApp({ steps: 3, viewer: 'jun' });
    const snap = await after.client.snapshot();
    if (!snap.ok) throw new Error('no snapshot');
    for (const summary of ['Weekly update', 'Launch checklist']) {
      expect(snap.value.handoffs.find((h) => h.summary === summary)?.state).toBe('Accepted');
    }
  });
});

describe('DUO-73: the card says what to do next', () => {
  test('DUO-73: after a step the changed card shows "Press Next to continue"; at step 0 and at the end it does not', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Duo Relay' });
    expect(screen.queryByText('Press Next to continue')).toBeNull();
    await next();
    const hint = await screen.findByText('Press Next to continue');
    expect(hint.closest('[data-focus-key]')?.getAttribute('data-focus-key')).toMatch(/^handoff:/);
    expect(screen.getAllByText('Press Next to continue')).toHaveLength(1);
  });

  test('DUO-73: at the last step the hint is gone', async () => {
    await mountApp({ steps: STORY.length });
    await screen.findByRole('heading', { name: 'Duo Relay' });
    expect(screen.queryByText('Press Next to continue')).toBeNull();
  });
});

describe('DUO-74: one vocabulary', () => {
  test('DUO-74: wide, "Viewing as" is a group of two buttons and the top bar reads "Scripted demo"', async () => {
    await mountApp({ wide: true });
    const group = await screen.findByRole('group', { name: 'Viewing as' });
    expect(
      within(group)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['Mina', 'Jun']);
    expect(screen.queryByRole('group', { name: 'Viewer' })).toBeNull();
    // VIS-07: one plain-text disclosure in the top bar instead of a badge in the stepper.
    expect(within(screen.getByRole('banner')).getByText('Scripted demo')).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'Demo steps' })).queryByText(/scripted demo/i)
    ).toBeNull();
  });

  test('DUO-74: below 900 px "Viewing as" is a dropdown that switches the viewer', async () => {
    await mountApp({ wide: false });
    const select = (await screen.findByRole('combobox', {
      name: 'Viewing as',
    })) as HTMLSelectElement;
    expect(select.value).toBe('jun');
    await act(async () => {
      fireEvent.change(select, { target: { value: 'mina' } });
    });
    await waitFor(() =>
      expect(
        (screen.getByRole('combobox', { name: 'Viewing as' }) as HTMLSelectElement).value
      ).toBe('mina')
    );
  });
});

// VIS-05 replaces DUO-75: an empty section has no sentence; its link shows a count of 0.
describe('VIS-05: empty sections hold no sentence', () => {
  test('VIS-05: at step 0 Thread and Needs you have no empty-state sentence and their links count 0', async () => {
    await mountApp({ wide: true });
    const thread = await screen.findByRole('region', { name: 'Thread' });
    expect(within(thread).queryByText(/appear here/)).toBeNull();
    const needs = screen.getByRole('region', { name: 'Needs you' });
    expect(within(needs).queryByText(/appear here/)).toBeNull();
    expect(within(needs).queryByText('Nothing needs you right now.')).toBeNull();
    const nav = screen.getByRole('navigation', { name: 'Sections' });
    expect(within(nav).getByRole('link', { name: /^Thread/ }).textContent).toBe('Thread0');
    expect(within(nav).getByRole('link', { name: /^Approvals/ }).textContent).toBe('Approvals0');
  });

  test('VIS-05: once the thread has a message its link counts it', async () => {
    await mountApp({ steps: 1, wide: true });
    await screen.findByRole('heading', { name: 'Duo Relay' });
    const nav = screen.getByRole('navigation', { name: 'Sections' });
    expect(within(nav).getByRole('link', { name: /^Thread/ }).textContent).toBe('Thread1');
  });
});

describe('DUO-76: evidence says who added it', () => {
  test('DUO-76: a link added by a person reads "Added by Mina", one added by an agent "Agent-reported"', async () => {
    const { client } = await mountApp({ steps: 3, viewer: 'jun' });
    const snap = await client.snapshot();
    if (!snap.ok) throw new Error('no snapshot');
    const weekly = snap.value.handoffs.find((h) => h.summary === 'Weekly update');
    if (!weekly) throw new Error('no weekly update');
    const ws = client.workspace;
    const byPerson = await ws.addEvidence(human('mina'), weekly.id, {
      type: 'link',
      url: 'https://example.com/by-person',
    });
    expect(byPerson.ok).toBe(true);
    const byAgent = await ws.addEvidence(agent('mina'), weekly.id, {
      type: 'link',
      url: 'https://example.com/by-agent',
    });
    expect(byAgent.ok).toBe(true);
    await screen.findByRole('heading', { name: 'Duo Relay' });
    // Switching the viewer refreshes the screen, then the weekly update is opened.
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('group', { name: 'Viewing as' })).getByRole('button', {
          name: 'Mina',
        })
      );
    });
    const item = await screen.findByRole('button', { name: /Weekly update/ });
    await act(async () => {
      fireEvent.click(item);
    });
    const list = within(await screen.findByRole('list', { name: 'Evidence' }));
    const rows = list.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('Added by Mina');
    expect(rows[0]?.textContent).not.toContain('Agent-reported');
    expect(rows[1]?.textContent).toContain('Agent-reported');
  });
});
