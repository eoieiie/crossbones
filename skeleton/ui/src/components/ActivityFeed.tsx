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
/** VIS-12. Activity verbs, so a line reads "Mina approved Email to Dana". Unknown types fall back to the ledger label. */
const VERBS: Record<string, string> = {
  HandoffCreated: 'sent',
  HandoffAccepted: 'accepted',
  HandoffCompleted: 'marked done',
  HandoffDeclined: 'declined',
  HandoffReopened: 'reopened',
  EvidenceAdded: 'added evidence to',
  ApprovalCreated: 'approved',
  ActionApproved: 'approved',
  ActionProposed: 'proposed',
  ActionExecuted: 'ran',
  ActionBlocked: 'was stopped on',
  ActionRejected: 'rejected',
  OverrideRecorded: 'decided on',
  RuleLearned: 'learned a rule',
  PassageWithheld: 'held back a sentence',
};

/** The id of the handoff or action an event is about, if its payload names one. */
function subjectOf(e: LedgerEvent): string | undefined {
  const p = (e.payload ?? {}) as Record<string, unknown>;
  for (const k of ['actionId', 'subjectId', 'id', 'handoffId']) {
    const v = p[k];
    if (typeof v === 'string') return v;
  }
  return undefined;
}

/**
 * Newest first. `objects` maps handoff and action ids to a title, so each line names what it is
 * about; the same line twice in a row (two ledger events for one approval) is shown once.
 */
export function toActivity(
  events: LedgerEvent[],
  names: Record<string, string>,
  objects: Record<string, string> = {}
): ActivityItem[] {
  const items: ActivityItem[] = [];
  const proposed = new Set<string>();
  for (const e of events) {
    if (e.type === 'BodyPartServed' || e.type === 'FingerprintVerified') continue;
    let who = names[e.actorId] ?? e.actorId;
    if (e.actorId.endsWith('-agent')) {
      const personName = names[e.actorId.slice(0, -6)];
      if (personName) who = `${personName}'s AI`;
    }
    const id = subjectOf(e);
    // A second proposal of the same action is an edit of its text.
    let verb = VERBS[e.type];
    if (e.type === 'ActionProposed' && id) {
      if (proposed.has(id)) verb = 'changed';
      proposed.add(id);
    }
    const object = id ? objects[id] : undefined;
    const what = verb ? (object ? `${verb} ${object}` : verb) : eventLabel(e.type);
    const last = items.at(-1);
    // Two ledger events for one act (an approval is recorded twice) arrive together; only those merge.
    if (last && last.who === who && last.what === what && Math.abs(e.timestamp - last.at) < 5000)
      continue;
    items.push({ id: e.hash, who, what, at: e.timestamp });
  }
  return items.reverse();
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
