import { expect, test } from '@playwright/test';
import { GroupGatePage } from './pages';

test('GG-35: at 360px width Rubric_Board and Submission_Gate are tabs', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  await expect(app.tab('Rubric board')).toHaveAttribute('aria-selected', 'true');
  await expect(app.tab('Submission gate')).toBeVisible();
  await expect(app.board()).toBeVisible();
  await expect(app.gate()).toHaveCount(0);
  expect(await app.hasHorizontalScroll()).toBe(false);

  await app.focusAndActivate(app.tab('Submission gate'));
  await expect(app.tab('Submission gate')).toHaveAttribute('aria-selected', 'true');
  await expect(app.gateState()).toHaveText('Closed');
  await expect(app.board()).toHaveCount(0);
  expect(await app.hasHorizontalScroll()).toBe(false);
});

test('GG-34: tap targets are at least 44px at 360px', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  for (const tab of ['Rubric board', 'Submission gate'] as const) {
    await app.tab(tab).click();
    const sizes = await app.tapTargetSizes();
    expect(sizes.length).toBeGreaterThan(0);
    for (const s of sizes) {
      expect(s.height, s.name).toBeGreaterThanOrEqual(44);
      expect(s.width, s.name).toBeGreaterThanOrEqual(44);
    }
  }
});
