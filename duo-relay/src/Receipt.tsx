// DUO-22, DUO-53. A connector receipt is always shown with the simulation notice; the id sits behind Details.
import { Details, RuleBadge } from '@crossbones/ui';
import { SIMULATED_NOTICE } from './connector';

export function Receipt({ receiptId }: { receiptId: string }) {
  return (
    <span className="cb-row" data-testid="receipt">
      <RuleBadge ruleId="EVID-07" label="Receipt from the Simulated Email Connector" tone="done" />
      <span className="cb-muted">{SIMULATED_NOTICE}</span>
      <Details>
        <span className="cb-muted">Receipt id </span>
        <code className="cb-chip" data-testid="receipt-id">
          {receiptId}
        </code>
      </Details>
    </span>
  );
}
