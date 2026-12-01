// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { SUBMIT_ACTION_ID } from '../../app.config';
import { mountApp, mountClient, openTestClient, runStory } from '../test-support';

afterEach(cleanup);

const row = (name: string): HTMLElement => screen.getByRole('article', { name: `Rubric ${name}` });

describe('GG-13: rubric rows', () => {
  test('GG-13: board lists Report, Slides, Demo video, Peer review and Submission comment', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Rubric board' });
    const headings = screen
      .getAllByRole('article')
      .map((a) => within(a).getByRole('heading').textContent);
    // GG-51: the submission comment is listed first so the first scene shows it.
    expect(headings).toEqual([
      'Submission comment',
      'Report',
      'Slides',
      'Demo video',
      'Peer review',
    ]);
    expect(within(row('Slides')).getByText('Owner Chloe')).toBeTruthy();
    // GG-62: a row reads Needs evidence, Ready or Blocked, never Accepted while the gate is closed.
    expect(within(row('Report')).getByText('Ready')).toBeTruthy();
    expect(within(row('Slides')).getByText('Needs evidence')).toBeTruthy();
    expect(within(row('Submission comment')).getByText('Blocked')).toBeTruthy();
    expect(screen.queryByText('Accepted')).toBeNull();
  });
});

describe('GG-14: missing evidence', () => {
  test('GG-14: item without evidence is not counted and shows EVID badge', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Rubric board' });
    const slides = within(row('Slides'));
    expect(slides.getByText('EVID-01')).toBeTruthy();
    expect(slides.getByText('Not counted')).toBeTruthy();
    expect(within(row('Report')).queryByText('Not counted')).toBeNull();
  });
});

describe('GG-16: adding evidence', () => {
  test('GG-16: adding evidence shows a chip', async () => {
    const client = await openTestClient('chloe');
    mountClient(client);
    await screen.findByRole('region', { name: 'Rubric board' });
    fireEvent.change(screen.getByLabelText('Evidence link for Slides'), {
      target: { value: 'https://example.com/slides' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add link for Slides' }));
    });
    await waitFor(() => expect(within(row('Slides')).queryByText('Not counted')).toBeNull());
    const chip = within(row('Slides')).getByText('example.com/slides');
    expect(chip.getAttribute('title')).toBe('https://example.com/slides');
  });

  test('EVID-02: an invalid link is rejected with its rule badge', async () => {
    const client = await openTestClient('chloe');
    mountClient(client);
    await screen.findByRole('region', { name: 'Rubric board' });
    fireEvent.change(screen.getByLabelText('Evidence link for Slides'), {
      target: { value: 'ftp://nope' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add link for Slides' }));
    });
    expect(await within(row('Slides')).findByRole('alert')).toBeTruthy();
    expect(within(row('Slides')).getByText('Not counted')).toBeTruthy();
  });
});

describe('GG-08: flagged sentence', () => {
  test('GG-08: flagged sentence is highlighted with META badge', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Rubric board' });
    const card = within(row('Submission comment'));
    const mark = card.getByText("I've used 90% of my session limit.");
    expect(mark.tagName.toLowerCase()).toBe('mark');
    expect(card.getByText('META-01')).toBeTruthy();
    expect(card.getByText('Rewrite 0 of 2')).toBeTruthy();
    // The badge sits below the paragraph, not inside it.
    expect(mark.closest('p')?.textContent).not.toContain('META-01');
  });
});

describe('GG-10: rewrite count', () => {
  test('GG-10: asking the agent to rewrite raises the count out of 2', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Rubric board' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Ask agent to rewrite' }));
    });
    expect(await screen.findByText('Rewrite 1 of 2')).toBeTruthy();
  });
});

describe('GG-11: human decision', () => {
  test('GG-11: human decision control shows after 2 rewrites', async () => {
    const client = await openTestClient();
    await runStory(client, 2);
    mountClient(client);
    await screen.findByRole('region', { name: 'Rubric board' });
    expect(screen.getByText('Rewrite 2 of 2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ask agent to rewrite' })).toBeNull();
    const group = screen.getByRole('group', { name: 'Human decision' });
    // META-07: a reason is required.
    await act(async () => {
      fireEvent.click(within(group).getByRole('button', { name: 'Allow with reason' }));
    });
    expect(await within(row('Submission comment')).findByRole('alert')).toBeTruthy();
    fireEvent.change(within(group).getByLabelText('Reason for the decision'), {
      target: { value: 'Quoted from a tool log' },
    });
    await act(async () => {
      fireEvent.click(within(group).getByRole('button', { name: 'Allow with reason' }));
    });
    await screen.findByText('Allowed by human decision');
    expect(screen.queryByRole('group', { name: 'Human decision' })).toBeNull();
    const gate = within(screen.getByRole('region', { name: 'Submission gate' }));
    expect(gate.queryByText('AI note left in the text')).toBeNull();
  });
});

