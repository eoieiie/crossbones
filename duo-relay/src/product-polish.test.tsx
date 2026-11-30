// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { splitBody } from '@crossbones/core';
import { appConfig } from '../app.config';
import { EMAIL_BODY, REQUEST_BODY, STORY } from '../demo/story';
import { mountApp } from './test-support';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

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

const HEX8 = /\b[0-9a-f]{8}\b/;
const RULE_ID = /\b(PRIV|META|CLAIM|GATE|EVID|APPR|HAND|TEXT|LEDG|POLICY)-\d+\b/;

describe('DUO-58: the long request has six distinct points', () => {
  const points = REQUEST_BODY.split('\n').filter((l) => /^\d+\. /.test(l));

  test('DUO-58: the request has six numbered points and no line is repeated', () => {
    expect(points).toHaveLength(6);
    const lines = REQUEST_BODY.split('\n');
    expect(new Set(lines).size).toBe(lines.length);
    const stems = points.map((p) => p.replace(/^\d+\.\s*/, '').slice(0, 40));
    expect(new Set(stems).size).toBe(6);
  });

  test('DUO-58: the points are scope, length, price, check-in, success measure and contact rule', () => {
    const topics = [/scope/i, /length/i, /price/i, /check-in/i, /success/i, /contact/i];
    topics.forEach((t, i) => expect(points[i]).toMatch(t));
    expect(points[0]).toMatch(/one team/i);
    expect(points[0]).toMatch(/one workspace/i);
    expect(points[1]).toContain('30 days');
    expect(points[2]).toContain('$1,500 flat');
    expect(points[3]).toMatch(/weekly|once a week/i);
    expect(points[5]).toMatch(/call/i);
    expect(points[5]).toMatch(/do not paste/i);
  });

  test('DUO-58: the request still spans more than one part and the points sit in different parts', () => {
    const parts = splitBody(REQUEST_BODY, appConfig.contentSizeThreshold);
    if (!parts.ok) throw new Error('split');
    expect(parts.value.length).toBeGreaterThan(1);
    const where = points.map((p) => parts.value.findIndex((part) => part.includes(p)));
    expect(new Set(where).size).toBeGreaterThan(1);
  });

  test('DUO-58: the email drafted in the story covers scope, length, price and check-in', () => {
    expect(EMAIL_BODY).toMatch(/one team/i);
    expect(EMAIL_BODY).toMatch(/one workspace/i);
    expect(EMAIL_BODY).toContain('30 days');
    expect(EMAIL_BODY).toContain('$1,500');
    expect(EMAIL_BODY).toMatch(/check-in|once a week|weekly/i);
    expect(EMAIL_BODY).not.toContain('415-555-0134');
  });

  test('DUO-81: the email covers all six points and leaves out the phone number', () => {
    expect(EMAIL_BODY).toMatch(/one team/i);
    expect(EMAIL_BODY).toMatch(/one workspace/i);
    expect(EMAIL_BODY).toContain('30 days');
    expect(EMAIL_BODY).toMatch(/does not renew|no automatic renewal/i);
    expect(EMAIL_BODY).toContain('$1,500');
    expect(EMAIL_BODY).toMatch(/every (monday|tuesday|wednesday|thursday|friday) at \d/i);
    expect(EMAIL_BODY).toMatch(/weekly planning/i);
    expect(EMAIL_BODY).toMatch(/call .*(monday|tuesday|wednesday|thursday|friday)/i);
    expect(EMAIL_BODY).not.toContain('415-555-0134');
    expect(EMAIL_BODY).not.toMatch(/\d{3}-\d{3}-\d{4}/);
  });

  test('DUO-58: the story edit step can still change 30 days to 45 days', () => {
    expect(EMAIL_BODY.replace('30 days', '45 days')).not.toBe(EMAIL_BODY);
    expect(STORY).toHaveLength(11);
  });
});

