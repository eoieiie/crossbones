# Implementation Plan: Group Gate

## Overview

Group Gate is built as the app template plus `app.config.ts`, a few screens, a scripted demo story, a simulated LMS connector and Playwright tests. Language is TypeScript (Node 20+, Vite, React, Vitest, fast-check, Playwright). No core logic is re-implemented (GG-06). Every task below is unstarted until its verification command is run and passes. Each test name starts with its rule ID, and property tests are named `PROP-GG-0N`.

## Tasks

- [x] 1. Scaffold the app from the template
  - Run `node scripts/new-app.mjs group-gate` from the repo root to create `group-gate/` from `skeleton/app-template`
  - Confirm the workspace registration in the root `package.json` and that `group-gate` has `dev`, `build` and `local` scripts
  - Do not edit `skeleton/` in this task
  - _Requirements: GG-01, GG-06, TMPL-07_
  - Verification: `npm run check` (typecheck and tests still pass with the new app present)

- [x] 2. App config and seeded workspace
  - [x] 2.1 Write `group-gate/app.config.ts`
    - People Ana (`role: 'leader'`), Ben, Chloe, Theo, each with one agent
    - Action `submit_to_lms` with `{ type: 'quorum', k: 3, n: 4, requiredRole: 'leader' }`
    - Action `email_professor` with `{ type: 'list', principals: ['ana'] }`
    - Private topics: home addresses, student ID numbers, phone numbers
    - One disclosure rule from Theo to the group with topic "part-time job schedule"
    - Data only, no logic
    - _Requirements: GG-02, GG-03, GG-04, GG-05, CONFIG-02, CONFIG-03, CONFIG-04, POLICY-04, POLICY-05_
    - Verification: `npm run check`

  - [x] 2.2 Write config tests in `group-gate/app.config.test.ts`
    - Tests named `GG-02: four people with one agent each and Ana as leader`, `GG-03: submit_to_lms is quorum 3 of 4 requiring leader and email_professor is approved by the leader`, `GG-04: private topics are defined`, `GG-05: Theo to group disclosure rule for part-time job schedule is seeded`
    - Load the config through the adapters config validator and assert it passes
    - _Requirements: GG-02, GG-03, GG-04, GG-05, CONFIG-06_
    - Verification: `npx vitest run group-gate/app.config.test.ts`

  - [x] 2.3 Write `group-gate/demo/seed.ts`
    - Build the seeded ledger through core event-draft functions, never hand-written ledger JSON
    - Five rubric handoffs (Report, Slides, Demo video, Peer review, Submission comment) with owners
    - A `submit_to_lms` action intent with a bundle hash
    - Submission comment body containing "I've used 90% of my session limit."
    - An ISO `Deadline` constant
    - Reuse the template seed's structure
    - _Requirements: GG-07, GG-08, GG-13, GG-28, DEMO-05_
    - Verification: `npm run check`

  - [x] 2.4 Write seed tests in `group-gate/demo/seed.test.ts`
    - Tests named `GG-07: seeded workspace has submit_to_lms gate closed`, `GG-08: seeded Submission comment contains the META-flagged sentence`, `GG-13: seeded rubric lists the five rows with owners`, `LEDG-01: seeded ledger chain verifies`
    - _Requirements: GG-07, GG-08, GG-13, LEDG-01_
    - Verification: `npx vitest run group-gate/demo/seed.test.ts`

