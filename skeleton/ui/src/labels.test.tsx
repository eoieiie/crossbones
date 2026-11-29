// @vitest-environment happy-dom
import { cleanup, fireEvent, render as baseRender, screen, within } from '@testing-library/react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ProofProvider,
  DATE_LOCALE,
  DemoStepper,
  Details,
  FINGERPRINT_TITLE,
  FingerprintChip,
  RuleBadge,
  StatusDot,
  actionLabel,
  formatClock,
  formatDateTime,
  handoffStatusLabel,
  openedHandoffIds,
  recipientOfText,
  ruleLabel,
} from './index';

// These tests cover the proof view: rule-ID chips and hashes are shown (UIL-11).
const render = (ui: ReactElement, options?: Parameters<typeof baseRender>[1]) =>
  baseRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ProofProvider initial={true}>{children}</ProofProvider>
    ),
    ...options,
  });

afterEach(cleanup);

describe('UIL-01: plain label first, code second', () => {
  it('UIL-01: rule IDs get a short human label', () => {
    expect(ruleLabel('META-01')).toBe('AI note left in the text');
    expect(ruleLabel('META-03')).toBe('AI note left in the text');
    expect(ruleLabel('EVID-01')).toBe('Needs a link or file');
    expect(ruleLabel('CLAIM-01')).toBe("Blocked a false 'sent'");
    expect(ruleLabel('PRIV-19', { recipient: 'Mina' })).toBe('Not sent to Mina');
    expect(ruleLabel('APPR-08')).toBe('Changed after approval. Needs a new approval');
    expect(ruleLabel('APPR-04')).toBe('AI agents cannot approve');
  });

  it('UIL-01: an unknown rule ID stays as it is', () => {
    expect(ruleLabel('ZZZ-99')).toBe('ZZZ-99');
  });

  it('UIL-01: the badge shows the label first and the code in a small secondary badge', () => {
    const { container } = render(<RuleBadge ruleId="META-01" title="fix it" />);
    const label = container.querySelector('.cb-rule-label');
    const code = container.querySelector('code.cb-badge-code');
    expect(label?.textContent).toBe('AI note left in the text');
    expect(code?.textContent).toBe('META-01');
    expect(label?.compareDocumentPosition(code as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(container.querySelector('.cb-rule')?.getAttribute('title')).toBe('fix it');
  });

  it('UIL-01: a PRIV badge names the person it was held back from', () => {
    render(<RuleBadge ruleId="PRIV-19" recipient="Mina" />);
    expect(screen.getByText('Not sent to Mina')).toBeTruthy();
    expect(screen.getByText('PRIV-19')).toBeTruthy();
  });
});

describe('UIL-02: action labels', () => {
  it('UIL-02: send_email reads "Email to <recipient>" with the action recipient', () => {
    expect(actionLabel('send_email', 'Dana (Northwind)')).toBe('Email to Dana (Northwind)');
    expect(actionLabel('submit_to_lms')).toBe('Submission to the LMS');
    expect(actionLabel('some_new_action')).toBe('some new action');
  });

  it('UIL-02: the recipient is the To: line of the action text', () => {
    expect(recipientOfText('To: Dana (Northwind)\nSubject: x')).toBe('Dana (Northwind)');
    expect(recipientOfText('no recipient')).toBeUndefined();
  });
});

describe('UIL-03: one status vocabulary', () => {
  const names = { jun: 'Jun', mina: 'Mina' };
  const base = { viewerId: 'jun', fromId: 'jun', toId: 'mina', names };

  it("UIL-03: the sender reads the recipient's state with a perspective word", () => {
    expect(handoffStatusLabel({ ...base, state: 'New' })).toBe("Sent · Mina's AI hasn't opened it");
    expect(handoffStatusLabel({ ...base, state: 'New', opened: true })).toBe(
      "Sent · Mina's AI has opened it"
    );
    expect(handoffStatusLabel({ ...base, state: 'Accepted' })).toBe("Accepted by Mina's AI");
    expect(handoffStatusLabel({ ...base, state: 'Done' })).toBe('Done');
  });

  it('UIL-03: the recipient reads the bare state', () => {
    expect(handoffStatusLabel({ ...base, viewerId: 'mina', state: 'New' })).toBe('New');
    expect(handoffStatusLabel({ ...base, viewerId: 'mina', state: 'Accepted' })).toBe('Accepted');
  });

  it('UIL-03: the status dot shows the given words and defaults to the state', () => {
    render(
      <>
        <StatusDot state="New" label="Sent · Mina's AI hasn't opened it" />
        <StatusDot state="Done" />
      </>
    );
    expect(screen.getByText("Sent · Mina's AI hasn't opened it")).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
  });

  it('UIL-03: opened handoffs are the ones with a served body part', () => {
    const opened = openedHandoffIds([
      { type: 'BodyPartServed', payload: { handoffId: 'h1' } },
      { type: 'HandoffCreated', payload: { handoffId: 'h2' } },
    ]);
    expect([...opened]).toEqual(['h1']);
  });
});

describe('UIL-04: fingerprint title', () => {
  it('UIL-04: the chip explains the 8 characters in its title', () => {
    render(<FingerprintChip fingerprint="1d75ae59" />);
    const chip = screen.getByText('Version 1d75ae59');
    expect(chip.getAttribute('title')).toBe(
      "Fingerprint: first 8 characters of the text's SHA-256. One changed character changes it."
    );
    expect(FINGERPRINT_TITLE).toBe(chip.getAttribute('title'));
  });
});

describe('UIL-05: details disclosure', () => {
  it('UIL-05: the content sits inside a closed details element named Details', () => {
    const { container } = render(
      <Details>
        <code>receipt-123</code>
      </Details>
    );
    const el = container.querySelector('details');
    expect(el?.open).toBe(false);
    expect(el?.querySelector('summary')?.textContent).toBe('Details');
    expect(within(el as HTMLElement).getByText('receipt-123')).toBeTruthy();
  });
});

describe('UIL-06: en-US dates in the viewer time zone', () => {
  it('UIL-06: date and time use en-US wording whatever the machine locale is', () => {
    expect(DATE_LOCALE).toBe('en-US');
    expect(formatDateTime(Date.UTC(2025, 0, 6, 9, 5), 'UTC')).toMatch(/^Jan 6, 2025, 9:05\s?AM$/);
    expect(formatDateTime(Date.UTC(2025, 0, 6, 21, 5), 'America/New_York')).toMatch(
      /^Jan 6, 2025, 4:05\s?PM$/
    );
    expect(formatClock(Date.UTC(2025, 0, 6, 21, 5), 'UTC')).toMatch(/^9:05\s?PM$/);
  });

  it('UIL-06: the formatter is called with the en-US locale, never the machine default', () => {
    const spy = vi.spyOn(Intl, 'DateTimeFormat');
    formatDateTime(0);
    expect(spy.mock.calls[0]?.[0]).toBe('en-US');
    spy.mockRestore();
  });

  it('UIL-06: no source file formats a date with the machine locale', () => {
    const roots = ['skeleton/ui/src', 'duo-relay/src', 'group-gate/src'].map((r) =>
      resolve(__dirname, '..', '..', '..', r)
    );
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) files.push(p);
      }
    };
    roots.forEach(walk);
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/toLocale(Date|Time)?String\(|DateTimeFormat\(\s*undefined/);
    }
  });
});

