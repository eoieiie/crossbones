// DUO-19, DUO-57. The rule a story step fired, as one line: chip and plain words. What happened and
// who did it is in the shared DemoStepper ("Just now: X · actor"), so nothing is said twice.
import { RuleBadge } from '@crossbones/ui';
import type { GuardHit } from '../../demo/story';

export interface StepRecord {
  stepId: string;
  hits: GuardHit[];
}

export function StepResult({ last }: { last: StepRecord | null }) {
  if (!last || last.hits.length === 0) return null;
  return (
    <div data-testid="step-result" className="duo-step-result">
      {last.hits.map((h, i) => (
        <p key={i}>
          <RuleBadge ruleId={h.ruleId} title={h.hint} tone="protected" />
        </p>
      ))}
    </div>
  );
}
