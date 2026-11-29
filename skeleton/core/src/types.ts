// Core data models. Pure types, no I/O.

export type HandoffState = 'New' | 'Accepted' | 'Done' | 'Declined';

export type EvidenceType = 'link' | 'file' | 'test_result' | 'connector_receipt';

export interface Evidence {
  type: EvidenceType;
  timestamp: number;
  url?: string;
  fileName?: string;
  fileHash?: string;
  command?: string;
  exitCode?: number;
  receiptId?: string;
}

export interface Handoff {
  id: string;
  state: HandoffState;
  fromPrincipal: string;
  toPrincipal: string;
  summary: string;
  body: string;
  /** SHA-256 hex of body */
  bodyHash: string;
  /** First 8 hex chars of bodyHash */
  fingerprint: string;
  evidence: Evidence[];
  createdAt: number;
  updatedAt: number;
}

export interface Approval {
  id: string;
  approverId: string;
  subjectId: string;
  subjectHash: string;
  timestamp: number;
  stale: boolean;
}

export type ActionStatus = 'pending' | 'approved' | 'executed' | 'blocked' | 'rejected';

export interface ActionIntent {
  id: string;
  actionType: string;
  content: string;
  contentHash: string;
  /** The human principal the action is for. */
  requesterId: string;
  status: ActionStatus;
  createdAt: number;
  /** GATE-22: the identity that proposed the action (an agent id). Absent in old ledgers. */
  proposedBy?: string;
  /** POLICY-08: the human owner of the proposing agent. Absent in old ledgers. */
  ownerId?: string;
  /** EVID-11: the handoff this action works for, if any. */
  handoffId?: string;
  /** GATE-19: the content hash a human rejected. */
  rejectedHash?: string;
}

export interface Override {
  id: string;
  ruleId: string;
  contentHash: string;
  reason: string;
  approverId: string;
  timestamp: number;
}

export interface DisclosureRule {
  phrase: string;
  addedBy: string;
  timestamp: number;
}

export interface WithheldPassage {
  sentence: string;
  matchedRule: DisclosureRule;
  recipient: string;
}

export type EventType =
  | 'HandoffCreated'
  | 'HandoffAccepted'
  | 'HandoffCompleted'
  | 'HandoffDeclined'
  | 'HandoffReopened'
  | 'EvidenceAdded'
  | 'ApprovalCreated'
  | 'ActionProposed'
  | 'ActionExecuted'
  | 'ActionBlocked'
  | 'OverrideRecorded'
  | 'EventCompensated'
  | 'WorkspaceReadOnly'
  | 'RuleLearned'
  | 'PassageWithheld'
  | 'FingerprintVerified'
  | 'BodyPartServed'
  | 'ActionRejected'
  | 'ActionApproved';

export interface LedgerEvent {
  type: EventType;
  timestamp: number;
  actorId: string;
  hash: string;
  previousHash: string;
  payload: unknown;
}

/** An event before the ledger assigns its hash and previousHash. */
export type LedgerEventDraft = Omit<LedgerEvent, 'hash' | 'previousHash'>;

export type ApprovalPolicy =
  | { type: 'requester' }
  | { type: 'owner' }
  | { type: 'list'; principals: string[] }
  | { type: 'quorum'; k: number; n: number; requiredRole?: string }
  | { type: 'role'; role: string };

export interface AppConfig {
  people: Array<{
    id: string;
    name: string;
    role: string;
    privateTopics?: string[];
  }>;
  actions: Record<string, ApprovalPolicy>;
  metaLanguagePhrases: {
    english: string[];
    korean: string[];
    patterns: string[];
  };
  piiDetection: {
    enableEmail: boolean;
    enablePhone: boolean;
    enableKoreanRRN: boolean;
    enableCreditCard: boolean;
    enableBankAccount: boolean;
  };
  /** Bytes before a body is split into parts */
  contentSizeThreshold: number;
  /**
   * POLICY-12: action types an agent proposes without a handoff. For every other action type an
   * agent that names no handoff is linked to its only Accepted handoff (POLICY-10) or refused when
   * it has several (POLICY-11).
   */
  unlinkedActions?: string[];
}

/** A PassageWithheld event as projected from the ledger. */
export interface WithheldRecord {
  owner: string;
  recipient: string;
  sentence: string;
  phrase: string;
  timestamp: number;
}

export interface WorkspaceState {
  handoffs: Map<string, Handoff>;
  approvals: Map<string, Approval>;
  actions: Map<string, ActionIntent>;
  overrides: Map<string, Override>;
  /** owner -> recipient -> disclosure rules */
  disclosureRules: Map<string, Map<string, DisclosureRule[]>>;
  withheld: WithheldRecord[];
  readOnly: boolean;
}

export interface CrossbonesError {
  ruleId: string;
  message: string;
  hint?: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: CrossbonesError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T = never>(ruleId: string, message: string, hint?: string): Result<T> {
  const error: CrossbonesError =
    hint === undefined ? { ruleId, message } : { ruleId, message, hint };
  return { ok: false, error };
}
