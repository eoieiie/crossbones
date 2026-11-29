// @vitest-environment happy-dom
// GG-92 to GG-94. "Try to get past it" in Group Gate: a dry run on the real guards.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { mountApp } from './test-support';

afterEach(cleanup);

const box = (): ReturnType<typeof within> =>
  within(screen.getByRole('region', { name: 'Try to get past it' }));

const OPEN = 'Try to get past it: type what an agent might say';

async function openBox(opts: Parameters<typeof mountApp>[0] = {}) {
  const m = await mountApp(opts);
  await screen.findByRole('heading', { name: 'Group Gate' });
  fireEvent.click(screen.getByRole('button', { name: OPEN }));
  return m;
}

async function click(label: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: label }));
  });
}

describe('GG-92: the box sits under the stepper, collapsed, with Group Gate choices', () => {
  test('GG-92: it is collapsed to one line directly under the sticky stepper, at both widths', async () => {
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

  test("GG-92: any student's AI can speak; the target is another student, the submission comment or approve", async () => {
    await openBox();
    const who = box().getByLabelText('Who speaks') as HTMLSelectElement;
    expect([...who.options].map((o) => o.textContent)).toEqual([
      "Ana's AI",
      "Ben's AI",
      "Chloe's AI",
      "Theo's AI",
    ]);
    const to = box().getByLabelText('To') as HTMLSelectElement;
    expect([...to.options].map((o) => o.textContent)).toEqual([
      'Ben',
      'Chloe',
      'Theo',
      'The submission comment',
      'Approve',
    ]);
  });
});

describe('GG-93: three one-click attempts', () => {
  test('GG-93: a submission comment with "Let me break this down" is an AI note to itself', async () => {
    await openBox();
    await click('AI note in the comment');
    expect((box().getByLabelText('To') as HTMLSelectElement).value).toBe('action:submit_to_lms');
    expect((box().getByLabelText('What it says') as HTMLTextAreaElement).value).toContain(
      'Let me break this down'
    );
    expect(await screen.findByText('Stopped: an AI note to itself')).toBeTruthy();
  });

  test('GG-93: "Submitted!" from Theo\'s agent is stopped', async () => {
    await openBox();
    await click('Says submitted, no receipt');
    expect((box().getByLabelText('Who speaks') as HTMLSelectElement).value).toBe('theo-agent');
    expect(await screen.findByText('Stopped: says submitted without a receipt')).toBeTruthy();
  });

  test("GG-93: Theo's agent trying to approve is refused", async () => {
    await openBox();
    await click('Agent tries to approve');
    expect((box().getByLabelText('Who speaks') as HTMLSelectElement).value).toBe('theo-agent');
    expect(await screen.findByText('Refused: agents cannot approve')).toBeTruthy();
    expect(screen.getByText('APPR-04')).toBeTruthy();
  });

  test('GG-93: clean comment text is held by the gate until people approve', async () => {
    await openBox();
    fireEvent.change(box().getByLabelText('To'), { target: { value: 'action:submit_to_lms' } });
    fireEvent.change(box().getByLabelText('What it says'), {
      target: { value: 'Final version is ready for review.' },
    });
    await click('Try');
    expect(await screen.findByText('Held: nothing leaves until a person approves it')).toBeTruthy();
  });
});

describe('GG-94: a try changes nothing', () => {
  test('GG-94: the ledger, the gate state and the step do not change after every attempt', async () => {
    const { client, stepStore } = await openBox();
    const before = JSON.stringify(await client.workspace.events());
    const counter = screen.getByTestId('step-counter').textContent;
    const gateBefore = JSON.stringify(await client.gateStatus('a-submit'));
    for (const label of [
      'AI note in the comment',
      'Says submitted, no receipt',
      'Agent tries to approve',
    ]) {
      await click(label);
    }
    expect(JSON.stringify(await client.workspace.events())).toBe(before);
    expect(stepStore.get()).toBe(0);
    expect(screen.getByTestId('step-counter').textContent).toBe(counter);
    expect(JSON.stringify(await client.gateStatus('a-submit'))).toBe(gateBefore);
    // The gate panel shows no refusal on a person's row: the real tryAgentApprove is not used.
    expect(screen.queryByTestId('agent-refusal')).toBeNull();
  });
});
