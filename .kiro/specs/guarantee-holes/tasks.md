# Implementation Plan

## Overview

Plan for the seven guarantee holes in `bugfix.md`, in dependency order. Completion rule: a task is complete only when `npm run check` is green (typecheck, lint, Vitest, fast-check). The exceptions are the exploration tests in task 1, which are complete once their failing run is documented, and task 13, which also needs `npm run e2e`. Every test name starts with its rule ID (`RULE-##: ...`), property tests are named `PROP-<RULE>-##` and use fast-check. Each fix follows: failing test first, minimal code second, `npm run check` third. No task is reported as done without the command output as evidence. Status: tasks 0 to 11 and 13 are implemented and checked (see the notes at the end); task 12 is partly done (docs yes, the Playwright case for withheld text no).

Order matters: ledger types (3) come first, actor and owner (4) before undo (6), and the hole 4 server filter (10) comes after the event changes so redaction covers the final event shapes.

## Tasks

- [x] 0. Confirm rule IDs and test names are free
  - Search the repository (specs, code, tests, docs) for each new ID: TEXT-15, TEXT-16, TEXT-17, GATE-19 to GATE-24, HAND-12, APPR-13, PRIV-23, PRIV-24, PRIV-25, EVID-10, EVID-11, POLICY-08, CLAIM-06, CLAIM-07, LEDG-15, HTTP-09, AUTH-06, AUTH-07, AUTH-08
  - The design-time search found one collision (EVID-09, already used by `crossbones-core`), so EVID starts at EVID-10. The search tool was not exhaustive, so repeat it with a plain `grep -rn` when a shell is available
  - Search existing `PROP-` names for `PROP-TEXT-15`, `PROP-GATE-19`, `PROP-GATE-21`, `PROP-HAND-12`, `PROP-PRIV-24`, `PROP-AUTH-07`, `PROP-EVID-10`, `PROP-EVID-11`, `PROP-GATE-22`, `PROP-POLICY-08`, `PROP-CLAIM-06`; if one exists, add a suffix and record the change in this file
  - Run `npm run check` once on the untouched tree and record the result as the baseline
  - _Requirements: 1.1, 2.1_

