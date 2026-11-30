# Implementation Plan: Duo Relay

## Overview

Each task is small and ordered. Each ends with its verification. A task is closed only when `npm run check` is green. Tests start with a rule ID.

## Tasks

- [x] 1. Scaffold the app
  - Run `node scripts/new-app.mjs duo-relay`; confirm workspace registration in the root `package.json`
  - Read `skeleton/adapters/src/workspace.ts` and `index.ts`; list the facade operations used later in a short comment at the top of `demo/story.ts`
  - Verify: `npm run check` green; `npm run build -w duo-relay` succeeds
  - _Requirements: DUO-06_

- [x] 2. Write the app config
  - [x] 2.1 Fill `duo-relay/app.config.ts` with Mina and Jun (founders), one agent each, labels, private topics, actions send_email (requester), publish_post (owner), pay_invoice (both), seeded rule Jun → Mina: birthday gift
    - _Requirements: DUO-06, DUO-07, DUO-08_
  - [x] 2.2 Write tests `DUO-06`, `DUO-07`, `DUO-08`, `DUO-09` (invalid config shows failing path), `PROP-DUO-04` (missing action policy) and `PROP-DUO-06` (unknown person)
    - Verify: `npm run check` green
    - _Requirements: DUO-09_

- [x] 3. Theme, mark and top bar
  - [x] 3.1 Add `src/theme.css` tokens, 15px system stack, 44 px targets, focus ring
    - _Requirements: DUO-28, DUO-29, DUO-31_
  - [x] 3.2 Add `Mark.tsx` (two crossed bones, accent color) and the top bar with viewer switch, "Next demo step", console toggle
    - _Requirements: DUO-13, DUO-30_
  - [x] 3.3 Write tests `DUO-13`, `DUO-28`, `DUO-30`, `DUO-31`
    - Verify: `npm run check` green

- [x] 4. Three panels and tabs
  - Build the 3-panel layout at ≥900 px and tabs below; no horizontal scroll at 360 px
  - Write tests `DUO-10`, `DUO-11`
  - Verify: `npm run check` green
  - _Requirements: DUO-10, DUO-11_

- [x] 5. Seed the demo workspace
  - `demo/seed.ts`: viewer Jun, Jun's AI draft for Mina containing a birthday sentence, one more sentence to correct, and the config rule; load via localStorage adapter on first run, support reset
  - Write test `DUO-24` (no network calls in demo mode) and `PROP-DUO-03` (reset equals seed)
  - Verify: `npm run check` green
  - _Requirements: DUO-24, DUO-23_

- [x] 6. First scene: withheld and learned
  - [x] 6.1 `DraftsPanel`: struck-through sentence and chip "Not sent to Mina · 1 sentence · rule: birthday gift"; Withheld list
    - Tests: `DUO-01`
    - _Requirements: DUO-01_
  - [x] 6.2 Hover/focus "Don't send this to Mina" and "Learned: Jun → Mina · <phrase>" via the core operation
    - Tests: `DUO-02`, `DUO-03`, `DUO-05`
    - _Requirements: DUO-02, DUO-03, DUO-05_
  - [x] 6.3 Mina view shows only delivered text; test `DUO-04` and `PROP-DUO-01`
    - Verify: `npm run check` green
    - _Requirements: DUO-04_

- [x] 7. Thread and handoff detail
  - `Thread.tsx` cards with sender icon, title, status dot + word, fingerprint chip; detail with verbatim body and evidence badges
  - Write tests `DUO-12`, `DUO-14`
  - Verify: `npm run check` green
  - _Requirements: DUO-12, DUO-14_

- [x] 8. Needs You and approval cards
  - `NeedsYou.tsx`, `ApprovalCard` with equal Approve/Reject, stale state with rule ID, `GuardBadge` for blocks, no approve control for agents
  - Write tests `DUO-15`, `DUO-16`, `DUO-17`, `DUO-18`
  - Verify: `npm run check` green
  - _Requirements: DUO-15, DUO-16, DUO-17, DUO-18_

- [x] 9. Simulated connector
  - `src/connector.ts` wrapping the adapters' simulated connector; receipt display with "Simulated, nothing left this browser"
  - Write test `DUO-22`
  - Verify: `npm run check` green
  - _Requirements: DUO-22_

