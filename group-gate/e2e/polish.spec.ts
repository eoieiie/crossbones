import { expect, test } from '@playwright/test';
import { GroupGatePage, STEP_COUNT } from './pages';

test.use({ viewport: { width: 1440, height: 900 } });

test('UIL-08: at 1440x900 Back, Next and Reset share one width and height and each label is one line', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  const buttons = await app.stepperButtonLabels();
  expect(buttons.map((b) => b.label)).toEqual(['Back', 'Next', 'Reset']);
  expect(new Set(buttons.map((b) => `${b.w}x${b.h}`)).size).toBe(1);
  for (const b of buttons) expect(b.lines, b.label).toBe(1);
});

test('GG-68: the gate lists "Can\'t submit yet" once, under the buttons, and the Submission version card keeps only the fingerprint', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  await expect(app.cantSubmitHeading()).toBeVisible();
  await expect(app.blockers()).toHaveCount(5);
  await expect(app.gateText(/Submit is disabled/)).toHaveCount(0);
  const submit = await app.submitButton().boundingBox();
  const heading = await app.cantSubmitHeading().boundingBox();
  expect(heading && submit && heading.y > submit.y + submit.height - 1).toBe(true);
  await expect(app.sendsToLine()).toHaveCount(1);
  await expect(app.gateText('Simulated LMS Connector')).toHaveCount(0);
  await expect(app.bundleRuleChips()).toHaveCount(0);
});

test('UIL-09: once Submitted nothing in the gate panel is blocked, the receipt is done-toned and GATE-05 is neutral', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  for (let i = 1; i <= STEP_COUNT; i++) await app.nextStep(i);
  await expect(app.gateState()).toHaveText('Submitted');
  expect(await app.blockedTone(app.gate())).toBe(0);
  await expect(app.receiptChips()).toHaveCount(2);
  await expect(app.infoChip()).toContainText("Submitted once. It can't be sent twice.");
  await expect(app.infoChip()).toContainText('GATE-05');
  await expect(app.gateText('Already sent')).toHaveCount(0);
  await expect(app.avatar('Ben')).toContainText('Approved');
  await expect(app.cantSubmitHeading()).toHaveCount(0);
});

test('GG-75: each approvals row shows name, role and status side by side, one person per row', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  await expect(app.avatar('Ana')).toContainText('leader');
  await expect(app.avatar('Ben')).toContainText('member');
  const tops: number[] = [];
  for (const who of ['Ana', 'Ben', 'Chloe', 'Theo'] as const) {
    const parts = await app.approvalRowParts(who);
    const mids = parts.map((p) => p.mid);
    expect(Math.max(...mids) - Math.min(...mids), who).toBeLessThan(8);
    tops.push(mids[0] ?? 0);
  }
  expect(new Set(tops.map(Math.round)).size).toBe(4);
});

test('GG-77: "Ask agent to rewrite" and "Edit comment" have the same width', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  const w = await app.commentButtonWidths();
  expect(w.ask).toBe(w.edit);
});
