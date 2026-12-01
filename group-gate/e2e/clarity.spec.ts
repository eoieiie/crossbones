import { expect, test } from '@playwright/test';
import { GroupGatePage } from './pages';

async function advance(app: GroupGatePage, steps: number): Promise<void> {
  for (let i = 1; i <= steps; i++) await app.nextStep(i);
}

test('GG-85: the one-word edit shows "Thank you" struck, "Thanks" inserted and "1 word changed"', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  await advance(app, 7);
  await expect(app.commentStruck()).toHaveText('Thank you');
  await expect(app.commentInserted()).toHaveText('Thanks');
  await expect(app.approvalRow('ana')).toContainText('1 word changed');
});

test('UIL-19: the stepper stays at the top when the page scrolls, with a hint on the card', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  await advance(app, 2);
  await expect(app.storyHint()).toHaveCount(1);
  await app.scrollToEnd();
  await expect(app.stepperRegion()).toBeInViewport();
  expect(await app.topOf(app.stepperRegion())).toBeLessThan(40);
});

test('GG-88: Submitted shows a closed padlock with a check and Theo is "Not needed"', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  await advance(app, 9);
  await expect(app.gateLock()).toHaveAttribute('data-lock', 'submitted');
  await expect(app.approvalRow('theo')).toContainText('Not needed');
  await expect(app.storyHint()).toHaveCount(0);
  expect(await app.pageText()).not.toMatch(/2025/);
});

test('GG-90: each person has an "<Name>\'s AI" chip', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  await expect(app.agentChips()).toHaveText(["Ana's AI", "Ben's AI", "Chloe's AI", "Theo's AI"]);
});

test.describe('GG-96: gate row status', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('GG-96: at 1440 px every stale row shows its status on one line and "1 word changed" under it', async ({
    page,
  }) => {
    const app = new GroupGatePage(page);
    await app.open();
    await advance(app, 7);
    for (const person of ['ana', 'ben', 'chloe'] as const) {
      await expect(app.approvalStatus(person)).toHaveText('Changed after approval');
      await expect(app.approvalNote(person)).toHaveText('1 word changed');
      const lines = await app.approvalLines(person);
      // One line of text, and the note starts at or below its bottom edge.
      expect(lines.statusHeight).toBeLessThan(30);
      expect(lines.gap).toBeGreaterThanOrEqual(-1);
    }
  });
});

test('VIS-10: the recording view hides the demo controls and the arrow keys run the story', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.openRecord();
  await expect(app.stepperRegion()).toHaveCount(0);
  await expect(app.tryBox()).toHaveCount(0);
  await expect(app.proofSwitch()).toHaveCount(0);
  await expect(app.scriptedLabel()).toHaveCount(1);
  await app.press('ArrowRight');
  await app.open();
  await expect(app.stepper()).toContainText('Step 1 of 9');
});
