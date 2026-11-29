import type { CrossbonesError } from '@crossbones/core';
import { RuleBadge } from './RuleBadge';

/** One-line rule violation: badge, message, optional fix hint. */
export function ErrorLine({ error }: { error: CrossbonesError }) {
  return (
    <div role="alert" className="cb-row">
      <RuleBadge ruleId={error.ruleId} />
      <span>{error.message}</span>
      {error.hint ? <span className="cb-muted">{error.hint}</span> : null}
    </div>
  );
}
