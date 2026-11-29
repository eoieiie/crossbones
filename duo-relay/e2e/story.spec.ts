import { expect, test } from '@playwright/test';
import { DuoRelayPage, STEP_COUNT } from './pages';

test('DUO-20: the eleven story steps run from the unsent draft to a Done handoff with a receipt', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await expect(app.stepCounter()).toContainText('Step 0 of 11 · ready');

  // DUO-50: each step selects the item it changed.
  await app.advanceTo(1);
  await expect(app.stepCaption()).toContainText("Jun's AI sent the weekly update");
  await expect(app.stepCounter()).toContainText('scripted demo agent');
  await expect(app.handoffDetail()).toContainText('Weekly update');

  await app.advanceTo(2);
  await expect(app.stepResult()).toContainText('Learned: Jun → Mina');
  await expect(app.ruleLines()).toHaveCount(2);
  await expect(app.handoffDetail()).toContainText('Launch checklist');

  await app.advanceTo(3);
  await expect(app.stepResult()).toContainText('PRIV-01');
  await expect(app.stepResult()).toContainText('accepted with fingerprint');
  await expect(app.handoffDetail()).toContainText('Pilot terms request');

  await app.advanceTo(4);
  await expect(app.stepCaption()).toContainText('A draft with an AI note was blocked');
  await expect(app.stepResult()).toContainText('META-01');
  await expect(app.blockedCard()).toContainText('AI note left in the text');
  await expect(app.handoffDetail()).toContainText('Pilot email plan');

  // DUO-52: the blocked message is a card next to the corrected one.
  await app.advanceTo(5);
  await expect(app.stepResult()).toContainText('CLAIM-01');
  await expect(app.blockedCard()).toContainText("Blocked a false 'sent'");
  await expect(app.blockedCard()).toContainText('The pilot email was sent to Dana.');
  await expect(app.handoffDetail()).toContainText('waiting for your approval');

  // DUO-54: Jun cannot act on the email, so it is not under "Needs you".
  await app.advanceTo(6);
  await expect(app.stepResult()).toContainText('GATE-01');
  await expect(app.waitingSection()).toContainText('Waiting on Mina');
  await expect(app.waitingButtons()).toHaveCount(0);
  await expect(app.waitingState()).toContainText('Waiting for Mina');

  await app.viewerButton('Mina').click();
  await expect(app.approvalCard('Email to Dana (Northwind)')).toContainText('Mina approves');
  await expect(app.approveButton()).toBeVisible();

  await app.advanceTo(7);
  await expect(app.approvedState()).toContainText('Approved by Mina');
  await expect(app.waitingState()).toHaveCount(0);

  await app.advanceTo(8);
  await expect(app.staleState()).toContainText('Changed after Mina approved. Needs a new approval');
  await expect(app.stepResult()).toContainText('GATE-02');

  await app.advanceTo(9);
  await expect(app.staleState()).toHaveCount(0);
  await expect(app.approvalCard('Email to Dana (Northwind)')).toContainText('Approved by Mina');

  await app.advanceTo(10);
  await expect(app.executedCard('Email to Dana (Northwind)')).toContainText(
    'Simulated, nothing left this browser'
  );

  // DUO-50: the last step selects the Done handoff with its receipt.
  await app.advanceTo(STEP_COUNT);
  await expect(app.handoffDetail()).toContainText('Pilot terms request');
  await expect(app.handoffDetail()).toContainText('Done');
  await expect(app.handoffDetail()).toContainText('Simulated, nothing left this browser');
  await expect(app.handoffBody()).toContainText('[masked:phone]');
  await expect(await app.openedReceiptId(app.handoffDetail())).toBeVisible();

  await expect(app.nextStepButton()).toBeDisabled();
  await app.resetButton().click();
  await expect(app.nextStepButton()).toBeEnabled();
  await expect(app.stepCounter()).toContainText('Step 0 of 11 · ready');
});

test('DUO-51: Back runs the story again up to the previous step; the three buttons share one size', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await app.advanceTo(1);
  await app.advanceTo(2);
  await expect(app.ruleLines()).toHaveCount(2);
  await app.backButton().click();
  await expect(app.stepCounter()).toContainText('Step 1 of 11');
  await expect(app.ruleLines()).toHaveCount(1);
  expect(new Set(await app.stepperButtonSizes()).size).toBe(1);
  expect(await app.stepperIsAbovePanels()).toBe(true);
});