- [x] 3. App-owned logic and facade read
  - [x] 3.1 Write `group-gate/src/countdown.ts`
    - Pure `remainingTime(now: number, deadlineIso: string)` returning `{ days, hours, minutes }` or `'past'`
    - A display formatter for the Deadline using `Intl.DateTimeFormat` with no explicit `timeZone`
    - No I/O, the clock value is passed in
    - _Requirements: GG-28, GG-29, GG-30_
    - Verification: `npm run check`

  - [x] 3.2 Write countdown unit tests and PROP-GG-07 in `group-gate/src/countdown.test.ts`
    - Unit tests `GG-29: remaining time shows days hours minutes before the deadline`, `GG-30: shows Past deadline at and after the deadline`, `GG-28: deadline is formatted without a fixed time zone`
    - **Property 7: Deadline countdown is a pure, consistent function of now and the deadline**
    - `PROP-GG-07: countdown decomposes consistently and past deadline label is exact` (fast-check, at least 100 runs)
    - **Validates: GG-28, GG-29, GG-30**
    - Verification: `npx vitest run group-gate/src/countdown.test.ts`

  - [x] 3.3 Write `group-gate/src/connector.ts`
    - `SimulatedLmsConnector` implementing the core `Connector` interface, labeled "Simulated LMS Connector"
    - Mirror `skeleton/adapters/src/connector.ts` and return `createConnectorReceipt(...)`
    - Export the constant text "Simulated, nothing left this browser"
    - _Requirements: GG-26, GG-44, EVID-06, EVID-07, GATE-13_
    - Verification: `npm run check`

  - [x] 3.4 Write connector tests in `group-gate/src/connector.test.ts`
    - Tests named `GG-26: execute returns a receipt with an id`, `GG-44: connector is labeled Simulated LMS Connector and the notice text is exported`, `EVID-06: receipt is a valid evidence item`
    - _Requirements: GG-26, GG-44, EVID-06_
    - Verification: `npx vitest run group-gate/src/connector.test.ts`

  - [x] 3.5 Add a read-only gate status method to the adapters `Workspace` facade
    - In `skeleton/adapters/src/workspace.ts`, expose approved-member set, stale approvals and blocker list for an action by calling existing `checkActionGate` and `allowedApprovers`, without executing
    - Surface it through `WorkspaceClient` in `@crossbones/ui` only if the client lacks an equivalent
    - Add no new core logic
    - Add `skeleton/adapters/src/gate-status.test.ts` with `GATE-02: gate status lists blockers without executing` and `APPR-10: stale approvals are excluded from the approved set`
    - _Requirements: GG-06, GG-15, GG-17, GG-19, GG-23, GATE-02, APPR-10_
    - Verification: `npx vitest run skeleton/adapters/src/gate-status.test.ts` and `npm run check`

- [x] 4. Theme and app shell
  - [x] 4.1 Write `group-gate/src/theme.css`, `group-gate/src/Mark.tsx` and the `group-gate/src/App.tsx` shell
    - Bone palette tokens and teal accent `#1F7A6E`, 15px base size, system UI font, 600 titles
    - `button, [role="tab"]` with 44px minimum size and a visible focus ring
    - Two-column layout at the desktop breakpoint and `Tabs` for Rubric_Board and Submission_Gate at 360px
    - Inline SVG crossed-bones mark beside the app name
    - One-line labels, no explanatory paragraphs
    - Label scripted agents "scripted demo agent"
    - Use `StatusDot`, `RuleBadge` and `FingerprintChip` from `@crossbones/ui` per `.kiro/steering/ui.md`
    - Leave the screen slots as imports to be wired in task 5.13
    - _Requirements: GG-31, GG-32, GG-33, GG-34, GG-35, GG-36, GG-37, GG-38, GG-39_
    - Verification: `npm run check`

  - [x] 4.2 Write shell tests in `group-gate/src/App.test.tsx`
    - Tests named `GG-31: theme defines the bone palette and teal accent`, `GG-33: crossed bones mark is an inline svg`, `GG-34: buttons and tabs have a 44px minimum size`, `GG-37: controls are keyboard reachable`, `GG-39: scripted agents are labeled scripted demo agent`
    - _Requirements: GG-31, GG-33, GG-34, GG-37, GG-39_
    - Verification: `npx vitest run group-gate/src/App.test.tsx`