- [x] 1. Write bug condition exploration tests (all seven holes, before any fix)
  - **Property 1: Bug Condition** - Each hole is reproduced by a test
  - **CRITICAL**: These tests MUST FAIL on unfixed code. Failure confirms the hole is real as written in `bugfix.md`.
  - **DO NOT attempt to fix the tests or the code when they fail**
  - **GOAL**: Surface the counterexample for each hole. If a test passes on unfixed code, stop and correct `bugfix.md` for that hole before continuing.
  - Document each failing run (command, exit code, first failure line) in the task notes below this task

  - [x] 1.1 Hole 1 exploration in `skeleton/adapters/src/workspace-guarantees.test.ts`
    - `test('TEXT-15: accept after reading only the last part is rejected')`: body of 3 parts, agent reads part 3 only, accept with the trailer fingerprint, expect `ruleId` `TEXT-15`
    - `test('TEXT-16: accept without any read is rejected for an agent, single part body counts once read')`
    - `test('TEXT-17: first serve of a part appends one BodyPartServed event without body text')`
    - _Requirements: 1.1, 1.2, 2.1, 2.2_

  - [x] 1.2 Hole 2 exploration in `skeleton/adapters/src/workspace-guarantees.test.ts` and `skeleton/core/src/gate.test.ts`
    - `test('GATE-19: a rejected action is not executed even with valid approvals')`: propose, reject, approve, execute; expect `GATE-19` and zero connector calls
    - `test('GATE-20: revising a rejected action allows approval and execution again')`
    - `test('GATE-21: status is approved once approvals satisfy the policy, and a failed gate check does not change it')`
    - _Requirements: 1.3, 1.4, 2.3, 2.4_

  - [x] 1.3 Hole 3 exploration in `skeleton/core/src/undo.test.ts` and `skeleton/adapters/src/http.test.ts`
    - `test('HAND-12: a human cannot undo another actor event')`
    - `test('APPR-13: a human cannot undo another person approval')`
    - `test('PRIV-23: a human cannot undo another owner disclosure rule through generic undo')`
    - _Requirements: 1.5, 2.5_

  - [x] 1.4 Hole 4a exploration in `skeleton/adapters/src/http.test.ts`
    - `test('PRIV-24: state for a recipient has no withheld entries or rules of the owner')`
    - `test('PRIV-25: ledger for a recipient has redacted PassageWithheld and RuleLearned payloads')`
    - `test('HTTP-09: ledger verify reports the same result for every viewer')`
    - _Requirements: 1.6, 1.7, 2.6, 2.7_

  - [x] 1.5 Hole 4b exploration (static and server tests)
    - `test('AUTH-08: scripts/local.mjs does not set VITE_CROSSBONES_TOKENS')` for `duo-relay`, `group-gate` and `skeleton/app-template` (reads the script text)
    - `test('AUTH-06: session exchange returns only the allowed person token')` and `test('AUTH-07: session exchange refuses a non-loopback socket address')` in `skeleton/adapters/src/local-session.test.ts`
    - _Requirements: 1.8, 2.8_

  - [x] 1.6 Hole 5 exploration in `skeleton/core/src/evidence.test.ts` and `skeleton/adapters/src/workspace-guarantees.test.ts`
    - `test('EVID-10: test_result with a non-zero exit code is not evidence')`
    - `test('EVID-11: connector_receipt without a matching ActionExecuted for that handoff is not evidence')`
    - _Requirements: 1.9, 1.10, 2.9, 2.10_

  - [x] 1.7 Hole 6 exploration in `skeleton/core/src/gate.test.ts`, `skeleton/core/src/policy.test.ts` and `skeleton/adapters/src/workspace-guarantees.test.ts`
    - `test('GATE-22: ActionProposed records the proposing agent as actor')`
    - `test('GATE-23: ActionExecuted records the executing human as actor')`
    - `test('GATE-24: rejection, revision and blocked attempts record the human who did them')`
    - `test('POLICY-08: owner policy resolves to the human owner of the proposing agent, not people[0]')`
    - _Requirements: 1.11, 1.12, 2.11, 2.12_

  - [x] 1.8 Hole 7 exploration in `skeleton/core/src/guards/claim.test.ts`
    - `test('CLAIM-06: a progress report with a left list is not a completion claim')` using "Completed: outline. Left: intro and summary." for a New handoff
    - `test('CLAIM-07: bare and whole-handoff claims are still rejected')` and `test('CLAIM-07: a report with an empty left list is still rejected')`
    - _Requirements: 1.13, 2.13_

- [x] 2. Write preservation tests (BEFORE implementing the fixes)
  - **Property 2: Preservation** - Behavior outside the bug conditions
  - **IMPORTANT**: Follow observation-first methodology. Run each test on unfixed code and confirm it passes before any fix.
  - `test('TEXT-07: accept with all parts read and the matching fingerprint succeeds')`, `test('TEXT-08: wrong fingerprint is rejected without revealing the expected value')`, `test('TEXT-10: attempts are logged without the fingerprint')`, a human accept test (3.1, 3.2)
  - `test('GATE-05: an approved, unrejected action executes exactly once')`, `test('GATE-08: executed actions cannot be rejected, edited or undone')`, `test('APPR-08: revision makes earlier approvals stale')`, handoff reject still declines (3.3, 3.4)
  - `test('HAND-09: a human can undo their own event with a reason')`, `test('PRIV-22: the owner can add and remove their own rules')`, `test('APPR-04: agents cannot undo')` (3.5)
  - `test('PRIV-19: the owner still receives their own withheld list and rules')`, `test('TEXT-12: parties still receive delivered text')`, `test('LEDG-03: verify reports the full chain')` (3.6)
  - `test('AUTH-05: bearer tokens, 127.0.0.1 bind, Host check and tokens file mode 600 are unchanged')` (3.7)
  - `test('EVID-02: link, file and passing test evidence are accepted')`, `test('GATE-07: the connector receipt at execution is validated without a ledger lookup')`, `test('EVID-01: Done needs one evidence item')` (3.8)
  - `test('LEDG-13: a ledger with old actor fields and intents without proposedBy replays and verifies')`, existing POLICY-01 to POLICY-06 tests (3.9)
  - `test('CLAIM-05: once this is done and will be sent after approval pass')`, existing CLAIM-01 to CLAIM-04 tests (3.10)
  - Property tests for preservation: `PROP-LEDG-01` and `PROP-GATE-01` already exist and must still pass; add generated-input variants only where no equivalent exists
  - Record that each test passes on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10_

