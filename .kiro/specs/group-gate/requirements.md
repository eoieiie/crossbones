# Requirements Document

## Introduction

Group Gate is App 2 in docs/BRIEF.md: four students, each with an agent, prepare a group submission. The app is built on the skeleton packages @crossbones/core, @crossbones/adapters and @crossbones/ui, in a `group-gate/` folder created by `node scripts/new-app.mjs group-gate`. It adds no core logic. It shows rubric evidence on a board and gates `submit_to_lms` behind a quorum of 3 of 4 approvers that includes the leader.

Rule IDs in this document use the new family GG. Core rule IDs (for example META-01) come from `.kiro/specs/crossbones-core/requirements.md`. They are cited where the app displays or relies on them. The core defines no deadline or UI rules, so the deadline countdown and all visuals are GG-only.

## Glossary

- **Group_Gate**: The App 2 application in `group-gate/`, made of `app.config.ts`, `src/screens/`, `demo/` and `e2e/`.
- **Core**: The @crossbones/core package. Group_Gate calls it and never re-implements its logic.
- **Adapters**: The @crossbones/adapters package (storage, HTTP, MCP, simulated LMS connector).
- **Leader**: Ana, the member whose approval every `submit_to_lms` quorum must include.
- **Member**: One of Ana (leader), Ben, Chloe or Theo. Each has one agent.
- **Rubric_Board**: The screen listing the rows Report, Slides, Demo video, Peer review and Submission comment, each with owner, evidence chips and status.
- **Rubric_Item**: One row of the Rubric_Board.
- **Submission_Gate**: The right-hand panel showing gate icon, approval count with avatars, bundle fingerprint, blockers, deadline countdown and the Submit button.
- **Bundle_Hash**: The SHA-256 hash of the submission bundle. The fingerprint is its first 8 hex characters.
- **Blocker**: A guard hit that keeps the gate closed, shown as a rule-ID badge.
- **Rule_Badge**: A small badge showing a rule ID (for example META-01) in brick `#B4442B` on `#FBEAE5`.
- **Status_Dot**: A colored dot followed by one status word: New `#64748B`, Accepted `#B7791F`, Done `#2F855A`, Declined `#A0AEC0`.
- **Simulated_LMS**: The simulated LMS connector, which returns a receipt.
- **Demo_Mode**: Static build with localStorage, a seeded story, the scripted demo agent stepper and the Act-as-an-agent console.
- **Local_Mode**: The mode started by `npm run local`.
- **Stepper**: The control that advances the scripted demo agent through the story one step at a time.
- **Page_Object**: The module `group-gate/e2e/pages.ts`, the only place that holds E2E selectors.
- **Deadline**: The submission due time stored in the seeded workspace.

## Requirements

### Requirement 1: App scaffold and configuration

**User Story:** As a maintainer, I want Group Gate to be the template plus one config file, so that no core logic is duplicated.

#### Acceptance Criteria

1. **GG-01**: WHEN `node scripts/new-app.mjs group-gate` is run, THE Group_Gate SHALL exist as an app folder created from `skeleton/app-template` (see TMPL-07)
2. **GG-02**: THE Group_Gate SHALL define in `group-gate/app.config.ts` the people Ana (leader), Ben, Chloe and Theo, each with one agent (see CONFIG-02)
3. **GG-03**: THE Group_Gate SHALL define in `group-gate/app.config.ts` the action `submit_to_lms` with a quorum of 3 of 4 that must include the Leader, and the action `email_professor` approved by the Leader (see POLICY-04, POLICY-05, CONFIG-03)
4. **GG-04**: THE Group_Gate SHALL define in `group-gate/app.config.ts` the private topics home addresses, student ID numbers and phone numbers (see CONFIG-04)
5. **GG-05**: THE Group_Gate SHALL seed one relationship rule from Theo to the group with the topic part-time job schedule
6. **GG-06**: THE Group_Gate SHALL import guard, approval, gate, evidence and ledger behavior from Core and Adapters without copying their logic

### Requirement 2: First scene with META badge

**User Story:** As a viewer, I want the first screen to show a closed gate and the offending sentence, so that I understand the guarantee within 10 seconds.

#### Acceptance Criteria

