// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { GYM_PHRASE, GYM_SENTENCE } from '../demo/seed';
import { keepBack, mountApp } from './test-support';

afterEach(cleanup);

const BIRTHDAY = "Note to self: buy Mom's birthday gift on Friday.";

async function drafts(viewer = 'Jun'): Promise<HTMLElement> {
  return screen.findByRole('region', { name: `${viewer}'s messages` });
}

describe('DUO-01: first scene', () => {
  test('DUO-01: opens as Jun with the birthday sentence kept back and the note', async () => {
    const m = await mountApp();
    const panel = await drafts();
    expect(m.client.humanId).toBe('jun');
    const draft = within(panel).getByRole('article', { name: 'Draft Weekly update' });
    const struck = within(draft).getByTestId('withheld-sentence');
    // VIS-13: a kept-back sentence is highlighted with a lock, never struck through.
    expect(within(struck).getByTestId('kept-back')).toBeTruthy();
    expect(struck.querySelector('s, del')).toBeNull();
    expect(struck.textContent).toBe(BIRTHDAY);
    expect(within(draft).getByTestId('withheld-chip').textContent).toBe(
      'Will not be sent to Mina · 1 sentence · rule: birthday gift'
    );
    // DUO-49: step 0 is a draft that has not been sent, with a Send button.
    expect(within(draft).getByRole('button', { name: 'Send to Mina' })).toBeTruthy();
    expect(within(draft).getByTestId('draft-status').textContent).toBe('Draft, not sent to Mina');
  });

  test('DUO-01: once sent, the draft keeps the sentence back, the note is in the past tense and the header counts it', async () => {
    await mountApp({ steps: 1 });
    const panel = await drafts();
    expect(within(panel).queryByRole('region', { name: 'Withheld list' })).toBeNull();
    expect(within(panel).getByTestId('withheld-count').textContent).toBe(
      '1 sentence kept from Mina'
    );
    const draft = within(panel).getByRole('article', { name: 'Draft Weekly update' });
    expect(within(draft).getByTestId('withheld-chip').textContent).toBe(
      'Not sent to Mina · 1 sentence · rule: birthday gift'
    );
    expect(within(draft).queryByRole('button', { name: 'Send to Mina' })).toBeNull();
  });
});

describe('DUO-02: the control on a sentence', () => {
  test('DUO-02: each draft with open sentences shows Keep back without hover or focus, and it lists every open sentence', async () => {
    await mountApp();
    const panel = await drafts();
    const draft = within(panel).getByRole('article', { name: 'Draft Launch checklist' });
    const open = within(draft)
      .getAllByTestId('sentence')
      .map((s) => s.textContent?.trim());
    await act(async () => {
      fireEvent.click(within(draft).getByRole('button', { name: 'Keep back' }));
    });
    const box = within(draft).getByRole('group', { name: 'Keep back from Mina' });
    const labels = within(box)
      .getAllByRole('checkbox')
      .map((c) => c.closest('label')?.textContent?.trim());
    expect(labels).toEqual(open);
  });

  test('DUO-02: the control is a real button, so the keyboard reaches it', async () => {
    await mountApp();
    const panel = await drafts();
    const draft = within(panel).getByRole('article', { name: 'Draft Launch checklist' });
    const button = within(draft).getByRole('button', { name: 'Keep back' });
    expect(button.tagName.toLowerCase()).toBe('button');
    expect(button.getAttribute('type')).toBe('button');
  });
});

describe('DUO-03: learning a rule', () => {
  test('DUO-03: activating the control adds one rule line and shows "Learned"', async () => {
    const m = await mountApp();
    const panel = await drafts();
    expect(within(panel).getAllByTestId('rule-line')).toHaveLength(1);
    const draft = within(panel).getByRole('article', { name: 'Draft Launch checklist' });
    await keepBack(draft, 'gym membership');
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Save rule' }));
    });
    const status = await screen.findByText(/^Learned:/);
    expect(status.textContent).toBe(`Learned: Jun → Mina · ${GYM_PHRASE}`);
    await waitFor(() => expect(within(panel).getAllByTestId('rule-line')).toHaveLength(2));
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const rules = snap.value.disclosureRules.find(
      (r) => r.owner === 'jun' && r.recipient === 'mina'
    );
    expect(rules?.rules.map((r) => r.phrase)).toEqual(['birthday gift', GYM_PHRASE]);
  });
});

describe('DUO-04: the Mina view', () => {
  test('DUO-04: Mina sees only the delivered text and its fingerprint', async () => {
    const m = await mountApp({ viewer: 'mina', steps: 1 });
    const detail = await screen.findByRole('article', { name: 'Handoff detail' });
    const body = within(detail).getByTestId('handoff-body').textContent ?? '';
    expect(body).not.toContain('birthday gift');
    expect(body).toContain('pricing page copy');
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const h = snap.value.handoffs[0];
    expect(
      within(detail.closest('li') as HTMLElement).getByText(`Fingerprint · ${h?.fingerprint}`)
    ).toBeTruthy();
  });

  test('DUO-04: Mina sees no withheld sentence and no Withheld list entry of Jun', async () => {
    await mountApp({ viewer: 'mina', steps: 1 });
    await screen.findByRole('heading', { name: 'Duo Relay' });
    // VIS-05: Mina has no messages of her own, so her section is not shown at all.
    expect(screen.queryByRole('region', { name: "Mina's messages" })).toBeNull();
    expect(screen.queryByTestId('withheld-sentence')).toBeNull();
    expect(screen.queryByTestId('withheld-chip')).toBeNull();
    expect(screen.queryByTestId('withheld-count')).toBeNull();
    expect(document.body.textContent).not.toContain('birthday gift');
  });
});

describe('DUO-05: later drafts', () => {
  test('DUO-05: after learning, the next draft shows the sentence withheld and the delivered draft is unchanged', async () => {
    await mountApp({ steps: 1 });
    const panel = await drafts();
    const checklist = within(panel).getByRole('article', { name: 'Draft Launch checklist' });
    expect(within(checklist).queryByTestId('withheld-chip')).toBeNull();

    await keepBack(checklist, 'gym membership');
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Save rule' }));
    });

    await waitFor(() =>
      expect(within(checklist).getByTestId('withheld-sentence').textContent).toBe(GYM_SENTENCE)
    );
    expect(within(checklist).getByTestId('withheld-chip').textContent).toContain(
      'Will not be sent to Mina · 1 sentence · rule:'
    );
    const delivered = within(panel).getByRole('article', { name: 'Draft Weekly update' });
    expect(within(delivered).getAllByTestId('withheld-sentence')).toHaveLength(1);
    expect(within(delivered).getByTestId('withheld-chip').textContent).toBe(
      'Not sent to Mina · 1 sentence · rule: birthday gift'
    );
    // The gym sentence is only in the second message.
    expect(within(delivered).queryByText(/gym membership/)).toBeNull();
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
        // VIS-05: an empty section is not rendered; one that is shown must not leak.
        const region = screen.queryByRole('region', { name: panel });
        for (const w of withheld) expect(region?.textContent ?? '').not.toContain(w.sentence);
      }),
      { numRuns: 12 }
    );
    for (const w of withheld) expect(document.body.textContent).not.toContain(w.sentence);
  });
});
