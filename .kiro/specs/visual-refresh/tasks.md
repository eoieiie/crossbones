# Implementation Plan: Visual Refresh

## Overview

Restyle Duo Relay and Group Gate to the "review" direction: neutral surfaces, one accent per app, lines instead of cards, a shared app frame, status as icon-plus-word, and a shared approval box. All changes are presentation-layer. Core, adapters, ledger, policy, and MCP are untouched.

## Tasks

- [x] 1. Create `tokens.css` and trim app themes to accent-only
  - [x] 1.1 Create `skeleton/ui/src/tokens.css` with the full `:root` block from the design (all `--cb-*` surface, text, status, kept-back, type, spacing, radius, and frame tokens; no `--cb-accent` or `--cb-accent-text`)
    - Remove the `:root` block from `skeleton/ui/src/styles.css`; keep all structural/layout rules
    - _Requirements: VIS-01, VIS-02, VIS-15, VIS-17_
  - [x] 1.2 Rewrite `duo-relay/src/theme.css` to exactly two lines: `--cb-accent: #2f54c8` and `--cb-accent-text: #ffffff`; rewrite `group-gate/src/theme.css` to `--cb-accent: #0e7468` and `--cb-accent-text: #ffffff`; delete all other `--bone`, `--surface`, `--ink`, `--muted`, `--line`, `--status-*`, `--guard-*`, `--accent` aliases
    - _Requirements: VIS-02, VIS-17_
  - [x] 1.3 Update both `duo-relay/src/main.tsx` and `group-gate/src/main.tsx` to import `@crossbones/ui/tokens.css` before `@crossbones/ui/styles.css` and `./theme.css`
    - _Requirements: VIS-17_
  - [x]* 1.4 Write `skeleton/ui/src/tokens.test.ts`: check that `tokens.css` defines the exact hex values for `--cb-bg`, `--cb-subtle`, `--cb-line`, `--cb-text`, `--cb-muted`, the six status tokens, the two kept-back tokens, and the type/spacing/radius/frame tokens; verify no beige or terracotta hex appears under `duo-relay/src` or `group-gate/src`
    - **Property 2: Hex-color scan is consistent with the token/theme split**
    - **Validates: Requirements VIS-17**
  - [x]* 1.5 Write `skeleton/ui/src/hex-color.test.ts`: scan every `*.css` under `duo-relay/src` and `group-gate/src`; assert no hex color literal other than that app's `--cb-accent` and `--cb-accent-text` values is present; this is the Hex_Color_Test that fails the build on violation
    - **Property 2: Hex-color scan is consistent with the token/theme split**
    - **Validates: Requirements VIS-17**
  - [x]* 1.6 Write dual-theme render test in `skeleton/ui/src/components.test.tsx` (VIS-18): render one shared component (e.g., a button) under Duo Relay's accent and Group Gate's accent; assert the computed accent differs while every other token-derived style matches; also assert that mutating a token value changes both outputs identically
    - _Requirements: VIS-18_
  - Verification: `npm run check`; no E2E run needed at this step

- [ ] 2. Build `AppFrame` in `skeleton/ui` and wire it into Duo Relay
  - [x] 2.1 Create `skeleton/ui/src/components/AppFrame.tsx` implementing the `AppFrameProps` interface from the design: Top Bar (56 px, `--cb-topbar-height`), Navigation (232 px, `--cb-nav-width`, icon + label + tabular count per item, `--cb-subtle` background on selected item), main column (`max-width: var(--cb-main-max-width)` 860 px), Right Rail (320 px, `--cb-rail-width`); below 900 px the nav switches to `role="tablist"` row under the Top Bar via pure CSS
    - Export `AppFrameProps` from `skeleton/ui/src/index.ts`
    - _Requirements: VIS-11_
  - [x] 2.2 Create `skeleton/ui/src/components/ActivityStrip.tsx` (replace current stub): render one line per ledger event with who, what, and relative time; when `actorId` ends with `-agent`, format as `"<Name>'s AI"`
    - _Requirements: VIS-12_
  - [x] 2.3 Rewrite `duo-relay/src/App.tsx` to use `AppFrame`: pass `appName`, `personName` (viewer), nav items (Inbox, Drafts, Approvals, Rules, Ledger with counts), right rail (Needs You + Activity), and `recordMode` from `useRecordMode()` (stubbed to `false` until Task 10); remove the existing `<header className="duo-topbar">` and the top-level `<main className="cb-app">` wrapper; thread `children` through `AppFrame` (done outside Kiro, commit c56d096; the section links are Messages, Thread, Approvals and Rules, not the names in VIS-11)
    - _Requirements: VIS-11_
  - [x]* 2.4 Write `skeleton/ui/src/components/AppFrame.test.tsx`: assert Top Bar height 56 px, nav width 232 px attribute/style, main column `max-width` 860 px, rail width 320 px; assert nav renders Inbox/Drafts/Approvals/Rules/Ledger labels; at a simulated 390 px viewport, assert nav has `role="tablist"`
    - _Requirements: VIS-11_
  - [ ]* 2.5 Write `duo-relay/src/*.test.tsx` assertions for VIS-12: a rendered Activity line for an agent-caused event contains the string `"'s AI"` (e.g., `"Jun's AI"`) (not done as an app-level test; toActivity naming "Jun's AI" is covered by ActivityFeed.test.tsx (Kiro run 56))
    - _Requirements: VIS-12_
  - Verification: `npm run check`; run `duo-relay/e2e` suite; capture screenshots at 1440×900 and 390×844

