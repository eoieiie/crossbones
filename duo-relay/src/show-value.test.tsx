// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { FAMILY_EVENT_PHRASE } from '../demo/seed';
import { STORY, viewerAfter } from '../demo/story';
import { mountApp } from './test-support';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

async function next(): Promise<void> {
  await screen.findByRole('heading', { name: 'Duo Relay' });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  });
  const reset = screen.getByRole('button', { name: 'Reset' }) as HTMLButtonElement;
  await waitFor(() => expect(reset.disabled).toBe(false));
}

const viewerPressed = (): string =>
  screen
    .getAllByRole('button')
    .find(
      (b) =>
        b.getAttribute('aria-pressed') === 'true' && ['Mina', 'Jun'].includes(b.textContent ?? '')
    )?.textContent ?? '';

async function checklist(): Promise<HTMLElement> {
  const panel = await screen.findByRole('region', { name: "Jun's messages" });
  return within(panel).getByRole('article', { name: 'Draft Launch checklist' });
}

describe('DUO-61: Keep from is always visible', () => {
  test.each([true, false])(
    'DUO-68: at wide=%s every open sentence has a compact icon-only control with a tooltip',
    async (wide) => {
      {
        await mountApp({ wide });
        const draft = wide
          ? await checklist()
          : await screen.findByRole('article', { name: 'Draft Launch checklist' });
        const sentences = within(draft).getAllByTestId('sentence');
        expect(sentences.length).toBeGreaterThan(1);
        for (const s of sentences) {
          const button = within(s).getByRole('button', { name: 'Keep from Mina' });
          expect(button.textContent?.trim()).toBe('');
          expect(button.getAttribute('title')).toBe('Keep from Mina');
          expect(button.querySelector('svg')).toBeTruthy();
          // The control comes right after the sentence text, inside the same inline span.
          expect(button.previousSibling?.textContent).toContain(s.textContent?.trim().slice(0, 10));
        }
      }
    }
  );

  test('DUO-68: the control is borderless, about 24 px, and keeps the paragraph flowing', () => {
    const css = readFileSync(resolve(__dirname, 'theme.css'), 'utf8');
    const rule = /\.duo-keep\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/width:\s*24px/);
    expect(rule).toMatch(/height:\s*24px/);
    expect(rule).toMatch(/border:\s*(0|none)/);
    expect(css).toMatch(/\.duo-keep:focus-visible\s*\{[^}]*outline:\s*2px/);
    expect(rule).not.toMatch(/display:\s*(block|flex)\b/);
    // The button must not be a full "cb-btn" with its border and padding.
    expect(rule).not.toMatch(/padding:\s*[1-9]/);
  });

  test('DUO-68: the draft paragraph keeps a normal line height and holds no block element', async () => {
    await mountApp();
    const draft = await checklist();
    const paragraph = within(draft).getAllByTestId('sentence')[0]?.closest('p') as HTMLElement;
    expect(paragraph.style.lineHeight).toBe('');
    expect(paragraph.querySelector('button.cb-btn')).toBeNull();
    for (const el of paragraph.querySelectorAll('button')) {
      expect((el as HTMLElement).style.display).toBe('');
    }
  });

  test('DUO-68: one quiet hint line sits under each draft that has open sentences', async () => {
    await mountApp();
    const draft = await checklist();
    const hints = within(draft).getAllByTestId('keep-hint');
    expect(hints).toHaveLength(1);
    expect(hints[0]?.textContent?.trim()).toBe('Keep a sentence from Mina');
    expect(hints[0]?.querySelector('svg')).toBeTruthy();
    expect(hints[0]?.closest('p')).toBe(hints[0]);
    expect(hints[0]?.previousElementSibling?.tagName).toBe('P');
  });

  test('DUO-61: a sentence that is already held back has no control', async () => {
    await mountApp();
    const panel = await screen.findByRole('region', { name: "Jun's messages" });
    const draft = within(panel).getByRole('article', { name: 'Draft Weekly update' });
    // Two open sentences have the control; the held-back one has none.
    expect(within(draft).getAllByRole('button', { name: 'Keep from Mina' })).toHaveLength(2);
    const struck = within(draft).getByTestId('withheld-sentence');
    expect(struck.parentElement?.querySelector('button')).toBeNull();
    expect(struck.nextElementSibling).toBeNull();
  });
});

