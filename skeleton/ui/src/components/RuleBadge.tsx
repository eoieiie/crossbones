/** Guard hit or rule reference, for example PRIV-18. */
export function RuleBadge({ ruleId, title }: { ruleId: string; title?: string }) {
  return (
    <span className="cb-badge" title={title}>
      {ruleId}
    </span>
  );
}
