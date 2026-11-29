import { useState } from 'react';
import type { CrossbonesError, Handoff } from '@crossbones/core';
import { ErrorLine } from './ErrorLine';
import { FingerprintChip } from './FingerprintChip';
import { RuleBadge } from './RuleBadge';
import { StatusDot } from './StatusDot';

export interface HandoffDetailProps {
  handoff: Handoff;
  /** Rule IDs of guard hits to show as badges. */
  violations?: string[];
  error?: CrossbonesError | null;
  /** The recipient types the fingerprint to accept (TEXT-06). */
  canAct?: boolean;
  onAccept: (fingerprint: string) => void;
  onDecline: () => void;
}

/** The full body, never truncated, with its fingerprint (TEXT-01, TEXT-02). */
export function HandoffDetail({
  handoff,
  violations = [],
  error,
  canAct = true,
  onAccept,
  onDecline,
}: HandoffDetailProps) {
  const [typed, setTyped] = useState('');
  const open = handoff.state === 'New';
  return (
    <article className="cb-card" aria-label={`Handoff ${handoff.summary}`}>
      <div className="cb-row cb-spread">
        <StatusDot state={handoff.state} />
        <FingerprintChip kind="read" fingerprint={handoff.fingerprint} />
      </div>
      <h2>{handoff.summary}</h2>
      {violations.length > 0 ? (
        <div className="cb-row">
          {violations.map((v) => (
            <RuleBadge key={v} ruleId={v} />
          ))}
        </div>
      ) : null}
      <pre className="cb-body" data-testid="handoff-body">
        {handoff.body}
      </pre>
      {error ? <ErrorLine error={error} /> : null}
      {canAct && open ? (
        <div className="cb-row">
          <label className="cb-row">
            <span>Fingerprint</span>
            <input
              className="cb-input"
              value={typed}
              maxLength={8}
              autoComplete="off"
              onChange={(e) => setTyped(e.target.value.trim())}
              style={{ width: '9ch' }}
            />
          </label>
          <button
            type="button"
            className="cb-btn cb-btn-primary"
            disabled={typed.length === 0}
            onClick={() => onAccept(typed)}
          >
            Accept
          </button>
          <button type="button" className="cb-btn" onClick={onDecline}>
            Decline
          </button>
        </div>
      ) : null}
    </article>
  );
}
