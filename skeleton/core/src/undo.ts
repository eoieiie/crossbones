// HAND-09 to HAND-11: undo by compensating event. The ledger is append-only; the target stays in it.
import { compensatedIndices, eventCompensatedEvent } from './ledger';
import type { LedgerEvent, LedgerEventDraft, Result } from './types';
import { err, ok } from './types';

/**
 * HAND-09, HAND-10, GATE-08. Builds the EventCompensated draft that undoes the event at `targetIndex`.
 * Projection skips the target. Undoing a compensation restores its target.
 */
export function undoEvent(
  ledger: readonly LedgerEvent[],
  targetIndex: number,
  reason: string,
  timestamp: number,
  actorId: string
): Result<LedgerEventDraft> {
  if (typeof reason !== 'string' || reason.trim().length === 0) {
    return err('HAND-10', 'An undo requires a recorded reason', 'Enter why the event is undone');
  }
  if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= ledger.length) {
    return err(
      'HAND-09',
      `No ledger event at index ${String(targetIndex)}`,
      'Pick an index of an existing event'
    );
  }
  const target = ledger[targetIndex] as LedgerEvent;
  if (target.type === 'ActionExecuted') {
    return err(
      'GATE-08',
      'Executed actions cannot be undone',
      'Propose a new action that corrects the outcome'
    );
  }
  if (compensatedIndices(ledger).has(targetIndex)) {
    return err(
      'HAND-09',
      `Event ${targetIndex} is already undone`,
      'Undo the compensation instead'
    );
  }
  return ok(eventCompensatedEvent(targetIndex, reason, timestamp, actorId));
}
