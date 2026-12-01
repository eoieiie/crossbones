// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fc from 'fast-check';
import { afterEach, describe, expect, test } from 'vitest';
import { GYM_PHRASE, GYM_SENTENCE } from '../demo/seed';
import { STORY } from '../demo/story';
import { checkPhrase, shortText, suggestPhrase } from './phrase';
import { mountApp, type Mounted } from './test-support';

afterEach(cleanup);

const css = readFileSync(resolve(__dirname, 'theme.css'), 'utf8');

async function runSteps(m: Mounted, count: number): Promise<void> {
  for (const step of STORY.slice(0, count)) await step.run(m.client.workspace);
}

async function switchTo(name: 'Mina' | 'Jun'): Promise<void> {
  const button = await screen.findByRole('button', { name });
  await act(async () => {
    fireEvent.click(button);
  });
  await waitFor(() =>
    expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true')
  );
}

async function openConsole(viewer = 'jun'): Promise<{ m: Mounted; c: HTMLElement }> {
  const m = await mountApp({ viewer });
  fireEvent.click(await screen.findByRole('button', { name: 'Act as an agent' }));
  return { m, c: await screen.findByRole('region', { name: 'Act as an agent' }) };
}

describe('DUO-35: the withheld chip sits below the paragraph', () => {
  test('DUO-35: the struck sentence stays in the paragraph and the chip is outside it', async () => {
    await mountApp();
    const card = await screen.findByRole('article', { name: 'Draft Weekly update' });
    const chip = within(card).getByTestId('withheld-chip');
    const paragraph = within(card).getByTestId('withheld-sentence').closest('p');
    expect(paragraph).not.toBeNull();
    expect(paragraph?.contains(chip)).toBe(false);
    expect(paragraph?.nextElementSibling?.contains(chip)).toBe(true);
    expect(paragraph?.textContent).toContain("buy Mom's birthday gift");
    expect(paragraph?.textContent).toContain('Talk soon.');
  });
});

