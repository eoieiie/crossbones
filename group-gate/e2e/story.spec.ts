import { expect, test } from '@playwright/test';
import { GroupGatePage, ROWS } from './pages';

test('GG-48: full story: two different rewrites and a human decision, CLAIM, comment fix and evidence, approval of one exact version, agent refused, one-word edit, re-approval and simulated receipt', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();

  // EVID per rubric item: Chloe adds Slides evidence by hand and one blocker goes away.
  await app.actAs('Chloe');
  await expect(app.blockerBadge('EVID-01')).toHaveCount(3);
  await app.addLink('Slides', 'https://example.com/chloe/slides');
  await expect(app.notCounted('Slides')).toHaveCount(0);
  await expect(app.blockerBadge('EVID-01')).toHaveCount(2);
  await app.actAs('Ana');
  // GG-72: a blocker is listed, so Approve is off and says why.
  await expect(app.approveButton()).toBeDisabled();
  await expect(app.fixFirstHint()).toBeVisible();

  // 1. seed-review
  await app.nextStep(1);
  // 2. meta-rewrite: two different rewrites, both caught, then a human decides.
  await app.nextStep(2);
  await expect(app.rewriteCount(2)).toBeVisible();
  await expect(app.humanDecision()).toBeVisible();
  // 3. claim-rejected
  await app.nextStep(3);
  await expect(app.claimBadge()).toBeVisible();
  // 4. Theo removes the AI note; owners add evidence: no blocker is left.
  await app.nextStep(4);
  // GG-80: humans acted, so "Acting as" is the last of them.
  await expect(app.actingAs()).toHaveValue('ana');
  for (const row of ROWS) await expect(app.notCounted(row)).toHaveCount(0);
  await expect(app.blockerBadge('EVID-01')).toHaveCount(0);
  await expect(app.blockerBadge('META-01')).toHaveCount(0);
  await expect(app.flaggedSentence()).toHaveCount(0);
  await expect(app.approveButton()).toBeEnabled();
  await expect(app.fixFirstHint()).toHaveCount(0);
  const first = (await app.fingerprint().textContent()) ?? '';
  // 5. quorum-approvals: 3 of 4 including Ana; the gate opens on this exact version.
  await app.nextStep(5);
  await expect(app.actingAs()).toHaveValue('chloe');
  await expect(app.flashingCard('gate')).toHaveCount(1);
  await expect(app.count(3, true)).toBeVisible();
  await expect(app.avatar('Ana')).toContainText('Approved');
  await expect(app.gateState()).toHaveText('Open');
  await expect(app.fingerprint()).toHaveText(first);
  // 6. agent-approval-refused: the count stays at 3.
  await app.nextStep(6);
  await expect(app.refusal('Theo')).toContainText('APPR-04');
  await expect(app.count(3, true)).toBeVisible();
  // 7. one-word-edit: a new version, every approval reads "Changed after approval", gate closed.
  await app.nextStep(7);
  await expect(app.actingAs()).toHaveValue('theo');
  await expect(app.count(0)).toBeVisible();
  for (const who of ['Ana', 'Ben', 'Chloe'] as const) {
    await expect(app.avatar(who)).toContainText('Changed after approval');
  }
  await expect(app.avatar('Theo')).toContainText('Pending');
  await expect(app.fingerprint()).not.toHaveText(first);
  await expect(app.gateState()).toHaveText('Closed');
  await expect(app.gateText(/stale/i)).toHaveCount(0);
  // 8. reapprove: gate opens.
  await app.nextStep(8);
  await expect(app.count(3, true)).toBeVisible();
  await expect(app.gateState()).toHaveText('Open');
  await expect(app.submitButton()).toBeEnabled();
  // 9. submit: simulated receipt.
  await app.nextStep(9);
  await expect(app.actingAs()).toHaveValue('ana');
  await expect(app.gateState()).toHaveText('Submitted');
  // UIL-14, GG-81: the recap with a link to Duo Relay (VITE_OTHER_APP_URL is set for this build).
  await expect(app.recapItems()).toHaveCount(3);
  await expect(app.recapLink('Open Duo Relay')).toHaveAttribute('href', 'http://127.0.0.1:5191');
  await app.openReceiptDetails();
  await expect(app.receipt()).toBeVisible();
  await expect(app.sendsToLine()).toHaveCount(1);
  await expect(app.notice()).toHaveCount(0);
});

test('GG-19: the leader is required even with three approvals', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  await app.nextStep(1);
  await app.nextStep(2);
  await app.nextStep(3);
  await app.nextStep(4);
  await app.actAs('Ben');
  await app.approveButton().click();
  await app.actAs('Chloe');
  await app.approveButton().click();
  await app.actAs('Theo');
  await app.approveButton().click();
  await expect(app.count(3)).toBeVisible();
  await expect(app.avatar('Ana')).toContainText('Pending');
  await expect(app.submitButton()).toBeDisabled();
});

test('GG-64: Back runs the story again up to the previous step', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  await app.nextStep(1);
  await app.nextStep(2);
  await app.nextStep(3);
  await expect(app.claimBadge()).toBeVisible();
  await expect(app.stepCaption()).toContainText("claimed 'submitted'");
  await app.backButton().click();
  await expect(app.stepper()).toContainText('Step 2 of 9');
  await expect(app.claimBadge()).toHaveCount(0);
  await app.resetButton().click();
  await expect(app.stepper()).toContainText('Step 0 of 9 · ready');
});

test('UIL-13: the highlight on the changed card lasts about 1.5 seconds', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  await app.nextStep(1);
  await app.nextStep(2);
  await expect(app.flashing()).toHaveCount(1);
  await expect(app.flashing()).toHaveCount(0, { timeout: 3000 });
});

test('GG-80: Back restores the person of the step it returns to', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  for (let i = 1; i <= 5; i++) await app.nextStep(i);
  await expect(app.actingAs()).toHaveValue('chloe');
  await app.backButton().click();
  await expect(app.stepper()).toContainText('Step 4 of 9');
  await expect(app.actingAs()).toHaveValue('ana');
});
