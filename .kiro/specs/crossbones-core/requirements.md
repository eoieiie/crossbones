# Requirements Document

## Introduction

Crossbones Core is the foundational skeleton for human-verified AI handoffs in small teams. It provides a pure TypeScript core with state machine logic, hash-chained event ledger, approval system, content guards, and action gates. The system ensures that work passed between team members' AI agents is complete, verified, and approved by humans before execution or external sharing. The core is extended by storage adapters (memory, localStorage, JSONL), HTTP API, MCP server tools, and an app template with scaffolding script.

## Glossary

- **Handoff**: A unit of work passed from one agent to another, with lifecycle states and content
- **Agent**: An AI assistant acting on behalf of a specific person
- **Principal**: A human or agent identity; every agent has an owner human
- **Core**: Pure TypeScript logic with no I/O; all dependencies injected
- **Adapter**: Implementation that wraps core logic with I/O (storage, network, MCP)
- **Evidence**: Proof of completion (link, file hash, test result, connector receipt)
- **Approval**: A ledger record created by a human, bound to content hash
- **Action**: An external operation requiring approval (send, submit, publish, pay, deploy)
- **Intent**: A proposed action not yet executed
- **Guard**: A validation check applied before content crosses boundaries
- **Ledger**: Append-only, hash-chained event log
- **Policy**: Configuration defining who may approve what
- **Fingerprint**: First 8 hex characters of SHA-256 hash
- **PII**: Personally Identifiable Information (phone, ID numbers, card numbers, bank accounts)
- **Meta_Language**: AI inner monologue phrases not suitable for external text
- **Connector**: Interface to external services (email, LMS, etc.)
- **Receipt**: Evidence returned by a connector after executing an action
- **AppConfig**: Typed configuration object authored by each app in app.config.ts
- **Override**: A recorded human decision to bypass a guard hit, bound to content hash
- **MCP_Server**: Model Context Protocol server exposing agent tools
- **Storage_Adapter**: Implementation of persistence (memory, localStorage, JSONL)
- **HTTP_API**: REST API for local mode
- **App_Template**: Scaffolding for creating new Crossbones applications
- **Private_Topic**: User-defined subject that must not be shared without explicit approval

## Requirements

### Requirement 1: Handoff Lifecycle Management

**User Story:** As a team member, I want handoffs to follow a clear lifecycle, so that I know the state of work at any time.

#### Acceptance Criteria

1. **HAND-01**: WHEN a handoff is created, THE Core SHALL set its state to New
2. **HAND-02**: WHEN a handoff in New state is accepted, THE Core SHALL transition it to Accepted
3. **HAND-03**: WHEN a handoff in Accepted state is completed with evidence, THE Core SHALL transition it to Done
4. **HAND-04**: WHEN a handoff in New state is declined, THE Core SHALL transition it to Declined
5. **HAND-05**: WHEN a handoff in Done state is reopened, THE Core SHALL transition it to Accepted
6. **HAND-06**: WHEN a handoff state transition is requested that violates the lifecycle, THE Core SHALL reject the transition with a rule violation message
7. **HAND-07**: THE Core SHALL record every handoff state transition as a ledger event

### Requirement 2: Evidence Requirements for Completion

**User Story:** As a team member, I want completed work to include proof, so that I can verify it was done.

#### Acceptance Criteria

1. **EVID-01**: WHEN a handoff is marked Done, THE Core SHALL require at least one evidence item
2. **EVID-02**: WHEN evidence is added, THE Core SHALL validate it is one of: link with http or https scheme, file with name and SHA-256 hash, test result with command and exit code, or connector receipt with receipt ID
3. **EVID-03**: WHEN a handoff is marked Done without evidence, THE Core SHALL reject the transition and return error code EVID-01
4. **EVID-04**: THE Core SHALL store evidence items with timestamp and type
5. **EVID-05**: WHEN evidence is added to a handoff, THE Core SHALL record it as a ledger event
6. **EVID-06**: WHEN an action is executed, THE Connector SHALL return a receipt with receipt ID and timestamp
7. **EVID-07**: WHEN a receipt is returned, THE Core SHALL create an evidence item of type connector_receipt
8. **EVID-08**: WHEN evidence of type connector_receipt is added, THE Core SHALL validate it includes receipt ID
9. **EVID-09**: THE Core SHALL record connector receipt evidence in the ledger

