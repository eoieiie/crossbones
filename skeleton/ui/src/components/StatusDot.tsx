import type { HandoffState } from '@crossbones/core';

const COLORS: Record<HandoffState, string> = {
  New: '#64748B',
  Accepted: '#B7791F',
  Done: '#2F855A',
  Declined: '#A0AEC0',
};

/**
 * Status is always a colored dot plus words. The words default to the state name; UIL-03 lets the
 * caller pass the recipient's state with a perspective word, for example "Sent · Mina's AI hasn't opened it".
 */
export function StatusDot({ state, label }: { state: HandoffState; label?: string }) {
  return (
    <span className="cb-status" data-state={state}>
      <span className="cb-dot" aria-hidden="true" style={{ background: COLORS[state] }} />
      {label ?? state}
    </span>
  );
}