- [x] 5. Screens
  - [x] 5.1 Write `group-gate/src/screens/RubricBoard.tsx`
    - Five rows with owner, evidence chips, `StatusDot`
    - An `EVID` `RuleBadge` and "not counted" state on rows with no evidence
    - The META-flagged sentence highlighted with a `META` `RuleBadge`
    - Rewrite count `n of 2`, and a human-decision control after 2 rewrites
    - A CLAIM rejection with fix hint
    - Show the receipt as an evidence chip after submission
    - No evidence validity logic in the screen
    - _Requirements: GG-08, GG-10, GG-11, GG-12, GG-13, GG-14, GG-16, GG-27, META-01, META-05, META-06, META-07, CLAIM-01, CLAIM-04, EVID-01, EVID-02_
    - Verification: `npm run check`

  - [x] 5.2 Write RubricBoard unit tests in `group-gate/src/screens/RubricBoard.test.tsx`
    - Tests named `GG-13: board lists Report, Slides, Demo video, Peer review and Submission comment`, `GG-14: item without evidence is not counted and shows EVID badge`, `GG-16: adding evidence shows a chip`, `GG-08: flagged sentence is highlighted with META badge`, `GG-11: human decision control shows after 2 rewrites`, `GG-12: CLAIM rejection shows fix hint`, `GG-27: receipt chip appears after submit`
    - _Requirements: GG-08, GG-11, GG-12, GG-13, GG-14, GG-16, GG-27_
    - Verification: `npx vitest run group-gate/src/screens/RubricBoard.test.tsx`

  - [x] 5.3 Write property test PROP-GG-05 in `group-gate/src/props/prop-gg-05.test.ts`
    - **Property 5: Missing evidence is always blocked and reported per item**
    - `PROP-GG-05: one EVID blocker per item with zero evidence and gate closed when any exists`
    - **Validates: GG-14, GG-15**
    - Verification: `npx vitest run group-gate/src/props/prop-gg-05.test.ts`

  - [x] 5.4 Write property test PROP-GG-06 in `group-gate/src/props/prop-gg-06.test.ts`
    - **Property 6: Adding evidence removes exactly that item's blocker**
    - `PROP-GG-06: adding evidence removes only that item's EVID blocker`
    - **Validates: GG-16**
    - Verification: `npx vitest run group-gate/src/props/prop-gg-06.test.ts`

  - [x] 5.5 Write property test PROP-GG-08 in `group-gate/src/props/prop-gg-08.test.ts`
    - **Property 8: Rewrite count never exceeds the configured maximum and escalates at the boundary**
    - `PROP-GG-08: displayed rewrite count is min(attempts, 2) and human decision shows past the maximum`
    - **Validates: GG-10, GG-11**
    - Verification: `npx vitest run group-gate/src/props/prop-gg-08.test.ts`

  - [x] 5.6 Write `group-gate/src/screens/SubmissionGatePanel.tsx`
    - Gate icon, label "3 of 4 approvals incl. leader", one avatar per member marked approved or stale
    - Bundle fingerprint chip and Blocker `RuleBadge` list from the gate status read (task 3.5)
    - Deadline in local time with countdown, refreshed on an interval of at most 60000 ms, or "Past deadline"
    - Submit button enabled only with quorum including the leader and no blockers
    - Submit calls `client.execute` and shows the receipt ID and "Simulated, nothing left this browser"
    - Show the refusal badge when an agent attempts to approve
    - Read-only banner when the ledger chain is broken
    - _Requirements: GG-07, GG-09, GG-15, GG-17, GG-18, GG-19, GG-20, GG-21, GG-22, GG-23, GG-24, GG-25, GG-26, GG-28, GG-29, GG-30, GG-44, APPR-08, GATE-02, LEDG-06_
    - Verification: `npm run check`

  - [x] 5.7 Write SubmissionGatePanel unit tests in `group-gate/src/screens/SubmissionGatePanel.test.tsx`
    - Tests named `GG-07: seeded gate is closed with Submit disabled`, `GG-17: label and avatars show approvals on the current hash`, `GG-18: fingerprint chip shows 8 hex characters`, `GG-19: gate stays closed without the leader`, `GG-20: blocker keeps Submit disabled with quorum met`, `GG-21: gate opens with quorum and no blockers`, `GG-22: agent approval is refused and count unchanged`, `GG-26: submit shows receipt id and simulated notice`
    - _Requirements: GG-07, GG-17, GG-18, GG-19, GG-20, GG-21, GG-22, GG-26_
    - Verification: `npx vitest run group-gate/src/screens/SubmissionGatePanel.test.tsx`

  - [x] 5.8 Write property test PROP-GG-01 in `group-gate/src/props/prop-gg-01.test.ts`
    - **Property 1: Approved-member set matches valid approvals exactly**
    - `PROP-GG-01: displayed approved set equals members with non-stale approvals on the current hash`
    - **Validates: GG-17**
    - Verification: `npx vitest run group-gate/src/props/prop-gg-01.test.ts`

  - [x] 5.9 Write property test PROP-GG-02 in `group-gate/src/props/prop-gg-02.test.ts`
    - **Property 2: Gate opens iff quorum-with-leader is met and no blocker is listed**
    - `PROP-GG-02: gate open iff at least 3 approvers including the leader and no blockers`
    - **Validates: GG-19, GG-20, GG-21**
    - Verification: `npx vitest run group-gate/src/props/prop-gg-02.test.ts`

  - [x] 5.10 Write property test PROP-GG-03 in `group-gate/src/props/prop-gg-03.test.ts`
    - **Property 3: Agent approval attempts never change the approved count**
    - `PROP-GG-03: agent approval attempts are refused and leave the count unchanged`
    - **Validates: GG-22**
    - Verification: `npx vitest run group-gate/src/props/prop-gg-03.test.ts`

  - [x] 5.11 Write property test PROP-GG-04 in `group-gate/src/props/prop-gg-04.test.ts`
    - **Property 4: Editing the bundle stales every prior approval and resets the count to zero**
    - `PROP-GG-04: any bundle edit that changes the hash resets the approved count to 0 of 4`
    - **Validates: GG-23, GG-24**
    - Verification: `npx vitest run group-gate/src/props/prop-gg-04.test.ts`

  - [x] 5.12 Write `group-gate/src/screens/MemberLanes.tsx`
    - Wrap `ActivityStrip` with one lane per member showing the current rubric item and status
    - Presentation only
    - _Requirements: GG-02, GG-13_
    - Verification: `npm run check`

  - [x] 5.13 Wire the screens into `group-gate/src/App.tsx`
    - Rubric_Board left and Submission_Gate right at desktop, tabs at 360px
    - Add `MemberLanes`, `LedgerTimeline` and `ErrorLine`
    - Add the Ben edit control for the Submission comment, which creates a new bundle hash through the client
    - _Requirements: GG-23, GG-35, GG-36, GG-06_
    - Verification: `npm run check`

