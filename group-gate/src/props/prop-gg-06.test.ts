import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { evidenceBlockers } from '../gate-view';

describe('PROP-GG-06: adding evidence', () => {
  test("PROP-GG-06: adding evidence removes only that item's EVID blocker", () => {
    // Feature: group-gate, Property 6: Adding evidence removes exactly that item's blocker
    fc.assert(
      fc.property(
        fc.array(fc.nat({ max: 2 }), { minLength: 1, maxLength: 8 }),
        fc.nat(),
        (counts, pick) => {
          const rows = counts.map((c, i) => ({
            id: `r-${i}`,
            label: `Row ${i}`,
            evidenceCount: c,
          }));
          const blocked = rows.filter((r) => r.evidenceCount === 0);
          fc.pre(blocked.length > 0);
          const target = blocked[pick % blocked.length];
          if (!target) return;
          const before = evidenceBlockers(rows);
          const after = evidenceBlockers(
            rows.map((r) => (r.id === target.id ? { ...r, evidenceCount: 1 } : r))
          );
          expect(after).toEqual(before.filter((b) => b.key !== `EVID-01:${target.id}`));
          expect(after.length).toBe(before.length - 1);
        }
      ),
      { numRuns: 100 }
    );
  });
});
