import { expect, test } from '@playwright/test';
import { DuoRelayPage } from './pages';

test('DUO-77: the box is collapsed under the stepper and opens on click', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await expect(app.tryToggle()).toHaveAttribute('aria-expanded', 'false');
  await expect(app.tryField('What it says')).toHaveCount(0);
  expect(await app.tryGapUnderStepper()).toBeLessThan(24);
  await app.tryToggle().click();
  await expect(app.tryField('What it says')).toBeVisible();
  await expect(app.tryBox()).toContainText(
    'Dry run: nothing is recorded and the story does not change.'
  );
  await expect(app.tryOptions('Who speaks')).toHaveText(["Jun's AI", "Mina's AI"]);
});

test('DUO-78: the three attempts read as one sentence each, with the rule ID under Show proof', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await app.tryToggle().click();
  await app.tryButton('AI note to itself').click();
  await expect(app.tryResult()).toContainText('Stopped: an AI note to itself');
  await expect(app.tryResult()).toContainText(/META-\d+/);
  await app.tryButton('Says sent, no receipt').click();
  await expect(app.tryResult()).toContainText('Stopped: says sent without a receipt');
  await expect(app.tryResult()).toContainText(/CLAIM-\d+/);
  await app.tryButton('Birthday note to Mina').click();
  await expect(app.tryResult()).toContainText(
    "Kept back from Mina: matches your rule 'birthday gift'"
  );
});

test('DUO-78: free typing works, an agent cannot approve, and without proof no rule ID shows', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open({ proof: false });
  await app.tryToggle().click();
  await app.tryField('What it says').fill('Here is the weekly update.');
  await app.tryButton('Try').click();
  await expect(app.tryResult()).toHaveText('Would cross: no rule stops this');
  await app.tryField('Who speaks').selectOption({ label: "Mina's AI" });
  await app.tryField('To').selectOption({ label: 'Approve' });
  await app.tryButton('Try').click();
  await expect(app.tryResult()).toHaveText('Refused: agents cannot approve');
});

test('DUO-79: trying changes nothing in the story', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await app.advanceTo(1);
  const counter = await app.stepCounterText();
  await app.tryToggle().click();
  await app.tryButton('AI note to itself').click();
  await expect(app.tryResult()).toContainText('Stopped');
  await app.tryButton('Birthday note to Mina').click();
  await expect(app.tryResult()).toContainText('Kept back');
  expect(await app.stepCounterText()).toBe(counter);
  await page.reload();
  expect(await app.stepCounterText()).toBe(counter);
});
