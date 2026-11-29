export interface Activity {
  id: string;
  name: string;
  kind: 'human' | 'agent';
  /** One short phrase, for example "waiting on your approval". */
  doing: string;
}

/** Who is doing what, one line each. */
export function ActivityStrip({ items }: { items: Activity[] }) {
  return (
    <ul className="cb-list cb-row" aria-label="Who is doing what">
      {items.map((a) => (
        <li key={a.id} className="cb-chip">
          <strong>{a.name}</strong> <span className="cb-muted">({a.kind})</span> {a.doing}
        </li>
      ))}
    </ul>
  );
}
