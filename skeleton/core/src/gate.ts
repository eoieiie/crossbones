// GATE rules: external actions run only after a re-check, through an injected connector.
import { checkApprovalValidity } from './approvals';
import { validateEvidence } from './evidence';
import type { GuardResult } from './guards/types';
import type { Connector, Hasher } from './interfaces';
import { evaluatePolicy } from './policy';
import type { PolicyPerson } from './policy';
import type {
  ActionIntent,
  Approval,
  ApprovalPolicy,
  Evidence,
  LedgerEventDraft,
  Result,
} from './types';
import { err, ok } from './types';

export interface GateCheckResult {
  allowed: boolean;
  ruleId?: string;
  reason?: string;
}

export interface GateContext {
  people: readonly PolicyPerson[];
  /** When given, the content hash is recomputed and must equal action.contentHash. */
  hasher?: Hasher;
}

function blocked(ruleId: string, reason: string): GateCheckResult {
  return { allowed: false, ruleId, reason };
}

/** Who proposed the action and what it belongs to (GATE-22, POLICY-08, EVID-11). */
export interface ActionOrigin {
  proposedBy?: string;
  ownerId?: string;
  handoffId?: string;
}

/** GATE-13 to GATE-15, POLICY-08 */
export function proposeAction(
  id: string,
  actionType: string,
  content: string,
  contentHash: string,
  requesterId: string,
  timestamp: number,
  origin: ActionOrigin = {}
): ActionIntent {
  const action: ActionIntent = {
    id,
    actionType,
    content,
    contentHash,
    requesterId,
    status: 'pending',
    createdAt: timestamp,
  };
  if (origin.proposedBy !== undefined) action.proposedBy = origin.proposedBy;
  if (origin.ownerId !== undefined) action.ownerId = origin.ownerId;
  if (origin.handoffId !== undefined) action.handoffId = origin.handoffId;
  return action;
}

/** POLICY-08: the human owner of an action; intents from old ledgers fall back to the requester. */
export function ownerOf(action: ActionIntent): string {
  return action.ownerId ?? action.requesterId;
}

/** GATE-18, GATE-22: `actorId` is the proposing agent, or the human who revised the content. */
export function actionProposedEvent(action: ActionIntent, actorId: string): LedgerEventDraft {
  return {
    type: 'ActionProposed',
    timestamp: action.createdAt,
    actorId,
    payload: { ...action },
  };
}

/** GATE-19, GATE-24: the human who rejected the action, bound to the current content hash. */
export function actionRejectedEvent(
  action: ActionIntent,
  reason: string,
  actorId: string,
  timestamp: number
): LedgerEventDraft {
  return {
    type: 'ActionRejected',
    timestamp,
    actorId,
    payload: { actionId: action.id, contentHash: action.contentHash, reason },
  };
}

/** GATE-16: written when the valid approvals first satisfy the policy for the current hash. */
export function actionApprovedEvent(
  action: ActionIntent,
  actorId: string,
  timestamp: number
): LedgerEventDraft {
  return {
    type: 'ActionApproved',
    timestamp,
    actorId,
    payload: { actionId: action.id, contentHash: action.contentHash },
  };
}

/**
 * GATE-01 to GATE-06, GATE-09 to GATE-11. Order: guards, already executed, approval exists,
 * hash and staleness, policy. Returns the first failing rule ID and reason.
 */
