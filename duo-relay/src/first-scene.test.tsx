// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { FAMILY_EVENT_PHRASE, FAMILY_EVENT_SENTENCE } from '../demo/seed';
import { mountApp } from './test-support';

afterEach(cleanup);

const MOVING = "I'm moving apartments this month, so I will have fewer hours.";

async function drafts(viewer = 'Jun'): Promise<HTMLElement> {
  return screen.findByRole('region', { name: `${viewer}'s messages` });
}

describe('DUO-01: first scene', () => {
  test('DUO-01: opens as Jun with the moving sentence struck through and the chip', async () => {
    const m = await mountApp();
    const panel = await drafts();
    expect(m.client.humanId).toBe('jun');
    const draft = within(panel).getByRole('article', { name: 'Draft Weekly update' });
    const struck = within(draft).getByTestId('withheld-sentence');
    expect(struck.tagName.toLowerCase()).toBe('s');
    expect(struck.textContent).toBe(MOVING);
    expect(within(draft).getByTestId('withheld-chip').textContent).toBe(
      'Will not be sent to Mina · 1 sentence · rule: moving'
    );
    // DUO-49: step 0 is a draft that has not been sent, with a Send button.
    expect(within(draft).getByRole('button', { name: 'Send' })).toBeTruthy();
    expect(within(draft).getByTestId('draft-status').textContent).toBe('Draft, not sent · to Mina');
  });

  test('DUO-01: once sent, the Withheld list holds the sentence and the chip is in the past tense', async () => {
    await mountApp({ steps: 1 });
    const panel = await drafts();
    const list = within(panel).getByRole('region', { name: 'Withheld list' });
    expect(within(list).getByText(MOVING)).toBeTruthy();
    expect(within(list).getByText('PRIV-19')).toBeTruthy();
    expect(within(list).getByText('Not sent to Mina')).toBeTruthy();
    const draft = within(panel).getByRole('article', { name: 'Draft Weekly update' });
    expect(within(draft).getByTestId('withheld-chip').textContent).toBe(
      'Not sent to Mina · 1 sentence · rule: moving'
    );
    expect(within(draft).queryByRole('button', { name: 'Send' })).toBeNull();
  });
});

describe('DUO-02: the control on a sentence', () => {
  test('DUO-02: hover shows "Don\'t send this to Mina"', async () => {
    await mountApp();
    const panel = await drafts();
    const sentence = within(panel).getAllByTestId('sentence')[0] as HTMLElement;
    expect(within(sentence).queryByRole('button')).toBeNull();
    fireEvent.mouseEnter(sentence);
    expect(within(sentence).getByRole('button', { name: "Don't send this to Mina" })).toBeTruthy();
    fireEvent.mouseLeave(sentence);
    expect(within(sentence).queryByRole('button')).toBeNull();
  });

  test('DUO-02: keyboard focus shows the control and sentences are focusable', async () => {
    await mountApp();
    const panel = await drafts();
    const sentence = within(panel).getAllByTestId('sentence')[0] as HTMLElement;
    expect(sentence.getAttribute('tabindex')).toBe('0');
    fireEvent.focus(sentence);
    const button = within(sentence).getByRole('button', { name: "Don't send this to Mina" });
    expect(button.tagName.toLowerCase()).toBe('button');
  });
});

