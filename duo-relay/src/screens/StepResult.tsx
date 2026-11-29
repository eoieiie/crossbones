// DUO-19, DUO-22, DUO-23. What the last story step did. The counter, the caption and the buttons
// are the shared DemoStepper in @crossbones/ui.
import { STORY, type GuardHit } from '../../demo/story';
import { GuardBadge } from '../GuardBadge';

export interface StepRecord {
  stepId: string;
  note: string;
  hits: GuardHit[];
}

export function StepResult({ last }: { last: StepRecord | null }) {
  const done = STORY.find((s) => s.id === last?.stepId);
  if (!done || !last) return null;
  return (
    <div data-testid="step-result" className="duo-step-result">
      <p>
        <strong>{done.label}</strong> <span className="cb-muted">· {done.actor}</span>
      </p>
      {last.hits.map((h, i) => (
        <p key={i}>
          <GuardBadge error={h} />
        </p>
      ))}
      <p>{last.note}</p>
    </div>
  );
}
