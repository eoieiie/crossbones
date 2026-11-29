import type {
  ActionIntent,
  Approval,
  DisclosureRule,
  Evidence,
  Handoff,
  HandoffSummary,
  LedgerEvent,
  Override,
  Result,
  WithheldRecord,
} from '@crossbones/core';

export interface WorkspaceSnapshot {
  readOnly: boolean;
  chain: { readOnly: boolean; brokenIndex: number | null; message: string };
  ledgerLength: number;
  people: Array<{ id: string; name: string; role: string }>;
  handoffs: Handoff[];
  approvals: Approval[];
  actions: ActionIntent[];
  overrides: Override[];
  disclosureRules: Array<{ owner: string; recipient: string; rules: DisclosureRule[] }>;
  withheld: WithheldRecord[];
}

export interface VerifyView {
  valid: boolean;
  brokenIndex: number | null;
  message: string;
  length: number;
}

export interface AgentInfo {
  id: string;
  name: string;
  principalId: string;
  /** True for agents driven by the demo console, not by a real model. */
  scripted: boolean;
}

/** What the UI needs from a workspace. Browser and HTTP clients both implement it. */
export interface WorkspaceClient {
  readonly mode: 'demo' | 'local';
  /** The human the UI acts as. */
  readonly humanId: string;
  /** Agents the console can act as. Empty when the client cannot hold agent tokens. */
  readonly agents: AgentInfo[];
  setHuman(personId: string): void;
  snapshot(): Promise<Result<WorkspaceSnapshot>>;
  ledger(): Promise<Result<LedgerEvent[]>>;
  verify(): Promise<Result<VerifyView>>;
  accept(handoffId: string, fingerprint: string): Promise<Result<HandoffSummary>>;
  decline(handoffId: string): Promise<Result<HandoffSummary>>;
  approve(subjectId: string, subjectHash: string): Promise<Result<Approval>>;
  reject(
    subjectId: string,
    reason?: string
  ): Promise<Result<{ subjectId: string; result: string }>>;
  execute(actionId: string): Promise<Result<{ action: ActionIntent; evidence: Evidence }>>;
  /** Adds a disclosure rule for the current human: do not send this phrase to the recipient. */
  dontSend(recipientId: string, phrase: string): Promise<Result<{ phrase: string }>>;
  agentInbox(agentId: string): Promise<Result<HandoffSummary[]>>;
  agentSend(
    agentId: string,
    input: { to: string; summary: string; body: string }
  ): Promise<Result<HandoffSummary>>;
  agentPropose(
    agentId: string,
    input: { actionType: string; content: string }
  ): Promise<Result<ActionIntent>>;
}
