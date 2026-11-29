import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { SUBMIT_ACTION_ID, rubric } from '../../app.config';
import { deriveGate, evidenceBlockers } from '../gate-view';
import { approveAll, freshClient, subsetArb } from './support';

describe('PROP-GG-02: gate opens only with quorum and no blockers', () => {
  test('PROP-GG-02: gate open iff at least 3 approvers including the leader and no blockers', async () => {
    // Feature: group-gate, Property 2: Gate opens iff quorum-with-leader is met and no blocker is listed
    await fc.assert(
      fc.asyncProperty(
        subsetArb,
        fc.boolean(),
        fc.subarray(rubric.map((r) => r.id)),
        async (subset, clean, missing) => {
          const client = await freshClient(clean);
          await approveAll(client, subset);
          const status = await client.gateStatus(SUBMIT_ACTION_ID);
          const snap = await client.snapshot();
          if (!status.ok || !snap.ok) throw new Error('read failed');
          const extra = evidenceBlockers(
            rubric.map((r) => ({
              id: r.id,
              label: r.label,
              evidenceCount: missing.includes(r.id) ? 0 : 1,
            }))
          );
          const view = deriveGate(status.value, extra, snap.value.people);
          const expected =
            subset.length >= 3 && subset.includes('ana') && clean && missing.length === 0;
          expect(view.state === 'open').toBe(expected);
          expect(view.state === 'closed').toBe(!expected);
        }
      ),
      { numRuns: 100 }
    );
  });
});