- [x] 3. Ledger and type changes for LEDG-15
  - [x] 3.1 Add the types and event types
    - In `skeleton/core/src/types.ts` add `BodyPartServed`, `ActionRejected`, `ActionApproved` to `EventType`, `'rejected'` to `ActionStatus`, and optional `proposedBy`, `ownerId`, `handoffId`, `rejectedHash` to `ActionIntent`
    - In `skeleton/core/src/ledger.ts` add the three names to `EVENT_TYPES` so `validateEventDraft` accepts them
    - Failing test first: `test('LEDG-15: new event types validate and chain')`, `test('LEDG-15: old ledgers without the new fields still project')`
    - _Requirements: 2.2, 2.3, 2.4, 3.9_

  - [x] 3.2 Add projection rules
    - `ActionRejected` sets `rejected` and `rejectedHash` for the current hash; `ActionApproved` sets `approved` for a pending action at the current hash; `ActionBlocked` no longer changes status; `ActionProposed` for an existing id resets to `pending` and clears `rejectedHash`; `BodyPartServed` is ignored by `projectState`
    - Failing test first: `test('LEDG-15: projection of rejected, approved and revised actions')`, `PROP-LEDG-15` is not added, the existing `PROP-LEDG-01` covers chain validity
    - _Requirements: 2.3, 2.4_

- [x] 4. Fix for hole 6: real actor and real owner (GATE-22, GATE-23, GATE-24, POLICY-08)
  - [x] 4.1 Event constructors take an actor
    - Change `actionProposedEvent`, `actionExecutedEvent`, `actionBlockedEvent` in `skeleton/core/src/gate.ts` to take `actorId`, with no default to `requesterId`; update every call site until typecheck passes
    - Make test 1.7 for GATE-22, GATE-23, GATE-24 pass
    - _Requirements: 2.11_

  - [x] 4.2 Owner from the intent
    - `proposeAction` (core) stores `proposedBy` and `ownerId`; the adapter passes `actor.id` and `actor.principalId`
    - Gate and `gateStatus` use `action.ownerId ?? action.requesterId`; remove `WorkspaceOptions.owner` and `this.owner` (`skeleton/adapters/src/workspace.ts:207`); update the tests and seeds that passed `owner`
    - `reviseAction` records the revising human as actor and keeps the original `requesterId`, `proposedBy`, `ownerId`
    - Make test 1.7 for POLICY-08 pass
    - _Requirements: 2.11, 2.12, 3.9_

  - [x] 4.3 Find readers of `actorId` on action events
    - Search `skeleton`, `duo-relay`, `group-gate` for code or tests that read `actorId` of `ActionProposed`, `ActionExecuted`, `ActionBlocked` as a person id, and fix or list each
    - _Requirements: 2.11, 3.9_

  - [x] 4.4 Write property tests for hole 6
    - `test('PROP-GATE-22: every appended event has the actor id of the identity that performed the operation')` over generated operation sequences and identities
    - `test('PROP-POLICY-08: owner policy is satisfied only by the human owner of the proposing agent, for any people order')`
    - _Requirements: 2.11, 2.12_

- [x] 5. Fix for hole 2: a rejection is final for its hash (GATE-16, GATE-19, GATE-20, GATE-21)
  - [x] 5.1 Gate refuses a rejected hash
    - In `checkActionGate` add the GATE-19 check after the already-executed check; add `actionRejectedEvent` and `actionApprovedEvent` constructors
    - _Requirements: 2.3_

  - [x] 5.2 Adapter reject, approve, execute
    - `reject` writes `ActionRejected` with the rejecting human as actor and refuses a second rejection of the same hash; `approve` refuses a rejected action with GATE-19 and writes `ActionApproved` when the policy is met; `executeAction` keeps writing `ActionBlocked` for failed attempts, writes nothing new for GATE-19; `gateStatus` reports `rejected` and the GATE-19 blocker
    - Make tests 1.2 pass
    - _Requirements: 2.3, 2.4, 3.3, 3.4_

  - [x] 5.3 Write property tests for hole 2
    - `test('PROP-GATE-19: an action is never executed while rejected for its current hash, and the connector is not called')` over generated sequences of propose, approve, reject, revise, execute
    - `test('PROP-GATE-21: status approved holds iff valid approvals satisfy the policy and the action is neither rejected nor executed')`
    - _Requirements: 2.3, 2.4_

