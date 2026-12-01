// @vitest-environment happy-dom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { mountApp } from './test-support';
import { SCRIPTED_NOTE } from './screens/MemberLanes';

afterEach(cleanup);

const css = readFileSync(resolve(__dirname, 'theme.css'), 'utf8');
const shared = readFileSync(resolve(__dirname, '../../skeleton/ui/src/styles.css'), 'utf8');
const tokens = readFileSync(resolve(__dirname, '../../skeleton/ui/src/tokens.css'), 'utf8');
const themeToken = (name: string): string | undefined =>
  new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css)?.[1]?.toLowerCase();
const tokensToken = (name: string): string | undefined =>
  new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(tokens)?.[1]?.toLowerCase();

describe('GG-31: theme', () => {
  test('GG-31: theme defines the bone palette and teal accent', () => {
    expect(tokensToken('cb-bg')).toBe('#ffffff');
    expect(tokensToken('cb-subtle')).toBe('#f5f6f8');
    expect(tokensToken('cb-line')).toBe('#d7dce2');
    expect(tokensToken('cb-text')).toBe('#1b1f24');
    expect(tokensToken('cb-muted')).toBe('#5c6570');
    expect(themeToken('cb-accent')).toBe('#0e7468');
    expect(themeToken('cb-accent-text')).toBe('#ffffff');
  });
});

describe('GG-33: mark', () => {
  test('GG-33: crossed bones mark is an inline svg', async () => {
    const { container } = await mountApp();
    await screen.findByRole('heading', { name: 'Group Gate' });
    const mark = screen.getByRole('img', { name: 'Crossbones' });
    expect(mark.tagName.toLowerCase()).toBe('svg');
    expect(container.querySelectorAll('header svg')).toHaveLength(1);
  });
});

describe('GG-34: tap targets', () => {
  test('GG-34: buttons and tabs have a 44px minimum size', () => {
    expect(shared).toMatch(/\.cb-btn\s*{[^}]*min-height:\s*44px;\s*min-width:\s*96px/);
    expect(shared).toMatch(/\.cb-tab\s*{[^}]*min-height:\s*44px/);
    expect(shared).toMatch(/\.cb-segments button\s*{[^}]*min-height:\s*44px/);
  });
});

describe('GG-37: keyboard', () => {
  test('GG-37: controls are keyboard reachable', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Group Gate' });
    for (const el of screen.getAllByRole('button')) {
      expect(el.getAttribute('tabindex')).not.toBe('-1');
    }
    expect(shared).toMatch(
      /(^|\n):focus-visible\s*\{[^}]*outline:\s*var\(--cb-focus-width\) solid var\(--cb-accent\)/
    );
  });
});

describe('GG-39: scripted agents', () => {
  test('GG-39: the page says once that the agents are scripted, in the top bar', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Group Gate' });
    // VIS-07: one plain-text "Scripted demo" in the top bar replaces the note under the strip.
    expect(within(screen.getByRole('banner')).getAllByText('Scripted demo')).toHaveLength(1);
    expect(screen.queryByText(SCRIPTED_NOTE)).toBeNull();
    const strip = screen.getByRole('list', { name: 'Who is doing what' });
    expect(within(strip).queryByText(/scripted demo agent/)).toBeNull();
  });
});

describe('GG-52: people strip', () => {
  test('GG-52: four avatars with name, role, task status and an AI chip on each', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Group Gate' });
    const strip = screen.getByRole('list', { name: 'Who is doing what' });
    const cards = within(strip).getAllByRole('listitem');
    expect(cards).toHaveLength(4);
    expect(within(cards[0] as HTMLElement).getByText('Ana')).toBeTruthy();
    expect(within(cards[0] as HTMLElement).getByText(/leader/)).toBeTruthy();
    expect(within(cards[0] as HTMLElement).getByText(/^(Working on|Finished) /)).toBeTruthy();
    expect(strip.querySelectorAll('.gg-agent-chip')).toHaveLength(4);
  });
});

describe('GG-35: layout', () => {
  test('GG-35: at a narrow width the board and the gate are tabs', async () => {
    await mountApp({ wide: false });
    await screen.findByRole('heading', { name: 'Group Gate' });
    expect(screen.getByRole('tab', { name: 'Rubric board' }).getAttribute('aria-selected')).toBe(
      'true'
    );
    expect(screen.queryByRole('region', { name: 'Submission gate' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Submission gate' }));
    expect(await screen.findByRole('region', { name: 'Submission gate' })).toBeTruthy();
  });

  test('GG-36: at the desktop width the board and the gate are side by side', async () => {
    await mountApp({ wide: true });
    await waitFor(() => expect(screen.getByRole('region', { name: 'Rubric board' })).toBeTruthy());
    expect(screen.getByRole('region', { name: 'Submission gate' })).toBeTruthy();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
  });
});

describe('GG-51: first scene at tab width', () => {
  test('GG-51: the closed gate is shown above the tabs and announced politely', async () => {
    await mountApp({ wide: false });
    await screen.findByRole('heading', { name: 'Group Gate' });
    const bar = document.querySelector('.gg-gatebar') as HTMLElement;
    expect(bar.textContent).toContain('Closed');
    expect(bar.getAttribute('aria-live')).toBe('polite');
    const first = screen.getAllByRole('article')[0] as HTMLElement;
    expect(within(first).getByRole('heading').textContent).toBe('Submission comment');
  });

  test('GG-51: at the desktop width there is no separate gate bar', async () => {
    await mountApp({ wide: true });
    await screen.findByRole('heading', { name: 'Group Gate' });
    expect(document.querySelector('.gg-gatebar')).toBeNull();
  });
});

describe('GG-53: tab bar', () => {
  test('GG-53: tabs do not shrink, so labels cannot overlap', () => {
    const shared = readFileSync(resolve(__dirname, '../../skeleton/ui/src/styles.css'), 'utf8');
    expect(/\.cb-tab\s*\{[^}]*flex:\s*none/.test(shared)).toBe(true);
  });
});

describe('GG-60: focus and live regions', () => {
  test('GG-60: every control has a focus ring and no rule removes the outline', () => {
    expect(shared).toMatch(/(^|\n):focus-visible\s*\{/);
    expect(shared).not.toMatch(/outline:\s*(none|0)/);
  });

  test('GG-60: focus ring is 2px with 2px offset', () => {
    const tokensContent = readFileSync(
      resolve(__dirname, '../../skeleton/ui/src/tokens.css'),
      'utf8'
    );
    expect(tokensContent).toMatch(/--cb-focus-width:\s*2px/);
    expect(tokensContent).toMatch(/--cb-focus-offset:\s*2px/);
  });

  test('GG-60: the gate state is an aria-live polite region', async () => {
    await mountApp({ wide: true });
    await screen.findByRole('region', { name: 'Submission gate' });
    const state = screen.getByRole('status');
    expect(state.getAttribute('aria-live')).toBe('polite');
  });
});
