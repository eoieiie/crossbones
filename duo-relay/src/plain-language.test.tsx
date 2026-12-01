// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import fc from 'fast-check';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { STORY } from '../demo/story';
import { mountApp } from './test-support';

afterEach(cleanup);

async function switchTo(name: 'Mina' | 'Jun'): Promise<void> {
  await act(async () => {
    fireEvent.click(await screen.findByRole('button', { name }));
  });
  await waitFor(() =>
    expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true')
  );
}

async function clickNext(): Promise<void> {
  const next = await screen.findByRole('button', { name: 'Next' });
  await act(async () => {
    fireEvent.click(next);
  });
  const reset = screen.getByRole('button', { name: 'Reset' }) as HTMLButtonElement;
  await waitFor(() => expect(reset.disabled).toBe(false));
}

describe('DUO-48: one status vocabulary', () => {
  test("DUO-48: the sender reads the recipient's state in the thread, the draft and the detail", async () => {
    await mountApp({ steps: 1 });
    const thread = await screen.findByRole('region', { name: 'Thread' });
    const card = within(thread).getByRole('button', { name: /Weekly update/ });
    expect(card.textContent).toContain("Sent · Mina's AI hasn't opened it");
    const draft = screen.getByRole('article', { name: 'Draft Weekly update' });
    expect(within(draft).getByTestId('draft-status').textContent).toContain(
      "Sent · Mina's AI hasn't opened it"
    );
    const detail = screen.getByRole('article', { name: 'Handoff detail' });
    expect(detail.closest('li')?.textContent).toContain("Sent · Mina's AI hasn't opened it");
    expect(document.body.textContent).not.toContain('Delivered');
  });

  test('DUO-48: the recipient reads the plain state "New" for the same handoff', async () => {
    await mountApp({ viewer: 'mina', steps: 1 });
    const thread = await screen.findByRole('region', { name: 'Thread' });
    const card = within(thread).getByRole('button', { name: /Weekly update/ });
    expect(within(card).getByText('New')).toBeTruthy();
    expect(card.textContent).not.toContain('Sent ·');
  });

  test('DUO-48: after Jun\'s AI accepts, the sender of the request reads "Accepted by Jun\'s AI"', async () => {
    await mountApp({ viewer: 'mina', steps: 3 });
    const thread = await screen.findByRole('region', { name: 'Thread' });
    const card = within(thread).getByRole('button', { name: /Pilot terms request/ });
    expect(card.textContent).toContain("Accepted by Jun's AI");
    await switchTo('Jun');
    const junCard = within(screen.getByRole('region', { name: 'Thread' })).getByRole('button', {
      name: /Pilot terms request/,
    });
    expect(within(junCard).getByText('Accepted')).toBeTruthy();
  });
});

describe('DUO-49: step 0 is an unsent draft with a Send button', () => {
  test('DUO-49: Send runs the first story step and delivers the update without the birthday sentence', async () => {
    const m = await mountApp();
    const draft = await screen.findByRole('article', { name: 'Draft Weekly update' });
    expect(within(draft).getByTestId('draft-status').textContent).toBe('Draft, not sent to Mina');
    await act(async () => {
      fireEvent.click(within(draft).getByRole('button', { name: 'Send to Mina' }));
    });
    await waitFor(() => expect(m.stepStore.get()).toBe(1));
    const snap = await m.client.snapshot();
    if (!snap.ok) throw new Error('snapshot');
    const sent = snap.value.handoffs.find((h) => h.summary === 'Weekly update');
    expect(sent?.body).not.toContain('birthday gift');
    expect(sent?.body).toContain('pricing page copy');
    expect(snap.value.withheld).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Send to Mina' })).toBeNull();
  });

  test('DUO-49: the gym sentence is only in the second message', async () => {
    const { DRAFTS } = await import('../demo/seed');
    expect(DRAFTS[0]?.text).not.toMatch(/gym membership/i);
    expect(DRAFTS[1]?.text).toMatch(/gym membership/);
  });
});

