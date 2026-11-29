import { RuleBadge } from './RuleBadge';

export interface WithheldItem {
  sentence: string;
  recipientId: string;
  recipientName: string;
}

/** PRIV-19, PRIV-20: what was held back, with one action per sentence. */
export function WithheldList({
  items,
  onDontSend,
}: {
  items: WithheldItem[];
  onDontSend: (item: WithheldItem) => void;
}) {
  if (items.length === 0) return <p className="cb-muted">Nothing withheld.</p>;
  return (
    <ul className="cb-list" aria-label="Withheld passages">
      {items.map((item, i) => (
        <li key={`${item.recipientId}-${i}`} className="cb-card">
          <div className="cb-row">
            <RuleBadge ruleId="PRIV-18" recipient={item.recipientName} />
            <span>{item.sentence}</span>
          </div>
          <button type="button" className="cb-btn" onClick={() => onDontSend(item)}>
            {`Don't send this to ${item.recipientName}`}
          </button>
        </li>
      ))}
    </ul>
  );
}
