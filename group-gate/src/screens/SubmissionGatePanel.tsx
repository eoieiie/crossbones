// GG-07, GG-09, GG-17 to GG-26, GG-28 to GG-30, GG-44. The quorum gate and the Submit button.
import { useEffect, useRef, useState } from 'react';
import type { ActionIntent, CrossbonesError, Result } from '@crossbones/core';
import { ErrorLine, FingerprintChip, RuleBadge, type GateStatusView } from '@crossbones/ui';
import { SIMULATED_NOTICE } from '../connector';
import { formatDeadline, formatRemaining, remainingTime } from '../countdown';
import { deriveGate, type BlockerView } from '../gate-view';

export interface GatePerson {
  id: string;
  name: string;
  role: string;
}

export interface SubmissionGatePanelProps {
  people: GatePerson[];
  leaderId: string;
  action: ActionIntent | undefined;
  status: GateStatusView | undefined;
  /** Blockers the app derives from the rubric, such as an item without evidence. */
  extraBlockers: BlockerView[];
  deadline: string;
  /** A fixed clock for tests. When absent the panel reads the clock and refreshes every 30 s. */
  now?: number;
  /** After submission: the receipt ID from the ledger. */
  receiptId?: string | undefined;
  /** LEDG-06: the ledger chain is broken. */
  readOnly?: { message: string } | null;
  /** The person acting. Approve is off when they already approved the current hash. */
  humanId?: string | undefined;
  onApprove: () => Promise<Result<unknown>>;
  onSubmit: () => Promise<Result<unknown>>;
  /** Only in demo mode: an agent tries to approve. */
  onAgentApprove?: (() => Promise<Result<unknown>>) | undefined;
}

const TICK_MS = 30_000;

