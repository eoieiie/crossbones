// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { DemoStepper, RuleBadge, ruleLabel } from './index';

afterEach(cleanup);

const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

describe('UIL-08: stepper buttons fit their longest label', () => {
  test('UIL-08: the three buttons keep their label on one line and share one fixed width', () => {
    const rule = /\.cb-stepper-btn\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/white-space:\s*nowrap/);
    expect(rule).toMatch(/flex:\s*0 0 /);
    expect(rule).not.toMatch(/max-width/);
  });
});

describe('UIL-09: a rule chip has a tone', () => {
  test('UIL-09: the default tone is blocked', () => {
    const { container } = render(<RuleBadge ruleId="META-01" />);
    expect(container.querySelector('[data-tone="blocked"]')).toBeTruthy();
  });

  test('UIL-09: done and info tones are marked and are not blocked', () => {
    const { container } = render(
      <>
        <RuleBadge ruleId="EVID-07" tone="done" />
        <RuleBadge ruleId="GATE-05" tone="info" label="Submitted once. It can't be sent twice." />
      </>
    );
    expect(container.querySelectorAll('[data-tone="done"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-tone="info"]')).toHaveLength(1);
    expect(container.querySelector('[data-tone="blocked"]')).toBeNull();
  });

  test('UIL-09: only the blocked tone is red', () => {
    expect(css).toMatch(/\[data-tone='blocked'\]\s+\.cb-rule-label\s*\{[^}]*--cb-brick/);
    expect(css).toMatch(/\[data-tone='done'\][^{]*\{[^}]*--cb-done/);
    expect(css).not.toMatch(/\n\.cb-rule-label\s*\{[^}]*brick/);
  });

  test('UIL-09: "Already sent" is replaced by plain neutral words', () => {
    expect(ruleLabel('GATE-05')).toBe("Submitted once. It can't be sent twice.");
  });
});

describe('UIL-10: the stepper says each thing once', () => {
  const steps = [
    { id: 'a', title: 'Send it', caption: 'Sent it', actor: "Jun's agent" },
    { id: 'b', title: 'Read it' },
  ];
  const noop = (): void => undefined;

  test('UIL-10: "Just now: X · actor" and "Next: Y"', () => {
    render(<DemoStepper steps={steps} index={1} onNext={noop} onBack={noop} onReset={noop} />);
    expect(screen.getByTestId('step-caption').textContent).toBe("Just now: Sent it · Jun's agent");
    expect(screen.getByTestId('step-next').textContent).toBe('Next: Read it');
  });

  test('UIL-10: without an actor the caption has no separator', () => {
    render(<DemoStepper steps={steps} index={2} onNext={noop} onBack={noop} onReset={noop} />);
    expect(screen.getByTestId('step-caption').textContent).toBe('Just now: Read it');
  });
});