describe('DUO-59: held-back sentences are said once, in the draft', () => {
  test('DUO-59: there is no separate Withheld list', async () => {
    await mountApp({ steps: 2 });
    await screen.findByRole('article', { name: 'Draft Launch checklist' });
    expect(screen.queryByRole('region', { name: 'Withheld list' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Withheld list' })).toBeNull();
    expect(screen.queryByText('Nothing withheld.')).toBeNull();
    // The held-back sentence is shown once, struck, inside its draft.
    expect(screen.getAllByTestId('withheld-sentence')).toHaveLength(2);
  });

  test('DUO-59: the drafts header carries a quiet count, "2 sentences kept from Mina"', async () => {
    await mountApp({ steps: 2 });
    const count = await screen.findByTestId('withheld-count');
    expect(count.textContent).toBe('2 sentences kept from Mina');
    const section = screen.getByRole('region', { name: "Jun's messages" });
    expect(section.contains(count)).toBe(true);
  });

  test('DUO-59: one held-back sentence reads in the singular and none shows no count', async () => {
    const one = await mountApp({ steps: 1 });
    expect((await screen.findByTestId('withheld-count')).textContent).toBe(
      '1 sentence kept from Mina'
    );
    one.unmount();
    cleanup();
    await mountApp({ steps: 0, proof: false });
    await screen.findByRole('article', { name: 'Draft Weekly update' });
    expect(screen.queryByTestId('withheld-count')).toBeNull();
  });
});

describe('DUO-60: the thread expands in place and waiting is neutral', () => {
  test('DUO-60: the selected thread item expands in place, with no separate Selected card', async () => {
    await mountApp({ steps: 3, proof: false });
    const thread = await screen.findByRole('region', { name: 'Thread' });
    expect(screen.queryByRole('heading', { name: 'Selected' })).toBeNull();
    const details = within(thread).getAllByRole('article', { name: 'Handoff detail' });
    expect(details).toHaveLength(1);
    const item = details[0]?.closest('li');
    expect(item?.querySelector('button')?.textContent).toContain('Pilot terms request');
    // The summary is said once: on the item, not again inside the detail.
    expect(
      within(details[0] as HTMLElement).queryByRole('heading', {
        level: 3,
        name: 'Pilot terms request',
      })
    ).toBeNull();
    // Other items stay collapsed.
    fireEvent.click(within(thread).getByRole('button', { name: /Weekly update/ }));
    const after = within(thread).getAllByRole('article', { name: 'Handoff detail' });
    expect(after).toHaveLength(1);
    expect(after[0]?.closest('li')?.textContent).toContain('Weekly update');
  });

  test('DUO-60: "Waiting on Mina" is a neutral section under its own heading with no orange border or red', async () => {
    await mountApp({ steps: 6 });
    expect((await screen.findAllByText('Nothing needs you right now.')).length).toBe(1);
    const waiting = screen.getByRole('region', { name: 'Waiting on others' });
    expect(within(waiting).getByRole('heading', { name: 'Waiting on Mina' })).toBeTruthy();
    expect(waiting.querySelector('.duo-card-open')).toBeNull();
    expect(waiting.querySelector('.cb-stale')).toBeNull();
    expect(waiting.querySelector('[data-tone="blocked"]')).toBeNull();
    expect(waiting.classList.contains('duo-waiting')).toBe(true);
  });

  test('DUO-60: a stale approval that waits on someone else is neutral too', async () => {
    await mountApp({ steps: 8 });
    const waiting = await screen.findByRole('region', { name: 'Waiting on others' });
    expect(within(waiting).getByTestId('stale-state')).toBeTruthy();
    expect(waiting.querySelector('.cb-stale, .duo-stale, [data-tone="blocked"]')).toBeNull();
  });
});

describe('UIL-11: Duo Relay hides proof by default', () => {
  test('UIL-11: the header has a "Show proof" switch, off by default', async () => {
    await mountApp({ steps: 3, proof: false });
    const sw = await screen.findByRole('switch', { name: 'Show proof' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(within(screen.getByRole('banner')).getByRole('switch')).toBe(sw);
  });

  test('UIL-11: with proof off no hash and no rule ID shows anywhere, on every viewer and step', async () => {
    for (const steps of [3, 6, 7, 9, 11]) {
      const view = await mountApp({ steps, proof: false });
      await screen.findByRole('region', { name: 'Thread' });
      for (const who of ['Jun', 'Mina'] as const) {
        await switchTo(who);
        // A receipt id is labelled and stays closed behind "Details" (UIL-05), so it is not counted here.
        const page = document.body.cloneNode(true) as HTMLElement;
        page.querySelectorAll('details').forEach((d) => d.remove());
        const text = page.textContent ?? '';
        expect(text, `step ${steps} ${who}`).not.toMatch(HEX8);
        expect(text, `step ${steps} ${who}`).not.toMatch(RULE_ID);
      }
      view.unmount();
      cleanup();
    }
  });

  test('UIL-11: switching proof on brings back rule-ID chips and labelled hashes', async () => {
    await mountApp({ steps: 2, viewer: 'jun', proof: false });
    await clickNext();
    await screen.findByTestId('step-result');
    fireEvent.click(screen.getByRole('switch', { name: 'Show proof' }));
    const text = document.body.textContent ?? '';
    expect(text).toMatch(/PRIV-01/);
    expect(text).toMatch(/Read in full · [0-9a-f]{8}/);
    expect(window.location.search).toContain('proof=1');
  });

  test('UIL-11: ?proof=1 in the URL starts with proof on', async () => {
    window.history.replaceState(null, '', '/?proof=1');
    await mountApp({ steps: 3, proof: true });
    const sw = await screen.findByRole('switch', { name: 'Show proof' });
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(document.body.textContent).toMatch(/Read in full · [0-9a-f]{8}/);
  });

  test('UIL-11: blocked reasons keep their plain words with proof off', async () => {
    await mountApp({ steps: 3, proof: false });
    await clickNext();
    const card = await screen.findByTestId('blocked-card');
    expect(card.textContent).toContain('AI note left in the text');
    const result = screen.getByTestId('step-result');
    expect(result.textContent).toContain('AI note left in the text');
  });
});

describe('UIL-12: Duo Relay uses calm colors', () => {
  test('UIL-12: a masked phone number reads "Phone number hidden" in a non-red tone', async () => {
    await mountApp({ steps: 2, proof: false });
    await clickNext();
    const result = await screen.findByTestId('step-result');
    expect(result.textContent).toContain('Phone number hidden');
    expect(result.textContent).not.toContain('Private information');
    expect(result.querySelector('[data-tone="blocked"]')).toBeNull();
  });

  test('UIL-12: the stored marker shows as "•••• (phone hidden)" in the thread', async () => {
    await mountApp({ steps: 3, proof: false });
    const body = await screen.findByTestId('handoff-body');
    expect(body.textContent).toContain('•••• (phone hidden)');
    expect(body.textContent).not.toContain('[masked:phone]');
  });

  test('UIL-12: the story outcomes that protect (masked, rewritten, corrected) are not red', async () => {
    for (const steps of [2, 3, 4]) {
      const view = await mountApp({ steps, proof: false });
      await clickNext();
      const result = await screen.findByTestId('step-result');
      expect(result.querySelector('[data-tone="blocked"]'), `step ${steps}`).toBeNull();
      const blocked = screen.queryByTestId('blocked-card');
      if (blocked) expect(blocked.querySelector('[data-tone="blocked"]')).toBeNull();
      view.unmount();
      cleanup();
    }
  });

  test('UIL-12: "Will not be sent to Mina" and the kept-back chip are neutral', async () => {
    await mountApp({ steps: 0, proof: false });
    const chip = await screen.findByTestId('withheld-chip');
    expect(chip.textContent).toContain('Will not be sent to Mina');
    expect(chip.closest('[data-tone="blocked"]')).toBeNull();
  });

  test('UIL-12: the blocked-message card does not use the red border', () => {
    // The dashed card is protective, so it uses the neutral line color.
    const css = readCss();
    const rule = /\.duo-blocked\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).not.toMatch(/brick|#b4442b|guard-fg/i);
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
function readCss(): string {
  return readFileSync(resolve(__dirname, 'theme.css'), 'utf8');
}
