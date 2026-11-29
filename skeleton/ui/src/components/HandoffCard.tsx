import type { HandoffSummary } from '@crossbones/core';
import { FingerprintChip } from './FingerprintChip';
import { StatusDot } from './StatusDot';

export interface HandoffCardProps {
  handoff: Pick<HandoffSummary, 'id' | 'state' | 'summary' | 'fromPrincipal' | 'toPrincipal'> & {
    fingerprint?: string;
  };
  /** Display names by person id. */
  names?: Record<string, string>;
  onOpen: (id: string) => void;
}

export function HandoffCard({ handoff, names = {}, onOpen }: HandoffCardProps) {
  const from = names[handoff.fromPrincipal] ?? handoff.fromPrincipal;
  const to = names[handoff.toPrincipal] ?? handoff.toPrincipal;
  return (
    <button type="button" className="cb-card cb-btn-wide cb-btn" onClick={() => onOpen(handoff.id)}>
      <span className="cb-row cb-spread">
        <StatusDot state={handoff.state} />
        {handoff.fingerprint ? (
          <FingerprintChip kind="read" fingerprint={handoff.fingerprint} />
        ) : null}
      </span>
      <span style={{ display: 'block', fontWeight: 600 }}>{handoff.summary}</span>
      <span className="cb-muted">
        {from} to {to}
      </span>
    </button>
  );
}