- [x] 6. Checkpoint - Ensure all tests pass
  - Run `npm run check` and ask the user if questions arise.

- [x] 7. Demo and local run modes
  - [x] 7.1 Write `group-gate/demo/story.ts`
    - Ordered `StoryStep[]`: seed-review, meta-rewrite, claim-rejected, evidence-fill, quorum-approvals, agent-approval-refused, stale-edit, reapprove, submit
    - Each step calls the workspace through the client and never edits ledger JSON
    - _Requirements: GG-41, GG-08, GG-10, GG-12, GG-14, GG-17, GG-22, GG-23, GG-25, GG-26_
    - Verification: `npm run check`

  - [x] 7.2 Wire Demo_Mode in `group-gate/src/App.tsx`
    - Use `BrowserWorkspaceClient` with `LocalStorageAdapter` and the seed
    - Add `DemoStepper` driven by `story.ts` and the "Act as an agent" `AgentConsole` configured with the four agents
    - Use no network calls
    - _Requirements: GG-40, GG-41, GG-42, GG-39, DEMO-05, DEMO-06_
    - Verification: `npm run build -w group-gate`

  - [x] 7.3 Configure Local_Mode in `group-gate/package.json` and `group-gate/scripts/local.mjs`
    - `npm run local -w group-gate` starts the server on 127.0.0.1 with the JSONL adapter, REST, MCP and per-member tokens, and the UI uses `HttpWorkspaceClient`
    - Reuse the template's local script
    - Register `SimulatedLmsConnector` with the server
    - _Requirements: GG-43, GG-44_
    - Verification: `npm run check`

  - [x] 7.4 Add agent definitions `.kiro/agents/crossbones-ana-agent.md`, `crossbones-ben-agent.md`, `crossbones-chloe-agent.md` and `crossbones-theo-agent.md`
    - Model each on `.kiro/agents/crossbones-alice-agent.md`, scoped to one member
    - _Requirements: GG-02, GG-43_
    - Verification: `npm run check`

  - [x] 7.5 Write story and mode tests in `group-gate/demo/story.test.ts`
    - Tests named `GG-41: stepper runs all story steps in order and ends with a receipt`, `GG-42: console submits an agent action as a chosen member`, `GG-40: demo mode uses localStorage and makes no network calls`, `GG-43: local script binds 127.0.0.1`, `LEDG-01: ledger chain verifies after the full story`
    - _Requirements: GG-40, GG-41, GG-42, GG-43, LEDG-01_
    - Verification: `npx vitest run group-gate/demo/story.test.ts`

