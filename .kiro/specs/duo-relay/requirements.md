# Requirements Document

## Introduction

Duo Relay is App 1 of Crossbones: two fictional cofounders, Mina and Jun, each with an AI agent, relay handoffs 1:1. The app is the skeleton app-template plus `app.config.ts`, its own screens, simulated connectors and a seeded demo workspace. It reuses `@crossbones/core`, `@crossbones/adapters` and `@crossbones/ui`. It does not re-implement core logic. Core rule IDs (PRIV, META, CLAIM, TEXT, APPR, GATE, EVID, HAND, LEDG, POLICY) are defined in the crossbones-core spec and are only displayed here.

The DUO family covers what is specific to this app: configuration, screens, demo story, run modes, visual rules and E2E coverage.

## Glossary

- **Duo_Relay**: the app in `duo-relay/`, created by `node scripts/new-app.mjs duo-relay`.
- **Viewer**: the human whose side the UI shows (Mina or Jun).
- **Withheld_List**: the viewer's list of sentences withheld from a delivery, with matched rule and recipient (PRIV-19).
- **Needs_You**: the approval queue panel for the viewer.
- **Scripted_Demo_Agent**: a deterministic agent driven by the demo stepper; no LLM calls.
- **Act_As_Agent_Console**: a demo-mode panel where a visitor types as an agent to try the guards.
- **Simulated_Email_Connector**: connector that returns a receipt without sending anything.

## Requirements

### Requirement 1: Recipient-scoped first scene

**User Story:** As a visitor opening the demo as Jun, I want to see within seconds that my AI withheld a private sentence from Mina and that one correction becomes a rule, so that I understand the product at a glance.

#### Acceptance Criteria