describe('DUO-36: the left column is titled with the viewer', () => {
  test('DUO-36: Jun sees "Jun\'s messages" and Mina sees "Mina\'s messages"', async () => {
    await mountApp();
    expect(await screen.findByRole('heading', { name: "Jun's messages" })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Drafts' })).toBeNull();
    await switchTo('Mina');
    expect(await screen.findByRole('heading', { name: "Mina's messages" })).toBeTruthy();
  });

  test('DUO-36: a sent card says what Mina\'s side did with it, an unsent card says "Draft, not sent"', async () => {
    await mountApp({ steps: 1 });
    const weekly = await screen.findByRole('article', { name: 'Draft Weekly update' });
    expect(weekly.textContent).toContain("Sent · Mina's AI hasn't opened it · to Mina");
    expect(weekly.textContent).not.toContain('Delivered');
    const checklist = screen.getByRole('article', { name: 'Draft Launch checklist' });
    expect(checklist.textContent).toContain('Draft, not sent · to Mina');
  });
});

describe('DUO-37: bodies use the UI font', () => {
  test('DUO-37: the body style does not set monospace and chips for text are plain', () => {
    expect(css).toMatch(/\.cb-app \.cb-body\s*\{\s*font:\s*inherit;/);
    expect(css).toMatch(/\.cb-chip\.duo-plain\s*\{\s*font:\s*inherit;/);
  });

  test('DUO-37: fingerprints and rule IDs stay in the monospace chip and badge', async () => {
    await mountApp({ steps: 1 });
    const detail = await screen.findByRole('article', { name: 'Handoff detail' });
    expect(within(detail.closest('li') as HTMLElement).getByText(/^Fingerprint · /).className).toBe(
      'cb-chip'
    );
    expect(within(detail).getByTestId('handoff-body').className).toBe('cb-body');
  });
});

describe('DUO-38: a learned rule stores a short phrase', () => {
  test('DUO-38: the suggestion for the gym sentence is "gym membership"', () => {
    expect(suggestPhrase(GYM_SENTENCE)).toBe(GYM_PHRASE);
  });

  test('PROP-DUO-05: a suggestion has one to four words and passes its own check', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[A-Za-z][A-Za-z ,.']{3,80}$/), (sentence) => {
        const phrase = suggestPhrase(sentence);
        const n = phrase.split(/\s+/).filter(Boolean).length;
        fc.pre(n > 0);
        expect(n).toBeLessThanOrEqual(4);
        expect(checkPhrase(sentence, phrase)).toBeNull();
      })
    );
  });

  test('DUO-38: a phrase of five words or words not in the sentence is refused', () => {
    expect(checkPhrase(GYM_SENTENCE, 'I have a gym membership')).not.toBeNull();
    expect(checkPhrase(GYM_SENTENCE, 'final exam')).not.toBeNull();
    expect(checkPhrase(GYM_SENTENCE, '')).not.toBeNull();
    expect(checkPhrase(GYM_SENTENCE, 'Gym  membership')).toBeNull();
  });

  test('DUO-38: marking offers an editable suggestion and stores the confirmed phrase', async () => {
    const m = await mountApp();
    const sentence = (await screen.findAllByTestId('sentence')).find((s) =>
      s.textContent?.includes('gym membership')
    ) as HTMLElement;
    fireEvent.focus(sentence);
    await act(async () => {
      fireEvent.click(within(sentence).getByRole('button', { name: 'Keep from Mina' }));
    });
    const input = (await screen.findByLabelText(/Hold back from Mina/)) as HTMLInputElement;
    expect(input.value).toBe('gym membership');
    fireEvent.change(input, { target: { value: 'gym' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    });
    expect((await screen.findByText(/^Learned:/)).textContent).toBe('Learned: Jun → Mina · gym');
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const rules = snap.value.disclosureRules.find((r) => r.owner === 'jun');
    expect(rules?.rules.map((r) => r.phrase)).toEqual(['birthday gift', 'gym']);
  });

  test('DUO-38: a phrase that is not in the sentence shows an error and stores nothing', async () => {
    const m = await mountApp();
    const sentence = (await screen.findAllByTestId('sentence')).find((s) =>
      s.textContent?.includes('gym membership')
    ) as HTMLElement;
    fireEvent.focus(sentence);
    await act(async () => {
      fireEvent.click(within(sentence).getByRole('button', { name: 'Keep from Mina' }));
    });
    fireEvent.change(await screen.findByLabelText(/Hold back from Mina/), {
      target: { value: 'final birthday gift' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    });
    expect((await screen.findByRole('alert')).textContent).toContain('appear in the sentence');
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    expect(snap.value.disclosureRules[0]?.rules).toHaveLength(1);
  });

  test('DUO-38: a long rule shows a cut text with the full text in the title', () => {
    const long = 'x'.repeat(80);
    expect(shortText(long).length).toBeLessThanOrEqual(32);
    expect(shortText('gym membership')).toBe('gym membership');
  });

  test('DUO-38: a stored long rule is cut on screen and complete in its title', async () => {
    const m = await mountApp();
    await m.client.workspace.addDisclosureRule(m.client.humanIdentity('jun'), {
      owner: 'jun',
      recipient: 'mina',
      phrase: GYM_SENTENCE,
    });
    await screen.findByRole('heading', { name: "Jun's messages" });
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Mina' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Jun' }));
    });
    const lines = await screen.findAllByTestId('rule-line');
    const line = lines.find((l) => l.getAttribute('title') === GYM_SENTENCE);
    expect(line).toBeTruthy();
    expect(line?.textContent).toContain('…');
    expect(line?.textContent).not.toContain('please plan around it');
  });
});

