import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { SUBMIT_ACTION_ID } from '../../app.config';
import { PEOPLE, approveAll, currentHash, freshClient, subsetArb } from './support';

describe('PROP-GG-03: agents never approve', () => {
  test('PROP-GG-03: agent approval attempts are refused and leave the count unchanged', async () => {
    // Feature: group-gate, Property 3: Agent approval attempts never change the approved count
    await fc.assert(
      fc.asyncProperty(
        subsetArb,
        fc.constantFrom(...PEOPLE),
        fc.integer({ min: 1, max: 3 }),
        async (subset, who, attempts) => {
          const client = await freshClient(false);
          await approveAll(client, subset);
          const before = await client.gateStatus(SUBMIT_ACTION_ID);
          const hash = await currentHash(client);
          for (let i = 0; i < attempts; i++) {
            const agent = client.agentIdentity(`${who}-agent`);
            if (!agent.ok) throw new Error(agent.error.message);
            const r = await client.workspace.approve(agent.value, {
              subjectId: SUBMIT_ACTION_ID,
              subjectHash: hash,
            });
            expect(r.ok).toBe(false);
            if (!r.ok) expect(r.error.ruleId).toBe('APPR-04');
          }
          const after = await client.gateStatus(SUBMIT_ACTION_ID);
          if (!before.ok || !after.ok) throw new Error('read failed');
          expect(after.value.approvedBy.length).toBe(subset.length);
          expect([...after.value.approvedBy].sort()).toEqual([...before.value.approvedBy].sort());
        }
      ),
      { numRuns: 100 }
    );
  });
});
