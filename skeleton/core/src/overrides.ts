// PRIV-14, PRIV-15, META-07, META-08: a human bypass of a PII or meta-language hit.
// An override needs a recorded reason and is bound to the hash of the content it was given for.
import { overrideRecordedEvent } from './ledger';
import type { LedgerEventDraft, Override, Result } from './types';
import { err, ok } from './types';

export interface OverrideInput {
  id: string;
  /** The guard rule that hit, e.g. PRIV-01 or META-03 */
  ruleId: string;
  /** Hash of the content the human reviewed */
  contentHash: string;
  reason: string;
  approverId: string;
  principalType: 'human' | 'agent';
  timestamp: number;
}

export interface OverrideRecord {
  override: Override;
  event: LedgerEventDraft;
}

interface OverrideRuleIds {
  reason: string;
  binding: string;
}

function overrideRuleIds(ruleId: unknown): OverrideRuleIds | undefined {
  if (typeof ruleId !== 'string') return undefined;
  if (ruleId.startsWith('PRIV-')) return { reason: 'PRIV-14', binding: 'PRIV-15' };
  if (ruleId.startsWith('META-')) return { reason: 'META-07', binding: 'META-08' };
  return undefined;
}

/**
 * PRIV-14, PRIV-15, META-07, META-08. The only constructor of Override.
 * Returns the override and the OverrideRecorded event to append.
 */
export function recordOverride(input: OverrideInput): Result<OverrideRecord> {
  const rules = overrideRuleIds(input.ruleId);
  if (!rules) {
    return err(
      'GATE-06',
      `Rule ${String(input.ruleId)} cannot be overridden`,
      'Only PRIV and META guard hits can be overridden; fix the content instead'
    );
  }
  if (input.principalType === 'agent') {
    return err('APPR-04', 'Agents cannot record overrides', 'A human must decide on the override');
  }
  if (input.principalType !== 'human') {
    return err('APPR-03', 'Only a human principal can record an override', 'Override as a human');
  }
  if (typeof input.reason !== 'string' || input.reason.trim().length === 0) {
    return err(rules.reason, 'An override requires a recorded reason', 'Enter why the hit is safe');
  }
  if (typeof input.contentHash !== 'string' || !/^[0-9a-f]{64}$/i.test(input.contentHash)) {
    return err(
      rules.binding,
      'An override must be bound to the SHA-256 hash of the content',
      'Pass the hash of the content the human reviewed'
    );
  }
  const override: Override = {
    id: input.id,
    ruleId: input.ruleId,
    contentHash: input.contentHash,
    reason: input.reason,
    approverId: input.approverId,
    timestamp: input.timestamp,
  };
  return ok({ override, event: overrideRecordedEvent(override) });
}

/** PRIV-15, META-08: an override covers only the content it was recorded for. */
export function checkOverride(
  override: Override,
  ruleId: string,
  currentContentHash: string
): Result<void> {
  const rules = overrideRuleIds(override.ruleId);
  if (override.ruleId !== ruleId || !rules) {
    return err(
      'GATE-06',
      `Override ${override.id} does not cover rule ${ruleId}`,
      'Record an override for this rule'
    );
  }
  if (override.contentHash !== currentContentHash) {
    return err(
      rules.binding,
      'Content changed since the override was recorded',
      'Review the current content and record a new override'
    );
  }
  return ok(undefined);
}