1. **GG-07**: WHEN the seeded demo workspace first loads, THE Group_Gate SHALL show the Submission_Gate closed with the Submit button disabled
2. **GG-08**: WHEN the seeded demo workspace first loads, THE Group_Gate SHALL show the Submission comment containing the sentence "I've used 90% of my session limit." highlighted with a META Rule_Badge (see META-01)
3. **GG-09**: WHEN the META guard blocks the Submission comment, THE Group_Gate SHALL show a META Blocker Rule_Badge in the Submission_Gate
4. **GG-10**: WHEN the agent is asked to rewrite the Submission comment, THE Group_Gate SHALL show the rewrite count out of 2 (see META-05)
5. **GG-11**: IF the Submission comment still has a META hit after 2 rewrites, THEN THE Group_Gate SHALL show a human-decision control for the hit (see META-06, META-07)

### Requirement 3: Claims and rubric evidence

**User Story:** As a group leader, I want every rubric item backed by evidence, so that nothing counts on a claim alone.

#### Acceptance Criteria

1. **GG-12**: WHEN an agent message claims the work is submitted while the handoff is not Done, THE Group_Gate SHALL show the rejection with a CLAIM Rule_Badge and the fix hint (see CLAIM-01, CLAIM-04)
2. **GG-13**: THE Rubric_Board SHALL list the rows Report, Slides, Demo video, Peer review and Submission comment, each with owner, evidence chips and a Status_Dot
3. **GG-14**: WHILE a Rubric_Item has no evidence item, THE Rubric_Board SHALL show that item as not counted with an EVID Rule_Badge (see EVID-01, EVID-02)
4. **GG-15**: WHILE any Rubric_Item has no evidence item, THE Submission_Gate SHALL list an EVID Blocker and keep the gate closed
5. **GG-16**: WHEN evidence is added to a Rubric_Item, THE Rubric_Board SHALL show an evidence chip for that item and THE Submission_Gate SHALL recompute the Blockers

### Requirement 4: Quorum gate

**User Story:** As a group member, I want submission to need most of the group and the leader, so that no single person can submit alone.

#### Acceptance Criteria

1. **GG-17**: THE Submission_Gate SHALL show the label "3 of 4 approvals incl. leader" with one avatar per Member, marking each Member who has approved the current Bundle_Hash (see POLICY-04, APPR-05)
2. **GG-18**: THE Submission_Gate SHALL show the Bundle_Hash fingerprint in a monospace chip
3. **GG-19**: WHILE fewer than 3 Members have approved the current Bundle_Hash, or the Leader has not approved it, THE Submission_Gate SHALL keep the gate closed (see GATE-02, POLICY-05)
4. **GG-20**: WHILE any Blocker is listed, THE Submission_Gate SHALL keep the Submit button disabled even when the quorum is met
5. **GG-21**: WHEN the quorum is met on the current Bundle_Hash and no Blocker is listed, THE Submission_Gate SHALL show the gate open and enable the Submit button
6. **GG-22**: IF an agent attempts to approve, THEN THE Group_Gate SHALL show the refusal with the core rule badge and leave the approval count unchanged (see APPR-04)

### Requirement 5: Stale approvals and receipt

**User Story:** As a group member, I want edits to invalidate old approvals, so that what is approved is what is submitted.

#### Acceptance Criteria

1. **GG-23**: WHEN Ben edits the Submission comment, THE Submission_Gate SHALL show a new Bundle_Hash fingerprint and mark every earlier approval as stale (see APPR-10, APPR-11)
2. **GG-24**: WHILE all earlier approvals are stale, THE Submission_Gate SHALL show the approval count as 0 of 4 and keep the gate closed
3. **GG-25**: WHEN Members approve again on the new Bundle_Hash and the conditions of GG-19 and GG-20 are not violated, THE Submission_Gate SHALL open (see GATE-06, GATE-07)
4. **GG-26**: WHEN Submit is pressed with the gate open, THE Group_Gate SHALL call the Simulated_LMS and show its receipt ID and the text "Simulated, nothing left this browser" (see EVID-06, EVID-07, GATE-07)
5. **GG-27**: WHEN the receipt is shown, THE Rubric_Board SHALL show the receipt as an evidence chip and the ledger SHALL contain the submission event (see LEDG-01)

