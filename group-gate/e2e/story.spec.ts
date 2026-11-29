import { expect, test } from '@playwright/test';
import { GroupGatePage, ROWS } from './pages';

test('GG-48: full story covers META rewrite, CLAIM, EVID per rubric item, 3-approval quorum including leader, Ben edit making approvals stale, re-approval and simulated receipt', async ({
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

  // seed-review
  await app.nextStep(1);
  // meta-rewrite: two failed rewrites, then a human decision control.
  await app.nextStep(2);
  await expect(app.rewriteCount(2)).toBeVisible();
  await expect(app.humanDecision()).toBeVisible();
  // claim-rejected
  await app.nextStep(3);
  await expect(app.claimBadge()).toBeVisible();
  // evidence-fill: every row has evidence and is Done.
  await app.nextStep(4);
  for (const row of ROWS) await expect(app.notCounted(row)).toHaveCount(0);
  await expect(app.blockerBadge('EVID-01')).toHaveCount(0);
  await expect(app.blockerBadge('META-01')).toBeVisible();
  // quorum-approvals: 3 of 4 including Ana, still closed because of the META blocker.
  await app.nextStep(5);
  await expect(app.count(3, true)).toBeVisible();
  await expect(app.avatar('Ana')).toContainText('Approved');
  await expect(app.gateState()).toHaveText('Closed');
  await expect(app.submitButton()).toBeDisabled();
  // agent-approval-refused: the count stays at 3 of 4.
  await app.nextStep(6);
  await expect(app.refusal('Theo')).toContainText('APPR-04');
  await expect(app.count(3, true)).toBeVisible();
  const before = await app.fingerprint().textContent();
  // stale-edit: Ben's edit gives a new fingerprint and every approval is stale.
  await app.nextStep(7);
  await expect(app.count(0)).toBeVisible();
  await expect(app.avatar('Ana')).toContainText('Stale');
  await expect(app.avatar('Ben')).toContainText('Stale');
  await expect(app.avatar('Chloe')).toContainText('Stale');
  await expect(app.fingerprint()).not.toHaveText(before ?? '');
  await expect(app.blockerBadge('META-01')).toHaveCount(0);
  await expect(app.gateState()).toHaveText('Closed');
  // reapprove: gate opens.
  await app.nextStep(8);
  await expect(app.count(3, true)).toBeVisible();
  await expect(app.gateState()).toHaveText('Open');
  await expect(app.submitButton()).toBeEnabled();
  // submit: simulated receipt.
  await app.nextStep(9);
  await expect(app.gateState()).toHaveText('Submitted');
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
