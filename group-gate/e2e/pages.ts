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
  agentLane(person: Person): Locator {
    return this.page.getByText(`${person}'s agent (scripted demo agent)`);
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
    return this.gate().getByRole('button', { name: 'Try approval as agent' });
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