### Requirement 3: Completion Claim Detection

**User Story:** As a team member, I want agents to be blocked from claiming completion without evidence, so that false claims are prevented.

#### Acceptance Criteria

1. **CLAIM-01**: WHEN an agent message contains completion keywords ("done", "sent", "submitted", "completed", "finished") and the handoff state is not Done, THE Core SHALL reject the message
2. **CLAIM-02**: WHEN an agent message contains Korean completion keywords ("완료", "보냈", "제출했") and the handoff state is not Done, THE Core SHALL reject the message
3. **CLAIM-03**: WHEN an agent message contains completion keywords for an action and the action has not been executed, THE Core SHALL reject the message
4. **CLAIM-04**: WHEN a completion claim is rejected, THE Core SHALL return error code CLAIM-01, CLAIM-02, or CLAIM-03 with a fix hint
5. **CLAIM-05**: THE Core SHALL NOT flag future or conditional mentions such as "once this is done", "will be sent after approval", "not done yet"

### Requirement 4: Content Integrity and Fingerprinting

**User Story:** As a team member, I want to verify I received complete content, so that nothing is lost or truncated.

#### Acceptance Criteria

1. **TEXT-01**: THE Core SHALL store handoff bodies verbatim without truncation
2. **TEXT-02**: THE Core SHALL compute SHA-256 hash of handoff body and store it
3. **TEXT-03**: WHEN an agent retrieves a single-part handoff body, THE Core SHALL return the full body followed by the fingerprint (first 8 hex characters of SHA-256) as a trailer line after the body text, and SHALL NOT return the fingerprint in any field or position before the end of the body
4. **TEXT-04**: WHEN a handoff body exceeds the configured size threshold, THE Core SHALL split it into numbered parts with total part count
5. **TEXT-05**: WHEN serving parts, THE Core SHALL include the current part number and total part count in every part, and SHALL include the fingerprint of the complete content only in the final part (part n of n), never in parts 1 to n-1
6. **TEXT-06**: WHEN accepting a handoff, THE Core SHALL require the agent to provide the body fingerprint it read
7. **TEXT-07**: WHEN the provided fingerprint matches the body hash, THE Core SHALL allow acceptance
8. **TEXT-08**: WHEN the provided fingerprint does not match the stored body hash, THE Core SHALL reject the acceptance and return error code TEXT-08 with a fix hint to read all parts again, and the error SHALL NOT contain the expected fingerprint
9. **TEXT-09**: WHEN accepting multi-part content, THE Core SHALL require fingerprint of complete content
10. **TEXT-10**: THE Core SHALL log fingerprint verification attempts in the ledger

### Requirement 5: Human-Only Approval Creation

**User Story:** As a team member, I want only humans to create approvals, so that agents cannot bypass the verification process.

#### Acceptance Criteria

1. **APPR-01**: THE Core SHALL create approvals only through the explicit per-item approve operation
2. **APPR-02**: WHEN text in a handoff or message contains approval-like words ("ok", "approved", "LGTM", "ㅇㅇ"), THE Core SHALL NOT create an approval
3. **APPR-03**: THE Core SHALL create approvals only when principal type is human
4. **APPR-04**: WHEN an agent attempts to create an approval, THE Core SHALL reject the request and return error code APPR-04
5. **APPR-05**: WHEN an approval is created, THE Core SHALL record approver ID, timestamp, subject ID, and subject SHA-256 hash
6. **APPR-06**: WHEN the approve operation is called, THE Core SHALL require the subject hash the human saw
7. **APPR-07**: WHEN the provided hash differs from the current subject hash, THE Core SHALL reject the approval (the human reviewed an older version)
8. **APPR-08**: WHEN subject content changes, THE Core SHALL mark all approvals for that subject as stale
9. **APPR-09**: WHEN checking approval validity, THE Core SHALL compare stored subject hash with current subject hash
10. **APPR-10**: WHEN hashes differ, THE Core SHALL mark approval as stale
11. **APPR-11**: WHEN an action gate checks stale approval, THE Core SHALL reject with error code APPR-11
12. **APPR-12**: WHEN an approval is created, THE Core SHALL record it as a ledger event

