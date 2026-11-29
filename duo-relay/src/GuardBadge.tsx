// DUO-18. A small badge with the core rule ID, plus the fix hint core returned.
import type { CrossbonesError } from '@crossbones/core';
import { RuleBadge } from '@crossbones/ui';

export function GuardBadge({
  error,
}: {
  error: Pick<CrossbonesError, 'ruleId' | 'message' | 'hint'>;
}) {
  return (
    <span role="alert" aria-live="polite" className="duo-guard" title={error.hint}>
      <RuleBadge ruleId={error.ruleId} title={error.hint} />
      <span>{error.message}</span>
      {error.hint ? <span className="duo-hint">{error.hint}</span> : null}
    </span>
  );
}