describe('UIL-07: the shared stepper', () => {
  const steps = [
    { id: 'a', title: 'Do the first thing', caption: 'The first thing is done' },
    { id: 'b', title: 'Do the second thing' },
  ];
  const handlers = { onNext: vi.fn(), onBack: vi.fn(), onReset: vi.fn() };

  it('UIL-07: step 0 of N means ready and the next step is named', () => {
    render(<DemoStepper steps={steps} index={0} {...handlers} />);
    expect(screen.getByTestId('step-counter').textContent).toBe('Step 0 of 2 · ready');
    expect(screen.getByTestId('step-next').textContent).toBe('Next: Do the first thing');
    expect((screen.getByRole('button', { name: 'Back' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('UIL-07: the caption of the step just done sits in the same bar as the buttons', () => {
    const { container } = render(<DemoStepper steps={steps} index={1} {...handlers} />);
    const bar = container.querySelector('.cb-stepper-bar') as HTMLElement;
    expect(screen.getByTestId('step-counter').textContent).toBe('Step 1 of 2');
    expect(bar.contains(screen.getByTestId('step-caption'))).toBe(true);
    expect(screen.getByTestId('step-caption').textContent).toBe(
      'Just now: The first thing is done'
    );
    expect(bar.contains(screen.getByRole('button', { name: 'Next' }))).toBe(true);
  });

  it('UIL-07: Back, Next and Reset share one class, so they share one size', () => {
    render(<DemoStepper steps={steps} index={1} {...handlers} />);
    for (const name of ['Back', 'Next', 'Reset']) {
      expect(screen.getByRole('button', { name }).className).toContain('cb-stepper-btn');
    }
  });

  it('UIL-07: at the end Next is off and Reset still works', () => {
    const onReset = vi.fn();
    render(<DemoStepper steps={steps} index={2} {...handlers} onReset={onReset} />);
    expect((screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onReset).toHaveBeenCalled();
  });

  it('UIL-07: the badge text is set by the app', () => {
    render(<DemoStepper steps={steps} index={0} {...handlers} badge="scripted demo agent" />);
    expect(screen.getByText('scripted demo agent')).toBeTruthy();
  });
});