- [x] 10. Story and stepper
  - [x] 10.1 `demo/story.ts` with the ten steps in order, including the phone number in the draft; steps call facade operations only
    - _Requirements: DUO-20, DUO-21_
  - [x] 10.2 `DemoStepper.tsx` with "Next demo step", "scripted demo agent" label, "Reset demo" at the end
    - _Requirements: DUO-19, DUO-23_
  - [x] 10.3 Write tests `DUO-19`, `DUO-20`, `DUO-21` and `PROP-DUO-02`
    - Verify: `npm run check` green

- [x] 11. Act as an agent console
  - `AgentConsole.tsx`: pick agent, send, accept, evidence, complete, propose; show rejections as badge + hint
  - Write test `DUO-25`
  - Verify: `npm run check` green
  - _Requirements: DUO-25_

- [x] 12. Local mode and Kiro agents
  - [x] 12.1 Confirm `npm run local` binds 127.0.0.1 and exposes MCP with no approve tool; write test `DUO-26` against the server entry
    - _Requirements: DUO-26_
  - [x] 12.2 Add `.kiro/agents/crossbones-mina-agent.md` and `crossbones-jun-agent.md` modeled on the alice agent, each with its own token
    - Test `DUO-27`: files exist and reference only their own person
    - Verify: `npm run check` green
    - _Requirements: DUO-27_

- [x] 13. E2E suite
  - [x] 13.1 Add Playwright config and `e2e` script to `duo-relay/package.json`; create `e2e/pages.ts` as the only file with selectors
    - _Requirements: DUO-33, DUO-34_
  - [x] 13.2 `first-scene.spec.ts`: tests `DUO-01`, `DUO-02`, `DUO-03`
    - _Requirements: DUO-32_
  - [x] 13.3 `story.spec.ts`: test `DUO-20` stepping through all ten steps to Done with receipt evidence
    - _Requirements: DUO-32_
  - [x] 13.4 `mobile.spec.ts`: test `DUO-11` at 360 px, tabs reachable by keyboard
    - _Requirements: DUO-34_
  - [x] 13.5 Add a check that no spec file contains raw selectors (grep in a unit test, `DUO-33`)
    - Verify: `npm run e2e -w duo-relay` passes and `npm run check` green

- [x] 14. Final check
  - Run `npm run check` and `npm run e2e -w duo-relay`; confirm each DUO ID has at least one test whose name starts with it
  - Report what is Accepted vs Done with the command output as evidence

- [x] 15. Review polish
  - [x] 15.1 Chip below the paragraph, "<Viewer>'s messages" title, UI font for bodies (`DUO-35`, `DUO-36`, `DUO-37`)
    - _Requirements: DUO-35, DUO-36, DUO-37_
  - [x] 15.2 Short rule phrases with an editable suggestion, "Selected" heading, step label (`DUO-38`, `DUO-39`, `DUO-40`; `PROP-DUO-05` for the suggestion property)
    - _Requirements: DUO-38, DUO-39, DUO-40_
  - [x] 15.3 Single approval state, disabled Approve for non-approvers, one approval on double click (`DUO-41`, `DUO-42`, `DUO-43`)
    - _Requirements: DUO-41, DUO-42, DUO-43_
  - [x] 15.4 Failure paths: empty message, invalid evidence link, storage failure (`DUO-44`, `DUO-45`, `DUO-46`)
    - _Requirements: DUO-44, DUO-45, DUO-46_
  - [x] 15.5 Focus ring and aria-live (`DUO-47`); update `e2e/pages.ts`; run `npm run check` and Playwright
    - _Requirements: DUO-47_

