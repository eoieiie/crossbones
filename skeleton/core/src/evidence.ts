// EVID rules: evidence validation and storage.
import type { ActionIntent, Evidence, Handoff, LedgerEvent, Result } from './types';
import { err, ok } from './types';

const SHA256_HEX = /^[0-9a-f]{64}$/i;

function nonEmpty(value: string | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isHttpUrl(value: string | undefined): boolean {
  if (!nonEmpty(value)) return false;
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

/** EVID-02, EVID-08, EVID-10. Checks shape; a connector receipt also needs validateEvidenceFor. */
export function validateEvidence(evidence: Evidence): Result<void> {
  if (!Number.isFinite(evidence.timestamp)) {
    return err('EVID-04', 'Evidence needs a timestamp', 'Set a numeric timestamp');
  }
  switch (evidence.type) {
    case 'link':
      return isHttpUrl(evidence.url)
        ? ok(undefined)
        : err(
            'EVID-02',
            'Link evidence needs an http or https URL',
            'Provide url starting with http:// or https://'
          );
    case 'file':
      if (!nonEmpty(evidence.fileName)) {
        return err('EVID-02', 'File evidence needs a file name', 'Provide fileName');
      }
      if (typeof evidence.fileHash !== 'string' || !SHA256_HEX.test(evidence.fileHash)) {
        return err(
          'EVID-02',
          'File evidence needs a SHA-256 hash',
          'Provide fileHash as 64 hex characters'
        );
      }
      return ok(undefined);
    case 'test_result':
      if (!nonEmpty(evidence.command)) {
        return err('EVID-02', 'Test result evidence needs a command', 'Provide command');
      }
      if (typeof evidence.exitCode !== 'number' || !Number.isInteger(evidence.exitCode)) {
        return err(
          'EVID-02',
          'Test result evidence needs an integer exit code',
          'Provide exitCode'
        );
      }
      if (evidence.exitCode !== 0) {
        return err(
          'EVID-10',
          `A test run with exit code ${evidence.exitCode} is not evidence`,
          'Fix the failure and attach a run that exits with 0'
        );
      }
      return ok(undefined);
    case 'connector_receipt':
      return nonEmpty(evidence.receiptId)
        ? ok(undefined)
        : err('EVID-08', 'Connector receipt needs a receipt ID', 'Provide receiptId');
    default:
      return err(
        'EVID-02',
        'Unknown evidence type',
        'Use link, file, test_result or connector_receipt'
      );
  }
}

/** EVID-11: receipt id -> id of the handoff its executed action belongs to ('' when none). */
export type ExecutedReceipts = ReadonlyMap<string, string>;

/** EVID-11. Pure: reads ActionExecuted events (honoring undo is moot, executed actions cannot be undone). */
export function executedReceiptsFrom(
  ledger: readonly LedgerEvent[],
  actions: ReadonlyMap<string, ActionIntent>
): ExecutedReceipts {
  const out = new Map<string, string>();
  for (const e of ledger) {
    if (e.type !== 'ActionExecuted') continue;
    const p = (e.payload ?? {}) as { actionId?: unknown; evidence?: { receiptId?: unknown } };
    const receiptId = p.evidence?.receiptId;
    if (typeof p.actionId !== 'string' || typeof receiptId !== 'string') continue;
    out.set(receiptId, actions.get(p.actionId)?.handoffId ?? '');
  }
  return out;
}

export interface EvidenceContext {
  handoffId: string;
  executedReceipts: ExecutedReceipts;
}

/** EVID-10, EVID-11: shape checks plus, for a connector receipt, the ledger lookup. */
export function validateEvidenceFor(evidence: Evidence, ctx: EvidenceContext): Result<void> {
  const shape = validateEvidence(evidence);
  if (!shape.ok) return shape;
  if (evidence.type === 'connector_receipt') {
    const owner = ctx.executedReceipts.get(evidence.receiptId as string);
    if (owner === undefined || owner !== ctx.handoffId) {
      return err(
        'EVID-11',
        'No executed action of this handoff carries this receipt',
        'Link the action to the handoff when proposing it, then use the receipt of its execution'
      );
    }
  }
  return ok(undefined);
}

/** EVID-04: validates and appends evidence, keeping its timestamp and type. */
export function addEvidence(handoff: Handoff, evidence: Evidence): Result<Handoff> {
  const valid = validateEvidence(evidence);
  if (!valid.ok) return valid;
  return ok({
    ...handoff,
    evidence: [...handoff.evidence, { ...evidence }],
    updatedAt: evidence.timestamp,
  });
}

/** EVID-06, EVID-07: receipt from a connector as connector_receipt evidence. */
export function createConnectorReceipt(receiptId: string, timestamp: number): Evidence {
  return { type: 'connector_receipt', timestamp, receiptId };
}

/**
 * EVID-12. Only a connector receipt is checked against the ledger (EVID-11). Every other type is
 * stated by the agent, so a UI labels it "Agent-reported". This does not change how it counts.
 */
export function isAgentReported(evidence: Evidence): boolean {
  return evidence.type !== 'connector_receipt';
}
