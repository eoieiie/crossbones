// DUO-15 to DUO-18, DUO-41 to DUO-43. The approval queue for the viewer.
import {
  allowedApprovers,
  isApproverAllowed,
  policyForAction,
  type ActionIntent,
  type Approval,
  type AppConfig,
  type CrossbonesError,
  type LedgerEvent,
} from '@crossbones/core';
import { FingerprintChip, RuleBadge } from '@crossbones/ui';
import { appConfig } from '../../app.config';
import { GuardBadge } from '../GuardBadge';
import { Receipt } from '../Receipt';

export interface NeedsYouProps {
  viewer: string;
  names: Record<string, string>;
  actions: ActionIntent[];
  approvals: Approval[];
  events: LedgerEvent[];
  error: CrossbonesError | null;
  config?: AppConfig;
  onApprove: (action: ActionIntent) => void;
  onReject: (action: ActionIntent) => void;
  onRun: (action: ActionIntent) => void;
}

/** Display only: a fixed UTC time keeps the label the same on every machine. */
function formatTime(ts: number): string {
  return `${new Date(ts).toISOString().slice(11, 16)} UTC`;
}

/** Display only: the recipient is the "To:" line of the action text. */
function recipientOf(content: string): string {
  return /^To:\s*(.+)$/im.exec(content)?.[1]?.trim() ?? 'not stated';
}

/** Actions a human rejected: core records them as blocked with GATE-06. */
function rejectedIds(events: LedgerEvent[]): Set<string> {
  const ids = new Set<string>();
  for (const e of events) {
    const p = (e.payload ?? {}) as { actionId?: string; ruleId?: string };
    if (e.type === 'ActionBlocked' && p.ruleId === 'GATE-06' && p.actionId) ids.add(p.actionId);
  }
  return ids;
}

function receiptOf(events: LedgerEvent[], actionId: string): string | undefined {
  for (const e of [...events].reverse()) {
    const p = (e.payload ?? {}) as { actionId?: string; evidence?: { receiptId?: string } };
    if (e.type === 'ActionExecuted' && p.actionId === actionId) return p.evidence?.receiptId;
  }
  return undefined;
}

export function NeedsYou(props: NeedsYouProps) {
  const { viewer, names, actions, approvals, events, error, onApprove, onReject, onRun } = props;
  const config = props.config ?? appConfig;
  const name = (id: string): string => names[id] ?? id;
  const owner = config.people[0]?.id ?? '';
  const rejected = rejectedIds(events);
  const open = actions.filter((a) => a.status !== 'executed' && !rejected.has(a.id));
  const done = actions.filter((a) => a.status === 'executed');

  return (
    <div>
      {error ? <GuardBadge error={error} /> : null}
      {open.length === 0 ? <p className="cb-muted">Nothing waiting.</p> : null}
      {open.map((a) => {
        const policy = policyForAction(config.actions, a.actionType);
        const mine = approvals.filter((p) => p.subjectId === a.id);
        const latest = mine.at(-1);
        const stale =
          latest !== undefined && (latest.stale || latest.subjectHash !== a.contentHash);
        const valid = mine.filter((p) => !p.stale && p.subjectHash === a.contentHash);
        const required = policy
          ? config.people
              .filter((p) => isApproverAllowed(policy, p.id, a.requesterId, owner, config.people))
              .map((p) => p.name)
              .join(' and ')
          : 'no policy';
        const canDecide =
          policy !== undefined &&
          isApproverAllowed(policy, viewer, a.requesterId, owner, config.people);
        const approvedNow =
          policy !== undefined &&
          allowedApprovers(policy, valid, a.requesterId, owner, config.people, a.contentHash)
            .length > 0;
        const approved = approvedNow ? valid.at(-1) : undefined;
        const viewerApproved = valid.some((p) => p.approverId === viewer);
        const canApprove = canDecide && !viewerApproved;
        return (
          <article
            key={a.id}
            className={`cb-card${stale ? ' cb-stale' : ''}`}
            aria-label={`Approval ${a.actionType}`}
          >
            <div className="cb-row cb-spread">
              <h3>{a.actionType}</h3>
              <FingerprintChip fingerprint={a.contentHash.slice(0, 8)} />
            </div>
            <p className="cb-muted">
              To: {recipientOf(a.content)} · Requested by {name(a.requesterId)} · Required approver:{' '}
              {required}
            </p>
            <pre className="cb-body" data-testid="action-text">
              {a.content}
            </pre>
            {stale ? (
              <p className="duo-stale" data-testid="stale-state">
                <RuleBadge ruleId="APPR-08" title="Content changed after approval" /> Stale ·
                content changed after approval
              </p>
            ) : approved ? (
              <p data-testid="approved-state">
                Approved by {name(approved.approverId)} · {formatTime(approved.timestamp)} ·{' '}
                <FingerprintChip fingerprint={approved.subjectHash.slice(0, 8)} />
              </p>
            ) : (
              <p className="cb-muted" data-testid="waiting-state">
                Waiting for {required}
              </p>
            )}
            {approved && !stale ? (
              canDecide ? (
                <div className="duo-actions">
                  <button type="button" className="cb-btn cb-btn-primary" onClick={() => onRun(a)}>
                    Run simulated send
                  </button>
                </div>
              ) : null
            ) : (
              <div className="duo-actions">
                <button
                  type="button"
                  className="cb-btn cb-btn-primary"
                  disabled={!canApprove}
                  aria-describedby={canApprove ? undefined : `who-${a.id}`}
                  onClick={() => onApprove(a)}
                >
                  {stale ? 'Approve again' : 'Approve'}
                </button>
                <button
                  type="button"
                  className="cb-btn"
                  disabled={!canApprove}
                  aria-describedby={canApprove ? undefined : `who-${a.id}`}
                  onClick={() => onReject(a)}
                >
                  Reject
                </button>
              </div>
            )}
            {!canApprove && !(approved && !stale) ? (
              <p id={`who-${a.id}`} className="duo-reason">
                {canDecide ? 'You already approved this.' : `Only ${required} can approve this.`}
              </p>
            ) : null}
          </article>
        );
      })}
      {done.map((a) => {
        const receipt = receiptOf(events, a.id);
        return (
          <div key={a.id} className="cb-card" aria-label={`Executed ${a.actionType}`}>
            <p>{a.actionType} executed · Simulated Email Connector</p>
            {receipt ? <Receipt receiptId={receipt} /> : null}
          </div>
        );
      })}
    </div>
  );
}
