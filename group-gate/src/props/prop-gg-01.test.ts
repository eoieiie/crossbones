// @vitest-environment happy-dom
import { cleanup, render, within } from '@testing-library/react';
import fc from 'fast-check';
import { createElement } from 'react';
import { afterEach, describe, expect, test } from 'vitest';
import { SUBMIT_ACTION_ID } from '../../app.config';
import { SubmissionGatePanel, approvalsLine } from '../screens/SubmissionGatePanel';
import { PEOPLE, approveAll, freshClient, subsetArb } from './support';

afterEach(cleanup);

describe('PROP-GG-01: approved set', () => {
  test('PROP-GG-01: displayed approved set equals members with non-stale approvals on the current hash', async () => {
    // Feature: group-gate, Property 1: Approved-member set matches valid approvals exactly
    await fc.assert(
      fc.asyncProperty(subsetArb, async (subset) => {
        const client = await freshClient(false);
        await approveAll(client, subset);
        const snap = await client.snapshot();
        const status = await client.gateStatus(SUBMIT_ACTION_ID);
        if (!snap.ok || !status.ok) throw new Error('read failed');
        const { container } = render(
          createElement(SubmissionGatePanel, {
            people: snap.value.people,
            leaderId: 'ana',
            action: snap.value.actions.find((a) => a.id === SUBMIT_ACTION_ID),
            status: status.value,
            extraBlockers: [],
            deadline: '2035-06-30T14:59:00.000Z',
            now: 0,
            onApprove: async () => ({ ok: true as const, value: null }),
            onSubmit: async () => ({ ok: true as const, value: null }),
          })
        );
        const shown = PEOPLE.filter(
          (id) =>
            container.querySelector(`[data-person="${id}"]`)?.getAttribute('data-state') ===
            'approved'
        );
        expect(shown).toEqual(PEOPLE.filter((id) => subset.includes(id)));
        const met = subset.length >= 3 && subset.includes('ana');
        expect(within(container).getByText(approvalsLine(subset.length, 3, met))).toBeTruthy();
        cleanup();
      }),
      { numRuns: 100 }
    );
  });
});
