// LEDG rules: append-only, hash-chained event ledger and state projection. Hashing is injected.
import type {
  ActionIntent,
  Approval,
  DisclosureRule,
  Evidence,
  EventType,
  Handoff,
  LedgerEvent,
  LedgerEventDraft,
  Override,
  Result,
  WorkspaceState,
} from './types';
import type { Hasher } from './interfaces';
import { err, ok } from './types';

/** previousHash of the first event. */
export const GENESIS_HASH = '0'.repeat(64);

/** LEDG-11 */
export const EVENT_TYPES: readonly EventType[] = [
  'HandoffCreated',
  'HandoffAccepted',
  'HandoffCompleted',
  'HandoffDeclined',
  'HandoffReopened',
  'EvidenceAdded',
  'ApprovalCreated',
  'ActionProposed',
  'ActionExecuted',
  'ActionBlocked',
  'OverrideRecorded',
  'EventCompensated',
  'WorkspaceReadOnly',
  'RuleLearned',
  'PassageWithheld',
  'FingerprintVerified',
  'BodyPartServed',
  'ActionRejected',
  'ActionApproved',
];

/** JSON with sorted object keys, so the hash does not depend on key order. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    const s = JSON.stringify(value);
    return s === undefined ? 'null' : s;
  }
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

function isJsonValue(v: unknown, depth = 0): boolean {
  if (depth > 100) return false;
  if (v === null) return true;
  switch (typeof v) {
    case 'string':
    case 'boolean':
      return true;
    case 'number':
      return Number.isFinite(v);
    case 'object':
      if (Array.isArray(v)) return v.every((x) => isJsonValue(x, depth + 1));
      return Object.values(v as object).every((x) => x === undefined || isJsonValue(x, depth + 1));
    default:
      return false;
  }
}

/** LEDG-14 */
export function validateEventDraft(draft: unknown): Result<LedgerEventDraft> {
  if (typeof draft !== 'object' || draft === null) {
    return err('LEDG-14', 'Event must be an object');
  }
  const d = draft as Record<string, unknown>;
  if (typeof d.type !== 'string' || !EVENT_TYPES.includes(d.type as EventType)) {
    return err(
      'LEDG-14',
      `Unknown event type: ${String(d.type)}`,
      `Use one of ${EVENT_TYPES.join(', ')}`
    );
  }
  if (typeof d.timestamp !== 'number' || !Number.isFinite(d.timestamp)) {
    return err('LEDG-14', 'timestamp must be a finite number');
  }
  if (typeof d.actorId !== 'string' || d.actorId.length === 0) {
    return err('LEDG-14', 'actorId must be a non-empty string');
  }
  if (d.payload === undefined || !isJsonValue(d.payload)) {
    return err('LEDG-14', 'payload must be present and JSON-serializable');
  }
  return ok({
    type: d.type as EventType,
    timestamp: d.timestamp,
    actorId: d.actorId,
    payload: d.payload,
  });
}

/** LEDG-02: the hash covers the previous hash and every other field. */
export function computeEventHash(
  hasher: Hasher,
  event: LedgerEventDraft,
  previousHash: string
): string {
  return hasher.hash(
    `${previousHash}\n${stableStringify({
      type: event.type,
      timestamp: event.timestamp,
      actorId: event.actorId,
      payload: event.payload,
    })}`
  );
}

/** LEDG-03, LEDG-04: ok(null) when intact, ok(index) of the first broken event otherwise. */
export function verifyChain(ledger: readonly LedgerEvent[], hasher: Hasher): Result<number | null> {
  let previous = GENESIS_HASH;
  for (let i = 0; i < ledger.length; i++) {
    const e = ledger[i];
    if (
      !e ||
      !validateEventDraft(e).ok ||
      e.previousHash !== previous ||
      e.hash !== computeEventHash(hasher, e, previous)
    ) {
      return ok(i);
    }
    previous = e.hash;
  }
  return ok(null);
}

export interface WorkspaceStatus {
  readOnly: boolean;
  brokenIndex: number | null;
  /** LEDG-08 */
  message: string;
}

/** LEDG-05, LEDG-08 */
export function workspaceStatus(ledger: readonly LedgerEvent[], hasher: Hasher): WorkspaceStatus {
  const r = verifyChain(ledger, hasher);
  const brokenIndex = r.ok ? r.value : null;
  if (brokenIndex === null) {
    return { readOnly: false, brokenIndex: null, message: 'Ledger chain verified' };
  }
  return {
    readOnly: true,
    brokenIndex,
    message: `Ledger chain broken at entry ${brokenIndex}; workspace is read-only`,
  };
}

/**
 * LEDG-01, LEDG-02, LEDG-06, LEDG-14. Returns a new ledger; the input is not modified.
 * Rejects when the schema is invalid or the existing chain does not verify (read-only).
 */
