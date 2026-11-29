// Shared guard result types. Pure, no I/O.

export interface GuardResult {
  passed: boolean;
  ruleId?: string;
  reason?: string;
  hint?: string;
  /** Matched fragments that caused the failure, when available. */
  matches?: string[];
  /** META-05 / META-06: what the caller must do next. */
  action?: 'rewrite' | 'escalate';
}

export function pass(): GuardResult {
  return { passed: true };
}

export function fail(
  ruleId: string,
  reason: string,
  hint?: string,
  matches?: string[]
): GuardResult {
  const result: GuardResult = { passed: false, ruleId, reason };
  if (hint !== undefined) result.hint = hint;
  if (matches !== undefined) result.matches = matches;
  return result;
}
