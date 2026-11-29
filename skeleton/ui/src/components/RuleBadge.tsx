import { ruleLabel, ruleTone } from '../labels';
import { useProof } from '../proof';

/** UIL-09, UIL-12. Red (blocked) is only for something that blocks and needs a person now. */
export type RuleTone = 'blocked' | 'done' | 'info' | 'protected';

/**
 * Guard hit or rule reference. UIL-01: a short plain label first. UIL-11: the code, for example
 * PRIV-18, in a small secondary badge only when proof is on. The title carries the fix hint.
 */
export function RuleBadge({
  ruleId,
  title,
  label,
  recipient,
  tone,
}: {
  ruleId: string;
  title?: string;
  /** Overrides the label from the shared map. */
  label?: string;
  /** Names the person a PRIV rule held something back from. */
  recipient?: string;
  /** UIL-09, UIL-12. Default: protective for a held-back or masked item, blocked otherwise. */
  tone?: RuleTone;
}) {
  const proof = useProof();
  const t = tone ?? ruleTone(ruleId);
  const text = label ?? ruleLabel(ruleId, recipient ? { recipient } : {});
  if (text === ruleId) {
    return proof ? (
      <span className="cb-badge" title={title} data-tone={t}>
        {ruleId}
      </span>
    ) : (
      <span className="cb-rule" title={title} data-tone={t}>
        <span className="cb-rule-label">Stopped by a rule</span>
      </span>
    );
  }
  return (
    <span className="cb-rule" title={title ?? text} data-tone={t}>
      <span className="cb-rule-label">{text}</span>
      {proof ? <code className="cb-badge cb-badge-code">{ruleId}</code> : null}
    </span>
  );
}
