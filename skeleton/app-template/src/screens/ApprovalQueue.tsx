import type { ActionIntent, Approval } from '@crossbones/core';
import { ApprovalCard, RuleBadge, type ApprovalSubject } from '@crossbones/ui';
import { SIMULATED_NOTICE } from '../connector';

export interface ApprovalQueueProps {
  actions: ActionIntent[];
  approvals: Approval[];
  onApprove: (subject: ApprovalSubject) => void;
  onReject: (subject: ApprovalSubject) => void;
  onRun: (actionId: string) => void;
}

export function ApprovalQueue({
  actions,
  approvals,
  onApprove,
  onReject,
  onRun,
}: ApprovalQueueProps) {
  const open = actions.filter((a) => a.status === 'pending' || a.status === 'approved');
  const done = actions.filter((a) => a.status === 'executed');
  return (
    <div>
      {open.map((a) => {
        const approval = approvals.filter((p) => p.subjectId === a.id).at(-1);
        const subject: ApprovalSubject = {
          id: a.id,
          title: `${a.actionType} (Simulated Email Connector)`,
          content: a.content,
          hash: a.contentHash,
        };
        const valid = approval && !approval.stale && approval.subjectHash === a.contentHash;
        return (
          <div key={a.id}>
            <ApprovalCard
              subject={subject}
              approval={approval}
              onApprove={onApprove}
              onReject={onReject}
            />
            {valid ? (
              <button type="button" className="cb-btn cb-btn-primary" onClick={() => onRun(a.id)}>
                Run simulated send
              </button>
            ) : null}
          </div>
        );
      })}
      {open.length === 0 ? <p className="cb-muted">Nothing waiting.</p> : null}
      {done.map((a) => (
        <p key={a.id} className="cb-row">
          <RuleBadge ruleId="GATE-01" />
          <span>
            {a.actionType} executed. {SIMULATED_NOTICE}
          </span>
        </p>
      ))}
    </div>
  );
}