describe('GG-12: claim rejection', () => {
  test('GG-12: CLAIM rejection shows fix hint', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Rubric board' });
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      });
      await screen.findByText(`Step ${i + 1} of 9`);
    }
    const board = within(screen.getByRole('region', { name: 'Rubric board' }));
    const alert = await board.findByRole('alert');
    expect(within(alert).getByText('CLAIM-01')).toBeTruthy();
    expect(within(alert).getByText(/Say "Accepted"/)).toBeTruthy();
  });
});

describe('GG-27: receipt chip', () => {
  test('GG-27: receipt chip appears after submit', async () => {
    const client = await openTestClient();
    await runStory(client, 9);
    mountClient(client);
    await screen.findByRole('region', { name: 'Rubric board' });
    const list = within(row('Submission comment')).getByRole('list', {
      name: 'Evidence for Submission comment',
    });
    expect(within(list).getByText(/^lms-sim-/)).toBeTruthy();
    expect(within(list).getByText('EVID-07')).toBeTruthy();
    const events = await client.ledger();
    expect(events.ok && events.value.some((e) => e.type === 'ActionExecuted')).toBe(true);
    expect(SUBMIT_ACTION_ID).toBe('a-submit');
  });
});

describe('GG-23: edit comment', () => {
  test('GG-23: Ben edits the comment and the flagged sentence disappears', async () => {
    const client = await openTestClient('ben');
    mountClient(client);
    await screen.findByRole('region', { name: 'Rubric board' });
    fireEvent.click(screen.getByRole('button', { name: 'Edit comment' }));
    fireEvent.change(screen.getByLabelText('Edit comment text'), {
      target: { value: 'Hi Professor, the files are linked below.' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save edit' }));
    });
    await waitFor(() =>
      expect(within(row('Submission comment')).queryByText('META-01')).toBeNull()
    );
    expect(within(row('Submission comment')).getByText(/files are linked below/)).toBeTruthy();
  });
});

describe('GG-91: evidence added by a person', () => {
  test('GG-91: a link a person adds on a rubric row reads "Added by Chloe" and still counts', async () => {
    const client = await openTestClient('chloe');
    mountClient(client);
    await screen.findByRole('region', { name: 'Rubric board' });
    fireEvent.change(screen.getByLabelText('Evidence link for Slides'), {
      target: { value: 'https://example.com/slides' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add link for Slides' }));
    });
    await waitFor(() => expect(within(row('Slides')).queryByText('Not counted')).toBeNull());
    expect(within(row('Slides')).getByTestId('added-by').textContent).toBe('Added by Chloe');
    expect(within(row('Slides')).queryByTestId('agent-reported')).toBeNull();
    expect(within(row('Slides')).getByText('Ready')).toBeTruthy();
  });
});

describe('GG-32: status dot, rule badge and fingerprint chip', () => {
  test('GG-32: a row shows a status dot with one word and a rule badge', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Rubric board' });
    const slides = row('Slides');
    expect(slides.querySelector('.cb-status .cb-dot')).toBeTruthy();
    expect(slides.querySelector('.cb-status')?.textContent).toBe('Needs evidence');
    expect(within(slides).getByText('EVID-01')).toBeTruthy();
  });

  test('GG-32: a file hash shows as an 8-character fingerprint chip', async () => {
    const client = await openTestClient();
    await runStory(client, 4);
    mountClient(client);
    await screen.findByRole('region', { name: 'Rubric board' });
    const chip = row('Peer review').querySelector('code.cb-chip');
    expect(chip?.textContent).toMatch(/^File hash [0-9a-f]{8}$/);
  });

  test('GG-32: the page uses the system UI font stack, a 14px base and 600 weight titles', () => {
    const tokens = readFileSync(resolve(__dirname, '../../../skeleton/ui/src/tokens.css'), 'utf8');
    expect(tokens).toMatch(/--cb-font-size-base:\s*14px/);
    expect(tokens).toMatch(/--cb-weight-bold:\s*600/);
    expect(tokens).toMatch(/--cb-font:\s*system-ui/);
    const shared = readFileSync(resolve(__dirname, '../../../skeleton/ui/src/styles.css'), 'utf8');
    expect(shared).toMatch(/font: var\(--cb-font-size-base\)/);
    expect(shared).toMatch(/font-weight:\s*var\(--cb-weight-bold\)/);
  });
});