function useClock(fixed: number | undefined): number {
  const [now, setNow] = useState(() => fixed ?? Date.now());
  useEffect(() => {
    if (fixed !== undefined) {
      setNow(fixed);
      return;
    }
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [fixed]);
  return now;
}

export function LockIcon({ open, size = 28 }: { open: boolean; size?: number }) {
  return (
    <svg
      className="gg-lock"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d={open ? 'M8 11V8a4 4 0 0 1 7.5-2' : 'M8 11V8a4 4 0 0 1 8 0v3'} />
    </svg>
  );
}

const DOT = { approved: '#2F855A', stale: '#B4442B', pending: '#A0AEC0' } as const;
const WORD = { approved: 'Approved', stale: 'Stale', pending: 'Pending' } as const;
const STATE_WORD = { open: 'Open', closed: 'Closed', submitted: 'Submitted' } as const;

export function SubmissionGatePanel(props: SubmissionGatePanelProps) {
  const { people, leaderId, action, status, deadline, receiptId, onAgentApprove } = props;
  const now = useClock(props.now);
  const [error, setError] = useState<CrossbonesError | null>(null);
  const [refusal, setRefusal] = useState<CrossbonesError | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  /** GG-55: one action at a time, so a double click records one approval. */
  async function run(
    start: () => Promise<Result<unknown>>,
    kind: 'error' | 'refusal'
  ): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const r = await start();
      if (kind === 'refusal') setRefusal(r.ok ? null : r.error);
      else {
        setError(r.ok ? null : r.error);
        if (r.ok) setRefusal(null);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (!action || !status) {
    return (
      <section className="gg-gate" aria-label="Submission gate">
        <h2>Submission gate</h2>
        <p className="cb-muted">No submission bundle yet</p>
      </section>
    );
  }

  const view = deriveGate(status, props.extraBlockers, people);
  const remaining = remainingTime(now, deadline);
  const locked = props.readOnly != null || view.state === 'submitted';
  const alreadyApproved = props.humanId !== undefined && view.approved.includes(props.humanId);
  const submitOff = view.state !== 'open' || props.readOnly != null;
  const reasons = [
    ...(props.readOnly ? ['the ledger is read-only'] : []),
    ...(view.state === 'closed' && !view.quorumMet
      ? ['quorum needs 3 approvals incl. the leader']
      : []),
    ...(view.state === 'closed' ? view.blockers.map((b) => b.label) : []),
  ];

  return (
    <section className="gg-gate" aria-label="Submission gate" data-state={view.state}>
      <h2>Submission gate</h2>
      {props.readOnly ? (
        <div className="gg-banner" role="alert">
          <RuleBadge ruleId="LEDG-06" title={props.readOnly.message} />
          <span>Read-only</span>
        </div>
      ) : null}
      <div className="cb-card">
        <div className="cb-row">
          <LockIcon open={view.state !== 'closed'} />
          <p className="gg-state" role="status" aria-live="polite" data-state={view.state}>
            {STATE_WORD[view.state]}
          </p>
        </div>
        <p className="gg-quorum">3 of 4 approvals incl. leader</p>
        <p className="gg-count" aria-label="Approved count">
          <strong>
            {view.count} of {view.total}
          </strong>
        </p>
        <ul className="gg-avatars cb-list" aria-label="Approvals">
          {people.map((p) => {
            const s = view.approved.includes(p.id)
              ? 'approved'
              : view.stale.includes(p.id)
                ? 'stale'
                : 'pending';
            return (
              <li key={p.id} className="gg-avatar" data-person={p.id} data-state={s}>
                <span className="gg-initial" aria-hidden="true">
                  {p.name.slice(0, 1)}
                </span>
                <span className="gg-person">
                  {p.name}
                  {p.id === leaderId ? <span className="cb-muted"> leader</span> : null}
                </span>
                <span className="cb-status">
                  <span className="cb-dot" aria-hidden="true" style={{ background: DOT[s] }} />
                  {WORD[s]}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="cb-card">
        <div className="cb-row">
          <span className="cb-muted">Bundle</span>
          <FingerprintChip fingerprint={status.contentHash.slice(0, 8)} />
        </div>
        <ul className="cb-list gg-blockers" aria-label="Blockers">
          {view.blockers.map((b) => (
            <li key={b.key} className="gg-blocker">
              <RuleBadge ruleId={b.ruleId} title={b.title} />
              <span className="gg-trunc" title={b.title}>
                {b.label}
              </span>
            </li>
          ))}
        </ul>
        {view.blockers.length === 0 ? <p className="cb-muted">No blockers</p> : null}
      </div>

      <div className="cb-card">
        <p>
          <span className="cb-muted">Deadline </span>
          <time dateTime={deadline}>{formatDeadline(deadline)}</time>
        </p>
        <p className="gg-remaining" role="timer" data-past={remaining === 'past'}>
          {formatRemaining(remaining)}
        </p>
      </div>

      <div className="cb-card">
        <div className="gg-actions">
          <button
            type="button"
            className="cb-btn gg-action"
            disabled={locked || alreadyApproved || busy}
            onClick={() => void run(props.onApprove, 'error')}
          >
            Approve
          </button>
          <button
            type="button"
            className="cb-btn cb-btn-primary gg-action"
            disabled={submitOff || busy}
            aria-describedby={submitOff && !locked ? 'gg-submit-why' : undefined}
            onClick={() => void run(props.onSubmit, 'error')}
          >
            Submit
          </button>
        </div>
        {submitOff && view.state !== 'submitted' ? (
          <p id="gg-submit-why" className="cb-muted gg-submit-why">
            Submit is disabled: {reasons.join('; ')}
          </p>
        ) : null}
        {onAgentApprove ? (
          <div className="cb-row">
            <button
              type="button"
              className="cb-btn"
              disabled={locked || busy}
              onClick={() => void run(onAgentApprove, 'refusal')}
            >
              Try to approve as an agent
            </button>
          </div>
        ) : null}
        <p className="cb-muted">Simulated LMS Connector</p>
        {refusal ? (
          <div className="gg-refusal" role="alert">
            <RuleBadge ruleId={refusal.ruleId} title={refusal.hint ?? refusal.message} />
            <span>{refusal.message}</span>
          </div>
        ) : null}
        {error ? <ErrorLine error={error} /> : null}
        {receiptId ? (
          <div className="gg-receipt">
            <div className="cb-row">
              <RuleBadge ruleId="EVID-07" title="Connector receipt" />
              <span className="gg-trunc" title={receiptId}>
                {receiptId}
              </span>
            </div>
            <p className="cb-muted">{SIMULATED_NOTICE}</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
