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
const token = (name: string): string | undefined =>
  new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css)?.[1]?.toLowerCase();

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
  test.each([
    ['bone', '#f6f3ec'],
    ['surface', '#ffffff'],
    ['ink', '#1f1d1a'],
    ['muted', '#6b675f'],
    ['line', '#e3ded3'],
    ['accent', '#c26a1b'],
    ['status-new', '#64748b'],
    ['status-accepted', '#b7791f'],
    ['status-done', '#2f855a'],
    ['status-declined', '#a0aec0'],
    ['guard-fg', '#b4442b'],
    ['guard-bg', '#fbeae5'],
  ])('DUO-28: --%s is %s', (name, value) => {
    expect(token(name)).toBe(value);
  });
});

describe('DUO-29: type', () => {
  test('DUO-29: 15 px system font stack and titles at weight 600', () => {
    expect(css).toMatch(/15px\/1\.45\s+system-ui/);
    expect(css).toMatch(/h1,\s*h2,\s*h3\s*{\s*font-weight:\s*600/);
  });
});

describe('DUO-30: mark', () => {
  test('DUO-30: the mark is inline SVG in the accent color', async () => {
    await mountApp();
    const mark = await screen.findByRole('img', { name: 'Crossbones' });
    expect(mark.tagName.toLowerCase()).toBe('svg');
    expect(mark.getAttribute('class')).toContain('cb-mark');
    expect(css).toContain('--cb-accent: var(--accent)');
  });
});

describe('DUO-31: tap targets and status', () => {
  test('DUO-31: buttons and inputs have a 44 px minimum size and a visible focus ring', () => {
    expect(css).toMatch(/button,[\s\S]*?min-height:\s*44px;\s*min-width:\s*44px/);
    expect(css).toMatch(/:focus-visible[\s\S]*?outline:\s*3px solid var\(--accent\)/);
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
    await mountApp({ wide: true });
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
    expect(await screen.findByText('Approvals that need you appear here.')).toBeTruthy();
  });

  test('DUO-11: wrapping rules keep the page free of horizontal overflow', () => {
    expect(css).toContain('overflow-wrap: anywhere');
    expect(css).toMatch(/\.duo-topbar\s*{[^}]*flex-wrap:\s*wrap/);
    expect(css).toMatch(/\.duo-panels > section\s*{[^}]*min-width:\s*0/);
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