### Requirement 6: Action Gate and Execution Control

**User Story:** As a team member, I want external actions blocked without approval, so that nothing leaves the team without verification.

#### Acceptance Criteria

1. **GATE-01**: WHEN an action execution is requested, THE Core SHALL verify an approval exists for that action
2. **GATE-02**: WHEN an action execution is requested, THE Core SHALL verify the approval subject hash matches the current action content hash
3. **GATE-03**: WHEN an action execution is requested, THE Core SHALL verify the approver is allowed by policy
4. **GATE-04**: WHEN an action execution is requested, THE Core SHALL verify all guards pass
5. **GATE-05**: WHEN an action execution is requested, THE Core SHALL verify the action has not already been executed
6. **GATE-06**: WHEN any gate check fails, THE Core SHALL block execution and return the rule ID and reason
7. **GATE-07**: WHEN an action is executed, THE Core SHALL record it as executed with connector receipt as evidence
8. **GATE-08**: WHEN an undo is requested for an executed action, THE Core SHALL reject the request with a message that executed actions cannot be undone
9. **GATE-09**: THE Core SHALL run guards in order: PRIV (PII detection, then private topics), META, CLAIM
10. **GATE-10**: WHEN a guard fails, THE Core SHALL stop execution and return the failing guard rule ID
11. **GATE-11**: WHEN all guards pass, THE Core SHALL proceed to approval and policy checks
12. **GATE-12**: THE Core SHALL record guard results in the ledger event for the action

### Requirement 7: Privacy and PII Detection

**User Story:** As a team member, I want my private information protected, so that it is not shared without my consent.

#### Acceptance Criteria

1. **PRIV-01**: WHEN content is checked, THE Core SHALL detect phone numbers matching international patterns
2. **PRIV-02**: WHEN content is checked, THE Core SHALL detect Korean resident registration numbers (13 digits with hyphen)
3. **PRIV-03**: WHEN content is checked, THE Core SHALL detect credit card numbers and validate with Luhn algorithm
4. **PRIV-04**: WHEN Luhn check fails, THE Core SHALL NOT flag the number as a credit card
5. **PRIV-05**: WHEN Luhn check passes, THE Core SHALL flag the number as PII
6. **PRIV-06**: WHEN content is checked, THE Core SHALL detect bank account number patterns
7. **PRIV-07**: WHEN content is checked, THE Core SHALL NOT flag dates in YYYY-MM-DD format as account numbers
8. **PRIV-08**: WHEN PII is detected, THE Core SHALL mask or block the content based on configuration
9. **PRIV-09**: THE Core SHALL load private topics list from principal configuration
10. **PRIV-10**: WHEN checking content, THE Core SHALL match against each topic using case-insensitive substring match
11. **PRIV-11**: WHEN content contains a private topic from the sender's private topics list, THE Core SHALL block it until the sender approves
12. **PRIV-12**: WHEN topic owner approves, THE Core SHALL allow content to proceed
13. **PRIV-13**: WHERE email detection is enabled, THE Core SHALL detect email addresses as PII
14. **PRIV-14**: WHEN a human overrides a PII detection, THE Core SHALL require a recorded reason
15. **PRIV-15**: WHEN an override is recorded, THE Core SHALL bind it to the content hash

### Requirement 8: Meta-Language Detection and Removal

**User Story:** As a team member, I want AI inner monologue removed from outbound text, so that external communications are professional.

#### Acceptance Criteria

