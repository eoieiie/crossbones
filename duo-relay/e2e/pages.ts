// DUO-33. Every selector of the E2E suite lives in this file. Specs call these methods only.
import { expect, type Locator, type Page } from '@playwright/test';

export const GYM = 'Remind me to renew my gym membership this week.';
export const GYM_PHRASE = 'gym membership';
export const STEP_COUNT = 11;
export const SUBTITLE =
  'Two cofounders, two AIs. Only what you meant to share crosses between you.';

export type PanelName = "Jun's messages" | "Mina's messages" | 'Thread' | 'Needs you';

export class DuoRelayPage {
  constructor(readonly page: Page) {}

  /** UIL-11. Proof is on by default here, so the specs can read rule IDs and hashes. Pass `{ proof: false }` for the default product view. */
  async open(opts: { proof?: boolean } = {}): Promise<void> {
    await this.page.goto(opts.proof === false ? '/' : '/?proof=1');
    await expect(this.title()).toBeVisible();
  }
  /** VIS-10. The recording view: no demo controls, arrow keys run the story. */
  async openRecord(): Promise<void> {
    await this.page.goto('/?record=1');
    await expect(this.title()).toBeVisible();
  }
  async press(key: string): Promise<void> {
    await this.page.keyboard.press(key);
  }
  proofSwitch(): Locator {
    return this.page.getByRole('switch', { name: 'Show proof' });
  }
  /** UIL-11. The page text without closed "Details" disclosures (a receipt id is labelled and closed there). */
  async textWithoutDetails(): Promise<string> {
    return this.page.locator('main').evaluate((el) => {
      const copy = el.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('details').forEach((d) => d.remove());
      return copy.textContent ?? '';
    });
  }
  readInFullLabel(): Locator {
    return this.page.getByText(/^Read in full · [0-9a-f]{8}$/).first();
  }
  withheldListHeading(): Locator {
    return this.page.getByRole('heading', { name: 'Withheld list' });
  }
  waitingHeading(): Locator {
    return this.waitingSection().getByRole('heading', { name: 'Waiting on Mina' });
  }
  async waitingCardBorder(): Promise<string> {
    return this.waitingSection()
      .getByRole('article')
      .evaluate((el) => getComputedStyle(el).borderTopColor);
  }
  withheldSentences(): Locator {
    return this.page.getByTestId('withheld-sentence');
  }
  withheldCount(): Locator {
    return this.page.getByTestId('withheld-count');
  }

  /** UIL-13. The card that is highlighted right now. */
  flashing(): Locator {
    return this.page.locator('[data-flash="true"]');
  }
  /** UIL-27. The card most recently highlighted; the attribute persists. */
  focused(): Locator {
    return this.page.locator('[data-last-focus="true"]');
  }
  doneSection(): Locator {
    return this.needsYou().getByRole('region', { name: 'Done' });
  }
  heldBackSentence(): Locator {
    return this.page.getByTestId('held-back-sentence');
  }
  alerts(): Locator {
    return this.page.getByRole('alert');
  }
  recapItems(): Locator {
    return this.recap().getByRole('listitem');
  }
  recapLink(name: string): Locator {
    return this.recap().getByRole('link', { name });
  }
  ledgerItems(): Locator {
    return this.ledger().locator('li');
  }
  recap(): Locator {
    return this.page.getByRole('region', { name: 'What this story proved' });
  }
  ledger(): Locator {
    return this.page.getByRole('region', { name: 'Ledger' });
  }

  // Top bar
  title(): Locator {
    return this.page.getByRole('heading', { name: 'Duo Relay' });
  }
  mark(): Locator {
    return this.page.getByRole('img', { name: 'Crossbones' });
  }
  viewerButton(name: 'Mina' | 'Jun'): Locator {
    return this.page.getByRole('group', { name: 'Viewing as' }).getByRole('button', { name });
  }
  subtitle(): Locator {
    return this.page.getByTestId('subtitle');
  }
  nextStepButton(): Locator {
    return this.page.getByRole('button', { name: 'Next', exact: true });
  }
  backButton(): Locator {
    return this.page.getByRole('button', { name: 'Back', exact: true });
  }
  resetButton(): Locator {
    return this.page.getByRole('button', { name: 'Reset', exact: true });
  }
  /** The three stepper buttons, for the equal-size check. */
  stepperButtons(): Locator {
    return this.stepCounter().locator('.cb-stepper-buttons button');
  }
  consoleToggle(): Locator {
    return this.page.getByRole('button', { name: 'Act as an agent' });
  }

