import { expect, test } from '@playwright/test';
import { DuoRelayPage } from './pages';

const RULE_ID = /\b(PRIV|META|CLAIM|GATE|EVID|APPR|HAND|TEXT|LEDG|POLICY)-\d+\b/;
const HEX8 = /\b[0-9a-f]{8}\b/;

test('UIL-11: the product view hides hashes and rule IDs; "Show proof" brings them back with labels', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open({ proof: false });
  await expect(app.proofSwitch()).toHaveAttribute('aria-checked', 'false');
  await app.advanceTo(1);
  await app.advanceTo(2);
  await app.advanceTo(3);
  const text = await app.textWithoutDetails();
  expect(text).not.toMatch(RULE_ID);
  expect(text).not.toMatch(HEX8);
  await app.proofSwitch().click();
  await expect(app.proofSwitch()).toHaveAttribute('aria-checked', 'true');
  await expect(app.stepResult()).toContainText('PRIV-01');
  await expect(app.readInFullLabel()).toBeVisible();
  expect(page.url()).toContain('proof=1');
});

test('UIL-11: ?proof=1 opens with proof on', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await expect(app.proofSwitch()).toHaveAttribute('aria-checked', 'true');
});

test('DUO-58: the request has six distinct points and the phone number stays hidden', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open({ proof: false });
  for (let i = 1; i <= 3; i++) await app.advanceTo(i);
  const body = app.handoffBody();
  for (const word of [
    'Scope:',
    'Length:',
    'Price: $1,500 flat',
    'Check-in:',
    'Success measure:',
    'Contact:',
  ]) {
    await expect(body).toContainText(word);
  }
  await expect(body).toContainText('•••• (phone hidden)');
  await expect(body).not.toContainText('415-555-0134');
  await expect(body).not.toContainText('[masked:phone]');
});

test('UIL-12: a masked phone number reads "Phone number hidden" and is not red', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open({ proof: false });
  for (let i = 1; i <= 3; i++) await app.advanceTo(i);
  await expect(app.stepResult()).toContainText('Phone number hidden');
  await expect(app.stepResult()).not.toContainText('Private information');
  expect(await app.blockedTone(app.stepResult())).toBe(0);
});

test('DUO-59: no Withheld list; the drafts header counts the sentences kept from Mina', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open({ proof: false });
  await app.advanceTo(1);
  await app.advanceTo(2);
  await expect(app.withheldCount()).toHaveText('2 sentences kept from Mina');
  await expect(app.withheldListHeading()).toHaveCount(0);
  await expect(app.withheldSentences()).toHaveCount(2);
});

test('DUO-60: the selected thread item expands in place and "Waiting on Mina" is neutral', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open({ proof: false });
  for (let i = 1; i <= 6; i++) await app.advanceTo(i);
  await expect(app.selectedHeading()).toHaveCount(0);
  await expect(app.handoffDetail()).toHaveCount(1);
  await expect(app.needsYou()).toContainText('Nothing needs you right now.');
  await expect(app.waitingHeading()).toBeVisible();
  const border = await app.waitingCardBorder();
  expect(border).not.toBe('rgb(194, 106, 27)');
  expect(await app.blockedTone(app.waitingSection())).toBe(0);
});