describe('DUO-39: the selected handoff is marked', () => {
  test('DUO-39: the selected handoff expands in place, is pressed and has no separate "Selected" card', async () => {
    await mountApp({ steps: 1 });
    const detail = await screen.findByRole('article', { name: 'Handoff detail' });
    expect(screen.queryByRole('heading', { name: 'Selected' })).toBeNull();
    expect(detail.closest('li')?.querySelector('button')?.getAttribute('aria-pressed')).toBe(
      'true'
    );
    expect(detail.className).toContain('duo-detail');
  });
});

describe('DUO-40: the step counter and caption next to the buttons', () => {
  test('DUO-40: shows "Step n of 11" and the caption of the step just done, and follows the story', async () => {
    await mountApp();
    const counter = await screen.findByTestId('step-counter');
    expect(counter.textContent).toBe('Step 0 of 11 · ready');
    const stepper = screen.getByRole('region', { name: 'Demo steps' });
    expect(stepper.contains(screen.getByRole('button', { name: 'Next' }))).toBe(true);
    expect(stepper.contains(screen.getByTestId('step-caption'))).toBe(true);
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      });
      await waitFor(() =>
        expect(screen.getByTestId('step-counter').textContent).toBe(`Step ${i + 1} of 11`)
      );
    }
    await waitFor(() =>
      expect(screen.getByTestId('step-caption').textContent).toBe(
        "Just now: Mina's AI sent a request; the phone number was masked · Mina's agent and Jun's agent"
      )
    );
  });
});

describe('DUO-41: one approval state at a time', () => {
  test('DUO-41: before approval only "Waiting for Mina" shows, for both viewers', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 6);
    await switchTo('Jun');
    const waiting = await screen.findByRole('region', { name: 'Waiting on others' });
    expect(waiting.textContent).toContain('Waiting for Mina');
    expect(waiting.textContent).not.toContain('Approved by');
    await switchTo('Mina');
    const card = await screen.findByRole('article', { name: 'Approval Email to Dana (Northwind)' });
    expect(card.textContent).not.toContain('Approved by');
  });

  test('DUO-41: after approval only "Approved by Mina · time · fingerprint" shows', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 7);
    await switchTo('Jun');
    for (const viewer of ['Jun', 'Mina'] as const) {
      if (viewer === 'Mina') await switchTo('Mina');
      const needs = await screen.findByRole('region', { name: 'Needs you' });
      expect(needs.textContent).not.toContain('Waiting for');
      const state = within(needs).getByTestId('approved-state');
      // UIL-06: en-US date and time.
      expect(state.textContent).toMatch(
        /^Approved by Mina · \w{3} \d{1,2}, \d{4}, \d{1,2}:\d\d (AM|PM) · Approved version [0-9a-f]{8}$/
      );
    }
  });

  test('UIL-15: with Show proof off the approval line has no dangling separator', async () => {
    const m = await mountApp({ viewer: 'mina', proof: false });
    await runSteps(m, 7);
    await switchTo('Jun');
    const needs = await screen.findByRole('region', { name: 'Needs you' });
    const text = within(needs).getByTestId('approved-state').textContent ?? '';
    expect(text).toMatch(/^Approved by Mina · \w{3} \d{1,2}, \d{4}, \d{1,2}:\d\d (AM|PM)$/);
    expect(text.trim().endsWith('·')).toBe(false);
  });

  test('DUO-41: after execution the receipt replaces the approval card', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 10);
    await switchTo('Jun');
    await switchTo('Mina');
    const executed = await screen.findByLabelText('Executed Email to Dana (Northwind)');
    expect(within(executed).getByText('EVID-07')).toBeTruthy();
    expect(screen.queryByRole('article', { name: /^Approval / })).toBeNull();
    expect(document.body.textContent).not.toContain('Waiting for Mina');
  });
});

