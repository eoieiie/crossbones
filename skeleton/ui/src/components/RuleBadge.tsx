import { ruleLabel } from '../labels';

/** UIL-09. Red (blocked) is only for something that blocks or needs action now. */
export type RuleTone = 'blocked' | 'done' | 'info';

/**
 * Guard hit or rule reference. UIL-01: a short plain label first and the code, for example
 * PRIV-18, in a small secondary badge. The title carries the fix hint or the label.
 */
export function RuleBadge({
  ruleId,
  title,
  label,
  recipient,
  tone = 'blocked',
}: {
  ruleId: string;
  title?: string;
  /** Overrides the label from the shared map. */
  label?: string;
  /** Names the person a PRIV rule held something back from. */
  recipient?: string;
  /** UIL-09. Default blocked. Use done for a success and info for a neutral fact. */
  tone?: RuleTone;
}) {
  const text = label ?? ruleLabel(ruleId, recipient ? { recipient } : {});
  if (text === ruleId) {
    return (
      <span className="cb-badge" title={title} data-tone={tone}>
        {ruleId}
      </span>
    );
  }
  return (
    <span className="cb-rule" title={title ?? text} data-tone={tone}>
      <span className="cb-rule-label">{text}</span>
      <code className="cb-badge cb-badge-code">{ruleId}</code>
    </span>
  );
}
