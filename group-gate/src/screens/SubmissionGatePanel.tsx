// GG-07, GG-09, GG-17 to GG-26, GG-28 to GG-30, GG-44. The quorum gate and the Submit button.
import { useEffect, useRef, useState } from 'react';
import type { ActionIntent, CrossbonesError, Result } from '@crossbones/core';
import {
  StatusIcon,
  type StatusTone,
  Details,
  ErrorLine,
  FingerprintChip,
  RuleBadge,
  StoryHint,
  useProof,
  wordsChangedText,
  type GateStatusView,
} from '@crossbones/ui';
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
  /** Approvals the policy needs (k of the quorum). */
  quorumK?: number;
  /** GG-63. An agent's refused approval, shown on the person it belongs to. */
  refusal?: { personId: string; error: CrossbonesError } | null | undefined;
  /** GG-85. Words changed since each person's approval, by person id. */
  wordsChanged?: Record<string, number> | undefined;
  onApprove: () => Promise<Result<unknown>>;
  onSubmit: () => Promise<Result<unknown>>;
  /** GG-83. A human brings the action's text up to the current evidence. */
  onUpdateVersion?: (() => Promise<Result<unknown>>) | undefined;
}

const TICK_MS = 30_000;

/**
 * GG-75. One counter line, for example "Approvals 0/3 · leader required".
 * Once the quorum is met it reads "Approvals 3/3 · leader approved".
 */
export function approvalsLine(count: number, k: number, quorumMet = false): string {
  const leader = quorumMet ? 'leader approved' : 'leader required';
  return count > k
    ? `Approvals ${count} (${k} needed) · ${leader}`
    : `Approvals ${count}/${k} · ${leader}`;
}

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

export type LockState = 'open' | 'closed' | 'submitted';

/** GG-88. Open: open padlock. Closed: closed padlock. Submitted: closed padlock with a check. */
export function LockIcon({ state, size = 28 }: { state: LockState; size?: number }) {
  const open = state === 'open';
  return (
    <svg
      className="gg-lock"
      data-lock={state}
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
      {state === 'submitted' ? <path data-check="true" d="M9 15.5l2.2 2.2L15.5 13" /> : null}
    </svg>
  );
}

/** VIS-02. Approved is done, changed after approval is blocked, pending waits. */
const DOT: Record<'approved' | 'stale' | 'pending' | 'neutral', StatusTone> = {
  approved: 'done',
  stale: 'block',
  pending: 'wait',
  neutral: 'neutral',
};
const WORD = { approved: 'Approved', stale: 'Changed after approval', pending: 'Pending' } as const;

const STATE_WORD = { open: 'Open', closed: 'Closed', submitted: 'Submitted' } as const;