describe('DUO-42: a person outside the policy cannot approve', () => {
  test("DUO-42: Mina has no Approve button on Jun's action and sees it under Waiting on Jun", async () => {
    const m = await mountApp({ viewer: 'mina' });
    const agent = m.client.agentIdentity('jun-agent');
    if (!agent.ok) throw new Error('agent');
    const proposed = await m.client.workspace.proposeAction(agent.value, {
      actionType: 'send_email',
      content: 'To: Dana\nSubject: Terms\n\nHi Dana.',
    });
    expect(proposed.ok).toBe(true);
    await switchTo('Jun');
    await switchTo('Mina');
    const waiting = await screen.findByRole('region', { name: 'Waiting on others' });
    expect(within(waiting).getByRole('heading', { name: 'Waiting on Jun' })).toBeTruthy();
    expect(within(waiting).queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    expect(snap.value.approvals).toHaveLength(0);
  });
});

describe('DUO-43: Approve twice records one approval', () => {
  test('DUO-43: two quick clicks create exactly one approval', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 6);
    await switchTo('Jun');
    await switchTo('Mina');
    const approve = await screen.findByRole('button', { name: 'Approve' });
    await act(async () => {
      fireEvent.click(approve);
      fireEvent.click(approve);
    });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull());
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    expect(snap.value.approvals).toHaveLength(1);
  });
});

describe('DUO-44: an empty message cannot be sent from the console', () => {
  test('DUO-44: Send handoff is disabled with a reason until the body has text', async () => {
    const { m, c } = await openConsole();
    const send = within(c).getByRole('button', { name: 'Send handoff' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    const reason = document.getElementById(send.getAttribute('aria-describedby') ?? '');
    expect(reason?.textContent).toContain('empty message cannot be sent');
    fireEvent.change(within(c).getByLabelText('Body'), { target: { value: '   ' } });
    expect(send.disabled).toBe(true);
    fireEvent.change(within(c).getByLabelText('Body'), { target: { value: 'Hello' } });
    expect(send.disabled).toBe(false);
    expect(send.getAttribute('aria-describedby')).toBeNull();
    const before = await m.client.snapshot();
    if (!before.ok) throw new Error('snapshot');
    expect(before.value.handoffs).toHaveLength(0);
  });
});

describe('DUO-45: an invalid evidence link shows EVID-02 and the fix hint', () => {
  test('DUO-45: adding "not a link" is rejected with EVID-02 and nothing is added', async () => {
    const { m, c } = await openConsole('mina');
    fireEvent.change(within(c).getByLabelText('Summary'), { target: { value: 'Deck' } });
    fireEvent.change(within(c).getByLabelText('Body'), { target: { value: 'Please review.' } });
    await act(async () => {
      fireEvent.click(within(c).getByRole('button', { name: 'Send handoff' }));
    });
    await within(c).findByRole('status');
    fireEvent.change(within(c).getByLabelText('Agent'), { target: { value: 'jun-agent' } });
    const select = within(c).getByLabelText('Handoff') as HTMLSelectElement;
    await waitFor(() =>
      expect([...select.options].some((o) => o.text.startsWith('Deck'))).toBe(true)
    );
    fireEvent.change(select, {
      target: { value: [...select.options].find((o) => o.text.startsWith('Deck'))?.value },
    });
    await act(async () => {
      fireEvent.click(within(c).getByRole('button', { name: 'Read handoff' }));
    });
    const read = await within(c).findByTestId('agent-read');
    const fingerprint = /Fingerprint: ([0-9a-f]{8})/.exec(read.textContent ?? '')?.[1] ?? '';
    fireEvent.change(within(c).getByLabelText('Fingerprint'), { target: { value: fingerprint } });
    await act(async () => {
      fireEvent.click(within(c).getByRole('button', { name: 'Accept' }));
    });
    await waitFor(() =>
      expect(within(c).getByRole('status').textContent).toBe('Handoff is Accepted')
    );
    fireEvent.change(within(c).getByLabelText('URL'), { target: { value: 'not a link' } });
    await act(async () => {
      fireEvent.click(within(c).getByRole('button', { name: 'Add evidence' }));
    });
    const alert = await within(c).findByRole('alert');
    expect(within(alert).getByText('EVID-02')).toBeTruthy();
    expect(alert.textContent).toContain('http://');
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    expect(snap.value.handoffs.every((h) => h.evidence.length === 0)).toBe(true);
  });
});

describe('DUO-46: a storage failure is reported and changes nothing', () => {
  test('DUO-46: a failed approve shows "Couldn\'t save. Try again." and a retry works once', async () => {
    const m = await mountApp({ viewer: 'mina' });
    await runSteps(m, 6);
    await switchTo('Jun');
    await switchTo('Mina');
    const approve = await screen.findByRole('button', { name: 'Approve' });
    const append = m.storage.append.bind(m.storage);
    m.storage.append = async () => {
      throw new Error('quota exceeded');
    };
    const ledgerBefore = await m.storage.exportLedger();
    await act(async () => {
      fireEvent.click(approve);
    });
    expect((await screen.findByTestId('save-failed')).textContent).toBe(
      "Couldn't save. Try again."
    );
    expect(await m.storage.exportLedger()).toBe(ledgerBefore);
    let snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    expect(snap.value.approvals).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Approve' })).toBeTruthy();

    m.storage.append = append;
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    });
    await waitFor(() => expect(screen.queryByTestId('save-failed')).toBeNull());
    snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    expect(snap.value.approvals).toHaveLength(1);
    expect(snap.value.chain.readOnly).toBe(false);
  });

  test('DUO-46: a failed console send shows "Couldn\'t save. Try again."', async () => {
    const { m, c } = await openConsole();
    fireEvent.change(within(c).getByLabelText('Body'), { target: { value: 'Hello' } });
    m.storage.append = async () => {
      throw new Error('quota exceeded');
    };
    await act(async () => {
      fireEvent.click(within(c).getByRole('button', { name: 'Send handoff' }));
    });
    expect((await screen.findByTestId('save-failed')).textContent).toBe(
      "Couldn't save. Try again."
    );
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    expect(snap.value.handoffs).toHaveLength(0);
  });
});

