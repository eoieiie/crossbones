// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { agents, appConfig, relationshipRules } from '../app.config';
import { ConfigError } from './ConfigError';
import { validateDuoConfig } from './config-check';
import { mountApp } from './test-support';

afterEach(cleanup);

const css = readFileSync(resolve(__dirname, 'theme.css'), 'utf8');

describe('DUO-13: top bar', () => {
  test('DUO-13: shows the mark, name, viewer switch, Next button and console toggle', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Duo Relay' });
    expect(screen.getByRole('img', { name: 'Crossbones' })).toBeTruthy();
    const group = screen.getByRole('group', { name: 'Viewing as' });
    expect(
      within(group)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['Mina', 'Jun']);
    expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Act as an agent' })).toBeTruthy();
  });

  test('DUO-13: the viewer switch changes the viewer', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Duo Relay' });
    expect(screen.getByRole('button', { name: 'Jun' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Mina' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Mina' }).getAttribute('aria-pressed')).toBe('true')
    );
  });

  test('DUO-13: the console toggle opens the Act as an agent console', async () => {
    await mountApp();
    const toggle = await screen.findByRole('button', { name: 'Act as an agent' });
    fireEvent.click(toggle);
    expect(await screen.findByRole('region', { name: 'Act as an agent' })).toBeTruthy();
  });
});

describe('DUO-28: palette tokens', () => {
  const tokensCss = readFileSync(resolve(__dirname, '../../skeleton/ui/src/tokens.css'), 'utf8');
  const read = (src: string, name: string): string | undefined =>
    new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(src)?.[1]?.toLowerCase();
  test.each([
    ['cb-bg', '#ffffff'],
    ['cb-subtle', '#f5f6f8'],
    ['cb-line', '#d7dce2'],
    ['cb-text', '#1b1f24'],
    ['cb-muted', '#5c6570'],
    ['cb-done', '#1e7b45'],
    ['cb-done-bg', '#e6f4ea'],
    ['cb-wait', '#a65400'],
    ['cb-wait-bg', '#fff1e0'],
    ['cb-block', '#c0352b'],
    ['cb-block-bg', '#fdeceb'],
  ])('DUO-28: tokens.css sets --%s to %s', (name, value) => {
    expect(read(tokensCss, name)).toBe(value);
  });
  test.each([
    ['cb-accent', '#2f54c8'],
    ['cb-accent-text', '#ffffff'],
  ])('DUO-28: the Duo Relay theme sets --%s to %s', (name, value) => {
    expect(read(css, name)).toBe(value);
  });
});

describe('DUO-29: type', () => {
  test('DUO-29: 14 px system font stack and titles at weight 600', () => {
    const tokens = readFileSync(resolve(__dirname, '../../skeleton/ui/src/tokens.css'), 'utf8');
    expect(tokens).toMatch(/--cb-font-size-base:\s*14px/);
    expect(tokens).toMatch(/--cb-weight-bold:\s*600/);
  });
});

describe('DUO-30: mark', () => {
  test('DUO-30: the mark is inline SVG in the accent color', async () => {
    await mountApp();
    const mark = await screen.findByRole('img', { name: 'Crossbones' });
    expect(mark.tagName.toLowerCase()).toBe('svg');
    expect(mark.getAttribute('class')).toContain('cb-mark');
    expect(css).toContain('--cb-accent:');
  });
});

describe('DUO-31: tap targets and status', () => {
  test('DUO-31: buttons and inputs have a 44 px minimum size and a visible focus ring', () => {
    const tokens = readFileSync(resolve(__dirname, '../../skeleton/ui/src/tokens.css'), 'utf8');
    expect(tokens).toMatch(/--cb-focus-width:\s*2px/);
    expect(tokens).toMatch(/--cb-focus-offset:\s*2px/);
    const shared = readFileSync(resolve(__dirname, '../../skeleton/ui/src/styles.css'), 'utf8');
    expect(shared).toMatch(/\.cb-btn\s*{[^}]*min-height:\s*44px;\s*min-width:\s*96px/);
    expect(shared).toMatch(/\.cb-input\s*{[^}]*min-height:\s*44px/);
    expect(shared).toMatch(
      /(^|\n):focus-visible\s*\{[^}]*outline:\s*var\(--cb-focus-width\) solid var\(--cb-accent\)/
    );
  });

  test('DUO-31: status is a colored dot plus words from the viewer side', async () => {
    await mountApp({ steps: 1 });
    const card = await screen.findByRole('button', { name: /Weekly update/ });
    expect(card.querySelector('.cb-dot')).toBeTruthy();
    expect(within(card).getByText("Sent · Mina's AI hasn't opened it")).toBeTruthy();
  });

  test('DUO-31: all top bar buttons are real buttons reachable by keyboard', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Duo Relay' });
    for (const b of screen.getByRole('banner').querySelectorAll('button')) {
      expect(b.getAttribute('tabindex')).not.toBe('-1');
    }
  });
});

describe('DUO-10: three panels at 900 px and above', () => {
  test('DUO-10: shows drafts, thread and needs you side by side', async () => {
    // VIS-05 hides empty sections, so use a step where all three have content.
    await mountApp({ wide: true, steps: 6 });
    await screen.findByRole('heading', { name: 'Duo Relay' });
    expect(screen.getByRole('region', { name: "Jun's messages" })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Thread' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Needs you' })).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
  });
});

describe('DUO-11: tabs below 900 px', () => {
  test('DUO-11: the same three panels are tabs and the first scene is on the first tab', async () => {
    await mountApp({ wide: false });
    await screen.findByRole('heading', { name: 'Duo Relay' });
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(["Jun's messages", 'Thread', 'Needs you']);
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('withheld-chip')).toBeTruthy();
    fireEvent.click(tabs[2] as HTMLElement);
    await waitFor(() => expect(tabs[2]?.getAttribute('aria-selected')).toBe('true'));
    expect(screen.queryByText(/appear here/)).toBeNull();
  });

  test('DUO-11: wrapping rules keep the page free of horizontal overflow', () => {
    expect(css).toContain('flex-wrap: wrap');
    expect(css).toMatch(/\.duo-phrase-form\s*{[^}]*flex-wrap:\s*wrap/);
    const shared = readFileSync(resolve(__dirname, '../../skeleton/ui/src/styles.css'), 'utf8');
    expect(shared).toContain('overflow-wrap: anywhere');
  });
});

describe('DUO-09: invalid config screen', () => {
  test('DUO-09: the full-page error shows the failing path', () => {
    const r = validateDuoConfig({
      appConfig: { ...appConfig, people: [{ id: 'mina', name: 'Mina' }] },
      agents,
      relationshipRules,
    });
    if (r.ok) throw new Error('expected an invalid config');
    render(<ConfigError error={r.error} />);
    expect(screen.getByRole('alert').textContent).toContain('Invalid app.config.ts');
    expect(screen.getByTestId('config-error').textContent).toContain('people[0].role');
  });
});