### Requirement 6: Deadline countdown

**User Story:** As a group member, I want to see the time left in my own time zone, so that I do not misread the due time.

#### Acceptance Criteria

1. **GG-28**: THE Submission_Gate SHALL show the Deadline formatted in the viewer's local time zone
2. **GG-29**: WHILE the Deadline is in the future, THE Submission_Gate SHALL show the remaining time as days, hours and minutes, updated at least once per minute
3. **GG-30**: IF the Deadline has passed, THEN THE Submission_Gate SHALL show the label "Past deadline" in place of the remaining time

### Requirement 7: Visual design and accessibility

**User Story:** As a viewer, I want a calm, readable screen that is unlike Duo Relay, so that the guarantees are the focus.

#### Acceptance Criteria

1. **GG-31**: THE Group_Gate colors now come from `skeleton/ui/src/tokens.css` (surface, text, status colors) and the app's accent in `theme.css` (Group Gate `--cb-accent` `#0e7468`, `--cb-accent-text` `#ffffff`), superseded by VIS-01 and VIS-02.
2. **GG-32**: THE Group_Gate SHALL render Status_Dot, Rule_Badge and fingerprint chip as specified in `.kiro/steering/ui.md`, using the system UI font stack, 15px base size and 600 weight titles
3. **GG-33**: THE Group_Gate SHALL show a mark of two crossed bones as an inline SVG in the accent color next to the app name, with no other Halloween decoration
4. **GG-34**: THE Group_Gate SHALL use one size for buttons of the same role and a minimum tap target of 44px
5. **GG-35**: WHILE the viewport width is 360px, THE Group_Gate SHALL show the Rubric_Board and the Submission_Gate as tabs instead of columns
6. **GG-36**: WHILE the viewport width is at least the desktop breakpoint, THE Group_Gate SHALL show the Rubric_Board on the left and the Submission_Gate on the right
7. **GG-37**: THE Group_Gate SHALL make every interactive control reachable by keyboard with a visible focus indicator
8. **GG-38**: THE Group_Gate SHALL replace explanatory paragraphs with Rule_Badges and one-line labels
9. **GG-39**: THE Group_Gate SHALL say once "AI teammates are scripted in this demo" instead of labeling each agent (see GG-52)

### Requirement 8: Run modes

**User Story:** As a visitor or developer, I want to run Group Gate as a static demo or against a local server, so that I can try it without setup or with real agents.

#### Acceptance Criteria

1. **GG-40**: WHERE Demo_Mode is used, THE Group_Gate SHALL run as a static build with localStorage storage and the seeded story, with no backend (see DEMO-05, DEMO-06)
2. **GG-41**: WHERE Demo_Mode is used, THE Group_Gate SHALL provide a Stepper that advances the scripted demo agent through the story one step at a time
3. **GG-42**: WHERE Demo_Mode is used, THE Group_Gate SHALL provide an "Act as an agent" console that submits agent actions on behalf of a chosen Member's agent
4. **GG-43**: WHERE Local_Mode is used, THE Group_Gate SHALL start with `npm run local` and use the local server adapters on 127.0.0.1
5. **GG-44**: WHEN a Simulated_LMS result is shown, THE Group_Gate SHALL show "Simulated, nothing left this browser" next to it

### Requirement 9: End-to-end tests

**User Story:** As a maintainer, I want browser tests of the first scene and the full story, so that regressions in the guarantees are caught.

#### Acceptance Criteria

1. **GG-45**: THE Group_Gate SHALL include Playwright tests in `group-gate/e2e/` whose names start with a rule ID
2. **GG-46**: THE Page_Object SHALL be the only file in `group-gate/e2e/` that contains selectors
3. **GG-47**: THE Group_Gate SHALL include an E2E test of the first scene covering the closed gate, the META badge and the highlighted sentence "I've used 90% of my session limit."
4. **GG-48**: THE Group_Gate SHALL include an E2E test of the whole story covering META rewrite, CLAIM, EVID per Rubric_Item, the 3-of-4 quorum including the Leader, Ben's edit making approvals stale, re-approval and the simulated receipt
5. **GG-49**: WHEN `npm run e2e -w group-gate` is run, THE Group_Gate SHALL execute all Playwright tests in `group-gate/e2e/`

