// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { mountApp } from './test-support';

afterEach(cleanup);

async function clickNext(): Promise<void> {
  const next = await screen.findByRole('button', { name: 'Next' });
  await act(async () => {
    fireEvent.click(next);
  });
  const reset = screen.getByRole('button', { name: 'Reset' }) as HTMLButtonElement;
  await waitFor(() => expect(reset.disabled).toBe(false));
}

describe('UIL-09: Duo Relay final step', () => {
  test('UIL-09: the receipt chip has the done tone and nothing under Needs you is blocked', async () => {
    await mountApp({ viewer: 'mina', steps: 11 });
    const needs = await screen.findByRole('region', { name: 'Needs you' });
    const receipt = await within(needs).findByTestId('receipt');
    expect(receipt.querySelector('[data-tone="done"]')?.textContent).toContain(
      'Receipt from the Simulated Email Connector'
    );
    expect(needs.querySelector('[data-tone="blocked"]')).toBeNull();
  });
});

describe('DUO-57: the step bar says each thing once', () => {
  test('DUO-57: the bar shows "Just now: X · actor" and "Next: Y" with no bold repeated title', async () => {
    await mountApp({ steps: 1 });
    const bar = await screen.findByRole('region', { name: 'Demo steps' });
    expect(within(bar).getByTestId('step-caption').textContent).toContain('Just now: ');
    expect(within(bar).getByTestId('step-caption').textContent).toContain(" · Jun's agent");
    expect(within(bar).getByTestId('step-next').textContent).toMatch(/^Next: /);
    expect(bar.querySelector('strong')).toBeNull();
    expect(within(bar).queryByTestId('step-result')).toBeNull();
  });

  test('DUO-57: a step that fired a rule shows one rule line, a chip and plain words, and no repeating sentence', async () => {
    await mountApp({ steps: 3 });
    await clickNext();
    const result = await screen.findByTestId('step-result');
    expect(within(result).getByText('AI note left in the text')).toBeTruthy();
    expect(within(result).getByText('META-01')).toBeTruthy();
    expect(result.querySelectorAll('p')).toHaveLength(1);
    expect(result.querySelector('strong')).toBeNull();
  });
});