- [ ] 3. Adopt `AppFrame` in Group Gate
  - [x] 3.1 Rewrite `group-gate/src/App.tsx` to use `AppFrame`: pass nav items (the five submission items Report, Slides, Demo video, Peer review, Submission comment as main-column nav), right rail (Approval Box + Activity); remove the existing top-bar and three-column layout; thread the rubric board and submission gate panel through the main column (done outside Kiro, commit f8d40f0)
    - _Requirements: VIS-11_
  - [ ]* 3.2 Extend `skeleton/ui/src/components/AppFrame.test.tsx` with a Group Gate rendering: assert the rail contains the text "Approvals n/3 · leader required" and Activity; at 390×844 simulated viewport, assert nav has `role="tablist"` (deferred: Group Gate in the frame is covered by its app tests and E2E, not by AppFrame.test.tsx)
    - _Requirements: VIS-11_
  - Verification: `npm run check`; run `group-gate/e2e` suite; capture screenshots at 1440×900 and 390×844

- [ ] 4. Replace `StatusDot` with `StatusTag` (icon + word column)
  - [x] 4.1 Create `skeleton/ui/src/components/StatusTag.tsx` implementing the `StatusTagProps` interface from the design; render one inline SVG icon and one word in a fixed-width column (`data-testid="status-tag"`); define the exhaustive `Workflow_Status → Status_Color, icon` mapping table; include a TypeScript `never`-exhaustiveness check in the `switch`
    - _Requirements: VIS-08_
  - [ ] 4.2 Add `toWorkflowStatus(state, extra?)` pure function to `skeleton/ui/src/labels.ts`; it maps `HandoffState` (`New | Accepted | Done | Declined`) plus optional read/changed context to `Workflow_Status` (deferred: StatusDot kept its API and maps the handoff state to a tone itself)
    - _Requirements: VIS-08_
  - [x] 4.3 Replace every `<StatusDot>` call site in `skeleton/ui/src/components/HandoffCard.tsx`, `duo-relay/src/screens/Thread.tsx`, `duo-relay/src/screens/NeedsYou.tsx`, `group-gate/src/screens/MemberLanes.tsx`, and `group-gate/src/screens/RubricBoard.tsx` with `<StatusTag status={toWorkflowStatus(...)} />`; remove any middle-dot–joined status sentence strings; move per-handoff detail phrases ("hasn't opened it") to `HandoffDetail` only (done outside Kiro as tone icons inside StatusDot instead of StatusTag call sites, commit 9a3d03c)
    - _Requirements: VIS-06, VIS-08_
  - [x]* 4.4 Write `skeleton/ui/src/components/StatusTag.test.tsx`: assert each of the six `Status_Label` values renders exactly one `data-testid="status-tag"` element; assert no middle-dot sentence string appears in row output; assert "hasn't opened it" is absent from list-row renders and present in `HandoffDetail` (by Kiro, run 56)
    - _Requirements: VIS-08_
  - [ ]* 4.5 Write property test `PROP-VIS-02-01` in `skeleton/ui/src/labels.test.tsx` using fast-check: for all `HandoffState` values passed through `toWorkflowStatus` and then through the status-color/icon lookup, assert the result is one of the six fixed rows in the design table and no input returns undefined or a multi-color result (100+ runs) (deferred: not written)
    - **Property 1: Every status maps to exactly one fixed color and icon**
    - **Validates: Requirements VIS-02, VIS-06, VIS-08**
  - Verification: `npm run check`; run both E2E suites; captures at 1440×900 and 390×844