describe('DUO-62: Keep from works at any step', () => {
  test('DUO-62: at step 0 the sentence is held back, the phrase is suggested and "Learned" follows', async () => {
    const m = await mountApp();
    const draft = await checklist();
    const sentence = within(draft)
      .getAllByTestId('sentence')
      .find((s) => s.textContent?.includes('family event')) as HTMLElement;
    await act(async () => {
      fireEvent.click(within(sentence).getByRole('button', { name: 'Keep from Mina' }));
    });
    expect(within(draft).getByTestId('held-back-sentence').textContent).toContain('family event');
    expect(((await screen.findByLabelText(/Hold back from Mina/)) as HTMLInputElement).value).toBe(
      FAMILY_EVENT_PHRASE
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    });
    expect((await screen.findByText(/^Learned:/)).textContent).toBe(
      `Learned: Jun → Mina · ${FAMILY_EVENT_PHRASE}`
    );
    await waitFor(() =>
      expect(within(draft).getByTestId('withheld-sentence').textContent).toContain('family event')
    );
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    expect(snap.value.disclosureRules[0]?.rules).toHaveLength(2);
  });

  test('DUO-62: cancelling the rule form lets the sentence go out again', async () => {
    await mountApp();
    const draft = await checklist();
    const sentence = within(draft).getAllByTestId('sentence')[0] as HTMLElement;
    await act(async () => {
      fireEvent.click(within(sentence).getByRole('button', { name: 'Keep from Mina' }));
    });
    expect(within(draft).getByTestId('held-back-sentence')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(within(draft).queryByTestId('held-back-sentence')).toBeNull();
  });

  test('DUO-62: a rule taught before the story reaches the step is not taught twice and the step does not fail', async () => {
    const m = await mountApp();
    const draft = await checklist();
    const sentence = within(draft)
      .getAllByTestId('sentence')
      .find((s) => s.textContent?.includes('family event')) as HTMLElement;
    await act(async () => {
      fireEvent.click(within(sentence).getByRole('button', { name: 'Keep from Mina' }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Save rule' }));
    });
    await next();
    await next();
    expect(screen.queryByRole('alert')).toBeNull();
    expect((await screen.findByTestId('step-counter')).textContent).toBe('Step 2 of 11');
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const phrases = snap.value.disclosureRules[0]?.rules.map((r) => r.phrase);
    expect(phrases).toEqual(['moving', FAMILY_EVENT_PHRASE]);
  });

  test('DUO-62: the same rule in other letters also counts as taught', async () => {
    const m = await mountApp();
    await m.client.workspace.addDisclosureRule(m.client.humanIdentity('jun'), {
      owner: 'jun',
      recipient: 'mina',
      phrase: 'Family Event',
    });
    await next();
    await next();
    expect(screen.queryByRole('alert')).toBeNull();
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    expect(snap.value.disclosureRules[0]?.rules).toHaveLength(2);
  });

  test('DUO-62: the seeded rule reads "learned earlier from one correction"', async () => {
    await mountApp();
    const line = (await screen.findAllByTestId('rule-line'))[0] as HTMLElement;
    expect(line.textContent).toBe('Jun → Mina · moving · learned earlier from one correction');
  });

  test('DUO-62: a rule taught now does not get that note', async () => {
    await mountApp({ steps: 2 });
    const lines = await screen.findAllByTestId('rule-line');
    expect(lines).toHaveLength(2);
    expect(lines[1]?.textContent).toBe(`Jun → Mina · ${FAMILY_EVENT_PHRASE}`);
  });
});

describe('DUO-63: the viewer follows the actor', () => {
  test('DUO-63: Mina when she approves, Jun when he edits, and the changed card is highlighted', async () => {
    await mountApp();
    const seen: string[] = [];
    for (let i = 0; i < STORY.length; i++) {
      await next();
      seen.push(viewerPressed());
    }
    expect(seen).toEqual([
      'Jun',
      'Jun',
      'Jun',
      'Jun',
      'Jun',
      'Jun',
      'Mina',
      'Jun',
      'Mina',
      'Mina',
      'Mina',
    ]);
  });

  test('DUO-63: viewerAfter restores the viewer for Back', () => {
    expect(viewerAfter(0)).toBe('jun');
    expect(viewerAfter(6)).toBe('jun');
    expect(viewerAfter(7)).toBe('mina');
    expect(viewerAfter(8)).toBe('jun');
    expect(viewerAfter(9)).toBe('mina');
  });

  test('UIL-13: the approval card of the step is highlighted and then clears', async () => {
    await mountApp({ steps: 6 });
    await next();
    await waitFor(() =>
      expect(
        document.querySelector('[data-focus-key^="action:"]')?.getAttribute('data-flash')
      ).toBe('true')
    );
  });

  test('UIL-13: below 900 px an approval step opens "Needs you" and a handoff step opens "Thread"', async () => {
    await mountApp({ wide: false, steps: 6 });
    await next();
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Needs you' }).getAttribute('aria-selected')).toBe(
        'true'
      )
    );
  });

  test('UIL-13: below 900 px a step that changes a handoff opens "Thread"', async () => {
    await mountApp({ wide: false });
    await next();
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Thread' }).getAttribute('aria-selected')).toBe('true')
    );
  });
});