- [x] 8. Checkpoint - Ensure all tests pass
  - Run `npm run check` and ask the user if questions arise.

- [x] 9. End-to-end tests
  - [x] 9.1 Add Playwright config and the `e2e` script
    - Write `group-gate/playwright.config.ts` with a Vite web server for the demo build
    - Add `"e2e": "playwright test"` to `group-gate/package.json`
    - Include a 360px mobile project
    - _Requirements: GG-45, GG-49_
    - Verification: `npm run e2e -w group-gate -- --list`

  - [x] 9.2 Write the Page_Object `group-gate/e2e/pages.ts`
    - The only file in `group-gate/e2e/` that holds selectors
    - Methods for the gate state, Submit button, approvals and avatars, blockers, fingerprint, rubric rows and chips, META highlight, stepper, console and tabs
    - _Requirements: GG-46_
    - Verification: `npx tsc --noEmit -p group-gate` and `grep -L "locator(\|getBy" group-gate/e2e/*.spec.ts` lists every spec file

  - [x] 9.3 Write `group-gate/e2e/first-scene.spec.ts`
    - `GG-47: first scene shows closed gate, META badge and highlighted sentence "I've used 90% of my session limit."`
    - Use the Page_Object only
    - _Requirements: GG-47, GG-07, GG-08, GG-09_
    - Verification: `npm run e2e -w group-gate -- first-scene.spec.ts`

  - [x] 9.4 Write `group-gate/e2e/story.spec.ts`
    - `GG-48: full story covers META rewrite, CLAIM, EVID per rubric item, 3 of 4 quorum including leader, Ben edit making approvals stale, re-approval and simulated receipt`
    - Use the Page_Object only
    - Assert `GG-44` notice text and `GG-22` agent approval refusal inside the story
    - _Requirements: GG-48, GG-10, GG-12, GG-14, GG-17, GG-19, GG-22, GG-23, GG-25, GG-26, GG-44_
    - Verification: `npm run e2e -w group-gate -- story.spec.ts`

  - [x] 9.5 Write `group-gate/e2e/mobile.spec.ts`
    - `GG-35: at 360px width Rubric_Board and Submission_Gate are tabs`
    - `GG-34: tap targets are at least 44px at 360px`
    - Use the Page_Object only
    - _Requirements: GG-34, GG-35, GG-45_
    - Verification: `npm run e2e -w group-gate -- mobile.spec.ts`

- [x] 10. Final verification
  - Run `npm run check`, then `npm run e2e -w group-gate`
  - Report each command's exit code and summary
  - Fix failures by returning to the owning task
  - Report any failing or unrun check as Accepted with what is left, not Done
  - _Requirements: GG-45, GG-49, all GG requirements_
  - Verification: `npm run check` and `npm run e2e -w group-gate`

- [x] 11. Polish after review
  - [x] 11.1 Relative demo deadline (`nextFridayDeadline`) and tests
    - _Requirements: GG-50_
  - [x] 11.2 Compact people strip, comment-first board, gate bar above tabs, tab bar fix
    - _Requirements: GG-51, GG-52, GG-53_
  - [x] 11.3 Action row, double-click guard, non-member, Submit reasons, storage failure
    - _Requirements: GG-54, GG-55, GG-56, GG-57, GG-58, GG-59_
  - [x] 11.4 Focus ring and aria-live
    - _Requirements: GG-60_
  - [x] 11.5 E2E: first viewport at two sizes, tab overlap and no horizontal scroll, focus ring, action row
    - _Requirements: GG-51, GG-53, GG-54, GG-60_

