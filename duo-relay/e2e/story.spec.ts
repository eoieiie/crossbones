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
  // VIS-07: the top bar says "Scripted demo" once; the stepper has no badge.
  await expect(app.scriptedLabel()).toHaveCount(1);
  await expect(app.selectedItem()).toContainText('Weekly update');

  await app.advanceTo(2);
  await expect(app.stepCaption()).toContainText('Jun taught a rule');
  await expect(app.ruleLines()).toHaveCount(2);
  await expect(app.selectedItem()).toContainText('Launch checklist');

  await app.advanceTo(3);
  await expect(app.stepResult()).toContainText('PRIV-01');
  await expect(app.selectedItem()).toContainText('Pilot terms request');

  await app.advanceTo(4);
  await expect(app.stepCaption()).toContainText('A draft with an AI note was blocked');
  await expect(app.stepResult()).toContainText('META-01');
  await expect(app.blockedCard()).toContainText('AI note left in the text');
  await expect(app.selectedItem()).toContainText('Pilot email plan');

  // DUO-52: the blocked message is a card next to the corrected one.
  await app.advanceTo(5);
  await expect(app.stepResult()).toContainText('CLAIM-01');
  await expect(app.blockedCard()).toContainText("Blocked a false 'sent'");
  await expect(app.blockedCard()).toContainText('The pilot email was sent to Dana.');
  await expect(app.handoffDetail()).toContainText('will wait for your approval');

  // DUO-54: Jun cannot act on the email, so it is not under "Needs you".
  await app.advanceTo(6);
  await expect(app.stepResult()).toContainText('GATE-01');
  await expect(app.waitingSection()).toContainText('Waiting on Mina');
  await expect(app.waitingButtons()).toHaveCount(0);
  await expect(app.waitingState()).toContainText('Waiting for Mina');

  // DUO-65: Jun's AI drafted it; Mina is the requester and the approver.
  await expect(app.waitingSection()).toContainText("Drafted by Jun's AI");
  await app.viewerButton('Mina').click();
  await expect(app.approvalCard('Email to Dana (Northwind)')).toContainText('Mina approves');
  await expect(app.approveButton()).toBeVisible();
  await app.viewerButton('Jun').click();

  // DUO-63: the viewer switches to Mina when she approves, and the card is highlighted.
  await app.advanceTo(7);
  await expect(app.viewerButton('Mina')).toHaveAttribute('aria-pressed', 'true');
  await expect(app.focused()).toHaveCount(1);
  await expect(app.approvedState()).toContainText('Approved by Mina');
  await expect(app.waitingState()).toHaveCount(0);

  await app.advanceTo(8);
  await expect(app.viewerButton('Jun')).toHaveAttribute('aria-pressed', 'true');
  await expect(app.staleState()).toContainText('Changed after Mina approved. Needs a new approval');
  await expect(app.stepResult()).toContainText('GATE-02');

  await app.advanceTo(9);
  await expect(app.staleState()).toHaveCount(0);
  await expect(app.approvalCard('Email to Dana (Northwind)')).toContainText('Approved by Mina');

  await app.advanceTo(10);
  await expect(app.viewerButton('Mina')).toHaveAttribute('aria-pressed', 'true');
  // DUO-66: the sent email sits under a "Done" subheading.
  await expect(app.doneSection()).toContainText('Email to Dana (Northwind)');
  await expect(app.executedCard('Email to Dana (Northwind)')).toContainText(
    'Simulated, nothing left this browser'
  );

  // DUO-50: the last step selects the Done handoff with its receipt.
  await app.advanceTo(STEP_COUNT);
  await expect(app.selectedItem()).toContainText('Pilot terms request');
  await expect(app.selectedItem()).toContainText('Done');
  await expect(app.handoffDetail()).toContainText('Simulated, nothing left this browser');
  await expect(app.handoffBody()).toContainText('•••• (phone hidden)');
  await expect(await app.openedReceiptId(app.handoffDetail())).toBeVisible();

  // DUO-67: the recap with a link to the other app (VITE_OTHER_APP_URL is set for this build).
  await expect(app.recapItems()).toHaveCount(3);
  await expect(app.recapLink('Open Group Gate')).toHaveAttribute('href', 'http://127.0.0.1:5193');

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

test('UIL-13: the highlight on the changed card lasts about 1.5 seconds', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await app.nextStepButton().click();
  await expect(app.focused()).toHaveCount(1);
  await expect(app.flashing()).toHaveCount(0, { timeout: 3000 });
});

test('DUO-64: with Show proof the ledger shows the chain check; without it, no ledger', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await app.nextStepButton().click();
  await expect(app.ledger()).toContainText('Chain verified');
  await expect(app.ledgerItems().first()).toBeVisible();
  await app.open({ proof: false });
  await expect(app.ledger()).toHaveCount(0);
});

test('DUO-63: Back restores the viewer of the step it returns to', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  for (let i = 1; i <= 7; i++) await app.advanceTo(i);
  await expect(app.viewerButton('Mina')).toHaveAttribute('aria-pressed', 'true');
  await app.backButton().click();
  await expect(app.stepCounter()).toContainText('Step 6 of 11');
  await expect(app.viewerButton('Jun')).toHaveAttribute('aria-pressed', 'true');
});