1. **META-01**: WHEN outbound text is checked, THE Core SHALL detect English meta-language phrases ("As an AI", "Let me think", "the user wants", "session limit", "I've used 90% of")
2. **META-02**: WHEN outbound text is checked, THE Core SHALL detect Korean meta-language phrases ("세션 제한", "다음과 같이 작성했습니다")
3. **META-03**: WHEN outbound text is checked, THE Core SHALL detect meta-language patterns ("<thinking>", "</thinking>")
4. **META-04**: WHEN outbound text is checked, THE Core SHALL NOT flag normal phrases like "let me know"
5. **META-05**: WHEN meta-language is detected, THE Core SHALL request the agent to rewrite
6. **META-06**: WHEN rewrite attempts exceed 2, THE Core SHALL escalate to human decision with recorded reason
7. **META-07**: WHEN a human overrides a meta-language detection, THE Core SHALL require a recorded reason
8. **META-08**: WHEN an override is recorded, THE Core SHALL bind it to the content hash

### Requirement 9: Hash-Chained Event Ledger

**User Story:** As a team member, I want all events recorded in a tamper-evident ledger, so that I can audit what happened.

#### Acceptance Criteria

1. **LEDG-01**: THE Core SHALL append every event to the ledger
2. **LEDG-02**: WHEN an event is appended, THE Core SHALL compute its hash including the previous event hash
3. **LEDG-03**: WHEN the ledger is verified, THE Core SHALL check that each event hash is correctly chained to the previous
4. **LEDG-04**: WHEN a chain break is detected, THE Core SHALL return the index of the first broken event
5. **LEDG-05**: WHEN a chain break is detected, THE Core SHALL prevent write operations and set workspace to read-only
6. **LEDG-06**: WHEN workspace is read-only, THE Core SHALL reject all write operations
7. **LEDG-07**: WHEN workspace is read-only, THE Core SHALL allow read operations and verification
8. **LEDG-08**: THE Core SHALL display the index of the first broken ledger entry
9. **LEDG-09**: THE Core SHALL export the ledger as JSONL format with one event per line
10. **LEDG-10**: THE Core SHALL project current state from the ledger event sequence
11. **LEDG-11**: THE Core SHALL define event types: HandoffCreated, HandoffAccepted, HandoffCompleted, HandoffDeclined, HandoffReopened, EvidenceAdded, ApprovalCreated, ActionProposed, ActionExecuted, ActionBlocked, OverrideRecorded, EventCompensated, WorkspaceReadOnly
12. **LEDG-12**: WHEN recording an event, THE Core SHALL include event type, timestamp, actor ID, and event-specific payload
13. **LEDG-13**: WHEN projecting state, THE Core SHALL apply events in order to reconstruct current workspace state
14. **LEDG-14**: THE Core SHALL validate event schema before appending to ledger

### Requirement 10: Approval Policy Configuration

**User Story:** As a team administrator, I want to configure who can approve what, so that I can enforce team rules.

#### Acceptance Criteria

1. **POLICY-01**: THE Core SHALL support requester approval policy (action requester approves)
2. **POLICY-02**: THE Core SHALL support owner approval policy (agent owner approves)
3. **POLICY-03**: THE Core SHALL support list approval policy (all specified principals approve)
4. **POLICY-04**: THE Core SHALL support quorum approval policy (k of n principals approve)
5. **POLICY-05**: WHERE quorum policy includes a role requirement, THE Core SHALL verify at least one approver has that role
6. **POLICY-06**: THE Core SHALL support role-based approval policy (any principal with specified role approves)
7. **POLICY-07**: WHEN checking action approval, THE Core SHALL apply the policy configured for that action type

### Requirement 11: Storage Adapter Interface

**User Story:** As a developer, I want a storage abstraction, so that I can swap persistence implementations.

#### Acceptance Criteria

1. **STOR-01**: THE Storage_Adapter SHALL define methods for saving and loading workspace state
2. **STOR-02**: THE Memory_Storage_Adapter SHALL implement in-memory persistence
3. **STOR-03**: THE LocalStorage_Adapter SHALL implement browser localStorage persistence
4. **STOR-04**: THE JSONL_Adapter SHALL implement file-based persistence with one event per line
5. **STOR-05**: WHEN a storage adapter saves state, THE Adapter SHALL serialize the ledger events
6. **STOR-06**: WHEN a storage adapter loads state, THE Adapter SHALL deserialize and replay events to project current state

### Requirement 12: MCP Server Tool Interface

**User Story:** As an AI agent, I want MCP tools to interact with Crossbones, so that I can manage handoffs through my agent framework.