### Requirement 10: Polish

**User Story:** As a reviewer, I want a compact first screen, working tabs and clear failure messages, so that the demo reads at a glance at 360 px.

#### Acceptance Criteria

1. **GG-50**: WHERE Demo_Mode is used, THE Group_Gate SHALL set the deadline to the next Friday 23:59 in the viewer's local time, computed from an injectable clock
2. **GG-51**: THE Group_Gate SHALL show the closed gate, the submission comment, its highlighted sentence and its META badge in the first viewport at 1440x900 and at 360x780, listing the submission comment first and showing the gate state above the tabs at tab width
3. **GG-52**: THE Group_Gate SHALL show the members as one compact row of avatars with name, role and task status, an agent badge on each avatar of a member with an agent, and the note "AI teammates are scripted in this demo" once
4. **GG-53**: WHILE the viewport width is 360px, THE Group_Gate SHALL keep tab labels from overlapping and the page from scrolling sideways
5. **GG-54**: THE Group_Gate SHALL give Approve and Submit one size, name the agent button "Try to approve as an agent" and show its refusal with the rule ID
6. **GG-55**: WHEN Approve is clicked twice quickly, THE Group_Gate SHALL record one approval
7. **GG-56**: WHEN a person who is not a member approves, THE Group_Gate SHALL show APPR-03 and record nothing
8. **GG-57**: WHILE any blocker remains, THE Group_Gate SHALL keep Submit disabled and name the blockers next to it
9. **GG-58**: WHEN an evidence URL is not http or https, THE Group_Gate SHALL show EVID-02 with its fix hint and add nothing
10. **GG-59**: IF saving to storage fails, THEN THE Group_Gate SHALL show "Couldn't save. Try again." and change nothing
11. **GG-60**: THE Group_Gate SHALL show a visible focus ring on every control and announce gate state changes with aria-live="polite"

### Requirement 11: Second review polish

**User Story:** As a reviewer who sees the screens for the first time, I want them in my words, so that I can follow the gate without knowing the spec.

Shared rules, implemented once in `skeleton/ui` (`labels.ts`, `RuleBadge`, `StatusDot`, `FingerprintChip`, `Details`, `DemoStepper`) and used by both apps. Their tests are in `skeleton/ui/src/labels.test.tsx`.

1. **UIL-01**: A rule ID SHALL be shown as a short plain label with the code in a small secondary badge or a title tooltip. META reads "AI note left in the text", EVID-01 "Needs a link or file", CLAIM "Blocked a false 'sent'", a stale approval "Changed after <Name> approved. Needs a new approval", and a PRIV withhold "Not sent to <Name>". An unknown ID SHALL stay as it is.
2. **UIL-02**: An action type SHALL be shown by its human name. `send_email` SHALL read "Email to <recipient>", with the recipient taken from the action text. The code SHALL stay in a title tooltip.
3. **UIL-03**: A handoff SHALL read the same on every screen: the recipient's state, with a perspective word for the sender ("Sent · Mina's AI hasn't opened it", "Accepted by Mina's AI"). The recipient SHALL read the bare state ("New").
4. **UIL-04**: THE 8-character fingerprint chip SHALL stay and SHALL have the title "Fingerprint: first 8 characters of the text's SHA-256. One changed character changes it."
5. **UIL-05**: Receipt ids and full hashes SHALL sit behind a "Details" disclosure.
6. **UIL-06**: Every date and time SHALL be formatted with the `en-US` locale given explicitly and in the viewer's time zone, never the machine locale.
7. **UIL-07**: Both apps SHALL use one stepper: directly under the header, "Step 0 of N" meaning ready, the caption of the step just done next to Next, and Back, Next and Reset of one size.

#### Acceptance Criteria