export function checkActionGate(
  action: ActionIntent,
  approvals: readonly Approval[],
  policy: ApprovalPolicy,
  guards: GuardResult,
  alreadyExecuted: boolean,
  ctx: GateContext = { people: [] }
): GateCheckResult {
  if (!guards.passed) {
    return blocked(guards.ruleId ?? 'GATE-04', guards.reason ?? 'A guard failed');
  }
  if (alreadyExecuted || action.status === 'executed') {
    return blocked('GATE-05', 'Action was already executed');
  }
  if (action.status === 'rejected' && action.rejectedHash === action.contentHash) {
    return blocked('GATE-19', 'Action was rejected by a human for this content');
  }
  if (ctx.hasher && ctx.hasher.hash(action.content) !== action.contentHash) {
    return blocked('GATE-02', 'Action content does not match its recorded hash');
  }
  const forAction = approvals.filter((a) => a.subjectId === action.id);
  if (forAction.length === 0) {
    return blocked('GATE-01', 'No approval exists for this action');
  }
  const valid = forAction.filter((a) => checkApprovalValidity(a, action.contentHash));
  if (valid.length === 0) {
    return forAction.some((a) => a.stale)
      ? blocked('APPR-11', 'Approval is stale because the action changed after approval')
      : blocked('GATE-02', 'Approval hash does not match the current action content');
  }
  if (
    !evaluatePolicy(
      policy,
      valid,
      action.requesterId,
      ownerOf(action),
      ctx.people,
      action.contentHash
    )
  ) {
    return blocked('GATE-03', 'Approvers do not satisfy the policy for this action type');
  }
  return { allowed: true };
}

/**
 * GATE-07: marks the action executed with the connector receipt as evidence.
 * Needs an allowed gate result; prefer runAction, which re-checks and calls the connector.
 */
export function executeAction(
  action: ActionIntent,
  gateResult: GateCheckResult,
  receipt: Evidence
): Result<ActionIntent> {
  if (!gateResult.allowed) {
    return err(gateResult.ruleId ?? 'GATE-06', gateResult.reason ?? 'Gate blocked execution');
  }
  if (action.status === 'executed') {
    return err('GATE-05', 'Action was already executed');
  }
  if (receipt.type !== 'connector_receipt') {
    return err('GATE-07', 'Execution needs a connector receipt as evidence');
  }
  const valid = validateEvidence(receipt);
  if (!valid.ok) return valid;
  return ok({ ...action, status: 'executed' });
}

export interface ExecutionOutcome {
  action: ActionIntent;
  evidence: Evidence;
  event: LedgerEventDraft;
}

/** GATE-12, GATE-23: `actorId` is the human who executed. */
export function actionExecutedEvent(
  action: ActionIntent,
  evidence: Evidence,
  guards: GuardResult,
  timestamp: number,
  actorId: string
): LedgerEventDraft {
  return {
    type: 'ActionExecuted',
    timestamp,
    actorId,
    payload: { actionId: action.id, contentHash: action.contentHash, evidence, guards },
  };
}

/** GATE-24: `actorId` is the human whose attempt was blocked. */
export function actionBlockedEvent(
  action: ActionIntent,
  result: GateCheckResult,
  guards: GuardResult,
  timestamp: number,
  actorId: string
): LedgerEventDraft {
  return {
    type: 'ActionBlocked',
    timestamp,
    actorId,
    payload: { actionId: action.id, ruleId: result.ruleId, reason: result.reason, guards },
  };
}

/**
 * GATE-01 to GATE-07: re-checks the gate, then calls the injected connector once.
 * The connector is never called when the gate blocks.
 */
export async function runAction(
  action: ActionIntent,
  approvals: readonly Approval[],
  policy: ApprovalPolicy,
  guards: GuardResult,
  alreadyExecuted: boolean,
  ctx: GateContext,
  connector: Connector,
  timestamp: number,
  actorId: string
): Promise<Result<ExecutionOutcome>> {
  const gate = checkActionGate(action, approvals, policy, guards, alreadyExecuted, ctx);
  if (!gate.allowed) {
    return err(gate.ruleId ?? 'GATE-06', gate.reason ?? 'Gate blocked execution');
  }
  let receipt: Evidence;
  try {
    receipt = await connector.execute(action);
  } catch (e) {
    return err('GATE-07', `Connector failed: ${e instanceof Error ? e.message : String(e)}`);
  }
  const executed = executeAction(action, gate, receipt);
  if (!executed.ok) return executed;
  return ok({
    action: executed.value,
    evidence: receipt,
    event: actionExecutedEvent(executed.value, receipt, guards, timestamp, actorId),
  });
}

/** GATE-08 */
export function checkActionUndo(action: ActionIntent): Result<void> {
  if (action.status === 'executed') {
    return err(
      'GATE-08',
      'Executed actions cannot be undone',
      'Propose a follow-up action instead'
    );
  }
  return ok(undefined);
}
