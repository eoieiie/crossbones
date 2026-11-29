// @vitest-environment happy-dom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { mountApp } from './test-support';

afterEach(cleanup);

const css = readFileSync(resolve(__dirname, 'theme.css'), 'utf8');
const token = (name: string): string | undefined =>
  new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css)?.[1]?.toLowerCase();

describe('GG-31: theme', () => {
  test('GG-31: theme defines the bone palette and teal accent', () => {
    expect(token('bone')).toBe('#f6f3ec');
    expect(token('surface')).toBe('#ffffff');
    expect(token('ink')).toBe('#1f1d1a');
    expect(token('muted')).toBe('#6b675f');
    expect(token('line')).toBe('#e3ded3');
    expect(token('accent')).toBe('#1f7a6e');
    expect(css).toMatch(/font:\s*\n?\s*15px\/1\.45\s+system-ui/);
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
    expect(css).toMatch(/button,\s*\[role='tab'\][\s\S]*?min-height:\s*44px;\s*min-width:\s*44px/);
  });
});

describe('GG-37: keyboard', () => {
  test('GG-37: controls are keyboard reachable', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Group Gate' });
    for (const el of screen.getAllByRole('button')) {
      expect(el.getAttribute('tabindex')).not.toBe('-1');
    }
    expect(css).toMatch(/:focus-visible[\s\S]*?outline:\s*3px solid var\(--accent\)/);
  });
});

describe('GG-39: scripted agents', () => {
  test('GG-39: scripted agents are labeled scripted demo agent', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Group Gate' });
    const lanes = screen.getByRole('list', { name: 'Who is doing what' });
    const agents = within(lanes).getAllByText(/'s agent \(scripted demo agent\)/);
    expect(agents).toHaveLength(4);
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
