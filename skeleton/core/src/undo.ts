// HAND-09 to HAND-11: undo by compensating event. The ledger is append-only; the target stays in it.
import { compensatedIndices, eventCompensatedEvent } from './ledger';
import type { LedgerEvent, LedgerEventDraft, Result } from './types';
import { err, ok } from './types';

export interface UndoActor {
  id: string;
  type: 'human' | 'agent';
}

function payloadOf(e: LedgerEvent): Record<string, unknown> {
  return typeof e.payload === 'object' && e.payload !== null
    ? (e.payload as Record<string, unknown>)
    : {};
}

/**
 * HAND-09, HAND-10, GATE-08, HAND-12, APPR-13, PRIV-23. Builds the EventCompensated draft that undoes the event at `targetIndex`.
 * Projection skips the target. Undoing a compensation restores its target.
 */
export function undoEvent(
  ledger: readonly LedgerEvent[],
  targetIndex: number,
  reason: string,
  timestamp: number,
  actor: UndoActor
): Result<LedgerEventDraft> {
  if (actor.type !== 'human') {
    return err('APPR-04', 'Agents cannot undo events', 'A human must undo this event');
  }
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
  const p = payloadOf(target);
  if (target.type === 'ApprovalCreated' && p.approverId !== actor.id) {
    return err(
      'APPR-13',
      'Only the person who approved can undo their approval',
      'Ask the approver to undo it'
    );
  }
  const ruleTarget = target.type === 'EventCompensated' ? ledger[Number(p.targetIndex)] : target;
  if (ruleTarget?.type === 'RuleLearned' && payloadOf(ruleTarget).owner !== actor.id) {
    return err(
      'PRIV-23',
      'Only the owner can undo their disclosure rule',
      'Ask the owner to change their rules'
    );
  }
  if (target.actorId !== actor.id) {
    return err(
      'HAND-12',
      'A human can undo only events they made themselves',
      'Ask the person who made the event to undo it'
    );
  }
  return ok(eventCompensatedEvent(targetIndex, reason, timestamp, actor.id));
}