- [ ] 5. Enforce one Primary Button per view and button hierarchy from tokens
  - [x] 5.1 Audit and update `skeleton/ui/src/styles.css`: ensure `.cb-btn` (secondary/outlined) uses `border: 1px solid var(--cb-line)` and `background: transparent`; ensure `.cb-btn-primary` uses `background: var(--cb-accent)` and `color: var(--cb-accent-text)`; ensure both share the same `min-height: 44px` and `font: inherit` rules; remove any per-button color literals (styles from tokens by Kiro, run 53)
    - _Requirements: VIS-09_
  - [ ] 5.2 Audit each view that currently renders more than one `.cb-btn-primary`; in `duo-relay/src/screens/NeedsYou.tsx` ensure at most one primary button is visible per card at a time (approve-or-run is already one, but reject is secondary — verify); in `group-gate/src/screens/SubmissionGatePanel.tsx` keep only the Submit/Approve button as primary; convert any extra filled buttons to outlined secondary (deferred: outside the recording view the demo stepper's Next is a second filled button)
    - _Requirements: VIS-09_
  - [ ]* 5.3 Write `skeleton/ui/src/components.test.tsx` assertion for VIS-09: for each rendered view, assert at most one `.cb-btn-primary` is present; assert all `.cb-btn` elements share the same `min-height` (partly: equal widths and heights are checked in DUO-15 and the VIS-14 E2E test; no per-view count)
    - _Requirements: VIS-09_
  - Verification: `npm run check`; run both E2E suites; captures at 1440×900 and 390×844

- [ ] 6. Kept-back highlight and Keep Back selection mode
  - [x] 6.1 Create `skeleton/ui/src/components/KeepBack.tsx` implementing `KeepBackButtonProps` and `SelectionModeProps` from the design: `KeepBackButton` is a visible secondary button with a lock icon and label "Keep back" in every draft footer (never hover-only); `SelectionMode` renders each sentence as a checkbox; `onConfirm` receives the array of selected sentence IDs
    - _Requirements: VIS-14_
  - [x] 6.2 Rewrite `duo-relay/src/screens/DraftsPanel.tsx` to use `KeepBackButton` and `SelectionMode` in place of the per-sentence inline `<Sentence>` icon button; the `onConfirm` callback passes the selected sentences to the existing `onDontSend` flow unchanged; every icon-only button in this flow must carry `title` and `aria-label` (done outside Kiro, commit 4e0cece)
    - _Requirements: VIS-13, VIS-14_
  - [ ] 6.3 Update `skeleton/ui/src/components/WithheldList.tsx` to render each `Kept_Back_Sentence` with `background: var(--cb-kept-bg)`, lock icon, and `border-bottom: 1px solid var(--cb-kept-line)`; remove any `text-decoration: line-through` from withheld sentence elements in `DraftsPanel.tsx` (deferred: the kept-back highlight is rendered in DraftsPanel; WithheldList is not used by the apps)
    - _Requirements: VIS-13_
  - [x]* 6.4 Write `skeleton/ui/src/components/KeepBack.test.tsx`: assert `KeepBackButton` is present in a default (non-hover) render; assert activating it opens `SelectionMode` with one checkbox per sentence; assert confirming calls `onConfirm` with the selected IDs; assert icon-only buttons have both `title` and `aria-label`
    - _Requirements: VIS-14_
  - [ ]* 6.5 Write `skeleton/ui/src/components/WithheldList.test.tsx` assertions for VIS-13: a kept-back sentence node has `--cb-kept-bg` background token, a lock icon, a bottom-line style using `--cb-kept-line`; assert no `text-decoration: line-through` anywhere in rendered output (deferred with 6.3)
    - _Requirements: VIS-13_
  - Verification: `npm run check`; run `duo-relay/e2e` suite; captures at 1440×900 and 390×844

- [ ] 7. Remove helper sentences, empty-state sentences, and pill shapes
  - [x] 7.1 Remove all `Helper_Sentence` strings from both apps: delete occurrences of "Keep a sentence from …", "… appear here.", "Nothing to approve.", "Nothing kept back", "Each student's AI agent is scripted in this demo.", "Sends to Simulated LMS …" from all screen and component files; replace empty sections with a count of `0` or hide the section; keep the `Approval_Rule_Line` only inside `ApprovalBox` (done outside Kiro, commits d7d56a0 and 719970d; the simulated-connector disclosure and "Nothing needs you right now." stay (VIS-05 exceptions))
    - Files to scan and edit: `duo-relay/src/screens/DraftsPanel.tsx`, `duo-relay/src/screens/NeedsYou.tsx`, `group-gate/src/screens/SubmissionGatePanel.tsx`, `group-gate/src/screens/MemberLanes.tsx`, `group-gate/src/screens/RubricBoard.tsx`, any other component file containing the listed strings
    - _Requirements: VIS-05_
  - [x] 7.2 Remove pill-shaped `<span className="cb-chip">` and similar badge elements used for non-status metadata across both apps; ensure the scripted-demo disclosure renders as one `<span>` with class `cb-demo-label` (plain text, no pill) in the Top Bar only (done outside Kiro, commits 4e0cece, d7d56a0, db9469b)
    - _Requirements: VIS-06, VIS-07_
  - [x]* 7.3 Write component tests for VIS-05 in `duo-relay/src/*.test.tsx` and `group-gate/src/*.test.tsx`: assert none of the listed Helper_Sentences appear in rendered output; assert the Approval_Rule_Line is present under `ApprovalBox` and absent elsewhere (done outside Kiro: VIS-05 tests in story-clarity.test.tsx, show-value.test.tsx and the clarity E2E spec)
    - _Requirements: VIS-05_
  - [ ]* 7.4 Write component tests for VIS-06 and VIS-07: assert only `data-testid="status-tag"` elements carry pill-shaped styling; assert all other metadata renders as plain text nodes; assert Top Bar shows "Scripted demo" as plain text without a pill class while the demo runs (partly: VIS-07 is checked in DUO-19, DUO-74, GG-39 and GG-89; no VIS-06 test)
    - _Requirements: VIS-06, VIS-07_
  - Verification: `npm run check`; run both E2E suites; captures at 1440×900 and 390×844

- [ ] 8. Build shared `ApprovalBox` and wire into both apps; phone fit
  - [x] 8.1 Create `skeleton/ui/src/components/ApprovalBox.tsx` implementing `ApprovalBoxProps` and `ApprovalCheck` from the design: render title, full content, checks list (one icon + one line each), the `Approval_Rule_Line`, and two equal-width buttons — `Secondary_Button` (outlined) and `Primary_Button` (filled accent); accept `secondaryLabel` / `primaryLabel` props
    - Export `ApprovalBox` and its prop types from `skeleton/ui/src/index.ts`
    - _Requirements: VIS-19_
  - [ ] 8.2 Replace `skeleton/ui/src/components/ApprovalCard.tsx` usage in `duo-relay/src/screens/NeedsYou.tsx` with `ApprovalBox`: pass `secondaryLabel="Request changes"`, `primaryLabel="Approve and send"`, checks for "Read in full", "Nothing private", "Waiting for approval"; keep all `onApprove` / `onReject` callbacks unchanged (partly, outside Kiro (dea422d): the box shows no check list and keeps the Reject/Approve labels)
    - _Requirements: VIS-19_
  - [ ] 8.3 Replace the Group Gate submission gate approval UI in `group-gate/src/screens/SubmissionGatePanel.tsx` with `ApprovalBox`: pass `secondaryLabel="Reject"`, `primaryLabel="Submit"`, checks including "Approvals n/3"; ensure the rail summary shows "Approvals n/3 · leader required" (deferred: Group Gate keeps its own gate panel, laid out by the same rules)
    - _Requirements: VIS-11, VIS-19_
  - [x]* 8.4 Write `skeleton/ui/src/components/ApprovalBox.test.tsx` for VIS-19: assert the component renders the full content text, one check line per `ApprovalCheck`, the `Approval_Rule_Line`, and two buttons labelled as supplied; assert both buttons share the same `width` (by Kiro, run 56)
    - _Requirements: VIS-19_
  - [ ]* 8.5 Write `duo-relay/src/*.test.tsx` phone-fit assertion for VIS-20: render the Duo Relay approval component at 390 px width; assert the total rendered height of the approval area including both buttons is ≤860 px (deferred: measured by hand at 390x844 (717 px), no automated test)
    - _Requirements: VIS-20_
  - Verification: `npm run check`; run both E2E suites with Playwright at 390×844 and 1440×900; capture approval screenshots

- [ ] 9. Create shared icon set; remove robot face
  - [x] 9.1 Create `skeleton/ui/src/icons/` directory and `skeleton/ui/src/icons/Icon.tsx`: one `Icon` component rendering inline SVG at 16 px for the closed `IconName` union (`pencil`, `clock`, `check`, `alert`, `lock`, `inbox`, `drafts`, `approvals`, `rules`, `ledger`, `read`, `private`, `waiting`, `quorum`); no imported icon library; no robot-face glyph
    - Export `Icon` and `IconName` from `skeleton/ui/src/index.ts`
    - _Requirements: VIS-16_
  - [x] 9.2 Replace the existing robot-face SVG in `skeleton/ui/src/components/AgentConsole.tsx` (and the equivalent in `duo-relay/src/screens/AgentConsole.tsx` if present) with a plain `<Icon name="pencil" />` or an "AI" text badge; replace any other robot-face glyphs found in both apps (done outside Kiro, commits dea422d and 719970d)
    - _Requirements: VIS-16_
  - [ ] 9.3 Update all components that accepted a size or type scale argument (`AppFrame.tsx`, `StatusTag.tsx`, `KeepBack.tsx`, `ApprovalBox.tsx`, `WithheldList.tsx`, `ActivityStrip.tsx`) to use `<Icon>` from the shared set; add `font-variant-numeric: tabular-nums` to count-bearing elements (nav counts, approval count line) in `skeleton/ui/src/styles.css` (partly: status icons use the shared Icon (9a3d03c); other components keep their own SVG)
    - _Requirements: VIS-15, VIS-16_
  - [x]* 9.4 Write `skeleton/ui/src/icons/Icon.test.tsx` for VIS-16: assert the component renders for each name in `IconName` at the default 16 px size; assert no robot-face icon or glyph appears in the rendered output of either app's `AgentConsole` (by Kiro, run 56)
    - _Requirements: VIS-16_
  - [x]* 9.5 Write `skeleton/ui/src/tokens.test.ts` assertions for VIS-15: assert the `tokens.css` font-size declarations include only 12 px, 14 px, 16 px, 20 px; assert `line-height: 1.5` and weights 400/600 are present; assert the `styles.css` count rule includes `font-variant-numeric: tabular-nums` (by Kiro, run 53)
    - _Requirements: VIS-15_
  - Verification: `npm run check`; run both E2E suites; captures at 1440×900 and 390×844

- [ ] 10. Implement `useRecordMode` hook and wire into both apps
  - [x] 10.1 Create `skeleton/ui/src/record.ts` exporting `useRecordMode()`: returns `{ active: boolean; onKeyDown }` where `active` is true only when `location.search` contains `record=1` (any other value including `record=0` or `record=2` is inactive); `onKeyDown` calls `ArrowRight` → `onNext`, `ArrowLeft` → `onBack` (callbacks injected by the caller) (by Kiro, run 58; renamed to attachArrowKeys outside Kiro, a402b4a)
    - _Requirements: VIS-10_
  - [x] 10.2 Update `duo-relay/src/App.tsx` to call `useRecordMode()`; when `active` is true: do not render `DemoStepper`, `TryToGetPastIt`, or the `ProofSwitch`; pass `recordMode={active}` to `AppFrame` so the `Scripted_Demo_Label` still shows; attach `onKeyDown` to the root element via `useEffect` with `window.addEventListener('keydown', ...)`
    - _Requirements: VIS-10_
  - [x] 10.3 Apply the same `useRecordMode()` wiring to `group-gate/src/App.tsx`
    - _Requirements: VIS-10_
  - [ ]* 10.4 Write `skeleton/ui/src/record.test.ts` for VIS-10: assert `useRecordMode` returns `active: true` only for `?record=1`; assert it returns `active: false` for no param, `?record=0`, `?record=2`, `?record=`; assert `ArrowRight` fires the `onNext` callback and `ArrowLeft` fires `onBack`; assert the DOM with `active: false` matches a pre-feature snapshot byte-for-byte (by Kiro, run 58, without the snapshot test)
    - _Requirements: VIS-10_
  - Verification: `npm run check`; run both E2E suites with `?record=1`; captures at 1440×900 and 390×844

- [ ] 11. Update E2E selectors and captures; run the full check
  - [x] 11.1 Update `duo-relay/e2e/pages.ts` and `group-gate/e2e/pages.ts` (or equivalent page-object helpers): replace any selectors that referenced removed class names (`.cb-card`, `.duo-topbar`, `StatusDot`-based selectors, pill class names) with the new `data-testid` values (`status-tag`, `AppFrame` section roles, `ApprovalBox` test IDs); update any hard-coded label strings that changed (e.g. demo disclosure text) (done outside Kiro across the refresh commits)
    - _Requirements: VIS-01 through VIS-20_
  - [ ] 11.2 Add new Playwright spec files: (partly: no new spec files; VIS-10 and VIS-14 E2E tests were added to the existing spec files (a402b4a, 4e0cece))
    - `duo-relay/e2e/frame.spec.ts`: Top Bar 56 px, nav 232 px, main ≤860 px, rail 320 px; nav row at 390×844
    - `duo-relay/e2e/keep-back.spec.ts`: Keep Back button visible in default state; selection mode opens on click; confirming adds the rule
    - `duo-relay/e2e/approval.spec.ts`: approval renders full content, checks, rule line, two equal-width buttons; at 390×844 total approval height ≤860 px
    - `duo-relay/e2e/record.spec.ts`: with `?record=1`, stepper bar / Try-to-get-past-it / Show-proof switch absent, Scripted_Demo_Label present, arrow keys advance/revert story
    - `group-gate/e2e/frame.spec.ts`: same frame dimensions; "Approvals n/3 · leader required" in rail; nav row at 390×844
    - `group-gate/e2e/approval.spec.ts`: Group Gate approval box renders with "Reject" and "Submit" buttons
    - `group-gate/e2e/record.spec.ts`: same record-mode assertions as duo-relay
    - _Requirements: VIS-07, VIS-10, VIS-11, VIS-14, VIS-19, VIS-20_
  - [x] 11.3 Run `npm run check` in `skeleton/`, `duo-relay/`, and `group-gate/`; fix any TypeScript errors, lint violations, or failing unit/property tests introduced during the refactor; run `npm run e2e` in both apps and collect full-page screenshots at 1440×900 and 390×844 for each new spec (done outside Kiro: npm run check and both E2E suites green; captures in the submission folder)
    - Verification: `npm run check` exits 0 for all packages; `npm run e2e` exits 0 for both apps

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references its VIS IDs for traceability; no business logic (core, adapters, ledger, MCP) is modified at any step
- Property tests in Tasks 1 and 4 use fast-check; add it as a devDependency to `skeleton/ui/package.json` if not already present
- Checkpoints after Tasks 3, 7, and 10 are good natural pause points before the E2E pass
- The Hex_Color_Test (Task 1.5) must remain green at every subsequent step — a hex literal accidentally introduced in later tasks will cause a build failure immediately on `npm run check`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3"] },
    { "id": 2, "tasks": ["1.4", "1.5", "1.6"] },
    { "id": 3, "tasks": ["2.1", "2.2"] },
    { "id": 4, "tasks": ["2.3"] },
    { "id": 5, "tasks": ["2.4", "2.5"] },
    { "id": 6, "tasks": ["3.1"] },
    { "id": 7, "tasks": ["3.2"] },
    { "id": 8, "tasks": ["4.1", "4.2"] },
    { "id": 9, "tasks": ["4.3"] },
    { "id": 10, "tasks": ["4.4", "4.5"] },
    { "id": 11, "tasks": ["5.1"] },
    { "id": 12, "tasks": ["5.2"] },
    { "id": 13, "tasks": ["5.3"] },
    { "id": 14, "tasks": ["6.1"] },
    { "id": 15, "tasks": ["6.2", "6.3"] },
    { "id": 16, "tasks": ["6.4", "6.5"] },
    { "id": 17, "tasks": ["7.1"] },
    { "id": 18, "tasks": ["7.2"] },
    { "id": 19, "tasks": ["7.3", "7.4"] },
    { "id": 20, "tasks": ["8.1"] },
    { "id": 21, "tasks": ["8.2", "8.3"] },
    { "id": 22, "tasks": ["8.4", "8.5"] },
    { "id": 23, "tasks": ["9.1"] },
    { "id": 24, "tasks": ["9.2"] },
    { "id": 25, "tasks": ["9.3"] },
    { "id": 26, "tasks": ["9.4", "9.5"] },
    { "id": 27, "tasks": ["10.1"] },
    { "id": 28, "tasks": ["10.2", "10.3"] },
    { "id": 29, "tasks": ["10.4"] },
    { "id": 30, "tasks": ["11.1"] },
    { "id": 31, "tasks": ["11.2"] },
    { "id": 32, "tasks": ["11.3"] }
  ]
}
```