describe('DUO-47: focus ring and live announcements', () => {
  test('DUO-47: the stylesheet draws a focus ring on every control type and never removes it', () => {
    const shared = readFileSync(resolve(__dirname, '../../skeleton/ui/src/styles.css'), 'utf8');
    // One universal :focus-visible rule covers every control type.
    expect(shared).toMatch(
      /(^|\n):focus-visible\s*\{[^}]*outline:\s*var\(--cb-focus-width\) solid var\(--cb-accent\)/
    );
    expect(shared).not.toMatch(/outline:\s*(none|0)/);
  });

  test('DUO-47: guard results are announced politely', async () => {
    await mountApp({ viewer: 'mina', steps: 3 });
    const nextButton = await screen.findByRole('button', { name: 'Next' });
    await act(async () => {
      fireEvent.click(nextButton);
    });
    await switchTo('Jun');
    await switchTo('Mina');
    const steps = screen.getByRole('region', { name: 'Demo steps' });
    expect(steps.getAttribute('aria-live')).toBe('polite');
    const { c } = await openConsole();
    fireEvent.change(within(c).getByLabelText('Body'), { target: { value: 'Call 415-555-0134' } });
    await act(async () => {
      fireEvent.click(within(c).getByRole('button', { name: 'Send handoff' }));
    });
    const alert = await within(c).findByRole('alert');
    expect(alert.getAttribute('aria-live')).toBe('polite');
  });

  test('DUO-47: focus ring is 2px with 2px offset', () => {
    const tokens = readFileSync(resolve(__dirname, '../../skeleton/ui/src/tokens.css'), 'utf8');
    expect(tokens).toMatch(/--cb-focus-width:\s*2px/);
    expect(tokens).toMatch(/--cb-focus-offset:\s*2px/);
  });
});
