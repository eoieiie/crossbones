// HAND rules: handoff lifecycle state machine.
import { validateEvidence } from './evidence';
import type {
  ActionIntent,
  Evidence,
  Handoff,
  HandoffState,
  LedgerEventDraft,
  Result,
} from './types';
import { err, ok } from './types';

const TRANSITIONS: Record<HandoffState, readonly HandoffState[]> = {
  New: ['Accepted', 'Declined'],
  Accepted: ['Done'],
  Done: ['Accepted'],
  Declined: [],
};

/** HAND-06 */
export function validateTransition(current: HandoffState, next: HandoffState): Result<void> {
  if (TRANSITIONS[current]?.includes(next)) return ok(undefined);
  return err(
    'HAND-06',
    `Invalid transition from ${current} to ${next}`,
    `Allowed from ${current}: ${TRANSITIONS[current]?.join(', ') || 'none'}`
  );
}

/** HAND-01, TEXT-01, TEXT-02. bodyHash is computed by the caller's injected hasher. */
export function createHandoff(
  id: string,
  from: string,
  to: string,
  summary: string,
  body: string,
  bodyHash: string,
  timestamp: number
): Result<Handoff> {
  if (!/^[0-9a-f]{64}$/i.test(bodyHash)) {
    return err(
      'TEXT-02',
      'bodyHash must be a SHA-256 hex string',
      'Hash the body with the injected hasher'
    );
  }
  return ok({
    id,
    state: 'New',
    fromPrincipal: from,
    toPrincipal: to,
    summary,
    body,
    bodyHash,
    fingerprint: bodyHash.slice(0, 8),
    evidence: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

/** HAND-02, TEXT-06, TEXT-07, TEXT-08 */
export function acceptHandoff(
  handoff: Handoff,
  fingerprint: string,
  timestamp: number
): Result<Handoff> {
  const transition = validateTransition(handoff.state, 'Accepted');
  if (!transition.ok) return transition;
  if (handoff.state !== 'New') {
    return err('HAND-06', `Handoff is ${handoff.state}; only New can be accepted`);
  }
  if (typeof fingerprint !== 'string' || fingerprint !== handoff.fingerprint) {
    return err(
      'TEXT-08',
      'Fingerprint mismatch',
      'Read all parts of the body again, then pass the fingerprint from the end of the last part'
    );
  }
  return ok({ ...handoff, state: 'Accepted', updatedAt: timestamp });
}

/** TEXT-10. One draft per acceptance attempt. The payload never carries the fingerprint or the hash. */
export function fingerprintAttemptEvent(
  handoffId: string,
  actorId: string,
  matched: boolean,
  timestamp: number
): LedgerEventDraft {
  return { type: 'FingerprintVerified', timestamp, actorId, payload: { handoffId, matched } };
}

/**
 * HAND-03, EVID-01, EVID-03. Evidence already on the handoff counts with the evidence passed in.
 * HAND-13: `actions` are checked too; one linked to this handoff that is still pending or approved
 * (not run yet) refuses Done.
 */
export function completeHandoff(
  handoff: Handoff,
  evidence: Evidence[],
  timestamp: number,
  actions: readonly ActionIntent[] = []
): Result<Handoff> {
  const transition = validateTransition(handoff.state, 'Done');
  if (!transition.ok) return transition;
  const open = actions.find(
    (a) => a.handoffId === handoff.id && (a.status === 'pending' || a.status === 'approved')
  );
  if (open) {
    const waiting = open.status === 'pending' ? 'is waiting for approval' : 'is approved';
    return err(
      'HAND-13',
      `Action ${open.id} (${open.actionType}) ${waiting} and has not run yet`,
      'A human must run or reject the action first, then add its receipt and complete the handoff'
    );
  }
  const all = [...handoff.evidence, ...evidence];
  if (all.length < 1) {
    return err(
      'EVID-01',
      'Done requires at least one evidence item',
      'Add a link, file hash, test result or connector receipt'
    );
  }
  for (const item of evidence) {
    const valid = validateEvidence(item);
    if (!valid.ok) return valid;
  }
  return ok({ ...handoff, state: 'Done', evidence: all, updatedAt: timestamp });
}

/** HAND-04 */
export function declineHandoff(handoff: Handoff, timestamp: number): Result<Handoff> {
  const transition = validateTransition(handoff.state, 'Declined');
  if (!transition.ok) return transition;
  return ok({ ...handoff, state: 'Declined', updatedAt: timestamp });
}

export interface ReopenResult {
  handoff: Handoff;
  event: LedgerEventDraft;
}

/** HAND-05, HAND-08. Returns the new handoff and the HandoffReopened event to append. */
export function reopenHandoff(
  handoff: Handoff,
  timestamp: number,
  actorId: string
): Result<ReopenResult> {
  if (handoff.state !== 'Done') {
    return err('HAND-06', `Only Done handoffs can be reopened, got ${handoff.state}`);
  }
  const transition = validateTransition('Done', 'Accepted');
  if (!transition.ok) return transition;
  return ok({
    handoff: { ...handoff, state: 'Accepted', updatedAt: timestamp },
    event: {
      type: 'HandoffReopened',
      timestamp,
      actorId,
      payload: { handoffId: handoff.id, from: 'Done', to: 'Accepted' },
    },
  });
}