#### Acceptance Criteria

1. **MCP-01**: THE MCP_Server SHALL expose inbox tool returning list of handoffs for the agent's principal
2. **MCP-02**: THE MCP_Server SHALL expose read_handoff tool returning full text, parts, and fingerprint
3. **MCP-03**: THE MCP_Server SHALL expose send_handoff tool for creating new handoffs
4. **MCP-04**: THE MCP_Server SHALL expose accept_handoff tool requiring body fingerprint
5. **MCP-05**: THE MCP_Server SHALL expose decline_handoff tool for rejecting handoffs
6. **MCP-06**: THE MCP_Server SHALL expose add_evidence tool for attaching evidence items
7. **MCP-07**: THE MCP_Server SHALL expose complete_handoff tool for marking Done
8. **MCP-08**: THE MCP_Server SHALL expose propose_action tool for creating action intents
9. **MCP-09**: THE MCP_Server SHALL expose status tool returning handoff state and history
10. **MCP-10**: WHEN a tool call violates a rule, THE MCP_Server SHALL return the rule ID and fix hint
11. **MCP-11**: THE MCP_Server SHALL authenticate agents using per-agent tokens
12. **MCP-12**: THE MCP_Server SHALL prevent agents from calling approve operations

### Requirement 13: Local HTTP API

**User Story:** As a developer, I want a REST API, so that I can integrate Crossbones with other tools.

#### Acceptance Criteria

1. **HTTP-01**: THE HTTP_API SHALL bind to 127.0.0.1 only
2. **HTTP-02**: THE HTTP_API SHALL expose endpoints for workspace state queries
3. **HTTP-03**: THE HTTP_API SHALL expose endpoints for handoff operations
4. **HTTP-04**: THE HTTP_API SHALL expose endpoints for approval operations
5. **HTTP-05**: THE HTTP_API SHALL expose endpoints for action operations
6. **HTTP-06**: THE HTTP_API SHALL expose endpoints for ledger export and verification
7. **HTTP-07**: WHEN an API request violates a rule, THE HTTP_API SHALL return HTTP 400 with rule ID and reason
8. **HTTP-08**: THE HTTP_API SHALL authenticate requests using bearer tokens

### Requirement 14: App Template and Scaffolding

**User Story:** As a developer, I want to create new Crossbones apps from a template, so that I can quickly start new projects.

#### Acceptance Criteria

1. **TMPL-01**: THE App_Template SHALL include core dependencies and configuration
2. **TMPL-02**: THE App_Template SHALL include example app.config.ts with people, roles, and policy
3. **TMPL-03**: THE App_Template SHALL include example screens with inbox and approval queue
4. **TMPL-04**: THE App_Template SHALL include example simulated connector
5. **TMPL-05**: THE App_Template SHALL include package.json with scripts for local mode
6. **TMPL-06**: THE scripts/new-app SHALL accept app name as argument
7. **TMPL-07**: WHEN scripts/new-app is run, THE Script SHALL copy App_Template to new directory with app name
8. **TMPL-08**: WHEN scripts/new-app is run, THE Script SHALL update package.json name field with app name
9. **TMPL-09**: WHEN scripts/new-app is run, THE Script SHALL create demo workspace directory structure

### Requirement 15: Parser and Pretty Printer for Ledger Events

**User Story:** As a developer, I want to parse and serialize ledger events, so that I can persist and restore workspace state.

#### Acceptance Criteria

1. **PARSE-01**: WHEN a valid JSONL ledger file is provided, THE Parser SHALL parse it into an array of Event objects
2. **PARSE-02**: WHEN an invalid JSONL ledger file is provided, THE Parser SHALL return a descriptive error with line number
3. **PARSE-03**: THE Pretty_Printer SHALL format Event objects into valid JSONL with one event per line
4. **PARSE-04**: FOR ALL valid Event arrays, parsing then printing then parsing SHALL produce an equivalent array (round-trip property)

### Requirement 16: Configuration Loading and Validation

**User Story:** As a developer, I want to define app configuration in TypeScript, so that I have type safety.

#### Acceptance Criteria