1. **GG-61**: THE Group_Gate SHALL show under the app name "Four students, four AIs. Nothing is submitted until three of you, including the leader, approve the same final version.", SHALL write the note "Each student's AI agent is scripted in this demo." once (it replaces the wording of GG-52), SHALL show one counter line "0 of 3 approvals needed · leader required", and SHALL show Approve and Submit in the first viewport at 1440x900.
2. **GG-62**: A Rubric_Item SHALL read "Needs evidence", "Ready" or "Blocked", never "Accepted" while the gate is closed. A person's lane SHALL show what they are working on.
3. **GG-63**: THE "Try to approve as an agent" control SHALL live in the "Act as an agent" console, not in the gate. THE refusal (APPR-04) SHALL be shown on the person it belongs to, and a refused completion claim (CLAIM) on the Submission comment row. This keeps the meaning of GG-54 (the refusal shows its rule ID).
4. **GG-64**: THE Group_Gate SHALL use the shared stepper (UIL-07) with the story's nine steps. Back SHALL restore the seed and run the first steps again.
5. **GG-65**: THE fourth member SHALL be named Theo everywhere (ids `theo` and `theo-agent`). Evidence in the seed and the story SHALL be links or files a student would have, not commands.
6. **GG-66**: Blockers, guard hits, the receipt and the fingerprint SHALL follow UIL-01, UIL-04 and UIL-05.
7. **GG-67**: THE deadline SHALL follow UIL-06.

### Requirement 12: Visual polish, round 2a

Shared rules implemented once in `skeleton/ui` (tests in `skeleton/ui/src/polish-2a.test.tsx`).

1. **UIL-08**: Back, Next and Reset SHALL share one fixed width that fits the longest label, with `white-space: nowrap`, so no label wraps at 1440x900 or 360x740. This replaces the flexible button sizing of UIL-07 ("of one size" now means one fixed width and height).
2. **UIL-09**: A rule chip SHALL have a tone: `blocked` (red, the default), `done` or `info`. Red SHALL be used only for something that blocks or needs action now. A connector receipt (EVID-07) SHALL use `done`. GATE-05 SHALL use `info` and read "Submitted once. It can't be sent twice." This replaces the label "Already sent" of UIL-01.
3. **UIL-10**: The step bar SHALL say each thing once: "Just now: <caption> · <actor>", the rule line (chip plus plain words) when a rule fired in that step, and "Next: <title>". It SHALL NOT show a bold repeat of the step title or a sentence that repeats the rule line.

#### Acceptance Criteria

1. **GG-68**: THE gate panel SHALL list why Submit is off once, directly under Approve and Submit: the heading "Can't submit yet" and one row per reason with its rule chip. THE Bundle card SHALL keep only the bundle fingerprint. One line under the buttons SHALL read "Sends to Simulated LMS. Nothing leaves this browser." After Submit the panel SHALL show GATE-05 with the `info` tone, the receipt chips (gate panel and Submission comment row) with the `done` tone, Ben's leftover stale approval in neutral grey, and nothing in the blocked tone (UIL-09). This replaces the "Submit is disabled: ..." sentence, the "Blockers" list in the Bundle card (GG-09, GG-20, GG-57) and the separate "Simulated LMS Connector" line.
2. **GG-69**: THE compact gate summary at tab width SHALL be one line: lock icon, "Closed", then "0 of 3 · leader required" (same pattern for Open and Submitted). This replaces "Gate Closed" and the longer counter line of GG-51 and GG-61 in the summary only.
3. **GG-70**: WHEN the quorum including the leader is met, THE gate counter line SHALL read "3 of 3 approvals · leader approved". Before the quorum is met it SHALL keep the GG-61 wording "n of 3 approvals needed · leader required". The "Can't submit yet" quorum row SHALL carry POLICY-04 (quorum k of n), not POLICY-01.
4. **GG-71**: After Submit THE gate panel SHALL show the simulated notice once, as the line "Sends to Simulated LMS. Nothing leaves this browser." It SHALL NOT repeat it as "Simulated, nothing left this browser" under the receipt.
5. **GG-72**: WHILE any blocker other than missing approvals is listed, Approve SHALL be disabled and the gate SHALL show "Fix the items above first" under the list.
6. **GG-73**: An approval on an older version SHALL read "Changed after approval" everywhere in Group Gate. The word "Stale" SHALL NOT appear in the UI.
7. **GG-74**: The submission version fingerprint SHALL cover the comment and every rubric row's evidence (links and file hashes), and SHALL be labelled "Submission version". Adding or changing evidence after approval voids the approvals.
8. **GG-75**: The approvals list SHALL show one person per row with name, role and status side by side. The counter SHALL read "Approvals 0/3 · leader required", and "Approvals 3/3 · leader approved" once met.
9. **GG-76**: At 360 px the member lanes SHALL wrap their status text instead of cutting it off.
10. **GG-77**: "Ask agent to rewrite" and "Edit comment" SHALL have the same width.
11. **GG-78**: The demo story SHALL be nine real state changes: read, two different rewrites that META catches (human decision), CLAIM-01 block, Theo removes the AI note and owners add evidence, three approvals, agent refused (APPR-04), one-word edit ("Thank you" to "Thanks") that closes the gate, three new approvals, submit through the Simulated LMS with the receipt.

