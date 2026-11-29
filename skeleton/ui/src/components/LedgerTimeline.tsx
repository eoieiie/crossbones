import type { LedgerEvent } from '@crossbones/core';
import { eventLabel, formatDateTime } from '../labels';
import { RuleBadge } from './RuleBadge';

export interface ChainView {
  valid: boolean;
  brokenIndex: number | null;
  message: string;
}

export interface LedgerTimelineProps {
  events: LedgerEvent[];
  /** Display names by actor id. */
  names?: Record<string, string>;
  /** Result of the last verification, if any. */
  chain?: ChainView | null;
  onVerify: () => void;
}

export function LedgerTimeline({ events, names = {}, chain, onVerify }: LedgerTimelineProps) {
  return (
    <section aria-label="Ledger">
      <div className="cb-row cb-spread">
        <h2>Ledger</h2>
        <button type="button" className="cb-btn" onClick={onVerify}>
          Verify chain
        </button>
      </div>
      {chain ? (
        chain.valid ? (
          <p role="status">
            <span className="cb-dot" aria-hidden="true" style={{ background: '#2F855A' }} /> Chain
            verified
          </p>
        ) : (
          <p role="alert" className="cb-row">
            <RuleBadge ruleId="LEDG-08" />
            <span>Broken at entry {chain.brokenIndex}. Read-only.</span>
          </p>
        )
      ) : null}
      <ol className="cb-timeline">
        {events.map((e, i) => (
          <li key={e.hash}>
            <span className="cb-muted">{i + 1}. </span>
            <strong title={e.type}>{eventLabel(e.type)}</strong>{' '}
            <span>{names[e.actorId] ?? e.actorId}</span>{' '}
            <time className="cb-muted" dateTime={new Date(e.timestamp).toISOString()}>
              {formatDateTime(e.timestamp)}
            </time>
          </li>
        ))}
      </ol>
    </section>
  );
}
