# Implementation Plan: Crossbones Core

## Overview

This tasks document breaks down the implementation of Crossbones Core into staged, testable units. Each task corresponds to one or more acceptance criteria from the requirements document. Tasks are ordered to build foundational types and pure logic first, then adapters, then UI components, and finally integration.

## Task Dependency Graph

```json
{
  "waves": [
    {
      "id": -1,
      "tasks": ["0.1.1", "0.1.2", "0.1.3", "0.1.4", "0.1.5", "0.1.6"]
    },
    {
      "id": 0,
      "dependsOn": [-1],
      "tasks": ["1.1.1", "1.1.2", "1.1.3", "1.1.4", "1.1.5", "1.2.1", "1.2.2", "1.2.3", "1.2.4"]
    },
    {
      "id": 1,
      "tasks": ["2.1.1", "2.1.2", "2.2.1", "2.2.2", "2.2.3", "2.2.4", "2.3.1", "2.3.2", "2.3.3", "2.4.1", "2.4.2", "2.4.3", "2.5.1", "3.1.1", "3.1.2", "3.1.3"]
    },
    {
      "id": 2,
      "tasks": ["4.1.1", "4.1.2", "4.1.3", "4.1.4", "4.1.5", "4.1.6", "4.1.7", "4.2.1", "4.2.2", "4.2.3", "4.3.1", "4.3.2", "4.3.3", "4.3.4", "4.3.5", "4.3.6", "4.4.1", "4.4.2", "4.4.3", "4.4.4", "4.4.5", "4.5.1", "4.5.2", "4.5.3", "4.6.1", "4.6.2", "4.6.3", "4.6.4", "4.6.5"]
    },
    {
      "id": 3,
      "tasks": ["5.1.1", "5.1.2", "5.1.3", "5.1.4", "5.1.5", "5.1.6", "5.1.7", "5.2.1", "5.2.2", "5.2.3", "7.1.1", "7.1.2", "7.1.3", "7.1.4", "7.1.5", "7.1.6", "7.1.7"]
    },
    {
      "id": 4,
      "tasks": ["6.1.1", "6.1.2", "6.1.3", "6.1.4", "6.2.1", "6.2.2", "6.2.3", "6.2.4", "6.2.5", "6.2.6", "6.2.7", "6.2.8"]
    },
    {
      "id": 5,
      "tasks": ["8.1.1", "8.1.2", "8.1.3", "8.1.4", "8.1.5", "8.2.1", "8.2.2", "8.3.1", "8.3.2", "8.4.1", "8.4.2", "8.4.3", "8.4.4", "8.5.1"]
    },
    {
      "id": 6,
      "tasks": ["9.1.1", "9.1.2", "9.1.3", "9.1.4", "10.1.1", "10.1.2", "10.1.3", "10.1.4", "10.1.5", "10.1.6"]
    },
    {
      "id": 7,
      "tasks": ["11.1.1", "11.1.2", "11.1.3", "11.1.4", "11.1.5", "11.1.6", "11.1.7", "11.2.1", "11.2.2", "11.2.3", "11.2.4", "12.1.1", "12.1.2", "12.1.3", "13.1.1", "13.1.2", "13.1.3"]
    },
    {
      "id": 8,
      "tasks": ["14.1.1", "14.2.1", "14.3.1", "14.3.2", "14.3.3"]
    },
    {
      "id": 9,
      "tasks": ["15.1.1", "15.2.1", "15.2.2"]
    },
    {
      "id": 10,
      "tasks": ["16.1.1", "16.1.2", "16.1.3", "16.1.4", "16.1.5", "16.1.6", "16.1.7", "16.1.8", "16.1.9", "16.1.10", "16.1.11", "16.2.1", "16.2.2", "16.2.3", "16.2.4"]
    },
    {
      "id": 11,
      "tasks": ["17.1.1", "17.1.2", "17.1.3", "17.1.4", "17.1.5", "17.1.6", "17.2.1", "17.2.2"]
    },
    {
      "id": 12,
      "tasks": ["18.1.1", "18.1.2", "18.1.3", "18.1.4", "18.1.5", "18.2.1", "18.2.2", "18.2.3", "18.2.4"]
    },
    {
      "id": 13,
      "tasks": ["19.1.1", "19.1.2", "19.1.3", "19.1.4", "19.1.5", "19.1.6"]
    },
    {
      "id": 14,
      "tasks": ["20.1.1", "20.1.2", "20.1.3", "20.1.4", "20.1.5", "20.2.1", "20.2.2", "20.2.3", "20.2.4", "20.3.1", "20.3.2", "20.3.3", "20.4.1", "20.4.2", "20.4.3"]
    },
    {
      "id": 15,
      "tasks": ["21.1.1", "21.1.2", "21.2.1", "21.2.2", "21.3.1", "21.3.2", "21.3.3", "21.3.4", "21.4.1", "21.4.2", "21.5.1", "21.5.2"]
    },
    {
      "id": 16,
      "tasks": ["22.1.1", "22.1.2", "22.1.3", "22.2.1", "22.2.2", "22.2.3", "22.3.1", "22.3.2", "22.3.3", "22.3.4"]
    }
  ]
}
```

**Visualization**:

```
1. Core Types → 2-5. Core Functions → 6. Gate → 14-17. Adapters → 18-20. Apps → 21. Integration → 22. Docs
                                                           ↓
                                                      Parallel waves

Sequential dependencies:
- 2-5: Handoff/Evidence → 6: Gate (needs handoffs and evidence)
- 4: Guards → 6: Gate (gate uses guards)
- 5: Approvals → 6: Gate (gate checks approvals)
- 7: Policy → 6: Gate (gate evaluates policy)
- 8: Ledger → all (all operations append events)
- 9: Parser → 14: Storage (storage uses parser for JSONL)
- 1-13: Core → 14-17: Adapters (adapters depend on core)
- 14-17: Adapters → 18-20: Apps (apps use adapters)
- 1-20: All → 21: Integration (integration tests all)
```

## Tasks

## 0. Repository Scaffolding

### 0.1 Set Up the Workspace

**Implements**: Repository structure and tooling setup

