import { type LedgerEvent } from '@crossbones/core';
import { eventLabel } from '../labels';

export interface ActivityItem {
  id: string;
  who: string;
  what: string;
  at: number;
}

/**
 * Maps ledger events to activity items. When actorId ends with "-agent" and names has the person,
 * uses "<Name>'s AI". Otherwise uses names[actorId] or the actorId as-is.
 */
export function toActivity(events: LedgerEvent[], names: Record<string, string>): ActivityItem[] {
  return events
    .filter((e) => e.type !== 'BodyPartServed' && e.type !== 'FingerprintVerified')
    .map((e) => {
      let who = names[e.actorId] ?? e.actorId;
      if (e.actorId.endsWith('-agent')) {
        const personId = e.actorId.slice(0, -6); // Remove '-agent'
        const personName = names[personId];
        if (personName) {
          who = `${personName}'s AI`;
        }
      }
      return {
        id: e.hash,
        who,
        what: eventLabel(e.type),
        at: e.timestamp,
      };
    })
    .reverse(); // Newest first
}

/**
 * Returns relative time string: 'now' under 60s, then 'Nm', 'Nh', 'Nd'.
 */
export function relativeTime(at: number, now: number): string {
  const seconds = Math.floor((now - at) / 1000);
  if (seconds < 60) return 'now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

export function ActivityFeed({
  items,
  now,
  limit = 8,
}: {
  items: ActivityItem[];
  now: number;
  limit?: number;
}) {
  const limited = items.slice(0, limit);
  return (
    <ol className="cb-activity">
      {limited.map((item) => (
        <li key={item.id}>
          <strong>{item.who}</strong> {item.what} <time>{relativeTime(item.at, now)}</time>
        </li>
      ))}
    </ol>
  );
}
