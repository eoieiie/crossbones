// DUO-33. Every selector of the E2E suite lives in this file. Specs call these methods only.
import { expect, type Locator, type Page } from '@playwright/test';

export const FAMILY_EVENT = 'I have a family event on the 14th, so please plan around it.';
export const FAMILY_EVENT_PHRASE = 'family event';
export const STEP_COUNT = 10;

export type PanelName = "Jun's messages" | "Mina's messages" | 'Thread' | 'Needs you';

export class DuoRelayPage {
  constructor(readonly page: Page) {}

  async open(): Promise<void> {
    await this.page.goto('/');
    await expect(this.title()).toBeVisible();
  }

  // Top bar
  title(): Locator {
    return this.page.getByRole('heading', { name: 'Duo Relay' });
  }
  mark(): Locator {
    return this.page.getByRole('img', { name: 'Crossbones' });
  }
  viewerButton(name: 'Mina' | 'Jun'): Locator {
    return this.page.getByRole('group', { name: 'Viewer' }).getByRole('button', { name });
  }
  nextStepButton(): Locator {
    return this.page.getByRole('button', { name: 'Next demo step' });
  }
  resetButton(): Locator {
    return this.page.getByRole('button', { name: 'Reset demo' });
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
  dontSendButton(within: Locator): Locator {
    return within.getByRole('button', { name: "Don't send this to Mina" });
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
  withheldList(): Locator {
    return this.page.getByRole('region', { name: 'Withheld list' });
  }

  // Step label and fonts
  stepLabel(): Locator {
    return this.page.getByTestId('step-label');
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
  stepResult(): Locator {
    return this.page.getByTestId('step-result');
  }

  /** Clicks "Next demo step" once and waits until the counter shows `step` of ten. */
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
  handoffBody(): Locator {
    return this.page.getByTestId('handoff-body');
  }

  // Needs you
  approvalCard(action: string): Locator {
    return this.page.getByRole('article', { name: `Approval ${action}` });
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

  // Layout checks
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
}