export function appendEvent(
  ledger: readonly LedgerEvent[],
  draft: LedgerEventDraft,
  hasher: Hasher
): Result<LedgerEvent[]> {
  const status = workspaceStatus(ledger, hasher);
  if (status.readOnly) {
    return err('LEDG-06', status.message, 'Restore the ledger from a known good export');
  }
  const valid = validateEventDraft(draft);
  if (!valid.ok) return valid;
  const previousHash =
    ledger.length > 0 ? (ledger[ledger.length - 1] as LedgerEvent).hash : GENESIS_HASH;
  const event: LedgerEvent = {
    ...valid.value,
    previousHash,
    hash: computeEventHash(hasher, valid.value, previousHash),
  };
  return ok([...ledger, event]);
}

/** Appends several drafts in order; stops at the first failure. */
export function appendEvents(
  ledger: readonly LedgerEvent[],
  drafts: readonly LedgerEventDraft[],
  hasher: Hasher
): Result<LedgerEvent[]> {
  let current: LedgerEvent[] = [...ledger];
  for (const d of drafts) {
    const r = appendEvent(current, d, hasher);
    if (!r.ok) return r;
    current = r.value;
  }
  return ok(current);
}

/** LEDG-09: one event per line with a fixed field order, so printing is canonical. */
export function exportLedger(ledger: readonly LedgerEvent[]): string {
  const lines = ledger.map((e) =>
    JSON.stringify({
      type: e.type,
      timestamp: e.timestamp,
      actorId: e.actorId,
      payload: e.payload,
      hash: e.hash,
      previousHash: e.previousHash,
    })
  );
  return lines.map((l) => `${l}\n`).join('');
}

// ---- Event drafts for sections without a draft producer yet -------------------------------

export function handoffCreatedEvent(handoff: Handoff, actorId: string): LedgerEventDraft {
  return { type: 'HandoffCreated', timestamp: handoff.createdAt, actorId, payload: { ...handoff } };
}

export function handoffAcceptedEvent(
  handoffId: string,
  fingerprint: string,
  timestamp: number,
  actorId: string
): LedgerEventDraft {
  return { type: 'HandoffAccepted', timestamp, actorId, payload: { handoffId, fingerprint } };
}

export function handoffCompletedEvent(
  handoffId: string,
  evidence: Evidence[],
  timestamp: number,
  actorId: string
): LedgerEventDraft {
  return { type: 'HandoffCompleted', timestamp, actorId, payload: { handoffId, evidence } };
}

export function handoffDeclinedEvent(
  handoffId: string,
  timestamp: number,
  actorId: string
): LedgerEventDraft {
  return { type: 'HandoffDeclined', timestamp, actorId, payload: { handoffId } };
}

export function evidenceAddedEvent(
  handoffId: string,
  evidence: Evidence,
  timestamp: number,
  actorId: string
): LedgerEventDraft {
  return { type: 'EvidenceAdded', timestamp, actorId, payload: { handoffId, evidence } };
}

export function overrideRecordedEvent(override: Override): LedgerEventDraft {
  return {
    type: 'OverrideRecorded',
    timestamp: override.timestamp,
    actorId: override.approverId,
    payload: { ...override },
  };
}

/** Undo by compensation: the target stays in the ledger and projection skips it. */
export function eventCompensatedEvent(
  targetIndex: number,
  reason: string,
  timestamp: number,
  actorId: string
): LedgerEventDraft {
  return { type: 'EventCompensated', timestamp, actorId, payload: { targetIndex, reason } };
}

export function workspaceReadOnlyEvent(
  brokenIndex: number,
  timestamp: number,
  actorId: string
): LedgerEventDraft {
  return { type: 'WorkspaceReadOnly', timestamp, actorId, payload: { brokenIndex } };
}

// ---- Projection ---------------------------------------------------------------------------

export function emptyState(): WorkspaceState {
  return {
    handoffs: new Map(),
    approvals: new Map(),
    actions: new Map(),
    overrides: new Map(),
    disclosureRules: new Map(),
    withheld: [],
    readOnly: false,
  };
}

