// POLICY rules: who may approve an action. Pure, no I/O.
import type { Approval, ApprovalPolicy } from './types';

/** Structurally compatible with AppConfig['people']; `type` defaults to human. */
export interface PolicyPerson {
  id: string;
  role: string;
  type?: 'human' | 'agent';
}

function findHuman(people: readonly PolicyPerson[], id: string): PolicyPerson | undefined {
  const person = people.find((p) => p.id === id);
  return person !== undefined && person.type !== 'agent' ? person : undefined;
}

/** POLICY-01 to POLICY-06: may this person's approval count under the policy? Agents never count. */
export function isApproverAllowed(
  policy: ApprovalPolicy,
  approverId: string,
  requester: string,
  owner: string,
  people: readonly PolicyPerson[]
): boolean {
  const person = findHuman(people, approverId);
  if (!person) return false;
  switch (policy.type) {
    case 'requester':
      return approverId === requester;
    case 'owner':
      return approverId === owner;
    case 'list':
      return policy.principals.includes(approverId);
    case 'quorum':
      return true;
    case 'role':
      return person.role === policy.role;
    default:
      return false;
  }
}

/** Distinct allowed humans holding a valid (not stale, same hash) approval. */
export function allowedApprovers(
  policy: ApprovalPolicy,
  approvals: readonly Approval[],
  requester: string,
  owner: string,
  people: readonly PolicyPerson[],
  currentHash: string
): string[] {
  const ids = new Set<string>();
  for (const a of approvals) {
    if (a.stale || a.subjectHash !== currentHash) continue;
    if (isApproverAllowed(policy, a.approverId, requester, owner, people)) ids.add(a.approverId);
  }
  return [...ids];
}

/**
 * POLICY-01 to POLICY-07. True when the approvals on currentHash satisfy the policy.
 * Callers pick the policy per action type (POLICY-07), see policyForAction.
 */
export function evaluatePolicy(
  policy: ApprovalPolicy,
  approvals: readonly Approval[],
  requester: string,
  owner: string,
  people: readonly PolicyPerson[],
  currentHash: string
): boolean {
  const approvers = allowedApprovers(policy, approvals, requester, owner, people, currentHash);
  switch (policy.type) {
    case 'requester':
    case 'owner':
    case 'role':
      return approvers.length >= 1;
    case 'list':
      return policy.principals.length > 0 && policy.principals.every((p) => approvers.includes(p));
    case 'quorum': {
      const { k, n, requiredRole } = policy;
      if (!Number.isInteger(k) || !Number.isInteger(n) || k < 1 || k > n) return false;
      if (approvers.length < k) return false;
      if (requiredRole === undefined) return true;
      return approvers.some((id) => people.find((p) => p.id === id)?.role === requiredRole);
    }
    default:
      return false;
  }
}

/** POLICY-07: the policy configured for an action type, if any. */
export function policyForAction(
  actions: Record<string, ApprovalPolicy>,
  actionType: string
): ApprovalPolicy | undefined {
  return Object.prototype.hasOwnProperty.call(actions, actionType)
    ? actions[actionType]
    : undefined;
}