- [x] 6. Fix for hole 3: undo only your own events (HAND-12, APPR-13, PRIV-23)
  - [x] 6.1 Author check in core
    - `undoEvent` in `skeleton/core/src/undo.ts` takes `actor: { id, type }`; add the checks in the order given in `design.md` (reason, index, `ActionExecuted`, already undone, approval author, rule owner, actor id); `undo` and `removeDisclosureRule` in the adapter pass the identity
    - Make tests 1.3 pass and update the undo test in `skeleton/adapters/src/http.test.ts` (around lines 360 to 375) so it undoes an event made by the caller
    - _Requirements: 2.5, 3.5_

  - [x] 6.2 Write property test for hole 3
    - `test('PROP-HAND-12: undo succeeds only for the actor own non-ActionExecuted events and a failed undo leaves the ledger and other people approvals and rules unchanged')`
    - _Requirements: 2.5_

- [x] 7. Fix for hole 1: accept needs a full read (TEXT-15, TEXT-16, TEXT-17)
  - [x] 7.1 Core helpers and event
    - Add `bodyPartServedEvent`, `servedParts` and `checkFullyServed` (pure) in `skeleton/core/src/body-read.ts` and `ledger.ts`
    - _Requirements: 2.1, 2.2_

  - [x] 7.2 Adapter record and check
    - `readHandoff` commits one `BodyPartServed` per identity, part and body hash on first serve; `acceptHandoff` calls `checkFullyServed` for agent identities before the fingerprint comparison and writes no `FingerprintVerified` for a TEXT-15 failure; humans are exempt
    - Make tests 1.1 pass
    - _Requirements: 2.1, 2.2, 3.1, 3.2_

  - [x] 7.3 Write property test for hole 1
    - `test('PROP-TEXT-15: accept with the correct fingerprint succeeds iff every part of the current body hash was served to that identity, and errors never contain the fingerprint')`
    - _Requirements: 2.1, 2.2_

- [x] 8. Fix for hole 5: evidence is true (EVID-10, EVID-11)
  - [x] 8.1 Exit code and receipt context in core
    - `validateEvidence` requires `exitCode === 0` for `test_result`; add `validateEvidenceFor` and `executedReceiptsFrom` (pure); keep `executeAction` in `gate.ts` on the context-free check
    - _Requirements: 2.9, 2.10, 3.8_

  - [x] 8.2 Link an action to a handoff and validate in the adapter
    - Optional `handoffId` on `proposeAction` in the adapter, the MCP `propose_action` tool and `POST /api/actions`, checked for party membership and stored on the intent; `addEvidence` and `completeHandoff` call `validateEvidenceFor` with ledger context
    - Make tests 1.6 pass; update any test that used a non-zero exit code or an arbitrary receipt id as valid evidence
    - _Requirements: 2.9, 2.10_

  - [x] 8.3 Write property tests for hole 5
    - `test('PROP-EVID-10: a test_result is valid iff its exit code is 0')`
    - `test('PROP-EVID-11: a connector_receipt is valid for a handoff iff an ActionExecuted with that receipt id exists for an action linked to it')`
    - _Requirements: 2.9, 2.10_

- [x] 9. Fix for hole 7: CLAIM false positive (CLAIM-06, CLAIM-07)
  - [x] 9.1 Report structure in the claim guard
    - Add `reportLabels` and `leftLabels` to `ClaimLexicon` and `DEFAULT_CLAIM_LEXICON`; in `detectCompletionClaim` ignore a labelled report clause only under the three conditions in `design.md`; leave the keyword path, error codes and hints unchanged
    - Make tests 1.8 pass, including the Korean form
    - _Requirements: 2.13, 3.10_

  - [x] 9.2 Write property test for hole 7
    - `test('PROP-CLAIM-06: generated progress reports with a non-empty left list pass; generated bare claims, whole-handoff claims and empty-left reports fail; CLAIM-05 phrases pass')`
    - _Requirements: 2.13_