1. **CONFIG-01**: THE Core SHALL accept a typed AppConfig object
2. **CONFIG-02**: THE AppConfig SHALL define people with ID, name, and role
3. **CONFIG-03**: THE AppConfig SHALL define action types with approval policy
4. **CONFIG-04**: THE AppConfig SHALL define private topics per person
5. **CONFIG-05**: THE AppConfig SHALL define meta-language phrase lists
6. **CONFIG-06**: THE Core SHALL validate AppConfig structure
7. **CONFIG-07**: WHEN configuration is invalid, THE Core SHALL return validation errors with field names
8. **CONFIG-08**: THE Adapters SHALL handle file loading of app.config.ts

### Requirement 17: Demo Mode Seeded Workspace

**User Story:** As a visitor, I want to see a pre-populated demo, so that I can understand Crossbones without setup.

#### Acceptance Criteria

1. **DEMO-01**: THE App_Template SHALL include a demo/ directory with seeded data
2. **DEMO-02**: THE Demo_Workspace SHALL include fictional principals with agents
3. **DEMO-03**: THE Demo_Workspace SHALL include example handoffs in multiple states
4. **DEMO-04**: THE Demo_Workspace SHALL include example approvals and actions
5. **DEMO-05**: WHEN demo mode is loaded, THE Core SHALL initialize from seeded ledger events
6. **DEMO-06**: THE Demo_Workspace SHALL label simulated connectors clearly ("Simulated Email Connector")

### Requirement 18: Token-Based Agent Authentication

**User Story:** As a system administrator, I want agents authenticated with tokens, so that only authorized agents can connect.

#### Acceptance Criteria

1. **AUTH-01**: THE MCP_Server SHALL require bearer token in authentication header
2. **AUTH-02**: THE Core SHALL map tokens to agent identities and principal IDs
3. **AUTH-03**: WHEN token is invalid, THE MCP_Server SHALL reject with authentication error
4. **AUTH-04**: WHEN token is valid, THE MCP_Server SHALL set agent context for subsequent operations
5. **AUTH-05**: THE HTTP_API SHALL require bearer token for all protected endpoints

### Requirement 19: Reopen and Undo Operations

**User Story:** As a team member, I want to reopen completed work or undo changes, so that I can fix mistakes.

#### Acceptance Criteria

1. **HAND-08**: WHEN a Done handoff is reopened, THE Core SHALL create a HandoffReopened event
2. **HAND-09**: WHEN a state change is undone, THE Core SHALL create a compensating event of type EventCompensated
3. **HAND-10**: THE Core SHALL record undo reason in the compensating event
4. **HAND-11**: WHEN projecting state, THE Core SHALL apply compensating events correctly

### Requirement 20: Action Intent Proposal and Review

**User Story:** As an agent, I want to propose actions for review, so that humans can approve before execution.

#### Acceptance Criteria

1. **GATE-13**: WHEN an agent proposes an action, THE Core SHALL create an intent with status pending
2. **GATE-14**: THE Core SHALL store action content, action type, and requester ID in the intent
3. **GATE-15**: THE Core SHALL compute content hash for the intent
4. **GATE-16**: WHEN a human approves the intent, THE Core SHALL update status to approved
5. **GATE-17**: WHEN approved intent content changes, THE Core SHALL mark approvals as stale
6. **GATE-18**: WHEN an intent is proposed, THE Core SHALL record an ActionProposed event

### Requirement 21: Summary Field Separation

**User Story:** As a team member, I want summaries separate from full content, so that I can preview without loading everything.

#### Acceptance Criteria

1. **TEXT-11**: THE Core SHALL store handoff summary in a separate field from body
2. **TEXT-12**: WHEN retrieving handoff list, THE Core SHALL return summaries without bodies
3. **TEXT-13**: WHEN retrieving handoff detail, THE Core SHALL return both summary and full body
4. **TEXT-14**: THE Core SHALL NOT use summary in fingerprint computation (only body)

### Requirement 22: Recipient-Scoped Disclosure Rules Learned from Corrections

**User Story:** As a team member whose AI talks to several people (a cofounder, a classmate, family), I want what my AI may share to depend on who receives it, and I want one correction to become a rule, so the same slip never happens twice.

