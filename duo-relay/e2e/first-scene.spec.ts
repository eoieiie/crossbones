import { expect, test } from '@playwright/test';
import { DuoRelayPage, FAMILY_EVENT, FAMILY_EVENT_PHRASE } from './pages';

const MOVING = 'I'm moving apartments this month, so I will have fewer hours.';

test('DUO-01: the first screen is Jun with the moving sentence withheld from Mina', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await expect(app.viewerButton('Jun')).toHaveAttribute('aria-pressed', 'true');
  await expect(app.panel("Jun's messages")).toBeVisible();
  const draft = app.draft('Weekly update');
  await expect(app.struckSentences(draft)).toHaveText(MOVING);
  await expect(app.struckSentences(draft)).toHaveCSS('text-decoration-line', 'line-through');
  await expect(app.withheldChip(draft)).toHaveText('Not sent to Mina · 1 sentence · rule: moving');
  await expect(app.withheldList()).toContainText(MOVING);
});

test('DUO-02: hover or focus on a sentence offers "Don\'t send this to Mina" by keyboard', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  const sentence = app.sentence(app.draft('Weekly update'), 'family event');
  await expect(app.dontSendButton(sentence)).toHaveCount(0);
  await sentence.hover();
  await expect(app.dontSendButton(sentence)).toBeVisible();

  await app.page.mouse.move(0, 0);
  await expect(app.dontSendButton(sentence)).toHaveCount(0);
  await sentence.focus();
  await app.pressTab();
  await expect(app.dontSendButton(sentence)).toBeFocused();
});

test('DUO-03: activating the control adds a rule line and shows what was learned', async ({
  page,
}) => {
  const app = new DuoRelayPage(page);
  await app.open();
  await expect(app.ruleLines()).toHaveCount(1);
  const sentence = app.sentence(app.draft('Weekly update'), 'family event');
  await sentence.focus();
  await app.dontSendButton(sentence).click();
  await expect(app.phraseInput()).toHaveValue(FAMILY_EVENT_PHRASE);
  await app.saveRuleButton().click();
  await expect(app.learnedStatus()).toHaveText(`Learned: Jun → Mina · ${FAMILY_EVENT_PHRASE}`);
  await expect(app.ruleLines()).toHaveCount(2);
  // PRIV-21: the delivered draft keeps its text; the next draft is withheld.
  await expect(app.struckSentences(app.draft('Weekly update'))).toHaveCount(1);
  await expect(app.struckSentences(app.draft('Launch checklist'))).toHaveText(FAMILY_EVENT);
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
  const family = await app.fontFamily(app.handoffBody());
  expect(family).not.toMatch(/mono|courier/i);
  await expect(app.selectedHeading()).toBeVisible();
});

test('DUO-47: controls show a focus ring', async ({ page }) => {
  const app = new DuoRelayPage(page);
  await app.open();
  expect(await app.focusRingWidth(app.nextStepButton())).toBeGreaterThanOrEqual(2);
  expect(await app.focusRingWidth(app.viewerButton('Mina'))).toBeGreaterThanOrEqual(2);
});