- [x] 10. Fix for hole 4a: filter state and ledger on the server (PRIV-24, PRIV-25, HTTP-09)
  - [x] 10.1 Pure visibility functions
    - Add `skeleton/core/src/visibility.ts` with `visibleStateFor` and `redactLedgerFor`; export from `index.ts`
    - _Requirements: 2.6, 2.7_

  - [x] 10.2 Adapter and HTTP
    - Add `snapshotFor(actor)` and `exportLedgerJsonlFor(actor)`; route `GET /api/state`, `GET /api/workspace/state` and `GET /api/ledger` through them (`skeleton/adapters/src/http.ts:89-91` and `:133-136`); keep `/api/ledger/verify` on the full ledger; mark redacted events in the response
    - `HttpWorkspaceClient.ledger()` must not chain-verify the filtered export; chain status stays on `verify()`
    - Make tests 1.4 pass
    - _Requirements: 2.6, 2.7, 3.6_

  - [x] 10.3 Write property test for hole 4a
    - `test('PROP-PRIV-24: for any history, a non-owner viewer state and ledger never contain the withheld marker and the owner viewer does')`
    - _Requirements: 2.6, 2.7_

- [x] 11. Fix for hole 4b: no tokens in the bundle (AUTH-06, AUTH-07, AUTH-08)
  - [x] 11.1 Session exchange on the local server
    - `POST /auth/session` before token authentication in `skeleton/adapters/src/http.ts`, enabled only by a `localSession` option; checks loopback socket address, Origin host, allow-list; `server-main.ts` and `group-gate/scripts/serve.ts` read `CROSSBONES_LOCAL_AS`
    - Make the AUTH-06 and AUTH-07 tests of task 1.5 pass
    - _Requirements: 2.8, 3.7_

  - [x] 11.2 Scripts and UI
    - In `duo-relay/scripts/local.mjs`, `group-gate/scripts/local.mjs`, `skeleton/app-template/scripts/local.mjs`: add `--as <person>`, set `CROSSBONES_LOCAL_AS`, remove token reading and `VITE_CROSSBONES_TOKENS`
    - In the three `src/main.tsx` files and `skeleton/ui/src/client/http.ts`: read `?as=`, exchange for one token held in memory, build the client with `{ token, humanId }`; `setHuman` in local mode returns an error
    - Update `duo-relay/src/local-mode.test.ts` and the group-gate and app-template equivalents; make the AUTH-08 static tests pass
    - _Requirements: 2.8_

  - [x] 11.3 Write property test for hole 4b
    - `test('PROP-AUTH-07: for any person id and origin the exchange returns exactly the allowed person token from loopback and an error otherwise, and no bundle value equals a token')`
    - _Requirements: 2.8_

- [ ] 12. Documentation and end-to-end evidence
  - [x] Add a dated note to `docs/evidence/04-duo-relay-local-mode-real-agents.md` that the local flow now uses `--as` and `?as=` and that the viewer switch needs two tabs; update `README.md` and each app README for `npm run local -- --as <person>`
    - Evidence: the note "Note (guarantee-holes bugfix): local flow changed" is in `docs/evidence/04-duo-relay-local-mode-real-agents.md`; `README.md` (Local mode section) names `npm run local -w duo-relay -- --as mina` and `-w group-gate -- --as ana`. Neither app has its own README, so the root README is the only one to update.
  - [x] Add the residual local-machine risk from `design.md` to `docs/KIRO.md` or the README security section
    - Evidence: section "Residual risk of local mode" in `docs/KIRO.md`.
  - [x] Run `npm run e2e` in `duo-relay` and `group-gate`
    - Evidence: see the e2e results in the notes below (demo build, not local mode).
  - [ ] Add a Playwright case that the other person's withheld sentence is absent from the DOM and from `/api/state` and `/api/ledger` responses
    - Open: this is code, not documentation. It needs a Playwright `webServer` that starts the local server and the UI in local mode with a tokens file. The server-side part is already tested without a browser in `skeleton/adapters/src/http.test.ts` (HTTP-09), `skeleton/core/src/visibility.test.ts` (PRIV-24, PRIV-25) and `skeleton/ui/src/client.test.ts`; what is missing is the browser-level case.
  - _Requirements: 2.6, 2.7, 2.8_

