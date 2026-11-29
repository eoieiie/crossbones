// @vitest-environment happy-dom
import { cleanup, render, within } from '@testing-library/react';
import fc from 'fast-check';
import { afterEach, describe, expect, test } from 'vitest';
import { appConfig, rubric } from '../../app.config';
import { SEED_COMMENT } from '../../demo/seed';
import { RubricBoard } from '../screens/RubricBoard';

afterEach(cleanup);

const ok = async () => ({ ok: true as const, value: null });

describe('PROP-GG-08: rewrite count', () => {
  test('PROP-GG-08: displayed rewrite count is min(attempts, 2) and human decision shows past the maximum', () => {
    // Feature: group-gate, Property 8: Rewrite count never exceeds the configured maximum and escalates at the boundary
    fc.assert(
      fc.property(fc.nat({ max: 12 }), (attempts) => {
        const { container } = render(
          <RubricBoard
            rubric={rubric}
            handoffs={[]}
            names={{}}
            comment={{ rowId: 'r-comment', text: SEED_COMMENT, hash: 'h' }}
            metaPhrases={appConfig.metaLanguagePhrases}
            rewrites={attempts}
            onAddEvidence={ok}
            onDecide={ok}
            onEditComment={ok}
          />
        );
        const q = within(container);
        expect(q.getByText(`Rewrite ${Math.min(attempts, 2)} of 2`)).toBeTruthy();
        expect(q.queryByRole('group', { name: 'Human decision' }) !== null).toBe(attempts >= 2);
        cleanup();
      }),
      { numRuns: 100 }
    );
  });
});