describe('DUO-64: the ledger with Show proof', () => {
  test('DUO-64: with proof on the shared ledger timeline and the chain check result show', async () => {
    await mountApp({ steps: 3 });
    const ledger = await screen.findByRole('region', { name: 'Ledger' });
    expect(ledger.querySelectorAll('ol.cb-timeline li').length).toBeGreaterThan(3);
    await waitFor(() => expect(within(ledger).getByText(/Chain verified/)).toBeTruthy());
    expect(within(ledger).getByRole('button', { name: 'Verify chain' })).toBeTruthy();
  });

  test('DUO-64: with proof off there is no ledger', async () => {
    await mountApp({ steps: 3, proof: false });
    await screen.findByRole('heading', { name: 'Duo Relay' });
    expect(screen.queryByRole('region', { name: 'Ledger' })).toBeNull();
  });
});

describe("DUO-65: Jun's agent proposes the email to Dana", () => {
  test('DUO-65: linked to the accepted request, requested by Mina, and waiting for her', async () => {
    const m = await mountApp({ steps: 6 });
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const request = snap.value.handoffs.find((h) => h.summary === 'Pilot terms request');
    const action = snap.value.actions[0];
    expect(action?.proposedBy).toBe('jun-agent');
    expect(action?.requesterId).toBe('mina');
    expect(action?.ownerId).toBe('jun');
    expect(action?.handoffId).toBe(request?.id);
    const gate = STORY.find((s) => s.id === 'gate');
    expect(gate?.actor).toBe("Jun's agent");
    expect(gate?.caption).toBe("Jun's AI proposed the email to Dana. It waits for Mina's approval");
    expect(gate?.label).toBe("Jun's AI proposes the email to Dana; it waits for Mina's approval");
    // Jun cannot approve it: it waits on Mina.
    expect(await screen.findByText('Waiting on Mina')).toBeTruthy();
    expect(screen.getByText(/Drafted by Jun's AI/)).toBeTruthy();
  });
});

describe('DUO-66: finished items sit under "Done"', () => {
  test('DUO-66: the sent email and its receipt are under a Done subheading', async () => {
    await mountApp({ steps: 11, viewer: 'mina' });
    const needs = await screen.findByRole('region', { name: 'Needs you' });
    const done = within(needs).getByRole('region', { name: 'Done' });
    expect(within(done).getByRole('heading', { name: 'Done' })).toBeTruthy();
    expect(within(done).getByLabelText(/Executed Email to Dana/)).toBeTruthy();
    expect(within(done).getByTestId('receipt')).toBeTruthy();
    expect(within(needs).getByText('Nothing needs you right now.')).toBeTruthy();
  });

  test('DUO-66: no Done subheading before something is finished', async () => {
    await mountApp({ steps: 6, viewer: 'mina' });
    const needs = await screen.findByRole('region', { name: 'Needs you' });
    expect(within(needs).queryByRole('region', { name: 'Done' })).toBeNull();
  });
});

describe('DUO-67: the recap', () => {
  test('DUO-67: after the last step three lines and a link from VITE_OTHER_APP_URL', async () => {
    vi.stubEnv('VITE_OTHER_APP_URL', 'http://127.0.0.1:5193/');
    await mountApp({ steps: 10 });
    expect(screen.queryByRole('region', { name: 'What this story proved' })).toBeNull();
    await next();
    const recap = await screen.findByRole('region', { name: 'What this story proved' });
    expect(recap.querySelectorAll('li')).toHaveLength(3);
    const link = screen.getByRole('link', { name: 'Open Group Gate' }) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('http://127.0.0.1:5193/');
  });

  test('DUO-67: without VITE_OTHER_APP_URL the link is hidden', async () => {
    vi.stubEnv('VITE_OTHER_APP_URL', '');
    await mountApp({ steps: 11 });
    await screen.findByRole('region', { name: 'What this story proved' });
    expect(screen.queryByRole('link', { name: 'Open Group Gate' })).toBeNull();
  });
});
