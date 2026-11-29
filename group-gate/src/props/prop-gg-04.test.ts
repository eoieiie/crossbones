import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { SUBMIT_ACTION_ID } from '../../app.config';
import { approveAll, currentHash, freshClient, subsetArb } from './support';

describe('PROP-GG-04: bundle edit', () => {
  test('PROP-GG-04: any bundle edit that changes the hash resets the approved count to 0 of 4', async () => {
    // Feature: group-gate, Property 4: Editing the bundle stales every prior approval and resets the count to zero
    await fc.assert(
      fc.asyncProperty(
        subsetArb,
        fc.stringMatching(/^[A-Za-z ,]{1,40}$/).filter((s) => s.trim().length > 0),
        async (subset, text) => {
          const client = await freshClient(false);
          await approveAll(client, subset);
          const before = await currentHash(client);
          const edit = await client.reviseAction(SUBMIT_ACTION_ID, `Note: ${text}`);
          if (!edit.ok) throw new Error(edit.error.message);
          const after = await client.gateStatus(SUBMIT_ACTION_ID);
          if (!after.ok) throw new Error(after.error.message);
          expect(after.value.contentHash).not.toBe(before);
          expect(after.value.approvedBy).toEqual([]);
          expect([...after.value.staleBy].sort()).toEqual([...subset].sort());
        }
      ),
      { numRuns: 100 }
    );
  });
});
