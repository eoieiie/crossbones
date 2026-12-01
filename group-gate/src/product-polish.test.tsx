// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { mountClient, openTestClient, runStory } from './test-support';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

/** Runs `count` story steps through the Next button, so the app holds what each step reported. */
async function clickNext(count: number): Promise<void> {
  await screen.findByRole('region', { name: 'Rubric board' });
  for (let i = 0; i < count; i++) {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    });
    await screen.findByText(`Step ${i + 1} of 9`);
  }
}

const HEX8 = /\b[0-9a-f]{8}\b/;
const RULE_ID = /\b(PRIV|META|CLAIM|GATE|EVID|APPR|HAND|TEXT|LEDG|POLICY)-\d+\b/;

/** The page text without closed "Details" disclosures (a receipt id is labelled and closed there). */
function pageText(): string {
  const page = document.body.cloneNode(true) as HTMLElement;
  page.querySelectorAll('details').forEach((d) => d.remove());
  return page.textContent ?? '';
}

describe('UIL-11: Group Gate hides proof by default', () => {
  test('UIL-11: the header has a "Show proof" switch, off by default', async () => {
    mountClient(await openTestClient(), { proof: false });
    const sw = await screen.findByRole('switch', { name: 'Show proof' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(within(screen.getByRole('banner')).getByRole('switch')).toBe(sw);
  });

  test('UIL-11: with proof off no hash and no rule ID shows at any story step', async () => {
    for (const steps of [0, 2, 3, 4, 5, 6, 9]) {
      const client = await openTestClient();
      await runStory(client, steps);
      const view = mountClient(client, { proof: false });
      await screen.findByRole('region', { name: 'Submission gate' });
      const text = pageText();
      expect(text, `step ${steps}`).not.toMatch(HEX8);
      expect(text, `step ${steps}`).not.toMatch(RULE_ID);
      view.unmount();
      cleanup();
    }
  });

  test('UIL-11: blocked reasons keep their plain words with proof off and on', async () => {
    mountClient(await openTestClient(), { proof: false });
    const list = await screen.findByRole('list', { name: "Can't submit yet" });
    expect(within(list).getByText('Needs 3 approvals including the leader')).toBeTruthy();
    expect(within(list).getByText('AI note left in the text')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Show proof' }));
    expect(within(list).getByText('Needs 3 approvals including the leader')).toBeTruthy();
    expect(within(list).getByText('POLICY-04')).toBeTruthy();
  });

  test('UIL-11: switching proof on brings back rule-ID chips and the labelled submission version', async () => {
    mountClient(await openTestClient(), { proof: false });
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(screen.queryByText(/^Submission version [0-9a-f]{8}$/)).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Show proof' }));
    expect(screen.getByText(/^Submission version [0-9a-f]{8}$/)).toBeTruthy();
    expect(document.body.textContent).toMatch(/META-01/);
    expect(window.location.search).toContain('proof=1');
  });

  test('UIL-11: ?proof=1 starts with proof on, and a file hash carries its label', async () => {
    const client = await openTestClient();
    await runStory(client, 4);
    mountClient(client, { proof: true });
    const sw = await screen.findByRole('switch', { name: 'Show proof' });
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(document.body.textContent).toMatch(/File hash [0-9a-f]{8}/);
  });
});

describe('UIL-12: Group Gate uses calm colors', () => {
  test('UIL-12: the refusal of an AI agent to approve is neutral, not red', async () => {
    mountClient(await openTestClient(), { proof: false });
    await clickNext(6);
    const refusal = await screen.findByTestId('agent-refusal');
    expect(refusal.textContent).toContain('AI agents cannot approve');
    expect(refusal.querySelector('[data-tone="blocked"]')).toBeNull();
    expect(refusal.querySelector('[data-tone="protected"]')).toBeTruthy();
  });

  test('UIL-12: the refusal, the claim rejection and the read-only banner follow the tone rules in the CSS', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const css = readFileSync(resolve(__dirname, 'theme.css'), 'utf8');
    const rule = /\.gg-refusal[^{]*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).not.toMatch(/--cb-block/);
    expect(/\.gg-banner[^{]*\{([^}]*)\}/.exec(css)?.[1] ?? '').toMatch(/--cb-block/);
  });

  test('UIL-12: a rejected false claim is a protective outcome, not red', async () => {
    mountClient(await openTestClient(), { proof: false });
    await clickNext(3);
    const rejection = await screen.findByTestId('claim-rejection');
    expect(rejection.querySelector('[data-tone="blocked"]')).toBeNull();
  });
});

describe('GG-79: the compact gate bar uses the same words as the counter', () => {
  async function bar(steps: number): Promise<HTMLElement> {
    const client = await openTestClient();
    await runStory(client, steps);
    mountClient(client, { wide: false, proof: false });
    await screen.findByRole('heading', { name: 'Group Gate' });
    return document.querySelector('.gg-gatebar') as HTMLElement;
  }

  test('GG-79: at 360 px the bar reads "Approvals 0/3 · leader required"', async () => {
    const b = await bar(0);
    expect(b.querySelector('strong')?.textContent).toBe('Closed');
    expect(b.textContent).toBe('ClosedApprovals 0/3 · leader required');
  });

  test('GG-79: the bar and the gate counter show the same line at every step', async () => {
    for (const steps of [0, 5, 9]) {
      const b = await bar(steps);
      const line = b.querySelector('.cb-muted')?.textContent;
      cleanup();
      const client = await openTestClient();
      await runStory(client, steps);
      mountClient(client, { wide: true, proof: false });
      await waitFor(() => screen.getByLabelText('Approved count'));
      expect(screen.getByLabelText('Approved count').textContent).toBe(line);
      cleanup();
    }
  });

  test('GG-79: once submitted the bar reads "Approvals 3/3 · leader approved"', async () => {
    const b = await bar(9);
    expect(b.querySelector('strong')?.textContent).toBe('Submitted');
    expect(b.textContent).toContain('Approvals 3/3 · leader approved');
  });
});
