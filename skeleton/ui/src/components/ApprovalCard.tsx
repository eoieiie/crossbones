import type { Approval } from '@crossbones/core';
import { FingerprintChip } from './FingerprintChip';
import { RuleBadge } from './RuleBadge';

export interface ApprovalSubject {
  id: string;
  title: string;
  /** What the human is approving, shown in full. */
  content: string;
  /** SHA-256 of the content. The approval is bound to it (APPR-02). */
  hash: string;
}

export interface ApprovalCardProps {
  subject: ApprovalSubject;
  /** An existing approval for this subject, if any. */
  approval?: Pick<Approval, 'approverId' | 'subjectHash' | 'stale' | 'timestamp'> | undefined;
  onApprove: (subject: ApprovalSubject) => void;
  onReject: (subject: ApprovalSubject) => void;
  /** Display names by person id. */
  names?: Record<string, string>;
}

/** APPR-08: an approval whose hash no longer matches is stale and cannot be used. */
export function ApprovalCard({
  subject,
  approval,
  onApprove,
  onReject,
  names = {},
}: ApprovalCardProps) {
  const stale = approval !== undefined && (approval.stale || approval.subjectHash !== subject.hash);
  return (
    <article
      className={`cb-card${stale ? ' cb-stale' : ''}`}
      aria-label={`Approval ${subject.title}`}
    >
      <div className="cb-row cb-spread">
        <h3>{subject.title}</h3>
        <FingerprintChip
          kind={approval && !stale ? 'approved' : 'version'}
          fingerprint={subject.hash.slice(0, 8)}
        />
      </div>
      <pre className="cb-body">{subject.content}</pre>
      {stale ? (
        <div className="cb-row" data-testid="stale-state">
          <RuleBadge ruleId="APPR-08" title="Content changed after approval" />
          <span>
            Changed after {names[approval?.approverId ?? ''] ?? approval?.approverId ?? 'it'}{' '}
            approved. Needs a new approval.
          </span>
        </div>
      ) : approval ? (
        <div className="cb-row">
          <span className="cb-dot" aria-hidden="true" style={{ background: '#2F855A' }} />
          <span>Approved by {names[approval.approverId] ?? approval.approverId}</span>
        </div>
      ) : null}
      {!approval || stale ? (
        <div className="cb-row">
          <button
            type="button"
            className="cb-btn cb-btn-primary"
            onClick={() => onApprove(subject)}
          >
            Approve
          </button>
          <button type="button" className="cb-btn" onClick={() => onReject(subject)}>
            Reject
          </button>
        </div>
      ) : null}
    </article>
  );
}
