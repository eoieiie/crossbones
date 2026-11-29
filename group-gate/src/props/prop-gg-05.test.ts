import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { deriveGate, evidenceBlockers } from '../gate-view';

const rowsArb = fc
  .array(fc.nat({ max: 3 }), { minLength: 1, maxLength: 8 })
  .map((counts) => counts.map((c, i) => ({ id: `r-${i}`, label: `Row ${i}`, evidenceCount: c })));

describe('PROP-GG-05: missing evidence', () => {
  test('PROP-GG-05: one EVID blocker per item with zero evidence and gate closed when any exists', () => {
    // Feature: group-gate, Property 5: Missing evidence is always blocked and reported per item
    fc.assert(
      fc.property(rowsArb, (rows) => {
        const blockers = evidenceBlockers(rows);
        const missing = rows.filter((r) => r.evidenceCount === 0);
        expect(blockers.map((b) => b.key)).toEqual(missing.map((r) => `EVID-01:${r.id}`));
        expect(blockers.every((b) => b.ruleId === 'EVID-01')).toBe(true);
        const view = deriveGate(
          {
            approvedBy: ['ana', 'ben', 'theo'],
            staleBy: [],
            quorumMet: true,
            blockers: [],
            status: 'pending',
          },
          blockers,
          [{ id: 'ana' }, { id: 'ben' }, { id: 'chloe' }, { id: 'theo' }]
        );
        expect(view.state === 'closed').toBe(missing.length > 0);
      }),
      { numRuns: 100 }
    );
  });
});
