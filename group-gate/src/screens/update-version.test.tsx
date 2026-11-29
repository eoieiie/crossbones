// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ok, type ActionIntent } from '@crossbones/core';
import type { GateStatusView } from '@crossbones/ui';
import { SubmissionGatePanel } from './SubmissionGatePanel';

afterEach(cleanup);

const people = [
  { id: 'ana', name: 'Ana', role: 'leader' },
  { id: 'ben', name: 'Ben', role: 'member' },
];
const action = {
  id: 'a-submit',
  actionType: 'submit_to_lms',
  content: 'x',
  contentHash: 'abcdef012345',
  status: 'approved',
} as unknown as ActionIntent;

function status(blocked: boolean): GateStatusView {
  return {
    actionId: 'a-submit',
    actionType: 'submit_to_lms',
    status: 'approved',
    contentHash: 'abcdef012345',
    requesterId: 'theo',
    approvedBy: ['ana', 'ben'],
    staleBy: [],
    quorumMet: true,
    blockers: blocked ? [{ ruleId: 'GATE-25', reason: 'Evidence changed after approval' }] : [],
    allowed: !blocked,
    metaRewrites: {},
  } as unknown as GateStatusView;
}

function mount(blocked: boolean, onUpdateVersion?: () => Promise<ReturnType<typeof ok>>) {
  return render(
    <SubmissionGatePanel
      people={people}
      leaderId="ana"
      action={action}
      status={status(blocked)}
      extraBlockers={[]}
      deadline="2035-06-30T14:59:00.000Z"
      now={0}
      quorumK={2}
      onApprove={async () => ok(null)}
      onSubmit={async () => ok(null)}
      {...(onUpdateVersion ? { onUpdateVersion } : {})}
    />
  );
}

describe('GG-83: Update submission version', () => {
  test('GG-83: the blocker "Evidence changed after approval" comes with the button, and Submit is off', () => {
    mount(true, async () => ok(null));
    expect(screen.getByText('Evidence changed after approval')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Update submission version' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement).disabled).toBe(
      true
    );
  });

  test('GG-83: pressing the button calls the human update once', async () => {
    const update = vi.fn(async () => ok(null));
    mount(true, update);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Update submission version' }));
    });
    expect(update).toHaveBeenCalledTimes(1);
  });

  test('GG-83: without the blocker there is no button', () => {
    mount(false, async () => ok(null));
    expect(screen.queryByRole('button', { name: 'Update submission version' })).toBeNull();
  });
});