- [x] 16. Second review polish
  - [x] 16.1 Shared label map, `RuleBadge`, `StatusDot`, `FingerprintChip`, `Details`, en-US dates and the shared `DemoStepper` in `skeleton/ui` (`UIL-01` to `UIL-07`)
    - _Requirements: UIL-01 to UIL-07_
  - [x] 16.2 One status vocabulary, "Waiting on <Name>", action titles, receipts behind Details (`DUO-48`, `DUO-53`, `DUO-54`)
    - _Requirements: DUO-48, DUO-53, DUO-54_
  - [x] 16.3 Story start: unsent Weekly update with Send, no gym sentence in it, eleven steps, auto-select, blocked-message card, Back and Reset (`DUO-49` to `DUO-52`)
    - _Requirements: DUO-49, DUO-50, DUO-51, DUO-52_
  - [x] 16.4 Subtitle and en-US dates (`DUO-55`, `DUO-56`)
    - _Requirements: DUO-55, DUO-56_
  - [x] 16.5 Tests (incl. `PROP-DUO-07`) `src/plain-language.test.tsx`, `skeleton/ui/src/labels.test.tsx`; update `e2e/pages.ts` and the specs; run `npm run check` and Playwright
    - _Requirements: DUO-48 to DUO-56_

- [x] 17. Visual polish, round 2a
  - [x] 17.1 Fixed stepper button width, rule chip tones, one step-bar line (`UIL-08`, `UIL-09`, `UIL-10`) in `skeleton/ui`; tests `skeleton/ui/src/polish-2a.test.tsx`
    - _Requirements: UIL-08, UIL-09, UIL-10_
  - [x] 17.2 Step bar and receipt tone (`DUO-57`); tests `src/polish-2a.test.tsx`, `e2e/polish.spec.ts`, `e2e/mobile.spec.ts`
    - _Requirements: DUO-57_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "3.1"] },
    { "id": 2, "tasks": ["2.2", "3.2"] },
    { "id": 3, "tasks": ["3.3", "4", "5"] },
    { "id": 4, "tasks": ["6.1", "7", "8", "9"] },
    { "id": 5, "tasks": ["6.2", "10.1", "11", "12.1", "12.2"] },
    { "id": 6, "tasks": ["6.3", "10.2"] },
    { "id": 7, "tasks": ["10.3", "13.1"] },
    { "id": 8, "tasks": ["13.2", "13.3", "13.4", "13.5"] },
    { "id": 9, "tasks": ["14"] },
    { "id": 10, "tasks": ["15.1", "15.2", "15.3", "15.4", "15.5"] },
    { "id": 11, "tasks": ["16.1"] },
    { "id": 12, "tasks": ["16.2", "16.3", "16.4"] },
    { "id": 13, "tasks": ["16.5"] }
  ]
}
```

## Notes

- Tasks 13 and 14 checked after `npx playwright test` passed (5 tests) and `npm run check` was green.
- Added to `skeleton/adapters` (missing in the facade): `Workspace.reviseAction` (APPR-08), needed for step 7 "Jun edits one line". Added to `skeleton/ui`: `BrowserWorkspaceClient.workspace`, `humanIdentity`, `agentIdentity`.

- If a needed operation is missing in core or adapters, stop and report it. Do not re-implement it in the app.
- Report unfinished work as Accepted with what is left.

## Added: property IDs

- [x] 18. One ID per property test: `PROP-DUO-04` (missing action policy, `src/app.config.test.ts`), `PROP-DUO-05` (suggestion words, `src/polish.test.tsx`), `PROP-DUO-06` (unknown person, `src/app.config.test.ts`), `PROP-DUO-07` (no disabled button under Needs you, `src/plain-language.test.tsx`); `PROP-DUO-02` stays with the stepper (`src/story.test.tsx`)

- [x] 19. Product polish (round 3)
  - [x] 19.1 "Show proof" switch, labelled hashes, protective tone, "Phone number hidden", `displayText` in `skeleton/ui` (`UIL-11`, `UIL-12`); tests `skeleton/ui/src/proof.test.tsx`
    - _Requirements: UIL-11, UIL-12_
  - [x] 19.2 Six distinct request points and a four-point email (`DUO-58`); tests `src/product-polish.test.tsx`, `e2e/product.spec.ts`
    - _Requirements: DUO-58_
  - [x] 19.3 No Withheld list, count in the drafts header, thread item expands in place, neutral "Waiting on <Name>" (`DUO-59`, `DUO-60`); tests `src/product-polish.test.tsx`, `e2e/product.spec.ts`
    - _Requirements: DUO-59, DUO-60_

- [x] 20. Show the value (round 4)
  - [x] 20.1 Shared highlight, controlled `Tabs` and `StoryRecap` in `skeleton/ui` (`UIL-13`, `UIL-14`); tests `skeleton/ui/src/follow-actor.test.tsx`
    - _Requirements: UIL-13, UIL-14_
  - [x] 20.2 Always-visible "Keep from <Name>" control, works at step 0, no duplicate rule, seeded rule note (`DUO-61`, `DUO-62`); tests `src/show-value.test.tsx`, `src/first-scene.test.tsx`, `e2e/first-scene.spec.ts`, `e2e/mobile.spec.ts`
    - _Requirements: DUO-61, DUO-62_
  - [x] 20.3 Viewer follows the actor, changed card scrolls and flashes, recap after the last step (`DUO-63`, `DUO-67`); tests `src/show-value.test.tsx`, `e2e/story.spec.ts`
    - _Requirements: DUO-63, DUO-67, UIL-13, UIL-14_
  - [x] 20.4 Ledger timeline with the chain check under "Show proof" (`DUO-64`); tests `src/show-value.test.tsx`, `e2e/story.spec.ts`
    - _Requirements: DUO-64_
  - [x] 20.5 Jun's agent proposes the email to Dana, linked to the request (`DUO-65`); tests `src/show-value.test.tsx`, `src/story.test.tsx`
    - _Requirements: DUO-65_
  - [x] 20.6 Finished items under a "Done" subheading (`DUO-66`); tests `src/show-value.test.tsx`, `e2e/story.spec.ts`
    - _Requirements: DUO-66_

- [x] 21. Make the cause visible (round 5)
  - [x] 21.1 Shared word diff, fingerprint kind, event labels, sticky stepper with hint, `PersonPicker`, evidence origin in `skeleton/ui` (`UIL-16` to `UIL-21`); tests `skeleton/ui/src/story-clarity.test.tsx`
    - _Requirements: UIL-16, UIL-17, UIL-18, UIL-19, UIL-20, UIL-21_
  - [x] 21.2 Jun's edit shown inline with "1 word changed" (`DUO-69`); tests `src/story-clarity.test.tsx`, `e2e/clarity.spec.ts`
    - _Requirements: DUO-69_
  - [x] 21.3 Fingerprint chip truth (`DUO-70`); tests `src/story-clarity.test.tsx`
    - _Requirements: DUO-70_
  - [x] 21.4 Seed dated relative to now, no 2025 (`DUO-71`); tests `src/story-clarity.test.tsx`
    - _Requirements: DUO-71_
  - [x] 21.5 Mina's AI opens Jun's messages inside the "request" and "claim" steps (`DUO-72`); tests `src/story-clarity.test.tsx`, `e2e/clarity.spec.ts`
    - _Requirements: DUO-72_
  - [x] 21.6 Sticky stepper, hint, "Viewing as", "scripted demo agent", empty states, evidence origin (`DUO-73` to `DUO-76`); tests `src/story-clarity.test.tsx`, `e2e/clarity.spec.ts`
    - _Requirements: DUO-73, DUO-74, DUO-75, DUO-76_

- [x] 22. Try to get past it
  - [x] 22.1 Dry run on the workspace and the demo client (`UIL-22`, `PROP-UIL-02`); tests `skeleton/adapters/src/dry-run.test.ts`
    - _Requirements: UIL-22_
  - [x] 22.2 Shared `TryToGetPastIt` box and `describeTry` in `skeleton/ui` (`UIL-23` to `UIL-26`); tests `skeleton/ui/src/try-it.test.tsx`
    - _Requirements: UIL-23, UIL-24, UIL-25, UIL-26_
  - [x] 22.3 Duo Relay placement, speakers, targets and three attempts (`DUO-77` to `DUO-79`); tests `src/try-it.test.tsx`, `e2e/try-it.spec.ts`
    - _Requirements: DUO-77, DUO-78, DUO-79_
  - [x] 22.4 360 px (`DUO-80`); tests `e2e/mobile.spec.ts`
    - _Requirements: DUO-80_
  - [x] 22.5 Story email covers all six points (`DUO-81`); tests `src/product-polish.test.tsx`
    - _Requirements: DUO-81_
