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

export type ActionStatus = 'pending' | 'approved' | 'executed' | 'blocked';

export interface ActionIntent {
  id: string;
  actionType: string;
  content: string;
  contentHash: string;
  requesterId: string;
  status: ActionStatus;
  createdAt: number;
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
  | 'FingerprintVerified';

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
