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

test('DUO-61: below 900 px the control is an icon with the same accessible name', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  const button = app.dontSendButton(app.sentence(app.draft('Launch checklist'), 'family event'));
  await expect(button).toBeVisible();
  await expect(button).toHaveText('');
  const box = await button.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
});

test('UIL-13: below 900 px the tab that holds the change opens', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await app.nextStepButton().click();
  await expect(app.tab('Thread')).toHaveAttribute('aria-selected', 'true');
  await expect(app.flashing()).toHaveCount(1);
});
