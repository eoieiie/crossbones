// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { STORY, viewerAfter } from '../demo/story';
import { mountApp } from './test-support';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

async function next(): Promise<void> {
  await screen.findByRole('heading', { name: 'Group Gate' });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  });
  const reset = screen.getByRole('button', { name: 'Reset' }) as HTMLButtonElement;
  await waitFor(() => expect(reset.disabled).toBe(false));
}

const acting = (): string =>
  (
    within(screen.getByRole('group', { name: 'Viewing as' }))
      .getAllByRole('button')
      .find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent ?? ''
  ).toLowerCase();

describe('GG-80: Viewing as follows the actor', () => {
  test('GG-80: each human step names who acts, agent steps leave it', async () => {
    await mountApp({ human: 'ben' });
    await screen.findByRole('heading', { name: 'Group Gate' });
    const seen: string[] = [];
    for (let i = 0; i < STORY.length; i++) {
      await next();
      seen.push(acting());
    }
    // 1-3 agent steps keep Ben; then Ana, Chloe, Chloe (agent refusal), Theo, Chloe, Ana.
    expect(seen).toEqual(['ben', 'ben', 'ben', 'ana', 'chloe', 'chloe', 'theo', 'chloe', 'ana']);
  });

  test('GG-80: viewerAfter gives the person of the last human step, for Back', () => {
    expect(viewerAfter(0)).toBe('ana');
    expect(viewerAfter(3)).toBe('ana');
    expect(viewerAfter(5)).toBe('chloe');
    expect(viewerAfter(7)).toBe('theo');
    expect(viewerAfter(9)).toBe('ana');
  });
});

describe('UIL-13: Group Gate highlights the card that changed', () => {
  test('UIL-13: after the approvals the submission gate is highlighted', async () => {
    await mountApp();
    await screen.findByRole('heading', { name: 'Group Gate' });
    for (let i = 0; i < 5; i++) await next();
    await waitFor(() =>
      expect(document.querySelector('[data-focus-key="gate"]')?.getAttribute('data-flash')).toBe(
        'true'
      )
    );
  });

  test('UIL-13: below 900 px the tab that holds the change opens', async () => {
    await mountApp({ wide: false });
    await screen.findByRole('heading', { name: 'Group Gate' });
    expect(screen.getByRole('tab', { name: 'Rubric board' }).getAttribute('aria-selected')).toBe(
      'true'
    );
    for (let i = 0; i < 5; i++) await next();
    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: 'Submission gate' }).getAttribute('aria-selected')
      ).toBe('true')
    );
    await waitFor(() =>
      expect(document.querySelector('[data-focus-key="gate"]')?.getAttribute('data-flash')).toBe(
        'true'
      )
    );
  });
});

describe('GG-81: the recap after the last step', () => {
  test('GG-81: three lines and a link from VITE_OTHER_APP_URL', async () => {
    vi.stubEnv('VITE_OTHER_APP_URL', 'http://127.0.0.1:5191/');
    await mountApp();
    expect(screen.queryByRole('region', { name: 'What this story proved' })).toBeNull();
    for (let i = 0; i < STORY.length; i++) await next();
    const recap = await screen.findByRole('region', { name: 'What this story proved' });
    expect(recap.querySelectorAll('li')).toHaveLength(3);
    const link = screen.getByRole('link', { name: 'Open Duo Relay' }) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('http://127.0.0.1:5191/');
  });

  test('GG-81: without VITE_OTHER_APP_URL the link is hidden', async () => {
    vi.stubEnv('VITE_OTHER_APP_URL', '');
    await mountApp();
    for (let i = 0; i < STORY.length; i++) await next();
    await screen.findByRole('region', { name: 'What this story proved' });
    expect(screen.queryByRole('link', { name: 'Open Duo Relay' })).toBeNull();
  });
});