- [x] 12. Second review polish
  - [x] 12.1 Shared label map, stepper and en-US dates in `skeleton/ui` (`UIL-01` to `UIL-07`, see `duo-relay/tasks.md` 16.1)
    - _Requirements: UIL-01 to UIL-07_
  - [x] 12.2 Subtitle, scripted note, one counter line, actions card above the bundle (`GG-61`)
    - _Requirements: GG-61_
  - [x] 12.3 Rubric status words and "Working on" lanes (`GG-62`)
    - _Requirements: GG-62_
  - [x] 12.4 Agent control in the console, refusal on its person, claim on the comment row (`GG-63`)
    - _Requirements: GG-63_
  - [x] 12.5 Shared stepper with Back by replay (`GG-64`)
    - _Requirements: GG-64_
  - [x] 12.6 Rename Dev to Theo, link and file evidence (`GG-65`)
    - _Requirements: GG-65_
  - [x] 12.7 Plain labels, receipt behind Details, en-US deadline (`GG-66`, `GG-67`)
    - _Requirements: GG-66, GG-67_
  - [x] 12.8 Tests `src/plain-language.test.tsx`; update `e2e/pages.ts` and the specs; run `npm run check` and Playwright
    - _Requirements: GG-61 to GG-67_

## Notes

- Test sub-tasks are not marked optional because the project completion rule requires `npm run check` green, and the user asked for the PROP-GG-01..08 and E2E tests.
- Property tests run at least 100 iterations and carry the tag `Feature: group-gate, Property N: <title>`.
- Task 3.5 follows the design assumption: it adds a read-only facade method that calls existing core checks and adds no core logic.
- Selectors live only in `group-gate/e2e/pages.ts`.
- This workflow only plans. No task above is implemented.

- [x] 13. Visual polish, round 2a
  - [x] 13.1 Shared stepper width, tones and step bar in `skeleton/ui` (`UIL-08`, `UIL-09`, `UIL-10`, see `duo-relay/tasks.md` 17.1)
    - _Requirements: UIL-08, UIL-09, UIL-10_
  - [x] 13.2 One "Can't submit yet" list, fingerprint-only Bundle card, "Sends to Simulated LMS" line, neutral stale after Submit (`GG-68`)
    - _Requirements: GG-68_
  - [x] 13.3 One-line gate summary at 360 px (`GG-69`); tests `src/polish-2a.test.tsx`, `e2e/polish.spec.ts`, `e2e/mobile.spec.ts`
    - _Requirements: GG-69_
  - [x] 13.4 Quorum row chip POLICY-04; counter "3 of 3 approvals · leader approved" once met; simulated notice once in the gate panel (`GG-70`, `GG-71`); tests `src/polish-2a.test.tsx`, `src/plain-language.test.tsx`, `src/screens/SubmissionGatePanel.test.tsx`, `e2e/story.spec.ts`
    - _Requirements: GG-70, GG-71_

- [x] 14. Product polish (round 3)
  - [x] 14.1 "Show proof" switch and calm colors in `skeleton/ui` and the Group Gate header, gate panel and rubric board (`UIL-11`, `UIL-12`, see `duo-relay/tasks.md` 19.1); tests `src/product-polish.test.tsx`, `e2e/product.spec.ts`
    - _Requirements: UIL-11, UIL-12_
  - [x] 14.2 The compact gate bar says "Approvals 0/3 · leader required" (`GG-79`); tests `src/product-polish.test.tsx`, `src/polish-2a.test.tsx`, `e2e/mobile.spec.ts`
    - _Requirements: GG-79_

- [x] 15. Show the value (round 4)
  - [x] 15.1 Shared highlight, controlled `Tabs` and `StoryRecap` in `skeleton/ui` (`UIL-13`, `UIL-14`, see `duo-relay/tasks.md` 20.1)
    - _Requirements: UIL-13, UIL-14_
  - [x] 15.2 "Acting as" follows the actor, changed card flashes, recap after the last step (`GG-80`, `GG-81`); tests `src/follow-actor.test.tsx`, `e2e/story.spec.ts`, `e2e/mobile.spec.ts`
    - _Requirements: GG-80, GG-81_
  - [x] 15.3 Evidence changed after approval blocks Submit in local mode (`GG-82`, `GATE-25`); tests `demo/local-mode.test.ts` (through MCP), `skeleton/adapters/src/gate-expected.test.ts`
    - _Requirements: GG-82_
  - [x] 15.4 "Update submission version" button (`GG-83`); tests `src/screens/update-version.test.tsx`
    - _Requirements: GG-83_