- [x] 13. Checkpoint
  - Run `npm run check` and `npm run e2e`; paste the command, exit code and summary line into the task notes as evidence
  - Confirm every exploration test from task 1 now passes and every preservation test from task 2 still passes
  - Report each hole as Accepted with what is left, or Done only with that evidence; list any finding left open (non-party handoff visibility in `group-gate`, strict undo of own agent events, agent-asserted link and file evidence)
  - Ask the user if questions arise
  - _Requirements: 2.1, 2.13, 3.1, 3.9_

## Notes

- Findings left open on purpose: handoffs between other pairs of people are still in the state of any human token (matters for `group-gate`); a human cannot undo events made by their own agent (strict reading of HAND-12); link URLs and file hashes remain agent-asserted; the hosted demo keeps its unfiltered in-browser client.
- Line numbers in `bugfix.md` are approximate. Hole 7 was confirmed by reading only; task 1.8 is what proves it.
- If the shell is unavailable, tasks 0, 1 and 13 cannot produce their evidence, and the affected holes must be reported as Accepted, not Done.

## Evidence notes (run on 2026-11-30, no git, no servers left running)

Task 0: no new rule ID existed (`grep -rln` over code, tests, docs, specs: 0 hits for all IDs); baseline `npm run check` on the untouched tree: exit 0, 64 files, 573 tests passed.

Task 1, exploration run on the unfixed code (`npx vitest run` on the new test files). Failed as expected:
- Hole 1: TEXT-15, TEXT-16, TEXT-17 (accept succeeded after reading only part 3 / without any read; no `BodyPartServed` events).
- Hole 2: GATE-19 (executed after rejection), GATE-20 (status `blocked`, not `rejected`), GATE-21 (status stayed `pending` with quorum met).
- Hole 3: HAND-12, APPR-13, PRIV-23 (undo of another person's event succeeded).
- Hole 4a: PRIV-24 (recipient state contained the marker), PRIV-25 (ledger contained the marker, no redaction), HTTP-09 (viewer ledger payload not redacted; verify itself already matched, so the part of HTTP-09 that was already true passed).
- Hole 4b: AUTH-06 (`/auth/session` answered 404), AUTH-07 (`isLoopbackAddress` did not exist), AUTH-08 for duo-relay, group-gate and app-template (scripts set `VITE_CROSSBONES_TOKENS`).
- Hole 5: EVID-10 (core and workspace), EVID-11.
- Hole 6: GATE-22, GATE-23, GATE-24, POLICY-08 (actor was the requester, owner policy satisfied by `people[0]`).
- Hole 7: CLAIM-06 (progress report rejected with CLAIM-01).
Passed on unfixed code, by design: both CLAIM-07 tests. They guard against over-correcting the claim guard and are not evidence of the hole. LEDG-15 tests (3) were run failing before task 3.

Task 2: `skeleton/adapters/src/workspace-preservation.test.ts` (16 tests) passed on the unfixed code before any fix. Equivalent tests that already existed (AUTH-05, AUTH-01 mode 600, CLAIM-01 to CLAIM-05, POLICY-01 to POLICY-06, PROP-LEDG-01, PROP-GATE-01) were not duplicated.

Existing tests changed because they encoded a bug: `ledger.test.ts` LEDG-11 (three new event types) and LEDG-13 (`ActionBlocked` no longer sets `blocked`); `gate.test.ts` (owner now on the intent, actor argument); `undo.test.ts` (actor object); `gate-status.test.ts` (status `approved` once both approve); `mcp.test.ts` MCP-04, MCP-09, TEXT-10 (agents read every part first; `BodyPartServed` shows in history); `http.test.ts` HTTP-04 (reject result is `rejected`); `client.test.ts` and `group-gate/demo/local-mode.test.ts` (one token per client); `duo-relay/demo/story.ts` (the email action is linked to the request handoff so its receipt is evidence).

Task 4.3: the only reader of `actorId` outside core and tests is `LedgerTimeline.tsx`, which shows `names[actorId] ?? actorId`, so agent ids display as ids.

Task 13: `npm run check` exit 0 (68 files, 650 tests). `npx playwright test --reporter=line --global-timeout=240000`: duo-relay 8 passed, group-gate 13 passed.

Task 12 (documentation part), second polish pass: `npm run check` exit 0 (71 files, 712 tests); `npx playwright test --reporter=line --global-timeout=300000`: duo-relay 11 passed, group-gate 17 passed (demo build; no local-mode Playwright case yet).
