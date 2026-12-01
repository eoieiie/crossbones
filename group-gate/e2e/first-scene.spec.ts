import { expect, test } from '@playwright/test';
import { FLAGGED, GroupGatePage, SUBTITLE } from './pages';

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
  await expect(app.fingerprint()).toHaveText(/^Submission version [0-9a-f]{8}$/);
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
  { width: 360, height: 844 },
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

test('GG-52: the people strip is one row of four with an AI chip each, and the top bar says Scripted demo once', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  await expect(app.people()).toHaveCount(4);
  await expect(app.agentBadges()).toHaveCount(4);
  await expect(app.scriptedNote()).toHaveCount(0);
  await expect(app.scriptedLabel()).toHaveCount(1);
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
  // GG-63: the demo-only control is in the console and the refusal sits on the person.
  await expect(app.agentApproveInGate()).toHaveCount(0);
  await app.agentApproveButton().click();
  await expect(app.refusal('Ana')).toContainText('APPR-04');
  await expect(app.refusal('Ana')).toContainText('AI agents cannot approve');
});

test('GG-61: the subtitle, one counter line and Approve and Submit are in the first viewport at 1440x900', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const app = new GroupGatePage(page);
  await app.open();
  await expect(app.subtitle()).toHaveText(SUBTITLE);
  expect(await app.counterLines()).toBe(1);
  await expect(app.count(0)).toBeVisible();
  expect(await app.inFirstViewport(app.approveButton())).toBe(true);
  expect(await app.inFirstViewport(app.submitButton())).toBe(true);
});

test('GG-62: rubric items read Needs evidence, Ready or Blocked and never Accepted while the gate is closed', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  await expect(app.rowStatus('Report')).toHaveText('Ready');
  await expect(app.rowStatus('Slides')).toHaveText('Needs evidence');
  await expect(app.rowStatus('Submission comment')).toHaveText('Blocked');
  await expect(app.gateState()).toHaveText('Closed');
  await expect(app.board()).not.toContainText('Accepted');
});

test('GG-64: the stepper sits under the header and Back, Next and Reset share one size', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  await expect(app.stepper()).toContainText('Step 0 of 9 · ready');
  expect(await app.stepperIsUnderHeader()).toBe(true);
  expect(new Set(await app.stepperButtonSizes()).size).toBe(1);
});
