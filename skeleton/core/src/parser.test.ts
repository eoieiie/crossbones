import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { EVENT_TYPES, exportLedger, parseJSONL, printJSONL } from './index';
import type { LedgerEvent } from './index';

const ev = (n: number): LedgerEvent => ({
  type: 'HandoffDeclined',
  timestamp: n,
  actorId: 'alice',
  hash: 'a'.repeat(64),
  previousHash: 'b'.repeat(64),
  payload: { handoffId: `h${n}`, note: 'ünï\ncode "q"' },
});

const arbEvent = fc.record({
  type: fc.constantFrom(...EVENT_TYPES),
  timestamp: fc.integer({ min: 0, max: 1e12 }),
  actorId: fc.string({ minLength: 1 }),
  hash: fc.stringMatching(/^[0-9a-f]{64}$/),
  previousHash: fc.stringMatching(/^[0-9a-f]{64}$/),
  payload: fc.dictionary(
    fc.string(),
    fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null), fc.array(fc.string()))
  ),
});

describe('PARSE: JSONL', () => {
  it('PARSE-01: valid JSONL parsed', () => {
    const r = parseJSONL(`${JSON.stringify(ev(1))}\n\n${JSON.stringify(ev(2))}\n`);
    expect(r).toEqual({ ok: true, value: [ev(1), ev(2)] });
    expect(parseJSONL('')).toEqual({ ok: true, value: [] });
  });

  it('PARSE-02: invalid JSONL returns error with line number', () => {
    const r = parseJSONL(`${JSON.stringify(ev(1))}\n{not json}\n`);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.ruleId).toBe('PARSE-02');
      expect(r.error.message).toContain('Line 2');
    }
  });

  it('PARSE-02: line with an invalid event schema reports its line', () => {
    const r = parseJSONL(
      `${JSON.stringify(ev(1))}\n${JSON.stringify({ ...ev(2), type: 'Bogus' })}`
    );
    expect(!r.ok && r.error.message).toContain('Line 2');
    const r2 = parseJSONL(JSON.stringify({ ...ev(1), hash: 5 }));
    expect(!r2.ok && r2.error.message).toContain('Line 1');
  });

  it('PARSE-03: Events formatted as JSONL', () => {
    const out = printJSONL([ev(1), ev(2)]);
    const lines = out.trimEnd().split('\n');
    expect(lines).toHaveLength(2);
    expect(lines.map((l) => JSON.parse(l))).toEqual([ev(1), ev(2)]);
    expect(printJSONL([])).toBe('');
    expect(out).toBe(exportLedger([ev(1), ev(2)]));
  });

  it('PARSE-04: round-trip property holds', () => {
    const r = parseJSONL(printJSONL([ev(1), ev(2)]));
    expect(r).toEqual({ ok: true, value: [ev(1), ev(2)] });
  });

  it('PROP-PARSE-01: parse(print(events)) equals events', () => {
    fc.assert(
      fc.property(fc.array(arbEvent, { maxLength: 20 }), (events) => {
        const once = parseJSONL(printJSONL(events));
        expect(once).toEqual({ ok: true, value: events });
        if (once.ok) expect(printJSONL(once.value)).toBe(printJSONL(events));
      })
    );
  });
});
