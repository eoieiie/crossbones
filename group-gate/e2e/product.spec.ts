import { expect, test } from '@playwright/test';
import { GroupGatePage } from './pages';

const RULE_ID = /\b(PRIV|META|CLAIM|GATE|EVID|APPR|HAND|TEXT|LEDG|POLICY)-\d+\b/;
const HEX8 = /\b[0-9a-f]{8}\b/;

test('UIL-11: the product view hides hashes and rule IDs; "Show proof" brings them back with labels', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open({ proof: false });
  await expect(app.proofSwitch()).toHaveAttribute('aria-checked', 'false');
  for (let i = 1; i <= 5; i++) await app.nextStep(i);
  const text = await app.textWithoutDetails();
  expect(text).not.toMatch(RULE_ID);
  expect(text).not.toMatch(HEX8);
  await app.proofSwitch().click();
  await expect(app.proofSwitch()).toHaveAttribute('aria-checked', 'true');
  await expect(app.submissionVersionLabel()).toBeVisible();
  expect(page.url()).toContain('proof=1');
});

test('UIL-12: an AI agent that tries to approve is refused in a neutral tone', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open({ proof: false });
  for (let i = 1; i <= 6; i++) await app.nextStep(i);
  const refusal = app.agentRefusal();
  await expect(refusal).toContainText('AI agents cannot approve');
  expect(await app.blockedTone(refusal)).toBe(0);
});