- [x] 16. Plural topics and criteria tests
  - [x] 16.1 Private topics match plurals (`GG-84`, `PRIV-27`); `unlinkedActions` keeps the submission unlinked (`POLICY-12`); tests `demo/private-topics.test.ts`, `app.config.test.ts`
    - _Requirements: GG-84_
  - [x] 16.2 Tests that name criteria which had none: `GG-15` (`src/gate-view.test.ts`), `GG-25` and `GG-38` (`src/screens/SubmissionGatePanel.test.tsx`), `GG-32` (`src/screens/RubricBoard.test.tsx`)
    - _Requirements: GG-15, GG-25, GG-32, GG-38_
  - [x] 16.3 `EVID-12`: rubric evidence chips other than a receipt read "Agent-reported"; tests `src/evidence-label.test.ts`, `src/screens/RubricBoard.test.tsx`
    - _Requirements: EVID-12_

- [x] 17. Make the cause visible (round 5)
  - [x] 17.1 One-word edit inline and "1 word changed" per stale row (`GG-85`); tests `src/story-clarity.test.tsx`, `e2e/clarity.spec.ts`
    - _Requirements: GG-85, UIL-16_
  - [x] 17.2 Seed dated relative to now, plain ledger labels (`GG-86`); tests `src/story-clarity.test.tsx`
    - _Requirements: GG-86, UIL-18_
  - [x] 17.3 Sticky stepper and "Press Next to continue" (`GG-87`); tests `src/story-clarity.test.tsx`, `e2e/clarity.spec.ts`
    - _Requirements: GG-87, UIL-19_
  - [x] 17.4 Closed padlock with a check, Theo "Not needed" (`GG-88`); tests `src/story-clarity.test.tsx`, `e2e/clarity.spec.ts`
    - _Requirements: GG-88_
  - [x] 17.5 One vocabulary and shared picker (`GG-89`); tests `src/story-clarity.test.tsx`
    - _Requirements: GG-89, UIL-20_
  - [x] 17.6 "<Name>'s AI" chip instead of the avatar badge (`GG-90`); tests `src/story-clarity.test.tsx`, `e2e/clarity.spec.ts`
    - _Requirements: GG-90_
  - [x] 17.7 Evidence label by who added it (`GG-91`); tests `src/story-clarity.test.tsx`, `src/screens/RubricBoard.test.tsx`
    - _Requirements: GG-91, UIL-21_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "3.1", "3.3", "3.5", "4.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "3.2", "3.4", "4.2"] },
    { "id": 3, "tasks": ["2.4", "5.1", "5.6", "5.12"] },
    { "id": 4, "tasks": ["5.2", "5.3", "5.4", "5.5", "5.7", "5.8", "5.9", "5.10", "5.11", "5.13"] },
    { "id": 5, "tasks": ["6"] },
    { "id": 6, "tasks": ["7.1", "7.3", "7.4"] },
    { "id": 7, "tasks": ["7.2"] },
    { "id": 8, "tasks": ["7.5"] },
    { "id": 9, "tasks": ["8"] },
    { "id": 10, "tasks": ["9.1", "9.2"] },
    { "id": 11, "tasks": ["9.3", "9.4", "9.5"] },
    { "id": 12, "tasks": ["10"] },
    { "id": 13, "tasks": ["11.1", "11.2", "11.3", "11.4", "11.5"] },
    { "id": 14, "tasks": ["12.1"] },
    { "id": 15, "tasks": ["12.2", "12.3", "12.4", "12.5", "12.6", "12.7"] },
    { "id": 16, "tasks": ["12.8"] }
  ]
}
```

- [x] 18. Try to get past it
  - [x] 18.1 Shared box and dry run (`UIL-22` to `UIL-26`); see `duo-relay/tasks.md` task 22
    - _Requirements: UIL-22, UIL-23, UIL-24, UIL-25, UIL-26_
  - [x] 18.2 Group Gate placement, speakers, targets and three attempts (`GG-92` to `GG-94`); tests `src/try-it.test.tsx`, `e2e/try-it.spec.ts`
    - _Requirements: GG-92, GG-93, GG-94_
  - [x] 18.3 360 px (`GG-95`); tests `e2e/mobile.spec.ts`
    - _Requirements: GG-95_
  - [x] 18.4 Gate row status on one line, change count under it (`GG-96`); tests `src/story-clarity.test.tsx`, `e2e/clarity.spec.ts`
    - _Requirements: GG-96_