describe('DUO-50: each step selects the item it changed', () => {
  test('DUO-50: after each handoff step the thread shows that handoff as selected', async () => {
    await mountApp();
    const expected = [
      'Weekly update',
      'Launch checklist',
      'Pilot terms request',
      'Pilot email plan',
    ];
    for (const summary of expected) {
      await clickNext();
      const detail = await screen.findByRole('article', { name: 'Handoff detail' });
      expect(detail.closest('li')?.textContent).toContain(summary);
      const pressed = screen
        .getAllByRole('button', { pressed: true })
        .find((b) => b.textContent?.includes(summary));
      expect(pressed).toBeTruthy();
    }
  });

  test('DUO-50: the last step selects the Done handoff with its receipt', async () => {
    await mountApp({ steps: STORY.length - 1 });
    await clickNext();
    const detail = await screen.findByRole('article', { name: 'Handoff detail' });
    expect(detail.closest('li')?.textContent).toContain('Pilot terms request');
    expect(detail.closest('li')?.textContent).toContain('Done');
    expect(within(detail).getByTestId('receipt-id').textContent).toMatch(/\S/);
  });

  test('DUO-50: an action step highlights the email card it changed', async () => {
    await mountApp({ viewer: 'mina', steps: 6 });
    await clickNext();
    const card = await screen.findByRole('article', { name: /^Approval Email to Dana/ });
    expect(card.className).toContain('duo-card-open');
  });
});

describe('DUO-51: the shared stepper', () => {
  test('DUO-51: the stepper sits right under the header, before the panels', async () => {
    await mountApp();
    const header = await screen.findByRole('banner');
    // VIS-11: the demo bar is the row right under the top bar; the stepper opens it.
    const bar = header.nextElementSibling;
    expect(bar?.className).toContain('cb-frame-demo');
    expect(bar?.firstElementChild?.getAttribute('aria-label')).toBe('Demo steps');
  });

  test('DUO-51: Back asks the app to restart from the seed and replay one step fewer', async () => {
    const onReset = vi.fn(async () => undefined);
    const m = await mountApp({ steps: 3, onReset });
    const back = await screen.findByRole('button', { name: 'Back' });
    await act(async () => {
      fireEvent.click(back);
    });
    await waitFor(() => expect(onReset).toHaveBeenCalledWith(2));
    expect(m.stepStore.get()).toBe(2);
    expect(screen.getByTestId('step-counter').textContent).toBe('Step 2 of 11');
  });

  test('DUO-51: the caption of the step just done is shown next to Next', async () => {
    await mountApp();
    await clickNext();
    expect(screen.getByTestId('step-caption').textContent).toBe(
      "Just now: Jun's AI sent the weekly update. One sentence stayed behind · Jun's agent"
    );
  });
});

describe('DUO-52: a blocked message is a card next to the corrected one', () => {
  test('DUO-52: the claim step shows "Blocked a false \'sent\'" above the corrected message', async () => {
    await mountApp({ steps: 4 });
    await clickNext();
    const blocked = await screen.findByTestId('blocked-card');
    expect(blocked.textContent).toContain("Blocked a false 'sent'");
    expect(blocked.textContent).toContain('The pilot email was sent to Dana.');
    expect(blocked.textContent).toContain('Not delivered');
    const item = blocked.closest('li');
    expect(item?.textContent).toContain('Pilot email status');
    expect(item?.querySelector('button')?.textContent).toContain('Pilot email status');
  });

  test('DUO-52: the other person never sees a blocked message, so a masked phone number stays masked', async () => {
    await mountApp({ steps: 2 });
    await clickNext();
    expect(screen.queryByTestId('blocked-card')).toBeNull();
    expect(document.body.textContent).not.toContain('415-555-0134');
    await switchTo('Mina');
    const card = await screen.findByTestId('blocked-card');
    expect(card.textContent).not.toContain('415-555-0134');
    expect(card.textContent).toContain('Not delivered');
  });
});

