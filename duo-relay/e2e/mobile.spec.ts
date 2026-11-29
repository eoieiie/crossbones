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
