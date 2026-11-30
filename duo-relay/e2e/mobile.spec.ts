import { expect, test } from '@playwright/test';
import { DuoRelayPage } from './pages';

test.use({ viewport: { width: 360, height: 740 } });

test('DUO-11: at 360 px the panels are tabs reachable by keyboard and nothing scrolls sideways', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await expect(app.tabs()).toHaveCount(3);
  await expect(app.tab("Jun's messages")).toHaveAttribute('aria-selected', 'true');
  await expect(app.withheldChip(app.draft('Weekly update'))).toBeVisible();
  expect(await app.hasHorizontalScroll()).toBe(false);
  await app.sendButton(app.draft('Weekly update')).click();

  await app.focusAndActivate(app.tab('Thread'));
  await expect(app.tab('Thread')).toHaveAttribute('aria-selected', 'true');
  await expect(app.handoffDetail()).toBeVisible();
  expect(await app.hasHorizontalScroll()).toBe(false);

  await app.focusAndActivate(app.tab('Needs you'));
  await expect(app.tab('Needs you')).toHaveAttribute('aria-selected', 'true');
  expect(await app.hasHorizontalScroll()).toBe(false);
});

test('UIL-08: at 360px Back, Next and Reset share one width and height and each label is one line', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  const buttons = await app.stepperButtonLabels();
  expect(new Set(buttons.map((b) => `${b.w}x${b.h}`)).size).toBe(1);
  for (const b of buttons) expect(b.lines, b.label).toBe(1);
  expect(await app.hasHorizontalScroll()).toBe(false);
});

test('DUO-68: at 360 px the control is a compact icon button and the paragraph flows normally', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  const draft = app.draft('Launch checklist');
  const button = app.dontSendButton(app.sentence(draft, 'gym membership'));
  await expect(button).toBeVisible();
  await expect(button).toHaveText('');
  await expect(button).toHaveAttribute('title', 'Keep from Mina');
  const box = await button.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(20);
  expect(box?.width).toBeLessThanOrEqual(28);
  expect(box?.height).toBeLessThanOrEqual(28);
  expect(await app.keepControlIsBorderless(button)).toBe(true);
  expect(await app.paragraphFlowsNormally(draft)).toBe(true);
  await expect(app.keepHint(draft)).toHaveText('Keep a sentence from Mina');
  expect(await app.hasHorizontalScroll()).toBe(false);
});

test('UIL-13: below 900 px the tab that holds the change opens', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await app.nextStepButton().click();
  await expect(app.tab('Thread')).toHaveAttribute('aria-selected', 'true');
  await expect(app.focused()).toHaveCount(1);
});

test('DUO-80: at 360 px the box is first under the stepper, works by keyboard and fits the width', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  expect(await app.tryGapUnderStepper()).toBeLessThan(24);
  await app.focusAndActivate(app.tryToggle());
  await expect(app.tryToggle()).toHaveAttribute('aria-expanded', 'true');
  await app.tryButton('AI note to itself').click();
  await expect(app.tryResult()).toContainText('Stopped: an AI note to itself');
  expect(await app.hasHorizontalScroll()).toBe(false);
  for (const c of await app.tryControlHeights()) {
    expect(c.height, c.kind).toBeGreaterThanOrEqual(44);
  }
  await page.keyboard.press('Escape');
  await expect(app.tryToggle()).toHaveAttribute('aria-expanded', 'false');
});
