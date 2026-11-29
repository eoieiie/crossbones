import { expect, test } from '@playwright/test';
import { GroupGatePage } from './pages';

test('GG-92: the box is collapsed under the stepper and opens on click', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open();
  await expect(app.tryToggle()).toHaveAttribute('aria-expanded', 'false');
  await expect(app.tryField('What it says')).toHaveCount(0);
  expect(await app.tryGapUnderStepper()).toBeLessThan(24);
  await app.tryToggle().click();
  await expect(app.tryOptions('Who speaks')).toHaveText([
    "Ana's AI",
    "Ben's AI",
    "Chloe's AI",
    "Theo's AI",
  ]);
  await expect(app.tryOptions('To')).toHaveText([
    'Ben',
    'Chloe',
    'Theo',
    'The submission comment',
    'Approve',
  ]);
});

test('GG-93: the three attempts read as one sentence each, with the rule ID under Show proof', async ({
  page,
}) => {
  const app = new GroupGatePage(page);
  await app.open();
  await app.tryToggle().click();
  await app.tryButton('AI note in the comment').click();
  await expect(app.tryResult()).toContainText('Stopped: an AI note to itself');
  await expect(app.tryResult()).toContainText(/META-\d+/);
  await app.tryButton('Says submitted, no receipt').click();
  await expect(app.tryResult()).toContainText('Stopped: says submitted without a receipt');
  await app.tryButton('Agent tries to approve').click();
  await expect(app.tryResult()).toContainText('Refused: agents cannot approve');
  await expect(app.tryResult()).toContainText('APPR-04');
});

test('GG-94: trying changes nothing in the story or on the gate', async ({ page }) => {
  const app = new GroupGatePage(page);
  await app.open({ proof: false });
  await app.nextStep(1);
  const counter = await app.stepCounterText();
  await app.tryToggle().click();
  await app.tryButton('Agent tries to approve').click();
  await expect(app.tryResult()).toHaveText('Refused: agents cannot approve');
  await expect(app.agentRefusal()).toHaveCount(0);
  await app.tryButton('Says submitted, no receipt').click();
  await expect(app.tryResult()).toContainText('Stopped');
  expect(await app.stepCounterText()).toBe(counter);
  await page.reload();
  expect(await app.stepCounterText()).toBe(counter);
});
