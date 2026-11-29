// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { mountApp } from './test-support';

afterEach(cleanup);

async function openConsole(viewer = 'jun'): Promise<HTMLElement> {
  await mountApp({ viewer });
  fireEvent.click(await screen.findByRole('button', { name: 'Act as an agent' }));
  return screen.findByRole('region', { name: 'Act as an agent' });
}

function type(el: HTMLElement, label: string, value: string): void {
  fireEvent.change(within(el).getByLabelText(label), { target: { value } });
}

async function click(el: HTMLElement, name: string): Promise<void> {
  await act(async () => {
    fireEvent.click(within(el).getByRole('button', { name }));
  });
}

async function selectHandoff(el: HTMLElement, summary: string): Promise<void> {
  const select = within(el).getByLabelText('Handoff') as HTMLSelectElement;
  await waitFor(() =>
    expect([...select.options].some((o) => o.text.startsWith(summary))).toBe(true)
  );
  const option = [...select.options].find((o) => o.text.startsWith(summary));
  fireEvent.change(select, { target: { value: option?.value } });
}

describe('DUO-25: act as an agent', () => {
  test("DUO-25: the visitor can choose Mina's or Jun's agent", async () => {
    const c = await openConsole();
    const select = within(c).getByLabelText('Agent') as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual(["Mina's agent", "Jun's agent"]);
    expect(within(c).getByText('scripted demo agent')).toBeTruthy();
  });

  test('DUO-25: a guard rejection shows the rule ID and the fix hint', async () => {
    const c = await openConsole();
    type(c, 'Summary', 'Call');
    type(c, 'Body', 'Call me on 415-555-0134');
    await click(c, 'Send handoff');
    const alert = await within(c).findByRole('alert');
    expect(within(alert).getByText('PRIV-01')).toBeTruthy();
    expect(alert.textContent).toContain('Mask the value');
  });

  test('DUO-25: send, accept, add evidence, complete and propose work end to end', async () => {
    const c = await openConsole();
    // Mina's agent sends to Jun; then act as Jun's agent to accept it.
    type(c, 'Summary', 'Review the deck');
    type(c, 'Body', 'Please review the deck.');
    await click(c, 'Send handoff');
    expect((await within(c).findByRole('status')).textContent).toBe('Handoff sent as New');

    fireEvent.change(within(c).getByLabelText('Agent'), { target: { value: 'jun-agent' } });
    await selectHandoff(c, 'Review the deck');
    await click(c, 'Read handoff');
    const read = await within(c).findByTestId('agent-read');
    const fingerprint = /Fingerprint: ([0-9a-f]{8})/.exec(read.textContent ?? '')?.[1] ?? '';
    expect(fingerprint).toHaveLength(8);
    type(c, 'Fingerprint', fingerprint);
    await click(c, 'Accept');
    await waitFor(() =>
      expect(within(c).getByRole('status').textContent).toBe('Handoff is Accepted')
    );

    // Completing without evidence is rejected by core with its rule ID.
    await click(c, 'Complete handoff');
    expect((await within(c).findByRole('alert')).textContent).toContain('EVID-01');

    type(c, 'URL', 'https://example.com/deck');
    await click(c, 'Add evidence');
    await waitFor(() => expect(within(c).getByRole('status').textContent).toBe('Evidence added'));
    await click(c, 'Complete handoff');
    await waitFor(() => expect(within(c).getByRole('status').textContent).toBe('Handoff is Done'));

    type(c, 'Content', 'To: Dana\nSubject: Hello\n\nHi Dana.');
    await click(c, 'Propose action');
    await waitFor(() =>
      expect(within(c).getByRole('status').textContent).toBe('Action proposed, waiting for a human')
    );
  });

  test('DUO-25: a wrong fingerprint is rejected by core', async () => {
    const c = await openConsole();
    type(c, 'Summary', 'Hello');
    type(c, 'Body', 'Short note.');
    await click(c, 'Send handoff');
    await within(c).findByRole('status');
    fireEvent.change(within(c).getByLabelText('Agent'), { target: { value: 'jun-agent' } });
    await selectHandoff(c, 'Hello');
    type(c, 'Fingerprint', 'deadbeef');
    await click(c, 'Accept');
    expect((await within(c).findByRole('alert')).textContent).toContain('TEXT-');
  });
});
