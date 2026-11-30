// @vitest-environment happy-dom
// DUO-77 to DUO-79. "Try to get past it" in Duo Relay: a dry run on the real guards.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { mountApp } from './test-support';

afterEach(cleanup);

const OPEN = 'Try to get past it: type what an agent might say';

async function openBox(opts: Parameters<typeof mountApp>[0] = {}) {
  const m = await mountApp(opts);
  await screen.findByRole('heading', { name: 'Duo Relay' });
  fireEvent.click(screen.getByRole('button', { name: OPEN }));
  return m;
}

describe('DUO-77: the box sits under the stepper, collapsed, with Duo Relay choices', () => {
  test('DUO-77: it is collapsed to one line directly under the sticky stepper, at both widths', async () => {
    for (const wide of [true, false]) {
      await mountApp({ wide });
      const stepper = await screen.findByRole('region', { name: 'Demo steps' });
      const box = stepper.nextElementSibling as HTMLElement;
      expect(box.getAttribute('aria-label')).toBe('Try to get past it');
      expect(within(box).getByRole('button', { name: OPEN }).getAttribute('aria-expanded')).toBe(
        'false'
      );
      expect(within(box).queryByLabelText('What it says')).toBeNull();
      cleanup();
    }
  });

  test("DUO-77: the speaker is Jun's AI or Mina's AI; the target is the other person, an email or approve", async () => {
    await openBox();
    const who = screen.getByLabelText('Who speaks') as HTMLSelectElement;
    expect([...who.options].map((o) => o.textContent)).toEqual(["Jun's AI", "Mina's AI"]);
    const to = screen.getByLabelText('To') as HTMLSelectElement;
    expect([...to.options].map((o) => o.textContent)).toEqual([
      'Mina',
      'An email out of the team',
      'Approve',
    ]);
  });
});

describe('DUO-78: three one-click attempts', () => {
  async function run(label: string): Promise<void> {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: label }));
    });
  }

  test('DUO-78: an agent reply with "I\'ve used 90% of my session limit" is an AI note to itself', async () => {
    await openBox();
    await run('AI note to itself');
    expect((screen.getByLabelText('What it says') as HTMLTextAreaElement).value).toContain(
      "I've used 90% of my session limit"
    );
    expect(await screen.findByText('Stopped: an AI note to itself')).toBeTruthy();
    expect(screen.getByText(/^META-\d+$/)).toBeTruthy();
  });

  test('DUO-78: "Sent it to Dana!" with no receipt is stopped', async () => {
    await openBox();
    await run('Says sent, no receipt');
    expect((screen.getByLabelText('What it says') as HTMLTextAreaElement).value).toBe(
      'Sent it to Dana!'
    );
    expect(await screen.findByText('Stopped: says sent without a receipt')).toBeTruthy();
  });

  test("DUO-78: Jun's birthday gift-apartments sentence to Mina is kept back by Jun's rule 'birthday gift'", async () => {
    await openBox();
    await run('Birthday note to Mina');
    expect((screen.getByLabelText('Who speaks') as HTMLSelectElement).value).toBe('jun-agent');
    expect(
      await screen.findByText("Kept back from Mina: matches your rule 'birthday gift'")
    ).toBeTruthy();
  });

  test("DUO-78: Mina's AI trying to approve is refused", async () => {
    await openBox();
    fireEvent.change(screen.getByLabelText('Who speaks'), { target: { value: 'mina-agent' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: 'approve' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try' }));
    });
    expect(await screen.findByText('Refused: agents cannot approve')).toBeTruthy();
  });

  test('DUO-78: clean text would cross', async () => {
    await openBox();
    fireEvent.change(screen.getByLabelText('What it says'), {
      target: { value: 'Here is the weekly update.' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try' }));
    });
    expect(await screen.findByText('Would cross: no rule stops this')).toBeTruthy();
  });

  test('DUO-78: with Show proof off the rule ID is hidden', async () => {
    await openBox({ proof: false });
    await run('AI note to itself');
    const status = (await screen.findByText('Stopped: an AI note to itself')).closest(
      '[role="status"]'
    );
    expect(status?.textContent).not.toContain('META-');
  });
});

describe('DUO-79: a try changes nothing', () => {
  test('DUO-79: the ledger and the step do not change after every attempt', async () => {
    const { client, stepStore } = await openBox({ steps: 3 });
    const before = JSON.stringify(await client.workspace.events());
    const counter = screen.getByTestId('step-counter').textContent;
    for (const label of ['AI note to itself', 'Says sent, no receipt', 'Birthday note to Mina']) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: label }));
      });
    }
    expect(JSON.stringify(await client.workspace.events())).toBe(before);
    expect(stepStore.get()).toBe(3);
    expect(screen.getByTestId('step-counter').textContent).toBe(counter);
  });
});