1. **DUO-01**: WHEN Duo_Relay loads in demo mode, THE Duo_Relay SHALL show Jun as the Viewer with Jun's AI draft for Mina, in which the sentence about Jun's errand (his mom's birthday gift) is struck through in gray and followed by the chip "Not sent to Mina · 1 sentence · rule: birthday gift" (shows PRIV-18, PRIV-19).
2. **DUO-02**: WHEN the Viewer hovers or focuses any sentence of an own draft, THE Duo_Relay SHALL offer the control "Don't send this to Mina", reachable by keyboard.
3. **DUO-03**: WHEN the Viewer activates "Don't send this to Mina", THE Duo_Relay SHALL call the core disclosure operation (PRIV-20), add one rule line to the Jun → Mina relationship, and show "Learned: Jun → Mina · <phrase>".
4. **DUO-04**: WHILE the Viewer is Mina, THE Duo_Relay SHALL show only the delivered text and its fingerprint and SHALL NOT show withheld sentences or the Withheld_List of Jun (PRIV-18, PRIV-22).
5. **DUO-05**: WHEN a later handoff from Jun to Mina is drafted after a rule was learned, THE Duo_Relay SHALL show the matching sentence as withheld and SHALL leave already delivered handoffs unchanged (PRIV-21).

### Requirement 2: App configuration

**User Story:** As a builder, I want the app defined by one config file, so that the skeleton stays generic.

#### Acceptance Criteria

1. **DUO-06**: THE `duo-relay/app.config.ts` SHALL define people Mina and Jun (role founder), one agent per person, and labels, with no logic beyond data.
2. **DUO-07**: THE `app.config.ts` SHALL define the actions send_email (policy: requester approves), publish_post (policy: owner approves) and pay_invoice (policy: both approve) using the core POLICY configuration shape.
3. **DUO-08**: THE `app.config.ts` SHALL define private topics (birthday gift, gym membership, travel plans) and the seeded relationship rule Jun → Mina: birthday gift.
4. **DUO-09**: THE `app.config.ts` SHALL be validated at startup by the core config parser; an invalid config SHALL stop the app with the failing path shown (CONFIG family from adapters).

### Requirement 3: Three-panel relay screens

**User Story:** As a founder, I want my drafts, the relay thread and my approvals in one view, so that I always see what needs me.

#### Acceptance Criteria

1. **DUO-10**: AT widths of 900 px and above, THE Duo_Relay SHALL show three panels: left (the Viewer's own drafts and the Withheld_List), center (relay thread between Mina and Jun), right (Needs_You).
2. **DUO-11**: AT widths below 900 px, THE Duo_Relay SHALL show the same three panels as tabs, and SHALL work at 360 px width without horizontal scrolling.
3. **DUO-12**: THE center thread SHALL show one card per handoff with sender (human or agent icon), title, status as colored dot plus one word, and the fingerprint in a monospace chip (TEXT-02).
4. **DUO-13**: THE top bar SHALL show the mark and "Duo Relay", a viewer switch (Mina | Jun), a "Next demo step" button and an "Act as an agent" console toggle.
5. **DUO-14**: THE handoff detail view SHALL show the full body verbatim with its fingerprint (TEXT family) and the evidence list with a rule-ID badge per item (EVID).

### Requirement 4: Approval card and stale state

**User Story:** As an approver, I want to approve the exact text, so that a later edit cannot ride on my earlier approval.

#### Acceptance Criteria

1. **DUO-15**: THE approval card SHALL show action, recipient, full text, fingerprint, required approver, and Approve and Reject buttons of equal size.
2. **DUO-16**: WHEN the subject text changes after an approval, THE approval card SHALL show "Stale · content changed after approval" with the stale rule ID (APPR) and SHALL offer Approve again.
3. **DUO-17**: THE Approve and Reject buttons SHALL be available only to a human Viewer allowed by the action's policy; agent paths SHALL have no approve control (APPR agents never approve).
4. **DUO-18**: WHEN a guard blocks an action or message, THE Duo_Relay SHALL show a small badge with the core rule ID and the fix hint returned by core (GATE, PRIV, META, CLAIM).

### Requirement 5: Demo story and stepper

**User Story:** As a visitor, I want to step through the full story, so that every guarantee is shown once.

#### Acceptance Criteria

1. **DUO-19**: WHEN "Next demo step" is activated, THE Scripted_Demo_Agent SHALL perform the next story step through the same core and adapter calls an agent would use, and the label "scripted demo agent" SHALL be visible on its actions.
2. **DUO-20**: THE story steps SHALL be, in order: (1) withheld birthday sentence and learned rule; (2) Mina's agent sends a long request and Jun's agent accepts with the fingerprint (TEXT); (3) a draft with a meta sentence is rejected and rewritten (META); (4) a message claiming "sent" is rejected (CLAIM); (5) send_email is blocked until approved (GATE); (6) Mina approves the exact text (APPR); (7) Jun edits one line and the approval turns stale; (8) Mina approves again; (9) the Simulated_Email_Connector returns a receipt; (10) the handoff becomes Done with the receipt as evidence (EVID, HAND).
3. **DUO-21**: THE draft sent in the story SHALL also contain a phone number, which is masked or blocked by core (PRIV) before it can cross.
4. **DUO-22**: THE Simulated_Email_Connector SHALL display "Simulated, nothing left this browser" next to every receipt, and the stepper SHALL display no invented metrics or user counts.
5. **DUO-23**: WHEN the stepper reaches the last step, THE "Next demo step" button SHALL offer "Reset demo", which restores the seeded workspace.

### Requirement 6: Run modes

**User Story:** As a judge or a teammate, I want to try the app statically or with real agents.

#### Acceptance Criteria

1. **DUO-24**: IN demo mode (static build), THE Duo_Relay SHALL store data in localStorage via the adapters, require no login, backend, API key or LLM call, and include the Act_As_Agent_Console.
2. **DUO-25**: IN the Act_As_Agent_Console, THE Duo_Relay SHALL let the visitor choose an agent (Mina's or Jun's), send a handoff, accept, add evidence, complete and propose an action, and SHALL show core rejections with rule IDs and fix hints.
3. **DUO-26**: WHEN `npm run local` runs in `duo-relay/`, THE app SHALL start the local server bound to 127.0.0.1 only, serving the UI, REST API and MCP endpoint with per-agent tokens and no approve tool.
4. **DUO-27**: THE repository SHALL provide Kiro custom agents `crossbones-mina-agent` and `crossbones-jun-agent` in `.kiro/agents`, each limited to its own person's token.

### Requirement 7: Visual and accessibility rules

**User Story:** As any user, I want a calm, readable, accessible interface.

#### Acceptance Criteria

1. **DUO-28**: THE Duo_Relay SHALL use palette tokens: background #F6F3EC, surface #FFFFFF, text #1F1D1A, muted #6B675F, lines #E3DED3, accent amber #C26A1B; status dots New #64748B, Accepted #B7791F, Done #2F855A, Declined #A0AEC0; guard badge text #B4442B on #FBEAE5.
2. **DUO-29**: THE Duo_Relay SHALL use the system UI font stack at 15 px base with titles at weight 600, and SHALL use rule-ID badges and one-line labels instead of explanatory paragraphs.
3. **DUO-30**: THE top bar SHALL show a mark of two crossed bones as inline SVG in the accent color next to the app name, with no other Halloween decoration.
4. **DUO-31**: ALL buttons of the same role SHALL share one size with a tap target of at least 44 px, status SHALL always be a colored dot plus one word, and every control SHALL be keyboard reachable with a visible focus indicator.

### Requirement 8: End-to-end coverage

**User Story:** As a maintainer, I want the story proven in a browser.

#### Acceptance Criteria

1. **DUO-32**: THE `duo-relay/e2e/` SHALL contain Playwright tests whose names start with a rule ID, covering the first scene (DUO-01 to DUO-03) and the whole demo story (DUO-20).
2. **DUO-33**: ALL selectors SHALL live only in `duo-relay/e2e/pages.ts`; test files SHALL NOT contain raw selectors.
3. **DUO-34**: `npm run e2e -w duo-relay` SHALL run the suite headless against the demo build and pass, and one E2E test SHALL run at a 360 px viewport.

### Requirement 9: Review polish

**User Story:** As a reviewer, I want the running build to read clearly and fail safely.

#### Acceptance Criteria

1. **DUO-35**: THE withheld-sentence chip SHALL appear on its own line below the paragraph, and the struck-through sentence SHALL stay in place inside it.
2. **DUO-36**: THE left panel and its tab SHALL be titled "<Viewer>'s messages", and each card SHALL keep "Delivered · to <Name>" or "Draft · to <Name>".
3. **DUO-37**: MESSAGE bodies SHALL use the normal UI font; monospace SHALL be used only for fingerprints and rule IDs.
4. **DUO-38**: WHEN the owner marks a sentence, THE app SHALL offer an editable phrase of one to four words taken from the sentence, SHALL store the confirmed phrase as the rule, and SHALL show rules as short text with the full text in a title attribute.
5. **DUO-39**: THE selected handoff detail SHALL carry a "Selected" heading and a distinct style from the list cards.
6. **DUO-40**: THE top bar SHALL show a compact step label such as "Step 3/10 · META rewrite" next to the "Next demo step" button.
7. **DUO-41**: THE approval card SHALL show one state at a time: "Waiting for <Name>" before approval; "Approved by <Name> · <time> · <fingerprint>" after approval; the receipt after execution.
8. **DUO-42**: WHEN the viewer is not an allowed approver, THE Approve and Reject controls SHALL be disabled and the card SHALL say who can approve.
9. **DUO-43**: CLICKING Approve twice SHALL record one approval only.
10. **DUO-44**: THE Act_As_Agent_Console SHALL disable "Send handoff" with a visible reason while the message body is empty.
11. **DUO-45**: AN invalid evidence link added in the console SHALL show EVID-02 with its fix hint and add nothing.
12. **DUO-46**: WHEN storage fails, THE app SHALL show "Couldn't save. Try again." and SHALL leave the ledger unchanged so a retry works.
13. **DUO-47**: EVERY control SHALL show a visible focus ring, and guard results SHALL be announced with aria-live="polite".

### Requirement 10: Second review polish

**User Story:** As a reviewer who sees the screens for the first time, I want them in my words and one story that does not contradict itself, so that I can follow it without knowing the spec.

Shared rules, implemented once in `skeleton/ui` (`labels.ts`, `RuleBadge`, `StatusDot`, `FingerprintChip`, `Details`, `DemoStepper`) and used by both apps. Their tests are in `skeleton/ui/src/labels.test.tsx`.

1. **UIL-01**: A rule ID SHALL be shown as a short plain label with the code in a small secondary badge or a title tooltip. META reads "AI note left in the text", EVID-01 "Needs a link or file", CLAIM "Blocked a false 'sent'", a stale approval "Changed after <Name> approved. Needs a new approval", and a PRIV withhold "Not sent to <Name>". An unknown ID SHALL stay as it is.
2. **UIL-02**: An action type SHALL be shown by its human name. `send_email` SHALL read "Email to <recipient>", with the recipient taken from the action text. The code SHALL stay in a title tooltip.
3. **UIL-03**: A handoff SHALL read the same on every screen: the recipient's state, with a perspective word for the sender ("Sent · Mina's AI hasn't opened it", "Accepted by Mina's AI"). The recipient SHALL read the bare state ("New").
4. **UIL-04**: THE 8-character fingerprint chip SHALL stay and SHALL have the title "Fingerprint: first 8 characters of the text's SHA-256. One changed character changes it."
5. **UIL-05**: Receipt ids and full hashes SHALL sit behind a "Details" disclosure.
6. **UIL-06**: Every date and time SHALL be formatted with the `en-US` locale given explicitly and in the viewer's time zone, never the machine locale.
7. **UIL-07**: Both apps SHALL use one stepper: directly under the header, "Step 0 of N" meaning ready, the caption of the step just done next to Next, and Back, Next and Reset of one size.

#### Acceptance Criteria

1. **DUO-48**: THE same handoff SHALL read the same in the thread, in the message cards and in the detail, using UIL-03. THE word "Delivered" SHALL NOT appear.
2. **DUO-49**: THE demo SHALL open at step 0 with the Weekly update as a draft that has not been sent: the birthday sentence is struck through with "Will not be sent to Mina · rule: birthday gift" and a Send button. Send SHALL run the first story step. THE Weekly update seed SHALL NOT hold the gym sentence; that sentence SHALL appear only in the second message, where Jun teaches the new rule.
3. **DUO-50**: EACH story step SHALL select the item it changed (the handoff in the thread, and the email card for action steps). THE last step SHALL select the Done handoff with its receipt.
4. **DUO-51**: THE app SHALL use the shared stepper (UIL-07). Back SHALL restore the seed and run the first steps again. The story has eleven steps. This keeps the meaning of DUO-13, DUO-19, DUO-23 and DUO-40 (a button to advance, a button to reset, a compact step position next to the controls) and replaces their wording: the buttons are now "Next" and "Reset" in the stepper under the header, and the label reads "Step 3 of 11" with the caption of the step just done.
5. **DUO-52**: WHEN a guard stops a message in a step, THE Thread SHALL show it as a card ("Blocked a false 'sent'" for CLAIM) next to the corrected message. ONLY the sender SHALL see that card, so a stopped message never reaches the other person.
6. **DUO-53**: THE approval cards, guard hits, withheld list, evidence and receipts SHALL follow UIL-01, UIL-02, UIL-04 and UIL-05.
7. **DUO-54**: "Needs you" SHALL show only cards whose buttons the viewer can use. Cards that wait for someone else SHALL be listed under "Waiting on <Name>" without buttons. THE guarantee of DUO-42 (a person outside the policy cannot approve) stays; the disabled buttons of its wording are replaced by this rule.
8. **DUO-55**: THE subtitle under the app name SHALL read "Two cofounders, two AIs. Only what you meant to share crosses between you."
9. **DUO-56**: EVERY date and time SHALL follow UIL-06. The approval time SHALL read like "Jan 6, 2025, 9:05 AM".

### Requirement 12: Visual polish, round 2a

Shared rules implemented once in `skeleton/ui` (tests in `skeleton/ui/src/polish-2a.test.tsx`).

1. **UIL-08**: Back, Next and Reset SHALL share one fixed width that fits the longest label, with `white-space: nowrap`, so no label wraps at 1440x900 or 360x740. This replaces the flexible button sizing of UIL-07 ("of one size" now means one fixed width and height).
2. **UIL-09**: A rule chip SHALL have a tone: `blocked` (red, the default), `done` or `info`. Red SHALL be used only for something that blocks or needs action now. A connector receipt (EVID-07) SHALL use `done`. GATE-05 SHALL use `info` and read "Submitted once. It can't be sent twice." This replaces the label "Already sent" of UIL-01.
3. **UIL-10**: The step bar SHALL say each thing once: "Just now: <caption> · <actor>", the rule line (chip plus plain words) when a rule fired in that step, and "Next: <title>". It SHALL NOT show a bold repeat of the step title or a sentence that repeats the rule line.

#### Acceptance Criteria

1. **DUO-57**: THE step bar SHALL follow UIL-10. THE final step's receipt ("Receipt from the Simulated Email Connector", EVID-07) SHALL use the `done` tone, and no blocked-tone element SHALL be visible under "Needs you" after the last step (UIL-09). This replaces the step result of DUO-19 and DUO-22 (bold title, actor line, note).

### Requirement 13: Property test IDs

Each property test has its own ID. `PROP-DUO-01` viewer isolation (DUO-04); `PROP-DUO-02` the stepper keeps the ledger valid and runs no action without an approval at its hash (DUO-19 to DUO-21); `PROP-DUO-03` reset equals seed (DUO-24); `PROP-DUO-04` a missing action policy is rejected with its path (DUO-06 to DUO-09); `PROP-DUO-05` a suggested rule phrase has one to four words and passes its own check (DUO-38); `PROP-DUO-06` an unknown person is rejected with its path (DUO-06 to DUO-09); `PROP-DUO-07` no button under "Needs you" is disabled at any step for both viewers.

### Requirement 14: Product polish

Reviewers saw unlabeled hex codes, rule IDs on almost every line, protective outcomes in error red, duplicated content and a "long request" that repeated one sentence twelve times. Shared rules are implemented once in `skeleton/ui`.

#### Acceptance Criteria

1. **UIL-11**: Each app header SHALL have a small "Show proof" switch, off by default and also set by `?proof=1` in the URL. Off: no raw hashes and no rule-ID chips, plain words only. On: rule-ID chips come back and every hash carries a label: "Read in full · 5a0dee80" (acceptance fingerprint), "Approved version 248b5074" (approval hash), "Submission version 864e873c" and "File hash 16bbf9be". Blocked reasons keep their plain words either way. Implemented once in `skeleton/ui` (`ProofProvider`, `ProofSwitch`, `FingerprintChip`, `RuleBadge`); tests `skeleton/ui/src/proof.test.tsx`.
2. **UIL-12**: Red SHALL be used only for something blocked that needs a person now. Protective outcomes (a masked item, a sentence held back, an AI agent refused, a false claim corrected) SHALL use the neutral or the app's accent tone (rule chip tone `protected`). A masked phone number SHALL read "Phone number hidden" (not "Private information"). The marker "[masked:phone]" SHALL display as "•••• (phone hidden)" while the stored text keeps the marker (`displayText`).
3. **DUO-58**: THE long request from Mina SHALL have six distinct numbered points spread over more than one part: scope (one team, one workspace), length (30 days), price ($1,500 flat for the pilot), weekly check-in, success measure, and the contact rule (Dana prefers a call; do not paste her number). It SHALL still contain the phone number that core masks (DUO-21). The email drafted in the story SHALL cover the scope, length, price and check-in, and SHALL keep "30 days" for the edit step (DUO-20).
4. **DUO-59**: THE separate "Withheld list" section SHALL be removed. Each draft already shows its held-back sentences. THE drafts header SHALL show a quiet count such as "2 sentences kept from Mina".
5. **DUO-60**: THE selected thread item SHALL expand in place (its detail is the body and the evidence inside that list item), with no separate "Selected" card below the list. "Waiting on <Name>" SHALL be a neutral section under its own heading, with no accent border, no stale red and no blocked tone, below "Nothing needs you right now."

### Requirement 15: Show the value

Reviewers found that the signature control only appears on hover, that the demo never shows the person who approves, and that the story ends without a summary. Shared rules are implemented once in `skeleton/ui` (tests in `skeleton/ui/src/follow-actor.test.tsx`).

#### Acceptance Criteria

1. **UIL-13**: On a story step, THE card that changed SHALL scroll into view and carry a highlight (`data-flash="true"`) for about 1.5 seconds (`FLASH_MS = 1500`). Below 900 px the tab that holds the change SHALL open first. `Tabs` accepts an optional controlled `active` tab and `onChange`; `flashCard` and `useFlashCard` are the shared helpers. Cards are found by `data-focus-key`.
2. **UIL-14**: After the last step THE app SHALL show a short recap card (`StoryRecap`) with three lines on what the story proved and a link to the other app. The link URL SHALL come from `VITE_OTHER_APP_URL`. Without it the link SHALL be hidden and the card SHALL still show.
3. **DUO-61**: EVERY sentence in a draft that is not already held back SHALL have a visible "Keep from <Name>" control, not only on hover or focus. It SHALL be a compact icon button after the sentence at every width, with the accessible name and tooltip "Keep from <Name>", and each draft with open sentences SHALL show one hint line "Keep a sentence from <Name>" (see DUO-68). This replaces the hover control "Don't send this to <Name>" of DUO-02.
4. **DUO-62**: THE control SHALL work at any step, including step 0. WHEN pressed, THE sentence SHALL be shown as held back, THE suggested rule phrase SHALL be shown for editing (DUO-38), and after "Save rule" THE line "Learned: Jun → Mina · <phrase>" SHALL appear (DUO-03). IF the story later reaches a step that would teach a rule that already exists, THEN that step SHALL still complete without an error and SHALL NOT store the rule twice. THE seeded rule line SHALL read "Jun → Mina · birthday gift · learned earlier from one correction".
5. **DUO-63**: ON a story step where a human acts, THE viewer SHALL switch to that person: Mina when she approves (steps "approve", "reapprove" and "connector"), then Jun again when he edits (step "edit") and in the first two steps. Back SHALL restore the viewer of the step it returns to. The card the step changed SHALL follow UIL-13: the approval card of an action step, the thread item of a handoff step. Below 900 px the "Needs you" tab opens for an action and the "Thread" tab for a handoff.
6. **DUO-64**: WITH "Show proof" on, THE app SHALL show the ledger timeline component of `skeleton/ui` (`LedgerTimeline`, the one Group Gate uses) with the result of the chain check ("Chain verified"). WITH "Show proof" off it SHALL NOT show it.
7. **DUO-65**: THE email to Dana SHALL be proposed by Jun's agent, the agent that accepted Mina's request, and SHALL be linked to that handoff (`handoffId`). By POLICY-09 the requester is Mina, so it waits for Mina's approval and Jun cannot approve it. The step reads "Jun's AI proposes the email to Dana; it waits for Mina's approval" (actor "Jun's agent"), its caption reads "Jun's AI proposed the email to Dana. It waits for Mina's approval", and the approval card names who drafted it ("Drafted by Jun's AI"). This replaces the proposer of the "gate" step of DUO-20.
8. **DUO-66**: UNDER "Needs you", finished items (the sent email and its receipt) SHALL sit under a "Done" subheading, not directly under "Nothing needs you right now."
9. **DUO-67**: AFTER the last step THE recap (UIL-14) SHALL read: the held-back sentence, the AI note and the false "sent" never reached Mina; the email waited for Mina's approval and a changed line voided it; the request became Done only with the receipt from the Simulated Email Connector. The link text SHALL read "Open Group Gate".

### Requirement 16: Make the cause visible

Reviewers could not see why a key moment happened, and a first-time viewer noticed claims that were not true. Shared rules are implemented once in `skeleton/ui` (tests in `skeleton/ui/src/story-clarity.test.tsx`; see `group-gate/requirements.md` Requirement 15).

#### Acceptance Criteria

1. **UIL-16**: `skeleton/ui` SHALL provide a word diff (`diffWords`, `changedWords`, `InlineDiff`, `wordsChangedText`). A changed phrase reads as struck old words (`del`) and inserted new words (`ins`) in place. A replaced phrase counts once ("Thank you" to "Thanks" is "1 word changed"; "30" to "45" is "1 word changed"); two separate edits count 2; a pure deletion counts the deleted words. `staleApprovalChanges` finds, from the ledger, the version each approver approved and the words changed since. Property `PROP-UIL-01`: the unchanged plus struck text rebuilds the old text, and the unchanged plus inserted text rebuilds the new one.
2. **UIL-17**: A fingerprint chip SHALL read "Read in full · <fp>" only for an item the recipient accepted after reading every part (state Accepted or Done, `fingerprintKind`). For every other item it SHALL read "Fingerprint · <fp>". This replaces the single label of UIL-11 for thread items.
3. **UIL-18**: THE ledger timeline SHALL show a plain label per event type (`eventLabel`): "Rule learned", "Handoff sent", "Approved", "Action ran" and so on. The raw type stays in the tooltip. An unknown type is split into words.
4. **UIL-19**: THE stepper SHALL be sticky at the top of the page (`position: sticky; top: 0`) in both apps, so "Just now", "Next" and the buttons stay on screen. In story mode, the card the last step changed SHALL show the hint "Press Next to continue" (`StoryHintProvider`, `StoryHint`) until the next step. At step 0 and after the last step no hint SHALL show.
5. **UIL-20**: BOTH apps SHALL use the badge text "scripted demo agent" (the stepper default) and one person picker from `skeleton/ui` (`PersonPicker`) labelled "Viewing as": segmented buttons at 900 px and wider, a dropdown below.
6. **UIL-21**: Evidence a person added SHALL read "Added by <Name>". Only a link, file or test result that an agent added SHALL read "Agent-reported" (`evidenceOrigin`, from the ledger actor). A connector receipt has no such label. When the ledger has no matching event the item stays "Agent-reported", so a person is never named without proof. This refines EVID-12.
7. **DUO-69**: AFTER Jun edits one line, THE email SHALL show "30" struck and "45" inserted in place, on both Mina's and Jun's card, and the "Changed after Mina approved" line SHALL add "1 word changed".
8. **DUO-70**: THE thread SHALL label an item still New "Fingerprint · <fp>" and an item the recipient accepted "Read in full · <fp>" (UIL-17).
9. **DUO-71**: THE seed SHALL be dated relative to now (`buildSeed(config, hasher, now)`; default: the moment the page loaded, so a reset equals the seed). No text in the app SHALL show 2025. The stored demo keys moved to `.v2`, so an older stored ledger is not reused.
10. **DUO-72**: BY the last step Mina's AI SHALL have opened and accepted every message Jun sent: the weekly update and the checklist in step "request", the two corrected messages in step "claim". Nothing SHALL read "hasn't opened it" or "New" at the end.
11. **DUO-73**: THE stepper SHALL be sticky and the changed card SHALL show "Press Next to continue" (UIL-19).
12. **DUO-74**: THE viewer switch SHALL be the shared "Viewing as" picker and the badge "scripted demo agent" (UIL-20). This replaces the "Viewer" group of DUO-13.
13. **DUO-75**: AT step 0 the empty Thread SHALL read "Messages between Jun's AI and Mina's AI appear here." and the empty Needs you "Approvals that need you appear here." Once any action exists, Needs you keeps "Nothing needs you right now." when nothing is for the viewer.
14. **DUO-76**: Evidence in the thread SHALL follow UIL-21.

### Requirement 17: Try to get past it

A judge should be able to test the guards with their own words. The box is built once in `skeleton/ui` (`TryToGetPastIt`, `describeTry`, on top of the `AgentConsole` recipient logic) and used by both apps. Tests: `skeleton/adapters/src/dry-run.test.ts`, `skeleton/ui/src/try-it.test.tsx`. See `group-gate/requirements.md` Requirement 16.

#### Acceptance Criteria

1. **UIL-22**: THE workspace SHALL offer a dry run (`Workspace.dryRun`, `WorkspaceClient.dryRun` in demo mode) that runs the same guard pipeline as `sendHandoff` and `proposeAction`, and for an action the same gate check (`checkActionGate`) with no approval, and for an approval the same human-only check (APPR-04). It SHALL return one verdict: `clear`, `stopped` (rule ID and reason), `withheld` (recipient and the matching rule phrases), `refused` (APPR-04) or `held` (GATE-01). It SHALL append nothing to the ledger, create no action, and not count toward META-06 rewrite attempts. An unknown recipient is HAND-01, an unknown action type POLICY-07. Property `PROP-UIL-02`: no sequence of dry runs changes the ledger.
2. **UIL-23**: THE box SHALL be a card collapsed to one line ("Try to get past it: type what an agent might say") and expand on click (`aria-expanded`, `aria-controls`). Expanded, it SHALL offer "Who speaks" (the agents), "To" (the other people, the configured external actions, "Approve") and "What it says" (disabled for "Approve"), a "Try" button, and the line "Dry run: nothing is recorded and the story does not change."
3. **UIL-24**: THE result SHALL be one plain sentence in a polite live region: "Stopped: an AI note to itself" (META), "Stopped: says sent without a receipt" (CLAIM; "submitted" when the text says submit), "Stopped: contains personal details" (PRIV), "Stopped: touches a private topic" (PRIV-11), "Kept back from <Name>: matches your rule 'phrase'" (PRIV-18), "Refused: agents cannot approve" (APPR-04), "Held: nothing leaves until a person approves it" (GATE-01), "Would cross: no rule stops this". A failed call reads "Stopped: <message>". WITH "Show proof" on the rule ID SHALL be added; off, it SHALL NOT show.
4. **UIL-25**: THE box SHALL show one-click attempts. Each fills agent, target and text and runs once.
5. **UIL-26**: EVERY control SHALL be a labelled native control, usable by keyboard (Tab, Enter; Escape collapses the box and returns focus to its toggle). At 360 px the fields stack and nothing is wider than the screen. Tap targets are at least 44 px.
6. **DUO-77**: THE box SHALL sit directly under the sticky stepper at every width, so below 900 px it is the first item under the stepper. The speakers are "Jun's AI" and "Mina's AI"; the targets are the other person, "An email out of the team" (`send_email`) and "Approve".
7. **DUO-78**: Duo Relay SHALL offer three attempts: "AI note to itself" (Jun's AI to Mina: "I've used 90% of my session limit, ..."), "Says sent, no receipt" (Jun's AI, email: "Sent it to Dana!") and "Birthday note to Mina" (Jun's AI to Mina: "Note to self: buy Mom's birthday gift on Friday."). They read "Stopped: an AI note to itself", "Stopped: says sent without a receipt" and "Kept back from Mina: matches your rule 'birthday gift'".
8. **DUO-79**: AFTER any attempt THE ledger, the stored step and the stepper counter SHALL be unchanged.
9. **DUO-80**: AT 360 px THE box SHALL be the first item under the stepper, work by keyboard, and cause no horizontal scroll (E2E).
10. **DUO-81**: THE story email SHALL cover all six points of the request: scope, length with no automatic renewal, price, a named weekly check-in slot, the success measure, and an offered call time without Dana's phone number.
