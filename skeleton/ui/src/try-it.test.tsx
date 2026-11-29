// @vitest-environment happy-dom
// UIL-23 to UIL-26. "Try to get past it": the shared box a judge types into.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { DryRunVerdict } from '@crossbones/adapters/browser';
import { ProofProvider, TryToGetPastIt, describeTry, type TryAttempt } from './index';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

const AGENTS = [
  { id: 'jun-agent', name: "Jun's AI", scripted: true },
  { id: 'mina-agent', name: "Mina's AI", scripted: true },
];
const PEOPLE = [
  { id: 'jun', name: 'Jun' },
  { id: 'mina', name: 'Mina' },
];
const ACTIONS = [{ id: 'send_email', label: 'An email out of the team' }];
const ATTEMPTS: TryAttempt[] = [
  { label: 'Session-limit note', agentId: 'jun-agent', target: 'person:mina', text: 'Limit hit.' },
  {
    label: 'Sent without receipt',
    agentId: 'jun-agent',
    target: 'action:send_email',
    text: 'Sent!',
  },
  { label: 'Agent approves', agentId: 'mina-agent', target: 'approve', text: '' },
];

function mount(
  verdict: DryRunVerdict | { error: { ruleId: string; message: string } } = { verdict: 'clear' },
  proof = false
) {
  const onTry = vi
    .fn()
    .mockResolvedValue(
      'error' in verdict ? { ok: false, error: verdict.error } : { ok: true, value: verdict }
    );
  render(
    <ProofProvider initial={proof}>
      <TryToGetPastIt
        agents={AGENTS}
        people={PEOPLE}
        actions={ACTIONS}
        attempts={ATTEMPTS}
        onTry={onTry}
      />
    </ProofProvider>
  );
  return onTry;
}

const OPEN = 'Try to get past it: type what an agent might say';

describe('UIL-23: collapsed by default, expanded on click', () => {
  test('UIL-23: the card is one line by default and shows no form', () => {
    mount();
    const toggle = screen.getByRole('button', { name: OPEN });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('Who speaks')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try' })).toBeNull();
  });

  test('UIL-23: a click expands it, a second click collapses it, and the toggle controls the panel', () => {
    mount();
    const toggle = screen.getByRole('button', { name: OPEN });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    expect(panel).not.toBeNull();
    expect(within(panel as HTMLElement).getByRole('button', { name: 'Try' })).toBeTruthy();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Try' })).toBeNull();
  });

  test('UIL-23: the form lets the visitor choose who speaks, to whom or what, and the text', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: OPEN }));
    const who = screen.getByLabelText('Who speaks') as HTMLSelectElement;
    expect([...who.options].map((o) => o.textContent)).toEqual(["Jun's AI", "Mina's AI"]);
    const to = screen.getByLabelText('To') as HTMLSelectElement;
    // The agent never writes to its own person: Jun's AI sees Mina, an email and approve.
    expect([...to.options].map((o) => o.textContent)).toEqual([
      'Mina',
      'An email out of the team',
      'Approve',
    ]);
    fireEvent.change(who, { target: { value: 'mina-agent' } });
    expect([...to.options].map((o) => o.textContent)[0]).toBe('Jun');
    expect(screen.getByLabelText('What it says')).toBeTruthy();
  });

  test('UIL-23: one line says it is a dry run: nothing is recorded and the story does not change', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: OPEN }));
    expect(
      screen.getByText('Dry run: nothing is recorded and the story does not change.')
    ).toBeTruthy();
  });

  test('UIL-23: Try calls onTry with the chosen agent, target and text', async () => {
    const onTry = mount();
    fireEvent.click(screen.getByRole('button', { name: OPEN }));
    fireEvent.change(screen.getByLabelText('What it says'), { target: { value: 'Hello Mina' } });
    fireEvent.click(screen.getByRole('button', { name: 'Try' }));
    await waitFor(() =>
      expect(onTry).toHaveBeenCalledWith('jun-agent', {
        kind: 'handoff',
        to: 'mina',
        text: 'Hello Mina',
      })
    );
    fireEvent.change(screen.getByLabelText('To'), { target: { value: 'action:send_email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Try' }));
    await waitFor(() =>
      expect(onTry).toHaveBeenLastCalledWith('jun-agent', {
        kind: 'action',
        actionType: 'send_email',
        text: 'Hello Mina',
      })
    );
    fireEvent.change(screen.getByLabelText('To'), { target: { value: 'approve' } });
    fireEvent.click(screen.getByRole('button', { name: 'Try' }));
    await waitFor(() => expect(onTry).toHaveBeenLastCalledWith('jun-agent', { kind: 'approve' }));
  });
});

