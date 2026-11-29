import { ruleLabel } from '../labels';

/**
 * Guard hit or rule reference. UIL-01: a short plain label first and the code, for example
 * PRIV-18, in a small secondary badge. The title carries the fix hint or the label.
 */
export function RuleBadge({
  ruleId,
  title,
  label,
  recipient,
}: {
  ruleId: string;
  title?: string;
  /** Overrides the label from the shared map. */
  label?: string;
  /** Names the person a PRIV rule held something back from. */
  recipient?: string;
}) {
  const text = label ?? ruleLabel(ruleId, recipient ? { recipient } : {});
  if (text === ruleId) {
    return (
      <span className="cb-badge" title={title}>
        {ruleId}
      </span>
    );
  }
  return (
    <span className="cb-rule" title={title ?? text}>
      <span className="cb-rule-label">{text}</span>
      <code className="cb-badge cb-badge-code">{ruleId}</code>
    </span>
  );
}