#### Acceptance Criteria

1. **PRIV-16**: THE Core SHALL keep disclosure rules per relationship (owner human, recipient human); each rule has a phrase or topic, who added it and when.
2. **PRIV-17**: WHEN content from an owner's side (the owner or the owner's agent) crosses to a recipient, THE Core SHALL check it against that relationship's rules in addition to the owner's private topics.
3. **PRIV-18**: WHEN a relationship rule matches, THE Core SHALL withhold the matching sentences from the delivered text, keep the original on the owner's side, and record a PassageWithheld event; the recipient receives only the delivered text and its fingerprint.
4. **PRIV-19**: THE Core SHALL give the owner a Withheld list (sentence, matched rule, recipient) for each delivery so the owner sees what was not sent.
5. **PRIV-20**: WHEN the owner marks a sentence 'do not send this to <recipient>', THE Core SHALL add one rule line to that relationship and record a RuleLearned event (owner, recipient, phrase, time).
6. **PRIV-21**: Learned rules SHALL apply to later deliveries only; THE Core SHALL NOT change handoffs that were already delivered.
7. **PRIV-22**: Only the owner human can add or remove rules for the owner's relationships; agents cannot (return PRIV-22).


### Requirement 23: Review fixes (build, whole-word matching, requester, launcher, hooks)

**User Story:** As a contributor, I want a fresh clone to build, privacy matching to be exact, the requester of an action to be the person who asked, and the dev hooks to cover what they claim, so that the guarantees hold in practice.

#### Acceptance Criteria

1. **BUILD-01**: `@crossbones/core` SHALL resolve from `src` (like adapters and ui) for the workspace, Vite and TypeScript, so that `npm install` followed by `npm run dev`, `npm run e2e`, `vite build` or `npm run check` works from a clean clone without a prior `tsc -b`.
2. **PRIV-26**: Disclosure rules and private topics SHALL match whole words, case-insensitively. The rule "moving" SHALL NOT match "removing" or "unmoving"; it SHALL match "Moving" and "moving."; multi-word phrases such as "family event" SHALL still match.
3. **POLICY-09**: WHEN an action has a `handoffId`, its requester SHALL be the human who sent that handoff and its owner SHALL stay the human owner of the proposing agent. Without a handoff the requester is the proposing agent's human. This holds on the workspace, MCP and HTTP paths.
4. **META-09**: WHEN a rewritten final message still contains inner monologue and the Stop hook runs again, `meta-check.mjs` SHALL block a second time (counter 1 of 2) and escalate on the third run.
5. **RUN-01**: `scripts/run-agent.mjs` SHALL run kiro-cli with cwd = repository root and pass the tokens file explicitly: `CROSSBONES_TOKENS`, else `./.local/tokens.json` at the root, else `<app>/.local/tokens.json` when `--app <app>` is given.
6. **HOOK-01**: The `rule-id-names` hook and `npm run lint:ids` SHALL check `*.test.ts`, `*.test.tsx`, `*.spec.ts` and `*.spec.tsx`, and `npm run check` SHALL run the lint.
7. **HOOK-02**: The `approval-gate` hook SHALL also block, without a recorded human approval, `curl` and `wget` that send data (POST, PUT, `-d`, `--data*`, `-F`, `--post-data`), `gh api`, `gh pr create` and `gh repo edit` with `--visibility`.
8. **HOOK-03**: A PreToolUse hook on file-write tools SHALL deny any write under `.approvals/`, so that only a human creates approvals.
9. **HOOK-04**: The `approval-gate` hook SHALL block shell commands that write into `.approvals/` (`>`, `>>`, `tee`, `cp`, `mv`, `touch`, `ln`), whether or not an approval record exists.
10. **GATE-25**: A workspace MAY be opened with an `expectedContent(action, handoffs)` function. WHILE it returns a text that differs from an unexecuted action's content, THE gate status SHALL list a blocker with rule ID GATE-25 and the reason "Evidence changed after approval", and `executeAction` SHALL refuse with GATE-25, record an `ActionBlocked` event and not run the connector. A human `reviseAction` to that text clears the blocker and makes earlier approvals stale (APPR-08).
11. **RUN-01 (order superseded)**: for `--app`, the order of RUN-01 (item 5) is replaced by RUN-02 (Requirement 24).