  // Panels and tabs
  panel(name: PanelName): Locator {
    return this.page.getByRole('region', { name, exact: true });
  }
  tab(name: PanelName): Locator {
    return this.page.getByRole('tab', { name });
  }
  tabs(): Locator {
    return this.page.getByRole('tab');
  }

  // Drafts
  draft(title: string): Locator {
    return this.page.getByRole('article', { name: `Draft ${title}` });
  }
  struckSentences(draft: Locator): Locator {
    return draft.getByTestId('withheld-sentence');
  }
  withheldChip(draft: Locator): Locator {
    return draft.getByTestId('withheld-chip');
  }
  sentence(draft: Locator, text: string): Locator {
    return draft.getByTestId('sentence').filter({ hasText: text });
  }
  /** VIS-14. The always visible Keep back button in a draft footer. */
  keepBackButton(draft: Locator): Locator {
    return draft.getByRole('button', { name: 'Keep back', exact: true });
  }
  /** VIS-13. The highlight-and-lock mark inside a kept-back sentence. */
  keptBackMark(draft: Locator): Locator {
    return this.struckSentences(draft).getByTestId('kept-back');
  }
  /** VIS-16. The icon inside a control. */
  iconIn(control: Locator): Locator {
    return control.locator('svg');
  }
  openSentences(draft: Locator): Locator {
    return draft.getByTestId('sentence');
  }
  /** VIS-14. Buttons inside the sentences themselves (there should be none). */
  buttonsInSentences(draft: Locator): Locator {
    return draft.getByTestId('sentence').locator('button');
  }
  /** VIS-14. The checkboxes of selection mode. */
  selectionCheckboxes(draft: Locator): Locator {
    return draft.getByRole('group', { name: /^Keep back from / }).getByRole('checkbox');
  }
  /** VIS-14. Keep back one sentence: open selection mode, check it, confirm. */
  async keepBack(draft: Locator, text: string): Promise<void> {
    await this.keepBackButton(draft).click();
    const box = draft.getByRole('group', { name: /^Keep back from / });
    await box.locator('label').filter({ hasText: text }).getByRole('checkbox').check();
    await box.getByRole('button', { name: 'Keep back', exact: true }).click();
  }
  /** DUO-68. The draft paragraph is as tall with the controls as without them. */
  async paragraphFlowsNormally(draft: Locator): Promise<boolean> {
    return draft
      .getByTestId('sentence')
      .first()
      .evaluate((el) => {
        const p = el.closest('p') as HTMLElement;
        const buttons = Array.from(p.querySelectorAll('button')) as HTMLElement[];
        const withControls = p.getBoundingClientRect().height;
        for (const b of buttons) b.style.display = 'none';
        const without = p.getBoundingClientRect().height;
        for (const b of buttons) b.style.display = '';
        return getComputedStyle(p).lineHeight !== '0px' && withControls - without <= 1;
      });
  }
  keepHint(draft: Locator): Locator {
    return draft.getByTestId('keep-hint');
  }
  buttonsBesideStruck(draft: Locator): Locator {
    return this.struckSentences(draft).first().locator('xpath=..').locator('button');
  }
  async hasFocusRing(button: Locator): Promise<boolean> {
    return button.evaluate((el) => {
      const c = getComputedStyle(el);
      return c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 2;
    });
  }
  phraseInput(): Locator {
    return this.page.getByLabel(/Hold back from Mina/);
  }
  saveRuleButton(): Locator {
    return this.page.getByRole('button', { name: 'Save rule' });
  }
  /** True when the chip starts below the paragraph that holds the struck sentence. */
  async chipIsBelowParagraph(draft: Locator): Promise<boolean> {
    const para = await this.struckSentences(draft).locator('xpath=ancestor::p').boundingBox();
    const chip = await this.withheldChip(draft).boundingBox();
    if (!para || !chip) return false;
    return chip.y >= para.y + para.height - 1;
  }
  learnedStatus(): Locator {
    return this.page.getByRole('status').filter({ hasText: 'Learned:' });
  }
  ruleLines(): Locator {
    return this.page.getByTestId('rule-line');
  }