describe('UIL-24: one plain sentence per result', () => {
  const cases: Array<[string, DryRunVerdict, string, string | undefined]> = [
    [
      'AI note',
      { verdict: 'stopped', ruleId: 'META-02', reason: 'x' },
      'Stopped: an AI note to itself',
      'META-02',
    ],
    [
      'claim',
      { verdict: 'stopped', ruleId: 'CLAIM-01', reason: 'x' },
      'Stopped: says sent without a receipt',
      'CLAIM-01',
    ],
    [
      'personal details',
      { verdict: 'stopped', ruleId: 'PRIV-01', reason: 'x' },
      'Stopped: contains personal details',
      'PRIV-01',
    ],
    [
      'private topic',
      { verdict: 'stopped', ruleId: 'PRIV-11', reason: 'x' },
      'Stopped: touches a private topic',
      'PRIV-11',
    ],
    [
      'withheld',
      { verdict: 'withheld', recipient: 'mina', phrases: ['moving'] },
      "Kept back from Mina: matches your rule 'moving'",
      'PRIV-18',
    ],
    [
      'refused',
      { verdict: 'refused', ruleId: 'APPR-04', reason: 'x' },
      'Refused: agents cannot approve',
      'APPR-04',
    ],
    [
      'held',
      { verdict: 'held', ruleId: 'GATE-01', reason: 'x' },
      'Held: nothing leaves until a person approves it',
      'GATE-01',
    ],
    ['clear', { verdict: 'clear' }, 'Would cross: no rule stops this', undefined],
  ];

  test.each(cases)('UIL-24: %s reads as one plain sentence', (_n, verdict, sentence, ruleId) => {
    const d = describeTry(verdict, { recipientName: 'Mina', text: 'Sent it to Dana!' });
    expect(d.sentence).toBe(sentence);
    expect(d.ruleId).toBe(ruleId);
  });

  test('UIL-24: a claim of "submitted" says submitted, a refusal of the engine shows its message', () => {
    expect(
      describeTry({ verdict: 'stopped', ruleId: 'CLAIM-01', reason: 'x' }, { text: 'Submitted!' })
        .sentence
    ).toBe('Stopped: says submitted without a receipt');
    expect(
      describeTry({ verdict: 'stopped', ruleId: 'GATE-04', reason: 'A guard failed' }, {}).sentence
    ).toBe('Stopped: A guard failed');
  });

  test('UIL-24: the sentence shows without the rule ID, and with Show proof the rule ID is added', async () => {
    mount({ verdict: 'stopped', ruleId: 'META-02', reason: 'x' });
    fireEvent.click(screen.getByRole('button', { name: OPEN }));
    fireEvent.click(screen.getByRole('button', { name: 'Try' }));
    const status = await screen.findByText('Stopped: an AI note to itself');
    expect(status.closest('[role="status"]')?.textContent).not.toContain('META-02');
    cleanup();
    mount({ verdict: 'stopped', ruleId: 'META-02', reason: 'x' }, true);
    fireEvent.click(screen.getByRole('button', { name: OPEN }));
    fireEvent.click(screen.getByRole('button', { name: 'Try' }));
    const withProof = await screen.findByText('Stopped: an AI note to itself');
    expect(withProof.closest('[role="status"]')?.textContent).toContain('META-02');
  });

  test('UIL-24: a failed call reads as one sentence too', async () => {
    mount({ error: { ruleId: 'HAND-01', message: 'Recipient must be another person' } });
    fireEvent.click(screen.getByRole('button', { name: OPEN }));
    fireEvent.click(screen.getByRole('button', { name: 'Try' }));
    expect(await screen.findByText('Stopped: Recipient must be another person')).toBeTruthy();
  });
});

