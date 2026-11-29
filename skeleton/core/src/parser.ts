// PARSE rules: JSONL ledger parser and printer.
import { exportLedger, validateEventDraft } from './ledger';
import type { LedgerEvent, Result } from './types';
import { err, ok } from './types';

/** PARSE-01, PARSE-02: blank lines are skipped; errors carry a 1-based line number. */
export function parseJSONL(jsonl: string): Result<LedgerEvent[]> {
  const events: LedgerEvent[] = [];
  const lines = jsonl.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    if (line.trim() === '') continue;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch (e) {
      return err(
        'PARSE-02',
        `Line ${i + 1}: invalid JSON (${e instanceof Error ? e.message : String(e)})`,
        'Each line must be one JSON event'
      );
    }
    const valid = validateEventDraft(value);
    if (!valid.ok)
      return err('PARSE-02', `Line ${i + 1}: ${valid.error.message}`, valid.error.hint);
    const v = value as Record<string, unknown>;
    if (typeof v.hash !== 'string' || typeof v.previousHash !== 'string') {
      return err('PARSE-02', `Line ${i + 1}: hash and previousHash must be strings`);
    }
    events.push({ ...valid.value, hash: v.hash, previousHash: v.previousHash });
  }
  return ok(events);
}

/** PARSE-03: one event per line, newline-terminated. */
export function printJSONL(events: readonly LedgerEvent[]): string {
  return exportLedger(events);
}
