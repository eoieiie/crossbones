// APPR rules: approvals are created only by the explicit approve operation, by a human.
import type { Approval, LedgerEventDraft, Result } from './types';
import { err, ok } from './types';

/**
 * APPR-01, APPR-03 to APPR-07. The only constructor of Approval.
 * `subjectHash` is the hash the human saw; `currentHash` is the subject's hash now.
 */
export function createApproval(
  id: string,
  approverId: string,
  principalType: 'human' | 'agent',
  subjectId: string,
  subjectHash: string,
  currentHash: string,
  timestamp: number
): Result<Approval> {
  if (principalType === 'agent') {
    return err('APPR-04', 'Agents cannot create approvals', 'A human must approve this item');
  }
  if (principalType !== 'human') {
    return err('APPR-03', 'Only a human principal can approve', 'Approve as a human');
  }
  if (typeof subjectHash !== 'string' || subjectHash.length === 0) {
    return err(
      'APPR-06',
      'Approval requires the subject hash the human saw',
      'Pass the hash shown with the item'
    );
  }
  if (subjectHash !== currentHash) {
    return err(
      'APPR-07',
      'Subject changed since the human reviewed it',
      'Review the current version and approve again'
    );
  }
  return ok({ id, approverId, subjectId, subjectHash, timestamp, stale: false });
}

/** APPR-02: text never creates an approval, whatever it says. */
export function approvalFromText(_text: string): Result<Approval> {
  return err(
    'APPR-02',
    'Text such as "ok", "approved", "LGTM" or "ㅇㅇ" is not an approval',
    'Use the approve operation with the subject hash'
  );
}

/** APPR-09, APPR-10: valid only when not stale and the stored hash equals the current hash. */
export function checkApprovalValidity(approval: Approval, currentHash: string): boolean {
  return !approval.stale && approval.subjectHash === currentHash;
}

export function markApprovalStale(approval: Approval): Approval {
  return { ...approval, stale: true };
}

/** APPR-08, GATE-17: marks approvals of the subject stale when their hash differs from the current one. */
export function markStaleApprovals(
  approvals: readonly Approval[],
  subjectId: string,
  currentHash: string
): Approval[] {
  return approvals.map((a) =>
    a.subjectId === subjectId && a.subjectHash !== currentHash ? markApprovalStale(a) : a
  );
}

/** APPR-12 */
export function approvalCreatedEvent(approval: Approval): LedgerEventDraft {
  return {
    type: 'ApprovalCreated',
    timestamp: approval.timestamp,
    actorId: approval.approverId,
    payload: { ...approval },
  };
}