describe('DUO-53: plain language first, codes second', () => {
  test('DUO-53: the approval card is titled with the action and its recipient, the code is a tooltip', async () => {
    await mountApp({ viewer: 'mina', steps: 6 });
    const card = await screen.findByRole('article', { name: 'Approval Email to Dana (Northwind)' });
    const heading = within(card).getByRole('heading', { name: 'Email to Dana (Northwind)' });
    expect(heading.getAttribute('title')).toBe('send_email');
    expect(card.textContent).not.toContain('send_email');
  });

  test('DUO-53: guard hits read in words with the code beside them', async () => {
    await mountApp({ steps: 3 });
    await clickNext();
    const result = await screen.findByTestId('step-result');
    expect(within(result).getByText('AI note left in the text')).toBeTruthy();
    expect(within(result).getByText('META-01')).toBeTruthy();
  });

  test('DUO-53: the connector receipt id is behind Details and the chip explains the fingerprint', async () => {
    await mountApp({ viewer: 'mina', steps: 10 });
    const executed = await screen.findByLabelText('Executed Email to Dana (Northwind)');
    const id = within(executed).getByTestId('receipt-id');
    expect(id.closest('details')?.open).toBe(false);
    const chip = document.querySelector('code.cb-chip[title]') as HTMLElement;
    expect(chip.getAttribute('title')).toContain('first 8 characters of the text');
  });

  test('DUO-53: the sent draft says "Not sent to Mina" and the proof view adds the code beside it', async () => {
    await mountApp({ steps: 1 });
    const chip = await screen.findByTestId('withheld-chip');
    expect(chip.textContent).toContain('Not sent to Mina');
    expect(screen.queryByRole('region', { name: 'Withheld list' })).toBeNull();
  });
});

describe('DUO-54: Needs you shows only what the viewer can act on', () => {
  test('DUO-54: Mina sees the email under Needs you with live buttons; Jun sees it under Waiting on Mina', async () => {
    await mountApp({ viewer: 'mina', steps: 6 });
    const needs = await screen.findByRole('region', { name: 'Needs you' });
    expect(within(needs).getByRole('button', { name: 'Approve' })).toBeTruthy();
    expect(within(needs).queryByRole('region', { name: 'Waiting on others' })).toBeNull();
    await switchTo('Jun');
    const junNeeds = screen.getByRole('region', { name: 'Needs you' });
    expect(within(junNeeds).getByText('Nothing needs you right now.')).toBeTruthy();
    const waiting = within(junNeeds).getByRole('region', { name: 'Waiting on others' });
    expect(within(waiting).getByRole('heading', { name: 'Waiting on Mina' })).toBeTruthy();
  });

  test('PROP-DUO-07: at any step, for both viewers, no button under Needs you is disabled', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: STORY.length }),
        fc.constantFrom('mina', 'jun'),
        async (steps, viewer) => {
          cleanup();
          await mountApp({ viewer, steps });
          await screen.findByRole('heading', { name: 'Duo Relay' });
          // VIS-05: before any action exists the section is not shown.
          const needs = screen.queryByRole('region', { name: 'Needs you' });
          if (!needs) return;
          const own = [...needs.querySelectorAll('button')].filter(
            (b) => !b.closest('[aria-label="Waiting on others"]')
          );
          for (const b of own) expect((b as HTMLButtonElement).disabled).toBe(false);
          const waiting = needs.querySelector('[aria-label="Waiting on others"]');
          expect(waiting?.querySelectorAll('button').length ?? 0).toBe(0);
        }
      ),
      { numRuns: 12 }
    );
  });
});

describe('DUO-55: subtitle', () => {
  test('DUO-55: the subtitle sits under the app name', async () => {
    await mountApp();
    const subtitle = await screen.findByTestId('subtitle');
    expect(subtitle.textContent).toBe(
      'Two cofounders, two AIs. Only what you meant to share crosses between you.'
    );
    // VIS-11: the app name is in the top bar; the subtitle opens the main column under it.
    expect(screen.getByRole('banner').textContent).toContain('Duo Relay');
    expect(subtitle.parentElement?.tagName).toBe('MAIN');
    expect(subtitle.previousElementSibling).toBeNull();
  });
});

describe('DUO-56: dates use en-US in the viewer time zone', () => {
  test('DUO-56: the approval time is formatted as en-US, not as a fixed UTC string', async () => {
    await mountApp({ viewer: 'mina', steps: 7 });
    const state = await screen.findByTestId('approved-state');
    expect(state.textContent).toMatch(/· \w{3} \d{1,2}, \d{4}, \d{1,2}:\d{2}\s?(AM|PM) ·/);
    expect(state.textContent).not.toContain('UTC');
  });
});
