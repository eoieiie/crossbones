import { expect, test } from '@playwright/test';
import { DuoRelayPage } from './pages';

test('DUO-69: Jun\'s edit shows 30 struck, 45 inserted and "1 word changed"', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  for (let i = 1; i <= 8; i++) await app.advanceTo(i);
  await expect(app.actionTextStruck()).toHaveText('30');
  await expect(app.actionTextInserted()).toHaveText('45');
  await expect(app.staleState()).toContainText('1 word changed');
});

test('UIL-19: the stepper stays at the top when the page scrolls, with a hint on the card', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await expect(app.storyHint()).toHaveCount(0);
  await app.advanceTo(1);
  await expect(app.storyHint()).toHaveCount(1);
  for (let i = 2; i <= 6; i++) await app.advanceTo(i);
  await app.scrollToEnd();
  await expect(app.stepperRegion()).toBeInViewport();
  expect(await app.topOf(app.stepperRegion())).toBeLessThan(40);
  await expect(app.nextStepButton()).toBeInViewport();
});

test('DUO-72: at the end nothing reads "hasn\'t opened it", no hint shows and no text is dated 2025', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  for (let i = 1; i <= 11; i++) await app.advanceTo(i);
  await expect(app.text("hasn't opened it")).toHaveCount(0);
  await expect(app.storyHint()).toHaveCount(0);
  expect(await app.pageText()).not.toMatch(/2025/);
});

test('VIS-05: step 0 shows no empty-state sentences', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await expect(app.text(/appear here/)).toHaveCount(0);
});

test('VIS-10: the recording view hides the demo controls and the arrow keys run the story', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.openRecord();
  await expect(app.stepperRegion()).toHaveCount(0);
  await expect(app.tryBox()).toHaveCount(0);
  await expect(app.proofSwitch()).toHaveCount(0);
  await expect(app.scriptedLabel()).toHaveCount(1);
  await app.press('ArrowRight');
  await expect(app.draftStatus(app.draft('Weekly update'))).toContainText('Sent');
  await app.open();
  await expect(app.stepCounter()).toContainText('Step 1 of 11');
});
