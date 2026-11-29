import type { HandoffState } from '@crossbones/core';

const COLORS: Record<HandoffState, string> = {
  New: '#64748B',
  Accepted: '#B7791F',
  Done: '#2F855A',
  Declined: '#A0AEC0',
};

/** Status is always a colored dot plus one word. */
export function StatusDot({ state }: { state: HandoffState }) {
  return (
    <span className="cb-status" data-state={state}>
      <span className="cb-dot" aria-hidden="true" style={{ background: COLORS[state] }} />
      {state}
    </span>
  );
}
