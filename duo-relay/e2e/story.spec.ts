import { expect, test } from '@playwright/test';
import { DuoRelayPage, STEP_COUNT } from './pages';

test('DUO-20: the ten story steps run from the withheld sentence to a Done handoff with a receipt', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();

  await app.advanceTo(1);
  await expect(app.stepResult()).toContainText('Learned: Jun → Mina');
  await expect(app.stepCounter()).toContainText('scripted demo agent');
  await expect(app.stepLabel()).toHaveText('Step 1/10 · PRIV withhold');
  await expect(app.ruleLines()).toHaveCount(2);

  await app.advanceTo(2);
  await expect(app.stepResult()).toContainText('PRIV-01');
  await expect(app.stepResult()).toContainText('accepted with fingerprint');

  await app.advanceTo(3);
  await expect(app.stepLabel()).toHaveText('Step 3/10 · META rewrite');
  await expect(app.stepResult()).toContainText('META-01');

  await app.advanceTo(4);
  await expect(app.stepResult()).toContainText('CLAIM-01');

  await app.advanceTo(5);
  await expect(app.stepResult()).toContainText('GATE-01');

  await app.viewerButton('Mina').click();
  await expect(app.approvalCard('send_email')).toContainText('Required approver: Mina');
  await expect(app.approveButton()).toBeVisible();
  await expect(app.waitingState()).toContainText('Waiting for Mina');

  await app.advanceTo(6);
  await expect(app.approvedState()).toContainText('Approved by Mina');
  await expect(app.waitingState()).toHaveCount(0);

  await app.advanceTo(7);
  await expect(app.staleState()).toContainText('Stale · content changed after approval');
  await expect(app.stepResult()).toContainText('GATE-02');

  await app.advanceTo(8);
  await expect(app.staleState()).toHaveCount(0);
  await expect(app.approvalCard('send_email')).toContainText('Approved by Mina');

  await app.advanceTo(9);
  await expect(app.executedCard('send_email')).toContainText(
    'Simulated, nothing left this browser'
  );

  await app.advanceTo(STEP_COUNT);
  await app.threadCard('Pilot terms request').click();
  await expect(app.handoffDetail()).toContainText('Done');
  await expect(app.handoffDetail()).toContainText('EVID-07');
  await expect(app.handoffDetail()).toContainText('Simulated, nothing left this browser');
  await expect(app.handoffBody()).toContainText('[masked:phone]');

  await expect(app.resetButton()).toBeVisible();
  await app.resetButton().click();
  await expect(app.nextStepButton()).toBeVisible();
  await expect(app.stepCounter()).toContainText('Step 0 of 10');
});
