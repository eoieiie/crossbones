import type { ReactNode } from 'react';

export interface DemoStep {
  id: string;
  /** What the step does, shown as "Next: ..." before it runs. */
  title: string;
  /** Short past-tense caption shown after the step ran. Falls back to the title. */
  caption?: string;
  /** UIL-10. Who did it, shown after the caption: "Just now: X · actor". */
  actor?: string;
}

export interface DemoStepperProps {
  steps: DemoStep[];
  /** How many steps have run. 0 means ready. */
  index: number;
  onNext: () => void;
  onBack: () => void;
  onReset: () => void;
  /** Disables Next, for example while a step runs. */
  busy?: boolean;
  /** Text of the small badge. */
  badge?: string;
  /** What the step just done produced, for example guard hits. */
  children?: ReactNode;
}

/**
 * UIL-07. The one stepper of both apps. It sits at the top under the header. "Step 0 of N" means
 * ready. The caption of the step just done is next to Next; Back, Next and Reset share one size.
 */
export function DemoStepper({
  steps,
  index,
  onNext,
  onBack,
  onReset,
  busy = false,
  badge = 'scripted demo agent',
  children,
}: DemoStepperProps) {
  const total = steps.length;
  const done = Math.min(Math.max(index, 0), total);
  const justDone = done > 0 ? steps[done - 1] : undefined;
  const upcoming = steps[done];
  return (
    <section className="cb-card cb-stepper" aria-label="Demo steps" aria-live="polite">
      <div className="cb-stepper-bar">
        <span className="cb-stepper-count" data-testid="step-counter">
          Step {done} of {total}
          {done === 0 ? ' · ready' : ''}
        </span>
        <div className="cb-stepper-buttons">
          <button
            type="button"
            className="cb-btn cb-stepper-btn"
            onClick={onBack}
            disabled={busy || done <= 0}
          >
            Back
          </button>
          <button
            type="button"
            className="cb-btn cb-btn-primary cb-stepper-btn"
            onClick={onNext}
            disabled={busy || done >= total}
          >
            Next
          </button>
          <button type="button" className="cb-btn cb-stepper-btn" onClick={onReset} disabled={busy}>
            Reset
          </button>
        </div>
        <span className="cb-stepper-caption" data-testid="step-caption">
          {justDone
            ? `Just now: ${justDone.caption ?? justDone.title}${justDone.actor ? ` · ${justDone.actor}` : ''}`
            : 'Nothing has happened yet'}
        </span>
        {/* VIS-07: an app may leave the badge empty because its top bar says "Scripted demo". */}
        {badge ? <span className="cb-chip cb-plain">{badge}</span> : null}
      </div>
      <p className="cb-muted cb-stepper-next" data-testid="step-next">
        {upcoming ? `Next: ${upcoming.title}` : 'Story finished. Reset to start again.'}
      </p>
      {children}
    </section>
  );
}
