import type { HandoffState } from '@crossbones/core';
import { StatusIcon, type StatusTone } from './StatusTag';

/** VIS-02. Three status colors: waiting, done; a declined handoff is neutral. */
const TONES: Record<HandoffState, StatusTone> = {
  New: 'wait',
  // Accepted means the recipient's AI read every part and took it on; for a note that is the end.
  Accepted: 'done',
  Done: 'done',
  Declined: 'neutral',
};

/**
 * Status is always a colored dot plus words. The words default to the state name; UIL-03 lets the
 * caller pass the recipient's state with a perspective word, for example "Sent · Mina's AI hasn't opened it".
 */
export function StatusDot({ state, label }: { state: HandoffState; label?: string }) {
  return (
    <span className="cb-status" data-state={state}>
      <StatusIcon tone={TONES[state]} />
      {label ?? state}
    </span>
  );
}
