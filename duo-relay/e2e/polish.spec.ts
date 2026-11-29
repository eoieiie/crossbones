import { expect, test } from '@playwright/test';
import { DuoRelayPage, STEP_COUNT } from './pages';

test.use({ viewport: { width: 1440, height: 900 } });

test('UIL-08: at 1440x900 Back, Next and Reset share one width and height and each label is one line', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  const buttons = await app.stepperButtonLabels();
  expect(buttons.map((b) => b.label)).toEqual(['Back', 'Next', 'Reset']);
  expect(new Set(buttons.map((b) => `${b.w}x${b.h}`)).size).toBe(1);
  for (const b of buttons) expect(b.lines, b.label).toBe(1);
});

test('UIL-09: at the last step the receipt is done-toned and nothing under Needs you is blocked', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  for (let i = 1; i <= STEP_COUNT; i++) await app.advanceTo(i);
  await app.viewerButton('Mina').click();
  await expect(app.receiptChip()).toBeVisible();
  await expect(app.receiptChip()).toContainText('EVID-07');
  expect(await app.blockedTone(app.needsYou())).toBe(0);
  await app.viewerButton('Jun').click();
  expect(await app.blockedTone(app.needsYou())).toBe(0);
});

test('UIL-10: the step bar shows "Just now: X · actor", the rule line and "Next: Y" once each', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await app.advanceTo(1);
  await expect(app.stepCaption()).toHaveText(/^Just now: .+ · Jun's agent$/);
  await expect(app.stepNext()).toHaveText(/^Next: /);
  await expect(app.stepResult()).toHaveCount(0);
  await expect(app.stepBarBold()).toHaveCount(0);
  await app.advanceTo(2);
  await app.advanceTo(3);
  await expect(app.stepResult()).toContainText('PRIV-01');
  await expect(app.stepResultLines()).toHaveCount(1);
  await expect(app.stepResult()).not.toContainText('accepted with fingerprint');
});
