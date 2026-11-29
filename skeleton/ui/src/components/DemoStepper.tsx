export interface DemoStep {
  id: string;
  title: string;
}

/** Scripted walk through the demo. The caller owns the current index. */
export function DemoStepper({
  steps,
  index,
  onNext,
  onBack,
  onReset,
}: {
  steps: DemoStep[];
  index: number;
  onNext: () => void;
  onBack: () => void;
  onReset: () => void;
}) {
  const step = steps[index];
  return (
    <section className="cb-card" aria-label="Demo steps">
      <div className="cb-row cb-spread">
        <span className="cb-muted">
          Step {Math.min(index + 1, steps.length)} of {steps.length}
        </span>
        <span className="cb-chip">scripted demo</span>
      </div>
      <h3>{step?.title ?? 'Finished'}</h3>
      <div className="cb-row">
        <button type="button" className="cb-btn" onClick={onBack} disabled={index <= 0}>
          Back
        </button>
        <button
          type="button"
          className="cb-btn cb-btn-primary"
          onClick={onNext}
          disabled={index >= steps.length - 1}
        >
          Next
        </button>
        <button type="button" className="cb-btn" onClick={onReset}>
          Reset
        </button>
      </div>
    </section>
  );
}