**Acceptance Criteria**:
- [x] 0.1.1 npm workspaces root package.json with workspaces: skeleton/*, duo-relay, group-gate
- [x] 0.1.2 Root package.json with scripts: check (runs typecheck, lint, unit and property tests), e2e
- [x] 0.1.3 TypeScript strict config with project references
- [x] 0.1.4 Vitest and fast-check configured for unit and property tests
- [x] 0.1.5 ESLint configured and passing
- [x] 0.1.6 MIT LICENSE file and .gitignore (node_modules, dist, coverage, .local, test artifacts; excludes .kiro)

**Verification**:
- [x] npm install succeeds
- [x] npm run check exits 0 on empty workspace

**Tests**:
- Typecheck succeeds with strict settings
- ESLint passes
- Vitest runs (no tests yet, should exit 0)

## 1. Core Types and Interfaces

### 1.1 Define Core Data Models

**Implements**: Requirements 1-9 (types)

**Acceptance Criteria**:
- [x] 1.1.1 Define HandoffState, Handoff, Evidence, Approval, ActionIntent, Override types
- [x] 1.1.2 Define EventType union and LedgerEvent interface
- [x] 1.1.3 Define AppConfig interface with people, actions, metaLanguagePhrases, piiDetection
- [x] 1.1.4 Define ApprovalPolicy union type (requester, owner, list, quorum, role)
- [x] 1.1.5 Define Result<T> type for error handling

**Tests**:
- Type compilation succeeds
- All types are exported from core/types.ts

### 1.2 Define Adapter Interfaces

**Implements**: Requirements 11, 16

**Acceptance Criteria**:
- [x] 1.2.1 Define StorageAdapter interface (STOR-01)
- [x] 1.2.2 Define Clock interface
- [x] 1.2.3 Define Hasher interface
- [x] 1.2.4 Define Connector interface

**Tests**:
- Interface compilation succeeds
- All interfaces are exported from core/interfaces.ts

## 2. Core Pure Functions - Handoff Lifecycle

### 2.1 Implement Handoff Creation

**Implements**: HAND-01, HAND-07

**Acceptance Criteria**:
- [x] 2.1.1 createHandoff returns Handoff with state = New
- [x] 2.1.2 createHandoff computes fingerprint (first 8 hex chars of bodyHash)

**Tests**:
- `test('HAND-01: handoff moves to New on creation')`
- Property test: all created handoffs have state New

### 2.2 Implement Handoff Acceptance with Fingerprint

Note: the TEXT-08 error never contains the expected fingerprint, and each attempt is logged with `fingerprintAttemptEvent`. See `.kiro/specs/fingerprint-leak/tasks.md`.

**Implements**: HAND-02, TEXT-06, TEXT-07, TEXT-08, TEXT-10

**Acceptance Criteria**:
- [x] 2.2.1 acceptHandoff requires fingerprint parameter
- [x] 2.2.2 acceptHandoff succeeds when fingerprint matches bodyHash
- [x] 2.2.3 acceptHandoff rejects with TEXT-08 when fingerprint mismatch
- [x] 2.2.4 acceptHandoff transitions state to Accepted

**Tests**:
- `test('HAND-02: handoff moves to Accepted on accept()')`
- `test('TEXT-07: acceptance requires fingerprint')`
- `test('TEXT-08: fingerprint mismatch rejects acceptance')`
- Property test: acceptance succeeds IFF fingerprint matches

### 2.3 Implement Handoff Completion

**Implements**: HAND-03, EVID-01, EVID-03

**Acceptance Criteria**:
- [x] 2.3.1 completeHandoff requires at least one evidence item
- [x] 2.3.2 completeHandoff transitions state to Done
- [x] 2.3.3 completeHandoff rejects with EVID-01 if no evidence

**Tests**:
- `test('HAND-03: handoff moves to Done on complete()')`
- `test('EVID-01: Done requires at least one evidence item')`
- `test('EVID-03: Done without evidence is rejected')`
- Property test: Done implies evidence.length >= 1

### 2.4 Implement Handoff Decline and Reopen

**Implements**: HAND-04, HAND-05, HAND-08

**Acceptance Criteria**:
- [x] 2.4.1 declineHandoff transitions state to Declined
- [x] 2.4.2 reopenHandoff transitions Done to Accepted
- [x] 2.4.3 reopenHandoff creates HandoffReopened event

**Tests**:
- `test('HAND-04: handoff moves to Declined on decline()')`
- `test('HAND-05: handoff moves from Done to Accepted on reopen()')`
- `test('HAND-08: reopening Done creates HandoffReopened event')`

### 2.5 Implement State Transition Validation

**Implements**: HAND-06

**Acceptance Criteria**:
- [x] 2.5.1 validateTransition rejects invalid transitions with HAND-06

**Tests**:
- `test('HAND-06: invalid transitions are rejected')`
- Property test: valid state sequences are accepted, invalid rejected

## 3. Core Pure Functions - Evidence

### 3.1 Implement Evidence Validation

**Implements**: EVID-02, EVID-04, EVID-05, EVID-06, EVID-07, EVID-08, EVID-09

**Acceptance Criteria**:
- [x] 3.1.1 validateEvidence accepts link (http/https), file (name, hash), test_result (command, exitCode), connector_receipt (receiptId)
- [x] 3.1.2 addEvidence stores evidence with timestamp and type
- [x] 3.1.3 createConnectorReceipt returns evidence with type connector_receipt

**Tests**:
- `test('EVID-02: valid evidence types are accepted')`
- `test('EVID-04: evidence stores timestamp and type')`
- `test('EVID-06: connector returns receipt with ID and timestamp')`
- `test('EVID-08: connector_receipt validates receiptId')`

## 4. Core Pure Functions - Guards

### 4.1 Implement PII Detection

**Implements**: PRIV-01 to PRIV-08, PRIV-13 to PRIV-15

**Acceptance Criteria**:
- [x] 4.1.1 detectPII finds phone numbers (international patterns)
- [x] 4.1.2 detectPII finds Korean RRN (13 digits with hyphen)
- [x] 4.1.3 detectPII finds credit cards with Luhn validation
- [x] 4.1.4 detectPII rejects numbers failing Luhn check
- [x] 4.1.5 detectPII finds bank account patterns
- [x] 4.1.6 detectPII ignores dates in YYYY-MM-DD format
- [x] 4.1.7 detectPII finds emails when enabled

**Tests**:
- `test('PRIV-01: phone numbers detected')`
- `test('PRIV-02: Korean RRN detected')`
- `test('PRIV-03: credit cards detected with Luhn')`
- `test('PRIV-04: Luhn check rejects invalid cards')`
- `test('PRIV-06: bank accounts detected')`
- `test('PRIV-07: dates not flagged as accounts')`
- `test('PRIV-13: emails detected when enabled')`
- Property test: Luhn valid cards are flagged, invalid ignored

### 4.2 Implement Private Topics Detection

**Implements**: PRIV-09 to PRIV-12

**Acceptance Criteria**:
- [x] 4.2.1 detectPrivateTopics matches sender's topics (case-insensitive substring)
- [x] 4.2.2 detectPrivateTopics blocks content containing private topics
- [x] 4.2.3 Private topic approval allows content to proceed

**Tests**:
- `test('PRIV-10: private topics matched case-insensitively')`
- `test('PRIV-11: content with private topic is blocked')`
- `test('PRIV-12: topic owner approval allows content')`

### 4.3 Implement Meta-Language Detection

**Implements**: META-01 to META-08

**Acceptance Criteria**:
- [x] 4.3.1 detectMetaLanguage finds English phrases ("As an AI", "Let me think", "session limit", "I've used 90% of")
- [x] 4.3.2 detectMetaLanguage finds Korean phrases ("세션 제한", "다음과 같이 작성했습니다")
- [x] 4.3.3 detectMetaLanguage finds patterns ("<thinking>", "</thinking>")
- [x] 4.3.4 detectMetaLanguage ignores normal phrases ("let me know")
- [x] 4.3.5 Meta-language detection requests rewrite
- [x] 4.3.6 After 2 rewrite attempts, escalate to human

**Tests**:
- `test('META-01: English meta-language detected')`
- `test('META-02: Korean meta-language detected')`
- `test('META-03: meta-language patterns detected')`
- `test('META-04: normal phrases not flagged')`
- `test('META-05: meta-language requests rewrite')`
- `test('META-06: escalate to human after 2 retries')`

### 4.4 Implement Completion Claim Detection

**Implements**: CLAIM-01 to CLAIM-05

**Acceptance Criteria**:
- [x] 4.4.1 detectCompletionClaim finds English keywords ("done", "sent", "submitted", "completed", "finished")
- [x] 4.4.2 detectCompletionClaim finds Korean keywords ("완료", "보냈", "제출했")
- [x] 4.4.3 detectCompletionClaim blocks when handoff state != Done
- [x] 4.4.4 detectCompletionClaim blocks when action not executed
- [x] 4.4.5 detectCompletionClaim ignores future/conditional mentions ("once this is done", "will be sent after approval", "not done yet")

**Tests**:
- `test('CLAIM-01: English completion keywords blocked when not Done')`
- `test('CLAIM-02: Korean completion keywords blocked when not Done')`
- `test('CLAIM-03: completion claim for unexecuted action blocked')`
- `test('CLAIM-05: future/conditional mentions not flagged')`
- Property test: completion claims rejected for non-Done handoffs

### 4.5 Implement Guard Pipeline

**Implements**: GATE-09 to GATE-12

**Acceptance Criteria**:
- [x] 4.5.1 runGuards executes in order: PRIV (PII, then private topics), META, CLAIM
- [x] 4.5.2 runGuards stops on first failure and returns rule ID
- [x] 4.5.3 runGuards records guard results

**Tests**:
- `test('GATE-09: guards run in order PRIV → META → CLAIM')`
- `test('GATE-10: guard failure stops execution')`
- `test('GATE-12: guard results recorded')`
- Integration test with instrumented guards tracking execution order

### 4.6 Implement Recipient-Scoped Disclosure Rules

**Implements**: PRIV-16 to PRIV-22

**Acceptance Criteria**:
- [x] 4.6.1 DisclosureRule type stores phrase, addedBy, timestamp per relationship (owner, recipient)
- [x] 4.6.2 checkDisclosureRules checks content against recipient's rules in addition to owner's private topics (PRIV-16, PRIV-17)
- [x] 4.6.3 Matching rules withhold sentences from delivered text; PassageWithheld event recorded; recipient receives only delivered text and fingerprint (PRIV-18)
- [x] 4.6.4 Owner receives Withheld list (sentence, matched rule, recipient) for each delivery (PRIV-19)
- [x] 4.6.5 learnRule operation adds rule and records RuleLearned event when owner marks sentence 'do not send to <recipient>'; rules apply to later deliveries only (PRIV-20, PRIV-21, PRIV-22)

**Tests**:
- `test('PRIV-16: disclosure rules stored per relationship')`
- `test('PRIV-17: rules checked for each delivery')`
- `test('PRIV-18: matching sentences withheld from delivered text')`
- `test('PRIV-19: owner receives withheld list')`
- `test('PRIV-20: learnRule adds rule on correction')`
- `test('PRIV-21: learned rules apply to later deliveries only')`
- `test('PRIV-22: agents cannot add rules')`
- Property test `PROP-PRIV-18`: for any rule phrase and any text containing it, the delivered text never contains the phrase

## 5. Core Pure Functions - Approvals

### 5.1 Implement Approval Creation

**Implements**: APPR-01 to APPR-07, APPR-12

**Acceptance Criteria**:
- [x] 5.1.1 createApproval requires explicit approve operation
- [x] 5.1.2 createApproval rejects approval-like text in handoffs/messages
- [x] 5.1.3 createApproval only succeeds for principal type = human
- [x] 5.1.4 createApproval rejects agents with APPR-04
- [x] 5.1.5 createApproval requires subject hash the human saw
- [x] 5.1.6 createApproval rejects if hash differs from current hash
- [x] 5.1.7 createApproval records approver, timestamp, subject ID, subject hash

**Tests**:
- `test('APPR-01: approval created only through explicit operation')`
- `test('APPR-02: approval-like text does not create approval')`
- `test('APPR-03: approval created only for humans')`
- `test('APPR-04: agent approval rejected')`
- `test('APPR-06: approval requires subject hash')`
- `test('APPR-07: approval rejected if hash differs')`
- Property test: agents never create approvals

### 5.2 Implement Stale Approval Detection

**Implements**: APPR-08 to APPR-11

**Acceptance Criteria**:
- [x] 5.2.1 checkApprovalValidity compares stored hash to current hash
- [x] 5.2.2 Approval marked stale when hashes differ
- [x] 5.2.3 Stale approval blocks action gate with APPR-11

**Tests**:
- `test('APPR-08: subject hash recomputed on content change')`
- `test('APPR-10: approval stale when hashes differ')`
- `test('APPR-11: stale approval blocks gate')`
- Property test: content change invalidates approvals

## 6. Core Pure Functions - Action Gate

### 6.1 Implement Action Proposal

**Implements**: GATE-13 to GATE-18

**Acceptance Criteria**:
- [x] 6.1.1 proposeAction creates intent with status = pending
- [x] 6.1.2 proposeAction stores action type, content, requester ID
- [x] 6.1.3 proposeAction computes content hash
- [x] 6.1.4 proposeAction records ActionProposed event

**Tests**:
- `test('GATE-13: proposed action has status pending')`
- `test('GATE-14: action stores content and requester')`
- `test('GATE-15: action computes content hash')`
- `test('GATE-18: ActionProposed event recorded')`

### 6.2 Implement Action Gate Checks

**Implements**: GATE-01 to GATE-08

**Acceptance Criteria**:
- [x] 6.2.1 checkActionGate verifies approval exists
- [x] 6.2.2 checkActionGate verifies approval hash matches current content hash
- [x] 6.2.3 checkActionGate verifies approver allowed by policy
- [x] 6.2.4 checkActionGate verifies all guards pass
- [x] 6.2.5 checkActionGate verifies action not already executed
- [x] 6.2.6 checkActionGate blocks with rule ID and reason on failure
- [x] 6.2.7 executeAction records as executed with connector receipt
- [x] 6.2.8 Undo of executed action is rejected

**Tests**:
- `test('GATE-01: gate requires approval')`
- `test('GATE-02: gate requires matching hash')`
- `test('GATE-03: gate requires allowed approver')`
- `test('GATE-04: gate requires guards pass')`
- `test('GATE-05: gate blocks if already executed')`
- `test('GATE-06: gate blocks with rule ID')`
- `test('GATE-07: executed action recorded with receipt')`
- `test('GATE-08: executed action cannot be undone')`
- Property test: gate blocks stale approvals

## 7. Core Pure Functions - Policy

### 7.1 Implement Policy Evaluation

**Implements**: POLICY-01 to POLICY-07

**Acceptance Criteria**:
- [x] 7.1.1 evaluatePolicy supports requester policy
- [x] 7.1.2 evaluatePolicy supports owner policy
- [x] 7.1.3 evaluatePolicy supports list policy (all principals)
- [x] 7.1.4 evaluatePolicy supports quorum policy (k of n)
- [x] 7.1.5 evaluatePolicy verifies role requirement in quorum
- [x] 7.1.6 evaluatePolicy supports role-based policy
- [x] 7.1.7 Policy applied per action type

**Tests**:
- `test('POLICY-01: requester policy allows requester')`
- `test('POLICY-02: owner policy allows owner')`
- `test('POLICY-03: list policy requires all principals')`
- `test('POLICY-04: quorum policy requires k of n')`
- `test('POLICY-05: quorum verifies role requirement')`
- `test('POLICY-06: role policy allows any with role')`
- `test('POLICY-07: policy applied per action type')`
- Property test: quorum policy requires exactly k approvals

## 8. Core Pure Functions - Ledger

### 8.1 Implement Event Appending

**Implements**: LEDG-01, LEDG-02, LEDG-11, LEDG-12, LEDG-14

**Acceptance Criteria**:
- [x] 8.1.1 appendEvent appends to ledger
- [x] 8.1.2 appendEvent computes hash including previous hash
- [x] 8.1.3 appendEvent defines all event types (HandoffCreated, HandoffAccepted, HandoffCompleted, HandoffDeclined, HandoffReopened, EvidenceAdded, ApprovalCreated, ActionProposed, ActionExecuted, ActionBlocked, OverrideRecorded, EventCompensated, WorkspaceReadOnly)
- [x] 8.1.4 appendEvent includes type, timestamp, actor ID, payload
- [x] 8.1.5 appendEvent validates event schema before appending

**Tests**:
- `test('LEDG-01: event appended to ledger')`
- `test('LEDG-02: event hash includes previous hash')`
- `test('LEDG-11: all event types defined')`
- `test('LEDG-12: event includes type, timestamp, actor, payload')`
- `test('LEDG-14: invalid schema rejected')`

### 8.2 Implement Chain Verification

**Implements**: LEDG-03, LEDG-04

**Acceptance Criteria**:
- [x] 8.2.1 verifyChain checks each hash is chained correctly
- [x] 8.2.2 verifyChain returns index of first broken entry

**Tests**:
- `test('LEDG-03: chain verification checks all hashes')`
- `test('LEDG-04: broken chain returns index')`
- Property test: ledger chain always verifies after valid operations

### 8.3 Implement State Projection

**Implements**: LEDG-10, LEDG-13

**Acceptance Criteria**:
- [x] 8.3.1 projectState applies events in order
- [x] 8.3.2 projectState reconstructs current workspace state

**Tests**:
- `test('LEDG-10: state projected from events')`
- `test('LEDG-13: projection reconstructs current state')`
- Property test: projection is deterministic

### 8.4 Implement Read-Only Mode

**Implements**: LEDG-05 to LEDG-08

**Acceptance Criteria**:
- [x] 8.4.1 Chain break sets workspace to read-only
- [x] 8.4.2 Read-only workspace rejects writes
- [x] 8.4.3 Read-only workspace allows reads and verification
- [x] 8.4.4 Broken entry index displayed

**Tests**:
- `test('LEDG-05: chain break sets read-only')`
- `test('LEDG-06: read-only rejects writes')`
- `test('LEDG-07: read-only allows reads')`
- `test('LEDG-08: broken entry index displayed')`

### 8.5 Implement Ledger Export

**Implements**: LEDG-09

**Acceptance Criteria**:
- [x] 8.5.1 exportLedger returns JSONL with one event per line

**Tests**:
- `test('LEDG-09: ledger exported as JSONL')`

## 9. Core Pure Functions - Parser

### 9.1 Implement JSONL Parser and Pretty Printer

**Implements**: PARSE-01 to PARSE-04

**Acceptance Criteria**:
- [x] 9.1.1 parseJSONL parses valid JSONL into Event array
- [x] 9.1.2 parseJSONL returns error with line number for invalid JSONL
- [x] 9.1.3 printJSONL formats Events as JSONL
- [x] 9.1.4 Round-trip property: parse(print(events)) == events

**Tests**:
- `test('PARSE-01: valid JSONL parsed')`
- `test('PARSE-02: invalid JSONL returns error with line number')`
- `test('PARSE-03: Events formatted as JSONL')`
- `test('PARSE-04: round-trip property holds')`
- Property test: parse → print → parse is identity

## 10. Core Pure Functions - Config

### 10.1 Implement Config Validation

**Implements**: CONFIG-01 to CONFIG-08

**Acceptance Criteria**:
- [x] 10.1.1 validateConfig accepts typed AppConfig object
- [x] 10.1.2 validateConfig checks people structure (id, name, role)
- [x] 10.1.3 validateConfig checks actions have approval policies
- [x] 10.1.4 validateConfig checks private topics per person
- [x] 10.1.5 validateConfig checks meta-language phrase lists
- [x] 10.1.6 validateConfig returns errors with field names

**Tests**:
- `test('CONFIG-01: config accepted as typed object')`
- `test('CONFIG-02: people structure validated')`
- `test('CONFIG-03: actions have policies')`
- `test('CONFIG-04: private topics validated')`
- `test('CONFIG-05: meta-language phrases validated')`
- `test('CONFIG-07: invalid config returns errors')`

## 11. Core Pure Functions - Content

Tasks 3.7 to 3.9 in `.kiro/specs/fingerprint-leak/tasks.md` implement the updated TEXT-03 (fingerprint as trailer after the full body) and TEXT-05 (fingerprint only in the final part).

Core modules for this section: `body-read.ts` (`splitBody`, `renderBodyRead`, `readBodyParts`), `content.ts` (`hashContent`, `listHandoffs`, `handoffDetail`), `fingerprintAttemptEvent` in `handoff.ts`. Section 12: `overrides.ts`. Section 13: `undo.ts`.

### 11.1 Implement Content Splitting and Fingerprinting

**Implements**: TEXT-01 to TEXT-05, TEXT-09, TEXT-10

**Acceptance Criteria**:
- [x] 11.1.1 Content stored verbatim without truncation
- [x] 11.1.2 Content hash computed as SHA-256
- [x] 11.1.3 Fingerprint is first 8 hex chars of hash
- [x] 11.1.4 Content exceeding threshold split into numbered parts
- [x] 11.1.5 Parts include part number and total parts; the fingerprint of the complete content appears only in the final part, as a trailer line (see fingerprint-leak spec)
- [x] 11.1.6 Multi-part acceptance requires complete fingerprint
- [x] 11.1.7 Fingerprint verification logged

**Tests**:
- `test('TEXT-01: content stored verbatim')`
- `test('TEXT-02: SHA-256 hash computed')`
- `test('TEXT-03: fingerprint is first 8 hex chars')`
- `test('TEXT-04: large content split into parts')`
- `test('TEXT-05: parts include number, total, fingerprint')`
- `test('TEXT-09: multi-part requires complete fingerprint')`
- `test('TEXT-10: verification logged')`

### 11.2 Implement Summary Field

**Implements**: TEXT-11 to TEXT-14

**Acceptance Criteria**:
- [x] 11.2.1 Summary stored separately from body
- [x] 11.2.2 Handoff list returns summaries without bodies
- [x] 11.2.3 Handoff detail returns summary and body
- [x] 11.2.4 Fingerprint computed only from body, not summary

**Tests**:
- `test('TEXT-11: summary stored separately')`
- `test('TEXT-12: list returns summaries only')`
- `test('TEXT-13: detail returns both')`
- `test('TEXT-14: fingerprint excludes summary')`

## 12. Core Pure Functions - Overrides

### 12.1 Implement Override Recording

**Implements**: PRIV-14, PRIV-15, META-07, META-08

**Acceptance Criteria**:
- [x] 12.1.1 Override requires recorded reason
- [x] 12.1.2 Override bound to content hash
- [x] 12.1.3 Override records OverrideRecorded event

**Tests**:
- `test('PRIV-14: PII override requires reason')`
- `test('PRIV-15: override bound to content hash')`
- `test('META-07: meta-language override requires reason')`
- `test('META-08: override bound to content hash')`

## 13. Core Pure Functions - Undo

### 13.1 Implement Compensating Events

**Implements**: HAND-09 to HAND-11

**Acceptance Criteria**:
- [x] 13.1.1 Undo creates compensating event of type EventCompensated
- [x] 13.1.2 Undo records reason
- [x] 13.1.3 Projection applies compensating events correctly

**Tests**:
- `test('HAND-09: undo creates EventCompensated')`
- `test('HAND-10: undo records reason')`
- `test('HAND-11: projection applies undo correctly')`

## 14. Adapters - Storage

### 14.1 Implement Memory Storage Adapter

**Implements**: STOR-02

**Acceptance Criteria**:
- [x] 14.1.1 MemoryStorageAdapter stores state in-memory (Map)

**Tests**:
- `test('STOR-02: memory adapter stores in-memory')`
- Integration test: save and load state

### 14.2 Implement LocalStorage Adapter

**Implements**: STOR-03

**Acceptance Criteria**:
- [x] 14.2.1 LocalStorageAdapter stores state in browser localStorage

**Tests**:
- `test('STOR-03: localStorage adapter persists')`
- Integration test: save, reload page, load state

### 14.3 Implement JSONL File Adapter

**Implements**: STOR-04 to STOR-06

**Acceptance Criteria**:
- [x] 14.3.1 JSONLAdapter stores one event per line
- [x] 14.3.2 Save serializes ledger events
- [x] 14.3.3 Load deserializes and replays events

**Tests**:
- `test('STOR-04: JSONL adapter stores one event per line')`
- `test('STOR-05: save serializes events')`
- `test('STOR-06: load deserializes and replays')`
- Integration test: save to file, load from file

## 15. Adapters - Clock and Hasher

### 15.1 Implement System Clock Adapter

**Acceptance Criteria**:
- [x] 15.1.1 Clock.now() returns current Unix timestamp (ms)

**Tests**:
- `test('Clock returns current timestamp')`

### 15.2 Implement SHA-256 Hasher Adapter

**Acceptance Criteria**:
- [x] 15.2.1 Hasher.hash() returns SHA-256 hex using @noble/hashes
- [x] 15.2.2 Hasher.fingerprint() returns first 8 hex chars

**Tests**:
- `test('Hasher computes SHA-256')`
- `test('Hasher computes fingerprint')`

## 16. Adapters - MCP Server

### 16.1 Implement MCP Server Tools

**Implements**: MCP-01 to MCP-10, MCP-12

**Acceptance Criteria**:
- [x] 16.1.1 inbox tool returns handoffs for agent's principal
- [x] 16.1.2 read_handoff returns full text, parts, fingerprint
- [x] 16.1.3 send_handoff creates new handoff
- [x] 16.1.4 accept_handoff requires fingerprint
- [x] 16.1.5 decline_handoff rejects handoff
- [x] 16.1.6 add_evidence attaches evidence
- [x] 16.1.7 complete_handoff marks Done
- [x] 16.1.8 propose_action creates intent
- [x] 16.1.9 status returns state and history
- [x] 16.1.10 Tool violations return rule ID and fix hint
- [x] 16.1.11 Agents cannot call approve operations

**Tests**:
- `test('MCP-01: inbox returns handoffs')`
- `test('MCP-02: read_handoff returns full content')`
- `test('MCP-03: send_handoff creates handoff')`
- `test('MCP-04: accept_handoff requires fingerprint')`
- `test('MCP-05: decline_handoff rejects')`
- `test('MCP-06: add_evidence attaches')`
- `test('MCP-07: complete_handoff marks Done')`
- `test('MCP-08: propose_action creates intent')`
- `test('MCP-09: status returns state')`
- `test('MCP-10: violations return rule ID')`
- `test('MCP-12: agents cannot approve')`

### 16.2 Implement MCP Server Authentication

**Implements**: MCP-11, AUTH-01 to AUTH-04

**Acceptance Criteria**:
- [x] 16.2.1 MCP server requires bearer token
- [x] 16.2.2 Tokens map to agent identities and principal IDs
- [x] 16.2.3 Invalid token rejected with authentication error
- [x] 16.2.4 Valid token sets agent context

**Tests**:
- `test('AUTH-01: MCP requires bearer token')`
- `test('AUTH-02: tokens map to agent identities')`
- `test('AUTH-03: invalid token rejected')`
- `test('AUTH-04: valid token sets context')`

## 17. Adapters - HTTP API

### 17.1 Implement HTTP API Endpoints

**Implements**: HTTP-01 to HTTP-06

**Acceptance Criteria**:
- [x] 17.1.1 API binds to 127.0.0.1 only
- [x] 17.1.2 Endpoints for workspace state queries
- [x] 17.1.3 Endpoints for handoff operations
- [x] 17.1.4 Endpoints for approval operations
- [x] 17.1.5 Endpoints for action operations
- [x] 17.1.6 Endpoints for ledger export and verification

**Tests**:
- `test('HTTP-01: API binds to 127.0.0.1')`
- `test('HTTP-02: workspace state queries')`
- `test('HTTP-03: handoff operations')`
- `test('HTTP-04: approval operations')`
- `test('HTTP-05: action operations')`
- `test('HTTP-06: ledger export and verify')`

### 17.2 Implement HTTP API Error Handling

**Implements**: HTTP-07, HTTP-08, AUTH-05

**Acceptance Criteria**:
- [x] 17.2.1 Violations return HTTP 400 with rule ID and reason
- [x] 17.2.2 API authenticates with bearer tokens

**Tests**:
- `test('HTTP-07: violations return 400 with rule ID')`
- `test('HTTP-08: API authenticates with bearer token')`
- `test('AUTH-05: protected endpoints require token')`

## 18. App Template

### 18.1 Create App Template Structure

**Implements**: TMPL-01 to TMPL-05

**Acceptance Criteria**:
- [x] 18.1.1 Template includes core dependencies and config
- [x] 18.1.2 Template includes example app.config.ts
- [x] 18.1.3 Template includes example screens (inbox, approval queue)
- [x] 18.1.4 Template includes example simulated connector
- [x] 18.1.5 Template includes package.json with local mode scripts

**Tests**:
- `test('TMPL-01: template has dependencies')`
- `test('TMPL-02: template has app.config.ts')`
- `test('TMPL-03: template has screens')`
- `test('TMPL-04: template has simulated connector')`
- `test('TMPL-05: template has local mode scripts')`

### 18.2 Create new-app Scaffolding Script

**Implements**: TMPL-06 to TMPL-09

**Acceptance Criteria**:
- [x] 18.2.1 Script accepts app name as argument
- [x] 18.2.2 Script copies template to new directory
- [x] 18.2.3 Script updates package.json name field
- [x] 18.2.4 Script creates demo workspace directory

**Tests**:
- `test('TMPL-06: script accepts app name')`
- `test('TMPL-07: script copies template')`
- `test('TMPL-08: script updates package.json')`
- `test('TMPL-09: script creates demo directory')`

## 19. Demo Mode

### 19.1 Create Demo Workspace Seed

**Implements**: DEMO-01 to DEMO-06

**Acceptance Criteria**:
- [x] 19.1.1 Demo directory includes seed.jsonl
- [x] 19.1.2 Seed includes fictional principals with agents
- [x] 19.1.3 Seed includes handoffs in multiple states
- [x] 19.1.4 Seed includes approvals and actions
- [x] 19.1.5 Demo mode initializes from seeded events
- [x] 19.1.6 Simulated connectors labeled clearly

**Tests**:
- `test('DEMO-01: demo directory has seed data')`
- `test('DEMO-02: seed has fictional principals')`
- `test('DEMO-03: seed has example handoffs')`
- `test('DEMO-04: seed has approvals and actions')`
- `test('DEMO-05: demo mode loads from seed')`
- `test('DEMO-06: simulated connectors labeled')`

## 20. UI Components

### 20.1 Create Inbox Screen

**Acceptance Criteria** (20.1.3 is deferred, see the Deferred list):
- [x] 20.1.1 Inbox displays handoff list with summaries
- [x] 20.1.2 Inbox shows state (colored dot + word)
- [x] 20.1.4 Tap targets at least 44px (`HAND-08: stylesheet sets 44px tap targets and the palette` in `skeleton/ui/src/components.test.tsx`; E2E `GG-34: tap targets are at least 44px at 360px`)
- [x] 20.1.5 Keyboard accessible (E2E `GG-60: every control shows a focus ring when reached by keyboard`, `DUO-47: controls show a focus ring`, `DUO-11: at 360 px the panels are tabs reachable by keyboard...`)

**Tests**:
- E2E test: load inbox, verify handoffs displayed

### 20.2 Create Handoff Detail Screen

**Acceptance Criteria**:
- [x] 20.2.1 Detail shows full body and fingerprint
- [x] 20.2.2 Detail shows accept/decline buttons (same size)
- [x] 20.2.3 Accept button requires fingerprint confirmation
- [x] 20.2.4 Rule violations shown as badges

**Tests**:
- E2E test: open detail, accept with fingerprint

### 20.3 Create Approval Queue Screen

**Acceptance Criteria** (20.3.2 is deferred, see the Deferred list):
- [x] 20.3.1 Queue shows pending intents
- [x] 20.3.3 Stale approvals marked visually

**Tests**:
- E2E test: approve action, verify approval created

### 20.4 Create Ledger Timeline Screen

**Acceptance Criteria**:
- [x] 20.4.1 Timeline shows events in order
- [x] 20.4.2 Timeline shows actor and timestamp
- [x] 20.4.3 Chain break displayed with rule ID

**Tests**:
- E2E test: verify ledger timeline displays events

## 21. Integration and E2E

These flows are covered by the named integration and unit tests and by the Playwright story specs of the two apps; there is no separate Playwright case per flow.

### 21.1 End-to-End Flow: Handoff with Fingerprint

**Acceptance Criteria**:
- [x] 21.1.1 Create handoff, accept with fingerprint, complete with evidence (`DUO-20: step 2 sends a long request, Jun accepts with the fingerprint` and `DUO-20: steps 9 and 10 end with a Done handoff that holds the receipt as evidence` in `duo-relay/src/story.test.tsx`; E2E `DUO-20: the eleven story steps...`)
- [x] 21.1.2 Verify ledger records all events (`HTTP-06: ledger export and verify` in `skeleton/adapters/src/http.test.ts`; `LEDG-01: ledger chain verifies after the full story` in `group-gate/demo/story.test.tsx`)

**Tests**:
- E2E test: full handoff flow

### 21.2 End-to-End Flow: Action Gate

**Acceptance Criteria**:
- [x] 21.2.1 Propose action, approve, execute, verify receipt as evidence (`EVID-11: connector_receipt without a matching ActionExecuted for that handoff is not evidence` in `skeleton/adapters/src/workspace-guarantees.test.ts`; `MCP-13: status of a handoff lists each linked action...` in `skeleton/adapters/src/workspace-agent-loop.test.ts`)
- [x] 21.2.2 Verify gate blocks without approval (`HTTP-05: action operations` (execute before approval returns GATE-01) in `http.test.ts`; `GATE-01: gate requires approval` in `skeleton/core/src/gate.test.ts`)

**Tests**:
- E2E test: action gate flow

### 21.3 End-to-End Flow: Guard Pipeline

**Acceptance Criteria**:
- [x] 21.3.1 Submit content with PII, verify blocked (`MCP-10: violations return rule ID` (an e-mail address returns PRIV-) in `mcp.test.ts`; `DUO-21: the story request carries a phone number that core blocks, then masks` in `duo-relay/src/story.test.tsx`)
- [x] 21.3.2 Submit content with private topic, verify blocked (`HTTP-07: violations return 400 with rule ID` (PRIV-11) in `http.test.ts`; `PRIV-09: the topics listed for a person in the config block that person content` in `skeleton/adapters/src/criteria-coverage.test.ts`)
- [x] 21.3.3 Submit content with meta-language, verify blocked (`HTTP-07: violations return 400 with rule ID` (META-) and `MCP-10: violations return rule ID` (META-))
- [x] 21.3.4 Submit completion claim for non-Done handoff, verify blocked (`HTTP-07: violations return 400 with rule ID` (CLAIM-) and `MCP-10: violations return rule ID` (CLAIM-))

**Tests**:
- E2E test: guard pipeline blocks violations

### 21.4 End-to-End Flow: Stale Approval

**Acceptance Criteria**:
- [x] 21.4.1 Approve action, modify content, verify approval stale (`APPR-08: editing an action makes an earlier approval stale at the gate` in `skeleton/adapters/src/workspace-revise.test.ts`; `GATE-17: approved content that changes marks the approval stale and closes the gate` in `skeleton/core/src/gate.test.ts`)
- [x] 21.4.2 Verify gate blocks with stale approval (same tests as 21.4.1; `PROP-GATE-02: gate blocks stale approvals` in `skeleton/core/src/gate.test.ts`)

**Tests**:
- E2E test: stale approval blocks execution

### 21.5 End-to-End Flow: Ledger Chain Break

**Acceptance Criteria**:
- [x] 21.5.1 Corrupt ledger, verify workspace read-only (`LEDG-05: chain break sets read-only` in `skeleton/core/src/ledger.test.ts`; `STOR-06: a tampered ledger loads read-only` in `skeleton/adapters/src/storage.test.ts`)
- [x] 21.5.2 Verify writes rejected, reads allowed (`LEDG-06: read-only rejects writes` and `LEDG-07: read-only allows reads` in `skeleton/core/src/ledger.test.ts`)

**Tests**:
- E2E test: chain break sets read-only

## Notes

### Testing Strategy
- All tests named with rule IDs (e.g., `test('HAND-01: ...')`)
- Property-based tests for invariants (fast-check)
- Integration tests for adapters
- E2E tests for full flows (Playwright)
- `npm run check` must be green before next task

### Core Purity
- Core functions are pure with no I/O
- Clock, ID generator, hasher injected
- Adapters handle all side effects

### Implementation Order
1. Core types and pure functions (tasks 1-13)
2. Adapters (tasks 14-17)
3. App template and demo (tasks 18-19)
4. UI components (task 20)
5. Integration and E2E (task 21)
6. Documentation (task 22)

### Rule Families
- HAND: Handoff lifecycle
- EVID: Evidence requirements
- CLAIM: Completion claim detection
- TEXT: Content integrity
- APPR: Approval management
- GATE: Action gate
- PRIV: Privacy and PII
- META: Meta-language detection
- LEDG: Ledger operations
- POLICY: Approval policy
- STOR: Storage adapters
- MCP: MCP server
- HTTP: HTTP API
- AUTH: Authentication
- TMPL: App template
- PARSE: Parser
- CONFIG: Configuration
- DEMO: Demo mode

## 22. Documentation and Polish

### 22.1 Write README

**Acceptance Criteria**: all three items are deferred, see the Deferred list at the end.

### 22.2 Write Contributor Guide

**Acceptance Criteria**: all three items are deferred, see the Deferred list at the end.

### 22.3 Final Quality Check

**Acceptance Criteria**:
- [x] 22.3.1 `npm run check` is green (recorded run: exit 0, 93 test files, 1043 tests, typecheck and lint clean)
- [x] 22.3.2 All property tests pass (the `PROP-*` tests are part of the same `npm run check` run)
- [x] 22.3.3 E2E tests pass for both demo apps (duo-relay, group-gate) (recorded run: `npm run e2e` exit 0, duo-relay 27 passed, group-gate 31 passed)
- [x] 22.3.4 No TODO or FIXME comments in production code (`git grep -nE "TODO|FIXME"` over `src`, `demo`, `scripts` and `.kiro/scripts` without tests: no hits)

## 23. Review fixes

- [x] 23.1 BUILD-01: `@crossbones/core` exports point at `src`; test `skeleton/adapters/src/build-resolution.test.ts`
- [x] 23.2 PRIV-26: whole-word matching in `guards/disclosure.ts` and `guards/private-topics.ts`; tests in the matching `*.test.ts`
- [x] 23.3 POLICY-09: requester of a handoff-linked action; tests `skeleton/adapters/src/workspace-requester.test.ts` (workspace, MCP, HTTP)
- [x] 23.4 META-09: replay of the evidence transcript in `.kiro/scripts/__tests__/meta-check.test.ts`; the script needed no change
- [x] 23.5 RUN-01: `buildLaunch` in `scripts/run-agent.mjs`; tests in `skeleton/adapters/src/run-agent.test.ts`; README paragraph updated
- [x] 23.6 HOOK-01: `.(test|spec).tsx?` in the hook and `npm run lint:ids`, added to `npm run check`
- [x] 23.7 HOOK-02: `curl`/`wget` with data, `gh api`, `gh pr create` in `approval-gate.mjs`
- [x] 23.8 HOOK-03: `approvals-write-guard` hook and script
- [x] 23.9 HOOK-04: shell writes into `.approvals/` blocked in `approval-gate.mjs`
- [x] 23.10 GATE-25: `expectedContent` option on `Workspace`; status blocker and refused execute; tests `skeleton/adapters/src/gate-expected.test.ts`

## 24. Real-agent loop and review fixes

Requirement 24. Tests were written first, each name starts with its rule ID.

- [x] 24.1 MCP-13, MCP-14: `status` lists linked actions with id, status and receipt id; `complete_handoff` over MCP refuses with HAND-13 and then takes the receipt. Code: `skeleton/adapters/src/workspace.ts` (`ActionBrief`, `executedReceiptsByAction`), `mcp.ts` (tool descriptions). Tests: `skeleton/adapters/src/workspace-agent-loop.test.ts`
- [x] 24.2 POLICY-10, POLICY-11, POLICY-12: `proposeAction` links an agent's only Accepted handoff, refuses with POLICY-11 and a list when there are several, and skips both for `unlinkedActions`. Code: `workspace.ts`, `skeleton/core/src/types.ts`, `config.ts`; `group-gate/app.config.ts` lists its two action types. Tests: `workspace-agent-loop.test.ts`, `skeleton/core/src/config.test.ts`, `group-gate/app.config.test.ts`
- [x] 24.3 HAND-13, PROP-HAND-13: `completeHandoff` refuses while a linked action is pending or approved. Code: `skeleton/core/src/handoff.ts`, `workspace.ts`. Tests: `skeleton/core/src/handoff.test.ts`, `workspace-agent-loop.test.ts`
- [x] 24.4 EVID-12: `isAgentReported` in `skeleton/core/src/evidence.ts`; the label "Agent-reported" in `group-gate/src/evidence-label.ts`, `group-gate/src/screens/RubricBoard.tsx` and `duo-relay/src/screens/Thread.tsx`. Tests: `evidence.test.ts`, `group-gate/src/evidence-label.test.ts`, `group-gate/src/screens/RubricBoard.test.tsx`, `duo-relay/src/screens.test.tsx`
- [x] 24.5 PRIV-27: `findPhraseRanges` in `skeleton/core/src/guards/text.ts`, used by `private-topics.ts` and `disclosure.ts`. Tests: `private-topics.test.ts`, `disclosure.test.ts`, `group-gate/demo/private-topics.test.ts` (GG-84)
- [x] 24.6 HOOK-05, HOOK-06: any shell command that names the approvals folder is denied except plain `ls` and `cat`; denial messages print no file name. Code: `.kiro/scripts/approval-gate.mjs`. Tests: `.kiro/scripts/__tests__/approval-gate-names.test.ts`; the HOOK-04 "allowed" list in `approval-gate.test.ts` was narrowed to match
- [x] 24.7 RUN-02: `--app` looks at `<app>/.local/tokens.json` before the root file. Code: `scripts/run-agent.mjs`; one README sentence. Tests: `skeleton/adapters/src/run-agent.test.ts`
- [x] 24.8 HOOK-07: `.kiro/hooks/README.md` lists all five hooks. Test: `.kiro/scripts/__tests__/hooks-readme.test.ts`
- [x] 24.9 Tests that name criteria which had none: CLAIM-04 (`guards/claim.test.ts`), CONFIG-08 and MCP-11 and PRIV-09 (`skeleton/adapters/src/criteria-coverage.test.ts`; PRIV-09 also `guards/private-topics.test.ts`), EVID-05 and EVID-09 (`evidence.test.ts`), GATE-16 and GATE-17 (`gate.test.ts`), GG-15 (`group-gate/src/gate-view.test.ts`), GG-25 and GG-38 (`group-gate/src/screens/SubmissionGatePanel.test.tsx`), GG-32 (`group-gate/src/screens/RubricBoard.test.tsx`). Every one was testable in code.
- [x] 24.10 Spec hygiene: the pasted copy of section 22 is removed; section 20, 21 and 22 boxes are ticked with a named test or moved to the Deferred list below; the same was done for task 12 of `guarantee-holes`.

## Deferred

Open boxes that no test or recorded run covers. Each has a one-line reason.

- 20.1.3 Inbox works at 360px width. Only the two apps are tested at 360px (`DUO-11`, `GG-35` E2E); the template Inbox screen has no 360px test.
- 20.3.2 Approve button requires human confirmation. No confirmation step exists: Approve is one click by a human and agents are refused (`APPR-04`, `GG-22`); needs a product decision before it can be tested.
- 22.1.1 README explains demo mode and local mode. No test covers README content.
- 22.1.2 README shows how to run new-app script. No test covers README content (the script itself is tested by `TMPL-06` to `TMPL-09`).
- 22.1.3 README lists rule families with examples. No test covers README content.
- 22.2.1 Guide explains core purity principle. No contributor guide file exists in the repository.
- 22.2.2 Guide explains test naming convention (rule IDs). No contributor guide file exists (the convention is enforced by `npm run lint:ids`).
- 22.2.3 Guide shows how to add new guards. No contributor guide file exists.

## Guard phrase gaps
- [x] 24.1 META-10: added phrases; tests `skeleton/core/src/guards/meta.test.ts`
- [x] 24.2 CLAIM-08: added claim verbs and exemptions; tests `skeleton/core/src/guards/claim.test.ts`