function rec(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

/** Indices skipped by projection. A compensation that is itself compensated has no effect. */
export function compensatedIndices(ledger: readonly LedgerEvent[]): Set<number> {
  const skipped = new Set<number>();
  for (let j = ledger.length - 1; j >= 0; j--) {
    const e = ledger[j] as LedgerEvent;
    if (e.type !== 'EventCompensated' || skipped.has(j)) continue;
    const target = rec(e.payload).targetIndex;
    if (typeof target === 'number' && Number.isInteger(target) && target >= 0 && target < j) {
      skipped.add(target);
    }
  }
  return skipped;
}

function applyEvent(state: WorkspaceState, e: LedgerEvent): void {
  const p = rec(e.payload);
  const handoffId = str(p.handoffId);
  const handoff = handoffId === undefined ? undefined : state.handoffs.get(handoffId);
  const setState = (next: Handoff['state']): void => {
    if (handoff)
      state.handoffs.set(handoff.id, { ...handoff, state: next, updatedAt: e.timestamp });
  };
  switch (e.type) {
    case 'HandoffCreated': {
      const h = e.payload as Handoff;
      if (typeof h?.id === 'string')
        state.handoffs.set(h.id, { ...h, evidence: [...(h.evidence ?? [])] });
      break;
    }
    case 'HandoffAccepted':
    case 'HandoffReopened':
      setState('Accepted');
      break;
    case 'HandoffDeclined':
      setState('Declined');
      break;
    case 'HandoffCompleted':
      if (handoff) {
        const ev = Array.isArray(p.evidence) ? (p.evidence as Evidence[]) : [];
        state.handoffs.set(handoff.id, {
          ...handoff,
          state: 'Done',
          evidence: [...handoff.evidence, ...ev],
          updatedAt: e.timestamp,
        });
      }
      break;
    case 'EvidenceAdded':
      if (handoff && p.evidence) {
        state.handoffs.set(handoff.id, {
          ...handoff,
          evidence: [...handoff.evidence, p.evidence as Evidence],
          updatedAt: e.timestamp,
        });
      }
      break;
    case 'ApprovalCreated': {
      const a = e.payload as Approval;
      if (typeof a?.id === 'string') state.approvals.set(a.id, { ...a });
      break;
    }
    case 'ActionProposed': {
      const a = e.payload as ActionIntent;
      if (typeof a?.id === 'string') {
        // GATE-20: a revision (same id) is pending again and no longer rejected.
        const next: ActionIntent = { ...a };
        if (state.actions.has(a.id)) {
          next.status = 'pending';
          delete next.rejectedHash;
        }
        state.actions.set(a.id, next);
      }
      break;
    }
    case 'ActionExecuted': {
      const id = str(p.actionId);
      const action = id === undefined ? undefined : state.actions.get(id);
      if (action) state.actions.set(action.id, { ...action, status: 'executed' });
      break;
    }
    case 'ActionBlocked': {
      // GATE-21: a failed attempt does not change the status. Old rejections used this event.
      const id = str(p.actionId);
      const action = id === undefined ? undefined : state.actions.get(id);
      const legacyRejection =
        p.ruleId === 'GATE-06' &&
        typeof p.reason === 'string' &&
        p.reason.startsWith('Rejected by');
      if (action && legacyRejection && action.status !== 'executed') {
        state.actions.set(action.id, { ...action, status: 'blocked' });
      }
      break;
    }
    case 'ActionRejected': {
      const id = str(p.actionId);
      const action = id === undefined ? undefined : state.actions.get(id);
      if (action && action.status !== 'executed' && str(p.contentHash) === action.contentHash) {
        state.actions.set(action.id, {
          ...action,
          status: 'rejected',
          rejectedHash: action.contentHash,
        });
      }
      break;
    }
    case 'ActionApproved': {
      const id = str(p.actionId);
      const action = id === undefined ? undefined : state.actions.get(id);
      if (action && action.status === 'pending' && str(p.contentHash) === action.contentHash) {
        state.actions.set(action.id, { ...action, status: 'approved' });
      }
      break;
    }
    case 'OverrideRecorded': {
      const o = e.payload as Override;
      if (typeof o?.id === 'string') state.overrides.set(o.id, { ...o });
      break;
    }
    case 'RuleLearned': {
      const owner = str(p.owner);
      const recipient = str(p.recipient);
      const phrase = str(p.phrase);
      if (owner === undefined || recipient === undefined || phrase === undefined) break;
      const byRecipient = new Map(state.disclosureRules.get(owner) ?? []);
      const rule: DisclosureRule = { phrase, addedBy: e.actorId, timestamp: e.timestamp };
      byRecipient.set(recipient, [...(byRecipient.get(recipient) ?? []), rule]);
      state.disclosureRules.set(owner, byRecipient);
      break;
    }
    case 'PassageWithheld': {
      const owner = str(p.owner);
      const recipient = str(p.recipient);
      const sentence = str(p.sentence);
      const phrase = str(p.phrase);
      if (
        owner !== undefined &&
        recipient !== undefined &&
        sentence !== undefined &&
        phrase !== undefined
      ) {
        state.withheld.push({ owner, recipient, sentence, phrase, timestamp: e.timestamp });
      }
      break;
    }
    case 'WorkspaceReadOnly':
      state.readOnly = true;
      break;
    case 'EventCompensated':
    case 'FingerprintVerified':
    case 'BodyPartServed':
      break;
  }
}

/** LEDG-10, LEDG-13: pure, deterministic fold over the events in order. */
export function projectState(ledger: readonly LedgerEvent[]): WorkspaceState {
  const state = emptyState();
  const skipped = compensatedIndices(ledger);
  ledger.forEach((e, i) => {
    if (!skipped.has(i)) applyEvent(state, e);
  });
  return state;
}

/** LEDG-05, LEDG-07: projection that also sets readOnly when the chain does not verify. */
export function projectVerifiedState(
  ledger: readonly LedgerEvent[],
  hasher: Hasher
): WorkspaceState {
  const state = projectState(ledger);
  if (workspaceStatus(ledger, hasher).readOnly) state.readOnly = true;
  return state;
}
