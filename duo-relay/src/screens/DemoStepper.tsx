// DUO-19, DUO-22, DUO-23. Shows the story position and what the last step did. The button that
// advances the story lives in the top bar.
import { STORY, type GuardHit } from '../../demo/story';
import { labels } from '../../app.config';
import { GuardBadge } from '../GuardBadge';

export interface StepRecord {
  stepId: string;
  note: string;
  hits: GuardHit[];
}

export function DemoStepper({ index, last }: { index: number; last: StepRecord | null }) {
  const done = STORY.find((s) => s.id === last?.stepId);
  const next = STORY[index];
  return (
    <section className="cb-card" aria-label="Demo steps" aria-live="polite">
      <div className="cb-row cb-spread">
        <span className="cb-muted">
          Step {Math.min(index, STORY.length)} of {STORY.length}
        </span>
        <span className="cb-chip duo-plain">{labels.scriptedAgent}</span>
      </div>
      {done && last ? (
        <div data-testid="step-result">
          <h3>{done.label}</h3>
          <p className="cb-muted">{done.actor}</p>
          {last.hits.map((h, i) => (
            <p key={i}>
              <GuardBadge error={h} />
            </p>
          ))}
          <p>{last.note}</p>
        </div>
      ) : (
        <p className="cb-muted">Press “{labels.nextStep}” to start the story.</p>
      )}
      {next ? (
        <p className="cb-muted">Next: {next.label}</p>
      ) : (
        <p className="cb-muted">Story finished.</p>
      )}
    </section>
  );
}