  // Step caption and fonts
  stepCaption(): Locator {
    return this.page.getByTestId('step-caption');
  }
  sendButton(draft: Locator): Locator {
    return draft.getByRole('button', { name: 'Send to Mina', exact: true });
  }
  draftStatus(draft: Locator): Locator {
    return draft.getByTestId('draft-status');
  }
  blockedCard(): Locator {
    return this.page.getByTestId('blocked-card');
  }
  waitingButtons(): Locator {
    return this.waitingSection().getByRole('button');
  }
  waitingSection(): Locator {
    return this.page.getByRole('region', { name: 'Waiting on others' });
  }
  async fontFamily(target: Locator): Promise<string> {
    return target.evaluate((el) => getComputedStyle(el).fontFamily);
  }
  async focusRingWidth(target: Locator): Promise<number> {
    await target.focus();
    await this.page.keyboard.press('Shift+Tab');
    await this.page.keyboard.press('Tab');
    return target.evaluate((el) => {
      const c = getComputedStyle(el);
      return c.outlineStyle === 'none' ? 0 : parseFloat(c.outlineWidth);
    });
  }
  selectedHeading(): Locator {
    return this.page.getByRole('heading', { name: 'Selected' });
  }
  approvedState(): Locator {
    return this.page.getByTestId('approved-state');
  }
  waitingState(): Locator {
    return this.page.getByTestId('waiting-state');
  }

  // Stepper
  stepCounter(): Locator {
    return this.page.getByRole('region', { name: 'Demo steps' });
  }
  /** The done-toned chip of a connector receipt inside the Needs you column. */
  receiptChip(): Locator {
    return this.needsYou().getByTestId('receipt').locator('[data-tone="done"]');
  }
  stepBarBold(): Locator {
    return this.stepCounter().locator('strong');
  }
  needsYou(): Locator {
    return this.page.getByRole('region', { name: 'Needs you', exact: true });
  }
  stepNext(): Locator {
    return this.page.getByTestId('step-next');
  }
  stepResultLines(): Locator {
    return this.stepResult().getByRole('paragraph');
  }
  stepResult(): Locator {
    return this.page.getByTestId('step-result');
  }

  /** Clicks "Next" once and waits until the counter shows `step` of eleven. */
  async advanceTo(step: number): Promise<void> {
    await this.nextStepButton().click();
    await expect(this.stepCounter()).toContainText(`Step ${step} of ${STEP_COUNT}`);
  }

  // Thread
  threadCard(title: string): Locator {
    return this.page.getByRole('button', { name: new RegExp(title) });
  }
  handoffDetail(): Locator {
    return this.page.getByRole('article', { name: 'Handoff detail' });
  }
  /** DUO-60. The thread item that is expanded in place: its summary, status and detail. */
  selectedItem(): Locator {
    return this.handoffDetail().locator('xpath=ancestor::li');
  }
  handoffBody(): Locator {
    return this.page.getByTestId('handoff-body');
  }

  // Needs you
  approvalCard(action: string): Locator {
    return this.page.getByRole('article', { name: `Approval ${action}` });
  }
  /** Opens the "Details" disclosure inside `within` and returns the receipt id shown there. */
  async openedReceiptId(within: Locator): Promise<Locator> {
    await within.locator('details summary').first().click();
    return within.getByTestId('receipt-id');
  }
  approveButton(): Locator {
    return this.page.getByRole('button', { name: 'Approve', exact: true });
  }
  staleState(): Locator {
    return this.page.getByTestId('stale-state');
  }
  executedCard(action: string): Locator {
    return this.page.getByLabel(`Executed ${action}`);
  }
  selectedCard(): Locator {
    return this.page.locator('.duo-card-open');
  }