describe('DUO-03: learning a rule', () => {
  test('DUO-03: activating the control adds one rule line and shows "Learned"', async () => {
    const m = await mountApp();
    const panel = await drafts();
    expect(within(panel).getAllByTestId('rule-line')).toHaveLength(1);
    const sentence = within(panel)
      .getAllByTestId('sentence')
      .find((s) => s.textContent?.includes('family event')) as HTMLElement;
    fireEvent.focus(sentence);
    await act(async () => {
      fireEvent.click(within(sentence).getByRole('button', { name: "Don't send this to Mina" }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Save rule' }));
    });
    const status = await screen.findByRole('status');
    expect(status.textContent).toBe(`Learned: Jun → Mina · ${FAMILY_EVENT_PHRASE}`);
    await waitFor(() => expect(within(panel).getAllByTestId('rule-line')).toHaveLength(2));
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const rules = snap.value.disclosureRules.find(
      (r) => r.owner === 'jun' && r.recipient === 'mina'
    );
    expect(rules?.rules.map((r) => r.phrase)).toEqual(['moving', FAMILY_EVENT_PHRASE]);
  });
});

describe('DUO-04: the Mina view', () => {
  test('DUO-04: Mina sees only the delivered text and its fingerprint', async () => {
    const m = await mountApp({ viewer: 'mina', steps: 1 });
    const detail = await screen.findByRole('article', { name: 'Handoff detail' });
    const body = within(detail).getByTestId('handoff-body').textContent ?? '';
    expect(body).not.toContain('moving');
    expect(body).toContain('pricing page copy');
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const h = snap.value.handoffs[0];
    expect(within(detail).getByLabelText(`Fingerprint ${h?.fingerprint}`)).toBeTruthy();
  });

  test('DUO-04: Mina sees no withheld sentence and no Withheld list entry of Jun', async () => {
    await mountApp({ viewer: 'mina', steps: 1 });
    const panel = await drafts('Mina');
    expect(within(panel).queryByTestId('withheld-sentence')).toBeNull();
    expect(within(panel).queryByTestId('withheld-chip')).toBeNull();
    expect(within(panel).getByText('Nothing withheld.')).toBeTruthy();
    expect(document.body.textContent).not.toContain('moving');
  });
});

describe('DUO-05: later drafts', () => {
  test('DUO-05: after learning, the next draft shows the sentence withheld and the delivered draft is unchanged', async () => {
    await mountApp({ steps: 1 });
    const panel = await drafts();
    const checklist = within(panel).getByRole('article', { name: 'Draft Launch checklist' });
    expect(within(checklist).queryByTestId('withheld-chip')).toBeNull();

    const sentence = within(checklist)
      .getAllByTestId('sentence')
      .find((s) => s.textContent?.includes('family event')) as HTMLElement;
    fireEvent.focus(sentence);
    await act(async () => {
      fireEvent.click(within(sentence).getByRole('button', { name: "Don't send this to Mina" }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Save rule' }));
    });

    await waitFor(() =>
      expect(within(checklist).getByTestId('withheld-sentence').textContent).toBe(
        FAMILY_EVENT_SENTENCE
      )
    );
    expect(within(checklist).getByTestId('withheld-chip').textContent).toContain(
      'Will not be sent to Mina · 1 sentence · rule:'
    );
    const delivered = within(panel).getByRole('article', { name: 'Draft Weekly update' });
    expect(within(delivered).getAllByTestId('withheld-sentence')).toHaveLength(1);
    expect(within(delivered).getByTestId('withheld-chip').textContent).toBe(
      'Not sent to Mina · 1 sentence · rule: moving'
    );
    // The family event sentence is only in the second message.
    expect(within(delivered).queryByText(/family event/)).toBeNull();
  });
});

describe('PROP-DUO-01: viewer isolation', () => {
  test('PROP-DUO-01: Mina never sees a sentence core recorded as withheld for Jun -> Mina', async () => {
    const m = await mountApp({ viewer: 'mina', steps: 1 });
    await screen.findByRole('heading', { name: 'Duo Relay' });
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const withheld = snap.value.withheld.filter((w) => w.owner === 'jun' && w.recipient === 'mina');
    expect(withheld.length).toBeGreaterThan(0);
    const tabs = ["Mina's messages", 'Thread', 'Needs you'];
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...tabs), async (panel) => {
        const region = screen.getByRole('region', { name: panel });
        for (const w of withheld) expect(region.textContent).not.toContain(w.sentence);
      }),
      { numRuns: 12 }
    );
    for (const w of withheld) expect(document.body.textContent).not.toContain(w.sentence);
  });
});