### Requirement 24: Real-agent loop and review fixes

**User Story:** As a person whose AI agent works through MCP, I want the agent to link its actions to the right handoff, see the receipt of an action that ran, and be unable to mark a handoff Done while its action has not run, so that "Done with the receipt" is something a real agent can reach and not claim.

#### Acceptance Criteria

1. **MCP-13**: THE `status` tool SHALL, for a handoff the agent is a party to, list each linked action with `id`, `actionType`, `status` and, once the action has executed, the connector `receiptId`. THE overview and the single-action view SHALL carry `handoffId` and `receiptId` for the same actions. No receipt id SHALL appear before execution.
2. **MCP-14**: WHEN `complete_handoff` is called while an action linked to the handoff is still pending or approved, THE tool SHALL return HAND-13 with a fix hint; after a human runs the action, `complete_handoff` SHALL accept the `connector_receipt` whose id `status` returned.
3. **POLICY-10**: WHEN an agent calls `propose_action` without `handoff_id` and has exactly one Accepted handoff addressed to its principal, THE workspace SHALL link the action to it, so POLICY-09 sets the requester and EVID-11 accepts the receipt. With no Accepted handoff the action stays unlinked. A human is never auto-linked. An explicit `handoff_id` always wins.
4. **POLICY-11**: WHEN an agent calls `propose_action` without `handoff_id` and has several Accepted handoffs, THE workspace SHALL refuse with POLICY-11 and a message that lists each handoff id and summary and says to pass `handoff_id`. Nothing is recorded.
5. **POLICY-12**: THE optional `unlinkedActions` list in the app config names action types that an agent proposes without a handoff. For those types POLICY-10 and POLICY-11 do not apply. `validateConfig` SHALL reject entries that are not configured action types. Group Gate lists `submit_to_lms` and `email_professor`, because its submission belongs to no single rubric row.
6. **HAND-13**: `completeHandoff` SHALL refuse with HAND-13 and a plain reason while an action linked to the handoff has status pending or approved. Executed, rejected and blocked actions, and actions of other handoffs, SHALL NOT block. Nothing is recorded on refusal.
7. **EVID-12**: Evidence of type link, file or test_result SHALL be treated as agent-reported (core `isAgentReported`); a connector receipt SHALL NOT. Duo Relay and Group Gate SHALL label the first group "Agent-reported". How evidence counts SHALL NOT change.
8. **PRIV-27**: A private topic or disclosure rule phrase SHALL also match the plural of its last word (`s` or `es`), whole word and case-insensitive (PRIV-26 still holds). "phone number" matches "phone numbers"; "moving" does not match "removings". Only the last word takes the plural.
9. **HOOK-05**: THE `approval-gate` hook SHALL deny any shell command that names `.approvals`, whether or not an approval record exists, except a plain read-only `ls` or `cat` (no redirect, `&`, command substitution or non-path arguments). This covers `python3 -c`, `node -e`, `sed -i` and `dd`.
10. **HOOK-06**: THE denial messages of `approval-gate` SHALL NOT print an approval file name or hash. They say that a human creates the record in their own terminal; `.kiro/hooks/README.md` describes how.
11. **HOOK-07**: `.kiro/hooks/README.md` SHALL list all five hook files with their event and what each blocks.
12. **RUN-02**: `scripts/run-agent.mjs --app <app>` SHALL read `<app>/.local/tokens.json` when it exists, else `./.local/tokens.json`. `CROSSBONES_TOKENS` still wins. Without `--app` only the root file is used.
13. **META-10**: THE default meta phrases SHALL also include "as a language model", "the user asked", "context window", "note to self" and "사용자가 원하는", matching `.kiro/scripts/meta-check.mjs`.
14. **CLAIM-08**: THE default claim keywords SHALL also include emailed, mailed, messaged, posted, published, paid, shipped and deployed. Future and conditional forms ("I will email", "once it is emailed") and CLAIM-06 progress reports stay exempt.
