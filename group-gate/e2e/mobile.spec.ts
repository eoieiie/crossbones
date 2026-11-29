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

test('GG-53: at 360px the tab label boxes do not overlap and the page has no horizontal scroll', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  const boxes = await app.tabBoxes();
  expect(boxes.length).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (!a || !b) continue;
      const apart =
        a.x + a.w <= b.x + 0.5 ||
        b.x + b.w <= a.x + 0.5 ||
        a.y + a.h <= b.y + 0.5 ||
        b.y + b.h <= a.y + 0.5;
      expect(apart, `${a.name} overlaps ${b.name}`).toBe(true);
    }
  }
  expect(await app.tabsWithOverflowingText()).toEqual([]);
  expect(await app.hasHorizontalScroll()).toBe(false);
});

test('UIL-08: at 360px Back, Next and Reset share one width and height and each label is one line', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  const buttons = await app.stepperButtonLabels();
  expect(new Set(buttons.map((b) => `${b.w}x${b.h}`)).size).toBe(1);
  for (const b of buttons) expect(b.lines, b.label).toBe(1);
  expect(await app.hasHorizontalScroll()).toBe(false);
});

test('GG-69: at 360px the gate summary is one line: lock, "Closed", "Approvals 0/3 · leader required"', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  await expect(app.gateBar()).toHaveText('ClosedApprovals 0/3 · leader required');
  expect(await app.gateBarIsOneLine()).toBe(true);
  for (let i = 1; i <= 9; i++) await app.nextStep(i);
  await expect(app.gateBar()).toHaveText('SubmittedApprovals 3/3 · leader approved');
  expect(await app.gateBarIsOneLine()).toBe(true);
});

test('GG-76: at 360px the member lanes wrap their status text instead of cutting it off', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  expect(await app.cutOffLaneTexts()).toEqual([]);
  expect(await app.hasHorizontalScroll()).toBe(false);
});

test('GG-77: at 360px "Ask agent to rewrite" and "Edit comment" have the same width', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  const w = await app.commentButtonWidths();
  expect(w.ask).toBe(w.edit);
});

test('UIL-13: at 360px the story opens the tab that holds the change', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  for (let i = 1; i <= 5; i++) await app.nextStep(i);
  await expect(app.tab('Submission gate')).toHaveAttribute('aria-selected', 'true');
  await expect(app.flashing()).toHaveCount(1);
});

test('GG-95: at 360 px the box is first under the stepper, works by keyboard and fits the width', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  expect(await app.tryGapUnderStepper()).toBeLessThan(24);
  await app.focusAndActivate(app.tryToggle());
  await expect(app.tryToggle()).toHaveAttribute('aria-expanded', 'true');
  await app.tryButton('Agent tries to approve').click();
  await expect(app.tryResult()).toContainText('Refused: agents cannot approve');
  expect(await app.hasHorizontalScroll()).toBe(false);
  for (const c of await app.tryControlHeights()) {
    expect(c.height, c.kind).toBeGreaterThanOrEqual(44);
  }
  await page.keyboard.press('Escape');
  await expect(app.tryToggle()).toHaveAttribute('aria-expanded', 'false');
});