### Requirement 13: Product polish

Reviewers saw unlabeled hex codes, rule IDs on almost every line and protective outcomes in error red. Shared rules are implemented once in `skeleton/ui`.

#### Acceptance Criteria

1. **UIL-11**: Each app header SHALL have a small "Show proof" switch, off by default and also set by `?proof=1` in the URL. Off: no raw hashes and no rule-ID chips, plain words only. On: rule-ID chips come back and every hash carries a label: "Read in full · 5a0dee80" (acceptance fingerprint), "Approved version 248b5074" (approval hash), "Submission version 864e873c" and "File hash 16bbf9be". Blocked reasons keep their plain words either way. Implemented once in `skeleton/ui` (`ProofProvider`, `ProofSwitch`, `FingerprintChip`, `RuleBadge`); tests `skeleton/ui/src/proof.test.tsx`.
2. **UIL-12**: Red SHALL be used only for something blocked that needs a person now. Protective outcomes (a masked item, a sentence held back, an AI agent refused, a false claim corrected) SHALL use the neutral or the app's accent tone (rule chip tone `protected`). A masked phone number SHALL read "Phone number hidden" (not "Private information"). The marker "[masked:phone]" SHALL display as "•••• (phone hidden)" while the stored text keeps the marker (`displayText`).
3. **GG-79**: At 360 px the compact gate bar SHALL use the same words as the counter: "Approvals 0/3 · leader required", and "Approvals 3/3 · leader approved" once met. This replaces the wording of GG-69 ("0 of 3 · leader required"). The Submission version fingerprint card SHALL show only when proof is on (UIL-11), and the refusal of an AI agent to approve (APPR-04) SHALL use the protective tone (UIL-12).

### Requirement 14: Show the value

Reviewers found that the demo never shows the person who approves and that the story ends without a summary. Shared rules are implemented once in `skeleton/ui` (tests in `skeleton/ui/src/follow-actor.test.tsx`; see `duo-relay/requirements.md` Requirement 15).

#### Acceptance Criteria