export function SubmissionGatePanel(props: SubmissionGatePanelProps) {
  const { people, leaderId, action, status, deadline, receiptId, refusal } = props;
  const k = props.quorumK ?? 3;
  const now = useClock(props.now);
  const proof = useProof();
  const [error, setError] = useState<CrossbonesError | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  /** GG-55: one action at a time, so a double click records one approval. */
  async function run(start: () => Promise<Result<unknown>>): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const r = await start();
      setError(r.ok ? null : r.error);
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
  /** GG-72. Approve waits while any blocker other than missing approvals is listed. */
  const fixFirst = view.state !== 'submitted' && view.blockers.length > 0;
  /** GG-68. One row per reason Submit is off, each with its rule chip. */
  const reasons: BlockerView[] = [
    ...(props.readOnly
      ? [
          {
            key: 'LEDG-06',
            ruleId: 'LEDG-06',
            label: 'Read-only: the record was altered',
            title: props.readOnly.message,
          },
        ]
      : []),
    ...(view.state === 'closed' && !view.quorumMet
      ? [
          {
            key: 'POLICY-quorum',
            ruleId: 'POLICY-04',
            label: `Needs ${k} approvals including the leader`,
            title: `Submit needs ${k} approvals including the leader`,
          },
        ]
      : []),
    ...(view.state === 'closed' ? view.blockers : []),
  ];

  return (
    <section
      className="gg-gate"
      aria-label="Submission gate"
      data-state={view.state}
      data-focus-key="gate"
    >
      <h2>Submission gate</h2>
      <StoryHint focusKey="gate" />
      {props.readOnly ? (
        <div className="gg-banner" role="alert">
          <RuleBadge ruleId="LEDG-06" title={props.readOnly.message} />
          <span>Read-only</span>
        </div>
      ) : null}
      <div className="cb-card">
        <div className="cb-row">
          <LockIcon state={view.state} />
          <p className="gg-state" role="status" aria-live="polite" data-state={view.state}>
            {STATE_WORD[view.state]}
          </p>
        </div>
        <p className="gg-count" aria-label="Approved count">
          <strong>{approvalsLine(view.count, k, view.quorumMet)}</strong>
        </p>
        <ul className="gg-avatars cb-list" aria-label="Approvals">
          {people.map((p) => {
            const s = view.approved.includes(p.id)
              ? 'approved'
              : view.stale.includes(p.id)
                ? 'stale'
                : 'pending';
            // UIL-09: after Submit a leftover stale approval needs no action, so it is grey.
            // GG-88: and a person who never approved is "Not needed", also grey.
            const submitted = view.state === 'submitted';
            const notNeeded = submitted && s === 'pending';
            const dot = (s === 'stale' || notNeeded) && submitted ? 'neutral' : s;
            const words = s === 'stale' ? props.wordsChanged?.[p.id] : undefined;
            return (
              <li key={p.id} className="gg-avatar" data-person={p.id} data-state={s}>
                <span className="gg-initial" aria-hidden="true">
                  {p.name.slice(0, 1)}
                </span>
                <span className="gg-name">{p.name}</span>
                <span className="gg-role cb-muted">{p.id === leaderId ? 'leader' : p.role}</span>
                <span className="gg-status">
                  <span
                    className="cb-status gg-status-line"
                    data-testid="row-status"
                    data-tone={dot === 'stale' ? 'blocked' : 'neutral'}
                  >
                    <StatusIcon tone={DOT[dot]} />
                    {notNeeded ? 'Not needed' : WORD[s]}
                  </span>
                  {words ? (
                    <span className="gg-status-note cb-muted" data-testid="row-note">
                      {wordsChangedText(words)}
                    </span>
                  ) : null}
                </span>
                {refusal?.personId === p.id ? (
                  <span className="gg-refusal" role="alert" data-testid="agent-refusal">
                    <RuleBadge
                      ruleId={refusal.error.ruleId}
                      title={refusal.error.hint ?? refusal.error.message}
                    />
                    <span>{refusal.error.message}</span>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="cb-card">
        {/* VIS-09: after the one submission there is nothing left to press. */}
        {view.state === 'submitted' ? null : (
          <div className="gg-actions">
            <button
              type="button"
              className="cb-btn gg-action"
              disabled={locked || alreadyApproved || busy || fixFirst}
              aria-describedby={fixFirst ? 'gg-approve-hint' : undefined}
              onClick={() => void run(props.onApprove)}
            >
              Approve
            </button>
            <button
              type="button"
              className="cb-btn cb-btn-primary gg-action"
              disabled={submitOff || busy}
              aria-describedby={
                submitOff && !locked && reasons.length > 0 ? 'gg-submit-why' : undefined
              }
              onClick={() => void run(props.onSubmit)}
            >
              Submit
            </button>
          </div>
        )}
        <p className="cb-muted gg-sends-to">Sends to Simulated LMS. Nothing leaves this browser.</p>
        {view.state === 'submitted' ? (
          <p className="gg-submitted-once">
            <RuleBadge ruleId="GATE-05" tone="info" />
          </p>
        ) : null}
        {submitOff && view.state !== 'submitted' && reasons.length > 0 ? (
          <div className="gg-why">
            <h3>Can't submit yet</h3>
            <ul id="gg-submit-why" className="cb-list gg-blockers" aria-label="Can't submit yet">
              {reasons.map((b) => (
                <li key={b.key} className="gg-blocker">
                  <RuleBadge ruleId={b.ruleId} label={b.label} title={b.title} />
                </li>
              ))}
            </ul>
            {props.onUpdateVersion && status.blockers.some((b) => b.ruleId === 'GATE-25') ? (
              <button
                type="button"
                className="cb-btn gg-action"
                disabled={busy}
                onClick={() => void run(props.onUpdateVersion as () => Promise<Result<unknown>>)}
              >
                Update submission version
              </button>
            ) : null}
          </div>
        ) : null}
        {fixFirst && !locked ? (
          <p id="gg-approve-hint" className="cb-muted gg-approve-hint">
            Fix the items above first
          </p>
        ) : null}
        {error ? <ErrorLine error={error} /> : null}
        {receiptId ? (
          <div className="gg-receipt">
            <div className="cb-row">
              <RuleBadge ruleId="EVID-07" title="Connector receipt" tone="done" />
              <span>Submission receipt</span>
            </div>
            <Details>
              <code title={receiptId}>{receiptId}</code>
            </Details>
          </div>
        ) : null}
      </div>
      {proof ? (
        <div className="cb-card">
          <FingerprintChip kind="submission" fingerprint={status.contentHash.slice(0, 8)} />
        </div>
      ) : null}

      <div className="cb-card">
        <p>
          <span className="cb-muted">Deadline </span>
          <time dateTime={deadline}>{formatDeadline(deadline)}</time>
        </p>
        <p className="gg-remaining" role="timer" data-past={remaining === 'past'}>
          {formatRemaining(remaining)}
        </p>
      </div>
    </section>
  );
}
