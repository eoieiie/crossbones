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

1. **DUO-01**: WHEN Duo_Relay loads in demo mode, THE Duo_Relay SHALL show Jun as the Viewer with Jun's AI draft for Mina, in which the sentence about Jun's move is struck through in gray and followed by the chip "Not sent to Mina · 1 sentence · rule: moving" (shows PRIV-18, PRIV-19).
2. **DUO-02**: WHEN the Viewer hovers or focuses any sentence of an own draft, THE Duo_Relay SHALL offer the control "Don't send this to Mina", reachable by keyboard.
3. **DUO-03**: WHEN the Viewer activates "Don't send this to Mina", THE Duo_Relay SHALL call the core disclosure operation (PRIV-20), add one rule line to the Jun → Mina relationship, and show "Learned: Jun → Mina · <phrase>".
4. **DUO-04**: WHILE the Viewer is Mina, THE Duo_Relay SHALL show only the delivered text and its fingerprint and SHALL NOT show withheld sentences or the Withheld_List of Jun (PRIV-18, PRIV-22).
5. **DUO-05**: WHEN a later handoff from Jun to Mina is drafted after a rule was learned, THE Duo_Relay SHALL show the matching sentence as withheld and SHALL leave already delivered handoffs unchanged (PRIV-21).

### Requirement 2: App configuration

**User Story:** As a builder, I want the app defined by one config file, so that the skeleton stays generic.

#### Acceptance Criteria

1. **DUO-06**: THE `duo-relay/app.config.ts` SHALL define people Mina and Jun (role founder), one agent per person, and labels, with no logic beyond data.
2. **DUO-07**: THE `app.config.ts` SHALL define the actions send_email (policy: requester approves), publish_post (policy: owner approves) and pay_invoice (policy: both approve) using the core POLICY configuration shape.
3. **DUO-08**: THE `app.config.ts` SHALL define private topics (moving, family event, travel plans) and the seeded relationship rule Jun → Mina: moving.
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
2. **DUO-20**: THE story steps SHALL be, in order: (1) withheld moving sentence and learned rule; (2) Mina's agent sends a long request and Jun's agent accepts with the fingerprint (TEXT); (3) a draft with a meta sentence is rejected and rewritten (META); (4) a message claiming "sent" is rejected (CLAIM); (5) send_email is blocked until approved (GATE); (6) Mina approves the exact text (APPR); (7) Jun edits one line and the approval turns stale; (8) Mina approves again; (9) the Simulated_Email_Connector returns a receipt; (10) the handoff becomes Done with the receipt as evidence (EVID, HAND).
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