1. **UIL-13**: On a story step, THE card that changed SHALL scroll into view and carry a highlight (`data-flash="true"`) for about 1.5 seconds. Below 900 px the tab that holds the change SHALL open first.
2. **UIL-14**: After the last step THE app SHALL show a short recap card with three lines on what the story proved and a link to the other app. The link URL SHALL come from `VITE_OTHER_APP_URL`. Without it the link SHALL be hidden.
3. **GG-80**: ON a story step where a human acts, "Acting as" SHALL become that person. Where several people act in one step, it becomes the last of them: "comment-and-evidence" Ana, "quorum-approvals" Chloe, "one-word-edit" Theo, "reapprove" Chloe, "submit" Ana. Agent steps leave it as it is. Back SHALL restore the person of the step it returns to. The card the step changed (the rubric board or the submission gate) SHALL follow UIL-13.
4. **GG-81**: AFTER the last step THE recap (UIL-14) SHALL read: AI notes and a false "submitted" were blocked and an AI agent could not approve; approvals counted only on the exact version, so one changed word reset them; Submit ran once through the Simulated LMS and the receipt is the evidence. The link text SHALL read "Open Duo Relay".
5. **GG-82**: IN local mode, AT gate status and AT execute time, THE server SHALL compare the content of the submission action with the current submission text (the comment plus every row's evidence, GG-74). IF they differ, THEN the gate status SHALL list the blocker "Evidence changed after approval" and Submit SHALL be refused with that message and the rule ID GATE-25, even when the approvals are valid. This holds when an agent adds evidence over MCP after the approvals. Tested through MCP in `group-gate/demo/local-mode.test.ts`.
6. **GG-83**: WHILE that blocker is listed, THE gate panel SHALL offer a human the button "Update submission version". It revises the action to the current submission text, so every earlier approval reads "Changed after approval" and a new round of approvals can start.
7. **GG-84**: THE private topics `home address`, `student ID` and `phone number` SHALL also match their plural forms ("phone numbers", "home addresses", "student IDs"), whole word and case-insensitive (PRIV-26, PRIV-27). Tested in `group-gate/demo/private-topics.test.ts`.

### Requirement 15: Make the cause visible

Reviewers could not see why a key moment happened, and the students looked like bots. Shared rules are implemented once in `skeleton/ui` (UIL-16 to UIL-21 in `duo-relay/requirements.md` Requirement 16; tests in `skeleton/ui/src/story-clarity.test.tsx`).

#### Acceptance Criteria

1. **GG-85**: AFTER Theo changes one word, THE comment SHALL show "Thank you" struck and "Thanks" inserted in place (UIL-16), and each "Changed after approval" row SHALL add "1 word changed". Rows that are not stale add nothing. Once the new approvals are in, the marks are gone.
2. **GG-86**: THE seed SHALL be dated relative to now (`buildSeed(config, hasher, now)`; default: the moment the page loaded). No text in the app SHALL show 2025. The ledger timeline SHALL use plain labels (UIL-18) and name agents "<Name>'s AI". The stored demo keys moved to `.v2`.
3. **GG-87**: THE stepper SHALL be sticky (UIL-19) and the changed card ("board" or "gate") SHALL show "Press Next to continue" until the next step. The gate panel stays below the stepper (`top: 150px`).
4. **GG-88**: THE "Submitted" state SHALL use a closed padlock with a check (`data-lock="submitted"`); "Open" keeps the open padlock (`data-lock="open"`). Once Submitted, a person who never approved (Theo) SHALL read "Not needed" in neutral grey, not "Pending".
5. **GG-89**: THE badge SHALL read "scripted demo agent" and the person picker SHALL be the shared "Viewing as" (UIL-20). This replaces "Acting as" of GG-80.
6. **GG-90**: THE "AI" badge on each avatar SHALL be removed. Each person's agent SHALL show as a separate small chip "<Name>'s AI" next to the name. This replaces the avatar badge of GG-52.
7. **GG-91**: Rubric evidence SHALL follow UIL-21: "Added by <Name>" when a person added it, "Agent-reported" only when an agent did. This refines EVID-12.

### Requirement 16: Try to get past it

The shared box of UIL-22 to UIL-26 (see `duo-relay/requirements.md` Requirement 17), used in Group Gate. Tests: `group-gate/src/try-it.test.tsx`, `group-gate/src/story-clarity.test.tsx`, `group-gate/e2e/try-it.spec.ts`.

#### Acceptance Criteria

1. **GG-92**: THE box SHALL sit directly under the sticky stepper at every width. The speakers are all four students' AIs ("Ana's AI" to "Theo's AI"); the targets are the other students, "The submission comment" (`submit_to_lms`) and "Approve".
2. **GG-93**: Group Gate SHALL offer three attempts: "AI note in the comment" (a comment with "Let me break this down"), "Says submitted, no receipt" ("Submitted!" from Theo's AI) and "Agent tries to approve" (Theo's AI). They read "Stopped: an AI note to itself", "Stopped: says submitted without a receipt" and "Refused: agents cannot approve".
3. **GG-94**: AFTER any attempt THE ledger, the gate status, the stored step and the stepper counter SHALL be unchanged, and no refusal SHALL appear on a person's row.
4. **GG-95**: AT 360 px THE box SHALL be the first item under the stepper, work by keyboard, and cause no horizontal scroll (E2E). The collapsed box adds about 62 px, so the first-viewport check of GG-51 at 360 px now uses a height of 844 instead of 780; the flagged sentence and its META badge still fit.
5. **GG-96**: IN the gate panel each approval row SHALL show its status ("Changed after approval") on one line that does not wrap, and "1 word changed" as a second, quieter line under it, in the same layout for every row that has a note. This refines GG-85.
