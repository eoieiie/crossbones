import { expect, test } from '@playwright/test';
import { FLAGGED, GroupGatePage } from './pages';

test('GG-47: first scene shows closed gate, META badge and highlighted sentence "I\'ve used 90% of my session limit."', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  await expect(app.mark()).toBeVisible();
  await expect(app.gateState()).toHaveText('Closed');
  await expect(app.submitButton()).toBeDisabled();
  await expect(app.flaggedSentence()).toHaveText(FLAGGED);
  await expect(app.metaBadge()).toBeVisible();
  await expect(app.blockerBadge('META-01')).toBeVisible();
  await expect(app.count(0)).toBeVisible();
  await expect(app.quorumLabel()).toBeVisible();
  await expect(app.fingerprint()).toHaveText(/^[0-9a-f]{8}$/);
});

test('GG-07: seeded rubric lists five rows and three of them are not counted', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  for (const row of ['Slides', 'Demo video', 'Peer review'] as const) {
    await expect(app.notCounted(row)).toBeVisible();
  }
  await expect(app.blockerBadge('EVID-01')).toHaveCount(3);
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 360, height: 780 },
]) {
  test(`GG-51: at ${size.width}x${size.height} the first viewport shows the closed gate, the flagged sentence and its META badge`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const app = new GroupGatePage(page);
    await app.open();
    if (size.width < 900) {
      await expect(app.gateBar()).toContainText('Closed');
      expect(await app.inFirstViewport(app.gateBar())).toBe(true);
    } else {
      await expect(app.gateState()).toHaveText('Closed');
      expect(await app.inFirstViewport(app.gateState())).toBe(true);
    }
    expect(await app.inFirstViewport(app.flaggedSentence())).toBe(true);
    expect(await app.inFirstViewport(app.metaBadge())).toBe(true);
    expect(await app.hasHorizontalScroll()).toBe(false);
  });
}

test('GG-52: the people strip is one row of four with agent badges and one scripted note', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  await expect(app.people()).toHaveCount(4);
  await expect(app.agentBadges()).toHaveCount(4);
  await expect(app.scriptedNote()).toHaveCount(1);
  const tops = await app
    .people()
    .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});

test('GG-50: the demo deadline is in the near future, not 2035', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  const text = (await app.deadline().textContent()) ?? '';
  const days = Number(/^(\d+)d/.exec(text)?.[1] ?? NaN);
  expect(days).toBeGreaterThanOrEqual(0);
  expect(days).toBeLessThanOrEqual(7);
});

test('GG-60: every control shows a focus ring when reached by keyboard', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  expect(await app.controlsWithoutFocusRing()).toEqual([]);
});

test('GG-54: Approve and Submit have the same size and the agent refusal shows its rule ID', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  const a = await app.approveButton().boundingBox();
  const s = await app.submitButton().boundingBox();
  expect(Math.round(a?.width ?? 0)).toBe(Math.round(s?.width ?? -1));
  expect(Math.round(a?.height ?? 0)).toBe(Math.round(s?.height ?? -1));
  await app.agentApproveButton().click();
  await expect(app.refusal('APPR-04')).toBeVisible();
});
