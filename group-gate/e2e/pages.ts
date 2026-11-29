// GG-46. Every selector of the E2E suite lives in this file. Specs call these methods only.
import { expect, type Locator, type Page } from '@playwright/test';

export const FLAGGED = "I've used 90% of my session limit.";
export const NOTICE = 'Simulated, nothing left this browser';
export const ROWS = [
  'Report',
  'Slides',
  'Demo video',
  'Peer review',
  'Submission comment',
] as const;
export type Row = (typeof ROWS)[number];
export type Person = 'Ana' | 'Ben' | 'Chloe' | 'Dev';
export const STEP_COUNT = 9;

export class GroupGatePage {
  constructor(readonly page: Page) {}

  async open(): Promise<void> {
    await this.page.goto('/');
    await expect(this.title()).toBeVisible();
  }

  // Top bar
  title(): Locator {
    return this.page.getByRole('heading', { name: 'Group Gate' });
  }
  mark(): Locator {
    return this.page.getByRole('img', { name: 'Crossbones' });
  }
  async actAs(person: Person): Promise<void> {
    await this.page.getByLabel('Acting as').selectOption({ label: person });
  }
  scriptedNote(): Locator {
    return this.page.getByText('AI teammates are scripted in this demo');
  }
  people(): Locator {
    return this.page.getByRole('list', { name: 'Who is doing what' }).getByRole('listitem');
  }
  agentBadges(): Locator {
    return this.page.getByRole('list', { name: 'Who is doing what' }).getByTitle(/'s agent$/);
  }
  /** The gate state line above the tabs (360 px only). */
  gateBar(): Locator {
    return this.page.locator('.gg-gatebar');
  }

  // Tabs (360 px)
  tab(name: 'Rubric board' | 'Submission gate' | 'Ledger' | 'Act as an agent'): Locator {
    return this.page.getByRole('tab', { name });
  }
  tabs(): Locator {
    return this.page.getByRole('tab');
  }

  // Stepper
  nextButton(): Locator {
    return this.page.getByRole('button', { name: 'Next', exact: true });
  }
  async nextStep(done: number): Promise<void> {
    await this.nextButton().click();
    await expect(this.page.getByText(`Step ${done + 1} of ${STEP_COUNT + 1}`)).toBeVisible();
  }

  // Submission gate
  gate(): Locator {
    return this.page.getByRole('region', { name: 'Submission gate' });
  }
  gateState(): Locator {
    return this.gate().getByRole('status');
  }
  submitButton(): Locator {
    return this.gate().getByRole('button', { name: 'Submit', exact: true });
  }
  approveButton(): Locator {
    return this.gate().getByRole('button', { name: 'Approve', exact: true });
  }
  agentApproveButton(): Locator {
    return this.gate().getByRole('button', { name: 'Try to approve as an agent' });
  }
  quorumLabel(): Locator {
    return this.gate().getByText('3 of 4 approvals incl. leader');
  }
  count(n: number): Locator {
    return this.gate().getByText(`${n} of 4`, { exact: true });
  }
  avatar(person: Person): Locator {
    return this.gate()
      .getByRole('list', { name: 'Approvals' })
      .getByRole('listitem')
      .filter({ hasText: person });
  }
  fingerprint(): Locator {
    return this.gate().getByLabel(/^Fingerprint /);
  }
  blockers(): Locator {
    return this.gate().getByRole('list', { name: 'Blockers' }).getByRole('listitem');
  }
  blockerBadge(ruleId: string): Locator {
    return this.gate().getByRole('list', { name: 'Blockers' }).getByText(ruleId, { exact: true });
  }
  receipt(): Locator {
    return this.gate().getByText(/^lms-sim-/);
  }
  notice(): Locator {
    return this.gate().getByText(NOTICE);
  }
  refusal(ruleId: string): Locator {
    return this.page.getByRole('alert').getByText(ruleId, { exact: true });
  }
  deadline(): Locator {
    return this.gate().getByRole('timer');
  }

  // Rubric board
  board(): Locator {
    return this.page.getByRole('region', { name: 'Rubric board' });
  }
  row(name: Row): Locator {
    return this.board().getByRole('article', { name: `Rubric ${name}` });
  }
  notCounted(name: Row): Locator {
    return this.row(name).getByText('Not counted');
  }
  rowStatus(name: Row): Locator {
    return this.row(name).locator('[data-state]');
  }
  rowEvidence(name: Row): Locator {
    return this.row(name)
      .getByRole('list', { name: `Evidence for ${name}` })
      .getByRole('listitem');
  }
  async addLink(name: Row, url: string): Promise<void> {
    await this.row(name).getByLabel(`Evidence link for ${name}`).fill(url);
    await this.row(name)
      .getByRole('button', { name: `Add link for ${name}` })
      .click();
  }
  flaggedSentence(): Locator {
    return this.row('Submission comment').locator('mark');
  }
  metaBadge(): Locator {
    return this.row('Submission comment').getByText('META-01', { exact: true });
  }
  rewriteCount(n: number): Locator {
    return this.row('Submission comment').getByText(`Rewrite ${n} of 2`);
  }
  humanDecision(): Locator {
    return this.board().getByRole('group', { name: 'Human decision' });
  }
  claimBadge(): Locator {
    return this.board().getByRole('alert').getByText('CLAIM-01', { exact: true });
  }
  async editComment(text: string): Promise<void> {
    await this.row('Submission comment').getByRole('button', { name: 'Edit comment' }).click();
    await this.row('Submission comment').getByLabel('Edit comment text').fill(text);
    await this.row('Submission comment').getByRole('button', { name: 'Save edit' }).click();
  }

  // Layout checks
  /** True when the element is fully inside the first viewport, without scrolling. */
  async inFirstViewport(target: Locator): Promise<boolean> {
    const box = await target.boundingBox();
    const size = this.page.viewportSize();
    if (!box || !size) return false;
    return (
      box.y >= 0 &&
      box.y + box.height <= size.height &&
      box.x >= 0 &&
      box.x + box.width <= size.width
    );
  }
  async tabBoxes(): Promise<Array<{ name: string; x: number; y: number; w: number; h: number }>> {
    return this.page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[role='tab']")].map((el) => {
        const r = el.getBoundingClientRect();
        // The text itself must also fit inside its tab.
        return {
          name: el.textContent ?? '',
          x: r.x,
          y: r.y,
          w: r.width,
          h: r.height,
        };
      })
    );
  }
  /** Text overflow inside tabs: a tab whose text is wider than its box. */
  async tabsWithOverflowingText(): Promise<string[]> {
    return this.page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[role='tab']")]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.textContent ?? '')
    );
  }
  /** Tabs through the page and names every focused control that shows no focus outline. */
  async controlsWithoutFocusRing(): Promise<string[]> {
    const total = await this.page.evaluate(
      () =>
        document.querySelectorAll(
          "button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])"
        ).length
    );
    await this.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const missing: string[] = [];
    for (let i = 0; i < total; i++) {
      await this.page.keyboard.press('Tab');
      const info = await this.page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el);
        return {
          name: el.getAttribute('aria-label') ?? el.textContent ?? el.tagName,
          shown: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2,
        };
      });
      if (info && !info.shown) missing.push(info.name);
    }
    return missing;
  }

  async hasHorizontalScroll(): Promise<boolean> {
    return this.page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
  }
  /** Sizes of every visible button and tab, for the 44 px tap target check. */
  async tapTargetSizes(): Promise<Array<{ name: string; width: number; height: number }>> {
    return this.page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("button, [role='tab']")]
        .filter((el) => el.offsetParent !== null)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { name: el.textContent ?? '', width: r.width, height: r.height };
        })
    );
  }
  async focusAndActivate(target: Locator): Promise<void> {
    await target.focus();
    await this.page.keyboard.press('Enter');
  }
}
