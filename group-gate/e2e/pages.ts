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
export type Person = 'Ana' | 'Ben' | 'Chloe' | 'Theo';
export const STEP_COUNT = 9;
export const SUBTITLE =
  'Four students, four AIs. Nothing is submitted until three of you, including the leader, approve the same final version.';

export class GroupGatePage {
  constructor(readonly page: Page) {}

  /** UIL-11. Proof is on by default here, so the specs can read rule IDs and hashes. Pass `{ proof: false }` for the default product view. */
  async open(opts: { proof?: boolean } = {}): Promise<void> {
    await this.page.goto(opts.proof === false ? '/' : '/?proof=1');
    await expect(this.title()).toBeVisible();
  }
  /** UIL-11. The page text without closed "Details" disclosures (a receipt id is labelled and closed there). */
  async textWithoutDetails(): Promise<string> {
    return this.page.locator('main').evaluate((el) => {
      const copy = el.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('details').forEach((d) => d.remove());
      return copy.textContent ?? '';
    });
  }
  submissionVersionLabel(): Locator {
    return this.page.getByText(/^Submission version [0-9a-f]{8}$/);
  }
  agentRefusal(): Locator {
    return this.page.getByTestId('agent-refusal');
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

  // Top bar
  title(): Locator {
    return this.page.getByRole('heading', { name: 'Group Gate' });
  }
  mark(): Locator {
    return this.page.getByRole('img', { name: 'Crossbones' });
  }
  async actAs(person: Person): Promise<void> {
    // UIL-20: segmented buttons at 900 px and wider, a dropdown below.
    const group = this.page.getByRole('group', { name: 'Viewing as' });
    if (await group.isVisible()) await group.getByRole('button', { name: person }).click();
    else
      await this.page.getByRole('combobox', { name: 'Viewing as' }).selectOption({ label: person });
  }
  /** GG-80. The person "Viewing as" shows now: the pressed button (wide) or the selected option. */
  async expectActingAs(person: Person): Promise<void> {
    const group = this.page.getByRole('group', { name: 'Viewing as' });
    if (await group.isVisible()) {
      await expect(group.getByRole('button', { name: person })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    } else {
      await expect(this.page.getByRole('combobox', { name: 'Viewing as' })).toHaveValue(
        person.toLowerCase()
      );
    }
  }
  /** UIL-13. The card that is highlighted right now. */
  flashing(): Locator {
    return this.page.locator('[data-flash="true"]');
  }
  /** UIL-27. The card most recently highlighted; the attribute persists. */
  focused(): Locator {
    return this.page.locator('[data-last-focus="true"]');
  }
  focusedCard(key: 'board' | 'gate'): Locator {
    return this.page.locator(`[data-focus-key="${key}"][data-last-focus="true"]`);
  }
  recap(): Locator {
    return this.page.getByRole('region', { name: 'What this story proved' });
  }
  /** UIL-13. The highlighted card with this focus key. */
  flashingCard(key: 'board' | 'gate'): Locator {
    return this.page.locator(`[data-focus-key="${key}"][data-flash="true"]`);
  }
  recapItems(): Locator {
    return this.recap().getByRole('listitem');
  }
  recapLink(name: string): Locator {
    return this.recap().getByRole('link', { name });
  }
  /** VIS-07. The one plain-text disclosure in the top bar. */
  scriptedLabel(): Locator {
    return this.page.getByRole('banner').getByText('Scripted demo', { exact: true });
  }
  scriptedNote(): Locator {
    return this.page.getByText("Each student's AI agent is scripted in this demo.");
  }
  subtitle(): Locator {
    return this.page.getByTestId('subtitle');
  }
  people(): Locator {
    return this.page.getByRole('list', { name: 'Who is doing what' }).getByRole('listitem');
  }
  agentBadges(): Locator {
    return this.page.locator('.gg-agent-chip');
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
  backButton(): Locator {
    return this.page.getByRole('button', { name: 'Back', exact: true });
  }
  resetButton(): Locator {
    return this.page.getByRole('button', { name: 'Reset', exact: true });
  }
  stepper(): Locator {
    return this.page.getByRole('region', { name: 'Demo steps' });
  }
  stepCaption(): Locator {
    return this.page.getByTestId('step-caption');
  }
  async nextStep(done: number): Promise<void> {
    await this.nextButton().click();
    await expect(this.page.getByText(`Step ${done} of ${STEP_COUNT}`)).toBeVisible();
  }
  /** Width x height of Back, Next and Reset. */
  async stepperButtonSizes(): Promise<string[]> {
    return this.stepper()
      .locator('.cb-stepper-buttons button')
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return `${Math.round(r.width)}x${Math.round(r.height)}`;
        })
      );
  }
  /** True when the stepper starts above the people row and the board (under the header). */
  async stepperIsUnderHeader(): Promise<boolean> {
    const step = (await this.stepper().boundingBox())?.y ?? Number.POSITIVE_INFINITY;
    const people = (await this.people().first().boundingBox())?.y ?? 0;
    return step < people;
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
  /** Demo-only: lives in the "Act as an agent" console, not in the gate. */
  agentApproveButton(): Locator {
    return this.page
      .getByRole('region', { name: 'Act as an agent' })
      .getByRole('button', { name: 'Try to approve as an agent' });
  }
  /** Must stay empty: the demo-only control does not belong in the gate. */
  agentApproveInGate(): Locator {
    return this.gate().getByRole('button', { name: 'Try to approve as an agent' });
  }
  agentConsole(): Locator {
    return this.page.getByRole('region', { name: 'Act as an agent' });
  }
  /** The one counter line, for example "Approvals 0/3 · leader required". */
  quorumLabel(): Locator {
    return this.gate().getByText(/^Approvals .*leader required/);
  }
  /** GG-70: `met` is true once the quorum including the leader is in. */
  count(n: number, met = false): Locator {
    const text =
      n > 3
        ? `Approvals ${n} (3 needed) · leader required`
        : met
          ? `Approvals ${n}/3 · leader approved`
          : `Approvals ${n}/3 · leader required`;
    return this.gate().getByText(text, { exact: true });
  }
  avatar(person: Person): Locator {
    return this.gate()
      .getByRole('list', { name: 'Approvals' })
      .getByRole('listitem')
      .filter({ hasText: person });
  }
  /** GG-72. The hint under the blocker list while Approve is off for a blocker. */
  fixFirstHint(): Locator {
    return this.gate().getByText('Fix the items above first');
  }
  /** GG-75. Width and vertical centre of the name, role and status of one approvals row. */
  async approvalRowParts(person: Person): Promise<Array<{ field: string; mid: number }>> {
    return this.avatar(person).evaluate((li) =>
      ['.gg-name', '.gg-role', '.cb-status'].map((sel) => {
        const r = (li.querySelector(sel) as HTMLElement).getBoundingClientRect();
        return { field: sel, mid: r.top + r.height / 2 };
      })
    );
  }
  /** GG-76. Lane status elements whose text is cut off (wider than the box, or an ellipsis). */
  async cutOffLaneTexts(): Promise<string[]> {
    return this.page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.gg-person-task span')]
        .filter(
          (el) =>
            el.scrollWidth > el.clientWidth + 1 ||
            getComputedStyle(el).textOverflow === 'ellipsis' ||
            getComputedStyle(el).whiteSpace === 'nowrap'
        )
        .map((el) => el.textContent ?? '')
    );
  }
  /** GG-77. Width of the "Ask agent to rewrite" and "Edit comment" buttons. */
  async commentButtonWidths(): Promise<{ ask: number; edit: number }> {
    const row = this.row('Submission comment');
    const ask = await row.getByRole('button', { name: 'Ask agent to rewrite' }).boundingBox();
    const edit = await row.getByRole('button', { name: 'Edit comment' }).boundingBox();
    return { ask: Math.round(ask?.width ?? -1), edit: Math.round(edit?.width ?? -2) };
  }
  fingerprint(): Locator {
    return this.gate().getByText(/^Submission version [0-9a-f]{8}$/);
  }
  blockers(): Locator {
    return this.gate().getByRole('list', { name: "Can't submit yet" }).getByRole('listitem');
  }
  blockerBadge(ruleId: string): Locator {
    return this.gate()
      .getByRole('list', { name: "Can't submit yet" })
      .getByText(ruleId, { exact: true });
  }
  /** The neutral chip shown once the gate is Submitted. */
  infoChip(): Locator {
    return this.gate().locator('[data-tone="info"]');
  }
  /** Rule chips inside the Submission version card. It must hold only the fingerprint. */
  bundleRuleChips(): Locator {
    return this.gate()
      .getByText('Submission version')
      .locator('xpath=ancestor::div[contains(@class,"cb-card")]')
      .locator('.cb-rule');
  }
  /** Text that must be gone from the gate panel. */
  gateText(text: string | RegExp): Locator {
    return this.gate().getByText(text);
  }
  cantSubmitHeading(): Locator {
    return this.gate().getByRole('heading', { name: "Can't submit yet" });
  }
  sendsToLine(): Locator {
    return this.gate().getByText('Sends to Simulated LMS. Nothing leaves this browser.');
  }
  /** Receipt chips (EVID-07) anywhere on the page. */
  receiptChips(): Locator {
    return this.page.locator('[data-tone="done"]', { hasText: 'EVID-07' });
  }
  /** True when the gate bar shows lock, state word and counter on one line. */
  async gateBarIsOneLine(): Promise<boolean> {
    return this.gateBar().evaluate((bar) => {
      const kids = [...bar.children] as HTMLElement[];
      const mids = kids.map((k) => {
        const r = k.getBoundingClientRect();
        return r.top + r.height / 2;
      });
      const sameRow = Math.max(...mids) - Math.min(...mids) < 6;
      const oneLineEach = kids.every((k) => {
        if (k.tagName.toLowerCase() === 'svg') return true;
        const range = document.createRange();
        range.selectNodeContents(k);
        return new Set([...range.getClientRects()].map((q) => Math.round(q.top))).size <= 1;
      });
      return sameRow && oneLineEach;
    });
  }
  receiptDetails(): Locator {
    return this.gate().locator('details');
  }
  async openReceiptDetails(): Promise<void> {
    await this.receiptDetails().locator('summary').click();
  }
  /** The receipt id, behind "Details". */
  receipt(): Locator {
    return this.receiptDetails().getByText(/^lms-sim-/);
  }
  notice(): Locator {
    return this.gate().getByText(NOTICE);
  }
  /** The agent refusal, attached to the person whose agent tried. */
  refusal(person: Person): Locator {
    return this.avatar(person).getByTestId('agent-refusal');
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
  /** The line under the app name. */
  async counterLines(): Promise<number> {
    return this.gate().getByLabel('Approved count').count();
  }
  rowStatus(name: Row): Locator {
    return this.row(name).locator('[data-status]');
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
    return this.row('Submission comment').getByRole('alert').getByText('CLAIM-01', { exact: true });
  }
  async editComment(text: string): Promise<void> {
    await this.row('Submission comment').getByRole('button', { name: 'Edit comment' }).click();
    await this.row('Submission comment').getByLabel('Edit comment text').fill(text);
    await this.row('Submission comment').getByRole('button', { name: 'Save edit' }).click();
  }

  // Layout checks
  /** UIL-08. Width, height and line count of the label of Back, Next and Reset. */
  async stepperButtonLabels(): Promise<
    Array<{ label: string; w: number; h: number; lines: number }>
  > {
    return this.stepper()
      .locator('.cb-stepper-buttons button')
      .evaluateAll((els) =>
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
  text(value: string): Locator {
    return this.page.getByText(value);
  }
  /** GG-85. The struck and the inserted words of the submission comment. */
  commentStruck(): Locator {
    return this.page.getByLabel('Submission comment text').locator('del');
  }
  commentInserted(): Locator {
    return this.page.getByLabel('Submission comment text').locator('ins');
  }
  /** GG-85, GG-88. One row of the approvals list. */
  approvalRow(person: 'ana' | 'ben' | 'chloe' | 'theo'): Locator {
    return this.page.locator(`[data-person="${person}"].gg-avatar`);
  }
  /** GG-88. The padlock in the gate card. */
  gateLock(): Locator {
    return this.page.locator('.cb-card .gg-lock');
  }
  /** GG-90. The agent chips next to the people. */
  agentChips(): Locator {
    return this.page.locator('.gg-agent-chip');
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
  /** GG-96. Status line and change-count line of one approvals row. */
  approvalStatus(person: 'ana' | 'ben' | 'chloe' | 'theo'): Locator {
    return this.approvalRow(person).getByTestId('row-status');
  }
  approvalNote(person: 'ana' | 'ben' | 'chloe' | 'theo'): Locator {
    return this.approvalRow(person).getByTestId('row-note');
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
  /** GG-96. Both lines of one row measured in the same frame: status height, and note top minus status bottom. */
  async approvalLines(
    person: 'ana' | 'ben' | 'chloe' | 'theo'
  ): Promise<{ statusHeight: number; gap: number }> {
    return this.approvalRow(person).evaluate((li) => {
      const s = li.querySelector('[data-testid="row-status"]')?.getBoundingClientRect();
      const n = li.querySelector('[data-testid="row-note"]')?.getBoundingClientRect();
      return { statusHeight: s?.height ?? 99, gap: (n?.top ?? 0) - (s?.bottom ?? 0) };
    });
  }
}
