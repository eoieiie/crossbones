import { expect, test } from '@playwright/test';
import { DuoRelayPage, GYM, GYM_PHRASE, SUBTITLE } from './pages';

const BIRTHDAY = "Note to self: buy Mom's birthday gift on Friday.";

test('DUO-01: the first screen is Jun with an unsent draft whose birthday sentence will not be sent to Mina', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await expect(app.viewerButton('Jun')).toHaveAttribute('aria-pressed', 'true');
  await expect(app.panel("Jun's messages")).toBeVisible();
  const draft = app.draft('Weekly update');
  await expect(app.struckSentences(draft)).toHaveText(BIRTHDAY);
  // VIS-13: kept back with a highlight and a lock, never struck through.
  await expect(app.struckSentences(draft)).toHaveCSS('text-decoration-line', 'none');
  await expect(app.keptBackMark(draft)).toBeVisible();
  await expect(app.withheldChip(draft)).toHaveText(
    'Will not be sent to Mina · 1 sentence · rule: birthday gift'
  );
  await expect(app.draftStatus(draft)).toHaveText('Draft, not sent to Mina');
  await expect(app.sendButton(draft)).toBeVisible();
  // The gym sentence is only in the second message.
  await expect(draft).not.toContainText('family');
});

test('DUO-49: Send delivers the update without the birthday sentence and selects it', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  const draft = app.draft('Weekly update');
  await app.sendButton(draft).click();
  await expect(app.stepCounter()).toContainText('Step 1 of 11');
  await expect(app.draftStatus(draft)).toHaveText("Sent · Mina's AI hasn't opened it to Mina");
  await expect(app.withheldChip(draft)).toHaveText(
    'Not sent to Mina · 1 sentence · rule: birthday gift'
  );
  await expect(app.withheldCount()).toHaveText('1 sentence kept from Mina');
  await expect(app.struckSentences(draft)).toContainText(BIRTHDAY);
  await expect(app.selectedItem()).toContainText('Weekly update');
  await expect(app.handoffBody()).not.toContainText('birthday gift');
  await expect(app.sendButton(draft)).toHaveCount(0);
});

test('DUO-55: the subtitle sits under the app name', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await expect(app.subtitle()).toHaveText(SUBTITLE);
});

test('VIS-14: at 1440 px each draft has a visible Keep back button, and selection mode lists the open sentences', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  const draft = app.draft('Launch checklist');
  const button = app.keepBackButton(draft);
  await expect(button).toBeVisible();
  await expect(button).toHaveText('Keep back');
  await expect(app.iconIn(button)).toHaveCount(1);
  await expect(app.buttonsInSentences(draft)).toHaveCount(0);
  expect(await app.paragraphFlowsNormally(draft)).toBe(true);
  await expect(app.keepHint(draft)).toHaveCount(0);
  await button.focus();
  await expect(button).toBeFocused();
  expect(await app.hasFocusRing(button)).toBe(true);
  // VIS-09: Keep back and Send share one height.
  const weekly = app.draft('Weekly update');
  const keepBox = await app.keepBackButton(weekly).boundingBox();
  const sendBox = await app.sendButton(weekly).boundingBox();
  expect(keepBox?.height).toBe(sendBox?.height);
  await expect(app.struckSentences(weekly)).toHaveCount(1);
  await expect(app.buttonsBesideStruck(weekly)).toHaveCount(0);
  const open = await app.openSentences(draft).count();
  await button.click();
  await expect(app.selectionCheckboxes(draft)).toHaveCount(open);
});

test('DUO-62: Keep from works at step 0 and the story later completes without an error', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await app.keepBack(app.draft('Launch checklist'), 'gym membership');
  await expect(app.heldBackSentence()).toContainText('gym membership');
  await app.saveRuleButton().click();
  await expect(app.learnedStatus()).toHaveText(`Learned: Jun → Mina · ${GYM_PHRASE}`);
  await app.advanceTo(1);
  await app.advanceTo(2);
  await expect(app.alerts()).toHaveCount(0);
  await expect(app.ruleLines()).toHaveCount(2);
  await expect(app.ruleLines().first()).toHaveText(
    'Jun → Mina · birthday gift · learned earlier from one correction'
  );
});

test('DUO-03: activating the control adds a rule line and shows what was learned', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await expect(app.ruleLines()).toHaveCount(1);
  await app.keepBack(app.draft('Launch checklist'), 'gym membership');
  await expect(app.phraseInput()).toHaveValue(GYM_PHRASE);
  await app.saveRuleButton().click();
  await expect(app.learnedStatus()).toHaveText(`Learned: Jun → Mina · ${GYM_PHRASE}`);
  await expect(app.ruleLines()).toHaveCount(2);
  // PRIV-21: the next draft is withheld; the weekly update is unchanged.
  await expect(app.struckSentences(app.draft('Weekly update'))).toHaveCount(1);
  await expect(app.struckSentences(app.draft('Launch checklist'))).toHaveText(GYM);
});

test('DUO-35: the chip sits on its own line below the paragraph', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  const draft = app.draft('Weekly update');
  expect(await app.chipIsBelowParagraph(draft)).toBe(true);
});

test('DUO-37: message bodies use the UI font, not monospace', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await app.sendButton(app.draft('Weekly update')).click();
  const family = await app.fontFamily(app.handoffBody());
  expect(family).not.toMatch(/mono|courier/i);
  await expect(app.selectedHeading()).toHaveCount(0);
});

test('DUO-47: controls show a focus ring', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  expect(await app.focusRingWidth(app.nextStepButton())).toBeGreaterThanOrEqual(2);
  expect(await app.focusRingWidth(app.viewerButton('Mina'))).toBeGreaterThanOrEqual(2);
});
