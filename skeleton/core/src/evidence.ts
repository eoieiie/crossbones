// EVID rules: evidence validation and storage.
import type { Evidence, Handoff, Result } from './types';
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

/** EVID-02, EVID-08 */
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
