// PRIV-24, PRIV-25: what a viewer may see of withheld text and disclosure rules. Pure.
import type { LedgerEvent, WorkspaceState } from './types';

/** An event as sent to a viewer: payload replaced by {} and marked when it was redacted. */
export type ViewedEvent = LedgerEvent & { redacted?: true };

/** PRIV-24: `withheld` and `disclosureRules` keep only the viewer's own entries. */
export function visibleStateFor(state: WorkspaceState, viewerId: string): WorkspaceState {
  const disclosureRules: WorkspaceState['disclosureRules'] = new Map();
  const own = state.disclosureRules.get(viewerId);
  if (own) disclosureRules.set(viewerId, own);
  return {
    ...state,
    disclosureRules,
    withheld: state.withheld.filter((w) => w.owner === viewerId),
  };
}

function ownerOf(e: LedgerEvent): unknown {
  const p =
    typeof e.payload === 'object' && e.payload !== null
      ? (e.payload as Record<string, unknown>)
      : {};
  return p.owner;
}

/**
 * PRIV-25. Keeps index, type, timestamp, actor and both hashes of every event. PassageWithheld and
 * RuleLearned events of other owners, and EventCompensated events that undo them, lose their
 * payload. Chain verification stays on the server because redacted events cannot be re-hashed.
 */
export function redactLedgerFor(events: readonly LedgerEvent[], viewerId: string): ViewedEvent[] {
  return events.map((e) => {
    let owner: unknown;
    let sensitive = false;
    if (e.type === 'PassageWithheld' || e.type === 'RuleLearned') {
      sensitive = true;
      owner = ownerOf(e);
    } else if (e.type === 'EventCompensated') {
      const p = (e.payload ?? {}) as { targetIndex?: unknown };
      const target = typeof p.targetIndex === 'number' ? events[p.targetIndex] : undefined;
      if (target && (target.type === 'RuleLearned' || target.type === 'PassageWithheld')) {
        sensitive = true;
        owner = ownerOf(target);
      }
    }
    if (!sensitive || owner === viewerId) return e;
    return { ...e, payload: {}, redacted: true as const };
  });
}
