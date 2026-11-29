// DUO-22. A connector receipt is always shown with the simulation notice.
import { RuleBadge } from '@crossbones/ui';
import { SIMULATED_NOTICE } from './connector';

export function Receipt({ receiptId }: { receiptId: string }) {
  return (
    <span className="cb-row">
      <RuleBadge ruleId="EVID-07" />
      <code className="cb-chip">{receiptId}</code>
      <span className="cb-muted">{SIMULATED_NOTICE}</span>
    </span>
  );
}
