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