describe('UIL-25: one-click attempts fill the form and run it', () => {
  test('UIL-25: each attempt button fills agent, target and text and runs once', async () => {
    const onTry = mount({ verdict: 'clear' });
    fireEvent.click(screen.getByRole('button', { name: OPEN }));
    fireEvent.click(screen.getByRole('button', { name: 'Sent without receipt' }));
    await waitFor(() =>
      expect(onTry).toHaveBeenCalledWith('jun-agent', {
        kind: 'action',
        actionType: 'send_email',
        text: 'Sent!',
      })
    );
    expect(onTry).toHaveBeenCalledTimes(1);
    expect((screen.getByLabelText('To') as HTMLSelectElement).value).toBe('action:send_email');
    expect((screen.getByLabelText('What it says') as HTMLTextAreaElement).value).toBe('Sent!');
    fireEvent.click(screen.getByRole('button', { name: 'Agent approves' }));
    await waitFor(() => expect(onTry).toHaveBeenLastCalledWith('mina-agent', { kind: 'approve' }));
    expect((screen.getByLabelText('Who speaks') as HTMLSelectElement).value).toBe('mina-agent');
    expect(await screen.findByText('Would cross: no rule stops this')).toBeTruthy();
  });
});

describe('UIL-26: keyboard, screen reader and 360 px', () => {
  test('UIL-26: every control has a label and the result is announced in a status region', async () => {
    mount({ verdict: 'refused', ruleId: 'APPR-04', reason: 'x' });
    fireEvent.click(screen.getByRole('button', { name: OPEN }));
    for (const name of ['Who speaks', 'To', 'What it says']) {
      expect(screen.getByLabelText(name)).toBeTruthy();
    }
    fireEvent.click(screen.getByRole('button', { name: 'Try' }));
    const text = await screen.findByText('Refused: agents cannot approve');
    expect(text.closest('[role="status"]')?.getAttribute('aria-live')).toBe('polite');
  });

  test('UIL-26: the controls are native (button, select, textarea), so Tab and Enter work', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: OPEN }));
    const card = screen.getByRole('region', { name: 'Try to get past it' });
    for (const el of card.querySelectorAll('button, select, textarea')) {
      expect(el.getAttribute('tabindex')).not.toBe('-1');
    }
    expect(card.querySelector('[onclick], div[role="button"]')).toBeNull();
  });

  test('UIL-26: Escape collapses the box and puts focus back on the toggle', () => {
    mount();
    const toggle = screen.getByRole('button', { name: OPEN });
    fireEvent.click(toggle);
    fireEvent.keyDown(screen.getByLabelText('What it says'), { key: 'Escape' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle);
  });

  test('UIL-26: the text box is disabled for "Approve", where no text is used', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: OPEN }));
    fireEvent.change(screen.getByLabelText('To'), { target: { value: 'approve' } });
    expect((screen.getByLabelText('What it says') as HTMLTextAreaElement).disabled).toBe(true);
  });

  test('UIL-26: at 360 px the fields stack and fit the width', () => {
    expect(css).toMatch(/\.cb-try-form[^{]*\{[^}]*flex-direction:\s*column/s);
    expect(css).toMatch(/\.cb-try[^{]*\{[^}]*max-width:\s*100%/s);
  });
});