  // Layout checks
  /** UIL-08. Width, height and line count of the label of Back, Next and Reset. */
  async stepperButtonLabels(): Promise<
    Array<{ label: string; w: number; h: number; lines: number }>
  > {
    return this.stepperButtons().evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        const tops = new Set([...range.getClientRects()].map((q) => Math.round(q.top)));
        return {
          label: el.textContent ?? '',
          w: Math.round(r.width),
          h: Math.round(r.height),
          lines: tops.size,
        };
      })
    );
  }
  /** UIL-09. Elements with the blocked tone inside `within`, that are visible. */
  async blockedTone(within: Locator): Promise<number> {
    return within.locator('[data-tone="blocked"]:visible').count();
  }
  /** Width x height of Back, Next and Reset. */
  async stepperButtonSizes(): Promise<string[]> {
    return this.stepperButtons().evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return `${Math.round(r.width)}x${Math.round(r.height)}`;
      })
    );
  }
  /** True when the stepper starts above the panels (it sits under the header). */
  /** VIS-07. The one plain-text disclosure in the top bar. */
  scriptedLabel(): Locator {
    return this.page.getByRole('banner').getByText('Scripted demo', { exact: true });
  }
  /** Measured from the top of the page, so a scrolled page or the sticky demo bar does not matter. */
  async stepperIsAbovePanels(): Promise<boolean> {
    await this.page.evaluate(() => window.scrollTo(0, 0));
    const step = (await this.stepCounter().boundingBox())?.y ?? Number.POSITIVE_INFINITY;
    const panel = (await this.panel("Jun's messages").boundingBox())?.y ?? 0;
    return step < panel;
  }
  async hasHorizontalScroll(): Promise<boolean> {
    return this.page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
  }
  async focusAndActivate(target: Locator): Promise<void> {
    await target.focus();
    await this.page.keyboard.press('Enter');
  }
  async pressTab(): Promise<void> {
    await this.page.keyboard.press('Tab');
  }

  // Clarity round (UIL-19, DUO-69, DUO-72, DUO-75)
  /** UIL-19. The sticky stepper region. */
  stepperRegion(): Locator {
    return this.page.getByRole('region', { name: 'Demo steps' });
  }
  /** UIL-19. The hint on the card the last step changed. */
  storyHint(): Locator {
    return this.page.getByText('Press Next to continue');
  }
  async scrollToEnd(): Promise<void> {
    await this.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  }
  /** Distance of a locator from the top of the viewport. */
  async topOf(target: Locator): Promise<number> {
    return (await target.boundingBox())?.y ?? Number.POSITIVE_INFINITY;
  }
  /** The text of the whole page body. */
  async pageText(): Promise<string> {
    return this.page.locator('main').innerText();
  }
  text(value: string | RegExp): Locator {
    return this.page.getByText(value);
  }
  /** DUO-69. The struck and the inserted words of the email text. */
  actionTextStruck(): Locator {
    return this.page.getByTestId('action-text').locator('del');
  }
  actionTextInserted(): Locator {
    return this.page.getByTestId('action-text').locator('ins');
  }

  // Try to get past it (UIL-23 to UIL-26)
  tryBox(): Locator {
    return this.page.getByRole('region', { name: 'Try to get past it' });
  }
  tryToggle(): Locator {
    return this.tryBox().getByRole('button', { name: /^Try to get past it/ });
  }
  tryField(name: 'Who speaks' | 'To' | 'What it says'): Locator {
    return this.tryBox().getByLabel(name);
  }
  tryButton(name: string): Locator {
    return this.tryBox().getByRole('button', { name, exact: true });
  }
  tryResult(): Locator {
    return this.tryBox().getByRole('status');
  }
  /** The text of the step counter, for "the story did not move". */
  async stepCounterText(): Promise<string> {
    return (await this.page.getByTestId('step-counter').textContent()) ?? '';
  }
  /** Top of the box minus the bottom of the stepper, in px. Small means it sits right under it. */
  async tryGapUnderStepper(): Promise<number> {
    const s = await this.stepperRegion().boundingBox();
    const t = await this.tryBox().boundingBox();
    return (t?.y ?? Number.POSITIVE_INFINITY) - ((s?.y ?? 0) + (s?.height ?? 0));
  }
  tryOptions(name: 'Who speaks' | 'To'): Locator {
    return this.tryField(name).locator('option');
  }
  /** Heights of the visible buttons, selects and text boxes in the box, for the 44 px check. */
  async tryControlHeights(): Promise<Array<{ kind: string; height: number }>> {
    return this.tryBox().evaluate((box) =>
      [...box.querySelectorAll('button, select, textarea')]
        .filter((el) => (el as HTMLElement).offsetParent !== null)
        .map((el) => ({
          kind: el.tagName.toLowerCase(),
          height: el.getBoundingClientRect().height,
        }))
    );
  }
}
