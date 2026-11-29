# Bugfix Requirements Document

## Introduction

Seven places let the four guarantees (Accepted never Done without evidence, approval bound to content hash, no inner monologue, no external action without approval) and the privacy rules be bypassed or produce wrong records. They were reported against the code and each one was checked by reading the code first. Result: six are real as reported, one (hole 4) is real but partly mis-described, and hole 7 is confirmed by reading only.

Related spec: `.kiro/specs/crossbones-core` (also `.kiro/specs/fingerprint-leak`, whose TEXT-03, TEXT-05 and TEXT-08 stay as they are). Affected code: `skeleton/core/src/{gate,evidence,undo,ledger,policy,types}.ts`, `skeleton/core/src/guards/{claim,defaults}.ts`, `skeleton/adapters/src/{workspace,http,auth}.ts`, `skeleton/ui/src/client/http.ts`, and `scripts/local.mjs` plus `src/main.tsx` in `duo-relay/`, `group-gate/` and `skeleton/app-template/`.

Honesty note: no command could be run while writing this document (the shell was unavailable), so nothing below is confirmed by a failing test yet. Every "current behavior" clause comes from reading code. Task 1 of this spec writes the failing tests that turn each clause into evidence. Line numbers are approximate (within a few lines).

### Verification of the seven reported holes

| # | Reported hole | Verdict | Where (file:line) |
|---|---|---|---|
| 1 | Fingerprint does not prove a full read | Real | `skeleton/adapters/src/workspace.ts:356-381` (`readHandoff` serves any part, records nothing), `:456-479` (`acceptHandoff` only compares the fingerprint), `skeleton/core/src/handoff.ts:56-74` |
| 2 | Rejecting an action does not stop it | Real, with an extra finding | `workspace.ts:808-859` (`reject` appends `ActionBlocked`), `skeleton/core/src/gate.ts:69-102` (no check for a rejected state), `skeleton/core/src/ledger.ts:358-377` (`ApprovalCreated` never touches an action, so status `approved` is never set; every `ActionBlocked` sets `blocked`, including ordinary gate failures written by `executeAction` at `workspace.ts:752-763`) |
| 3 | Generic undo bypasses PRIV-22 | Real | `workspace.ts:961-980` (only `requireHuman`), `skeleton/core/src/undo.ts:10-47` (checks reason, index, `ActionExecuted`, already undone; never the author), `skeleton/adapters/src/http.ts:131` |
| 4a | State and ledger leak withheld text | Real, but not "handoff originals" | `http.ts:89-91` and `workspace.ts:1031-1049` (`withheld` at `:1047`, `disclosureRules` at `:1043-1046`), `http.ts:133-136` and `workspace.ts:1053-1055` (full ledger export incl. `PassageWithheld` and `RuleLearned`). The handoff stored on the server holds only the delivered body (`workspace.ts:431-448`), so a handoff original is not served. The leaked data is the withheld sentences, the rule phrases, and handoffs between other pairs of people. |
| 4b | Local mode ships all human tokens to the UI | Real | `duo-relay/scripts/local.mjs:32-41`, `group-gate/scripts/local.mjs:31-40`, `skeleton/app-template/scripts/local.mjs:32-41` (`VITE_CROSSBONES_TOKENS` holds every human token, and Vite embeds `VITE_` variables in the bundle); read in `duo-relay/src/main.tsx:23-26`, `group-gate/src/main.tsx:15-18`, `skeleton/app-template/src/main.tsx:13-16` |
| 5 | Evidence is whatever the agent says | Real | `skeleton/core/src/evidence.ts:47-58` (any integer exit code), `:59-63` (any non-blank `receiptId`); no link exists between a handoff and an action (`ActionIntent` in `skeleton/core/src/types.ts:45-53` has no handoff reference) |
| 6 | Wrong actor and wrong owner | Real | `gate.ts:56-63` (`ActionProposed` actor is `requesterId`), `:134-146` (`ActionExecuted`), `:148-158` (`ActionBlocked`, also used by `reject`), `workspace.ts:207` (`owner` defaults to `people[0]`), `:680-682` and `:742-743` (that owner reaches the policy), `skeleton/core/src/policy.ts:29-30`; `reviseAction` (`workspace.ts:601-635`) also records the requester as the actor of a human edit |
| 7 | CLAIM false positive on progress reports | Real by reading, not executed | `skeleton/core/src/guards/claim.ts:9-11` splits clauses at `:`, so "Completed" becomes its own clause; `:36-72` returns CLAIM-01 for a New or Accepted handoff; "left" is not in the cue list (`skeleton/core/src/guards/defaults.ts`) |

Extra finding for hole 6: `requesterId` is already the human principal of the proposing agent (`workspace.ts:559-596` passes `actor.principalId`). With the config default, the `owner` policy therefore approves for `people[0]` regardless of who proposed. After the fix, owner and requester resolve to the same person for agent proposals, and the difference is kept in the record (`proposedBy`, `ownerId`), not in behavior.

Rule IDs: the highest IDs used by `crossbones-core` are HAND-11, EVID-09, CLAIM-05, TEXT-14, APPR-12, GATE-18, PRIV-22, META-08, LEDG-14, POLICY-07, MCP-12, HTTP-08, AUTH-05. A search for every new ID below found only one collision (EVID-09), so the new evidence IDs start at EVID-10. New IDs: TEXT-15 to TEXT-17, GATE-19 to GATE-24, HAND-12, APPR-13, PRIV-23 to PRIV-25, EVID-10, EVID-11, POLICY-08, CLAIM-06, CLAIM-07, LEDG-15, HTTP-09, AUTH-06 to AUTH-08. Task 0 re-runs the collision search before any test is written.

## Bug Analysis

### Current Behavior (Defect)

**Hole 1: fingerprint does not prove a full read**

1.1 WHEN an agent of a multi-part handoff reads only part n of n (the part that carries the fingerprint) and calls accept with that fingerprint THEN the system accepts, because `acceptHandoff` compares only the fingerprint (TEXT-15 is missing).

1.2 WHEN an agent has not called read_handoff at all and calls accept with a correct fingerprint obtained elsewhere (for example from a human) THEN the system accepts, because no record of what was served to that identity exists (TEXT-16 is missing).

**Hole 2: rejecting an action does not stop it**

1.3 WHEN a human rejects an action and then the action has, or later receives, enough valid approvals THEN the system executes it on request, because `reject` only appends `ActionBlocked` and the gate ignores that state (GATE-19 and GATE-20 are missing).

1.4 WHEN the approvals on an action satisfy its policy THEN the system leaves the status at `pending` (GATE-16 is not implemented), and WHEN any gate check fails THEN the system overwrites the status with `blocked`, so a status of `blocked` cannot tell a rejection from an ordinary failed attempt (GATE-21 is missing).

**Hole 3: generic undo bypasses PRIV-22**

1.5 WHEN a human calls undo with the ledger index of an event made by someone else (another person's approval, another owner's disclosure rule, an override, a rejection) THEN the system appends the compensating event and projection drops the target (HAND-12, APPR-13 and PRIV-23 are missing).

**Hole 4: withheld text leaks through the server, and local mode hands out every token**

1.6 WHEN any human token requests the state THEN the system returns every owner's `withheld` entries (sentence, rule phrase, recipient) and every owner's disclosure rules (PRIV-24 is missing).

1.7 WHEN any human token requests the ledger THEN the system returns every event unchanged, including `PassageWithheld` and `RuleLearned` payloads of other owners (PRIV-25 and HTTP-09 are missing).

1.8 WHEN an app is started with `npm run local` THEN the system puts the tokens of all humans into `VITE_CROSSBONES_TOKENS`, so any one person using the UI can act as every person, including approving as all of them (AUTH-06, AUTH-07 and AUTH-08 are missing).

**Hole 5: evidence is whatever the agent says**

1.9 WHEN an agent adds or completes with a `test_result` that has a non-zero exit code THEN the system accepts it as evidence and the handoff can become Done (EVID-10 is missing).

1.10 WHEN an agent adds or completes with a `connector_receipt` whose `receiptId` is any non-blank string THEN the system accepts it, although no `ActionExecuted` event carries that receipt (EVID-11 is missing).

**Hole 6: wrong actor and wrong owner**

1.11 WHEN an action is proposed, executed, rejected, blocked or revised THEN the system records the requester (a human principal id) as `actorId` of the event, instead of the proposing agent, the executing human or the rejecting human (GATE-22, GATE-23 and GATE-24 are missing).

1.12 WHEN an action with an `owner` approval policy is checked THEN the system resolves the owner to the first person in the config, so the wrong person may approve and the real owner may not (POLICY-08 is missing).

**Hole 7: CLAIM false positive**

1.13 WHEN an agent message is a progress report such as "Completed: outline. Left: intro and summary." and the handoff is New or Accepted THEN the system rejects it with CLAIM-01 because the word "completed" is read as a claim about the handoff (CLAIM-06 is missing).

### Expected Behavior (Correct)

**Hole 1**

2.1 WHEN an agent calls accept on a handoff and has not been served every part of the current body (identified by body hash) THEN the system SHALL reject with error TEXT-15, name the part numbers not yet served, say "read parts 1 to n", and SHALL NOT reveal the fingerprint (TEXT-15, TEXT-08).

2.2 WHEN an agent identity has been served every part of the current body THEN the system SHALL let accept proceed to the fingerprint comparison, and a single-part body SHALL count as fully served after one read (TEXT-16); WHEN a part is served for the first time to an identity THEN the system SHALL record that fact in the ledger with handoff id, part number, total parts and body hash, and without any body text, once per identity and part (TEXT-17).

**Hole 2**

2.3 WHEN a human rejects an action THEN the system SHALL record the rejection against the current content hash, SHALL refuse every later gate check, approval and execution for that hash with error GATE-19 even if valid approvals exist or are added, and SHALL lift the rejection only when the content is revised to a new hash (GATE-19, GATE-20).

2.4 WHEN the valid approvals on the current content hash satisfy the policy and the action is not rejected or executed THEN the system SHALL set the status to `approved`; WHEN the content is revised THEN the system SHALL set it back to `pending`; WHEN a gate check fails for a reason other than a rejection THEN the system SHALL leave the status unchanged (GATE-16, GATE-21).

**Hole 3**

2.5 WHEN a human calls undo THEN the system SHALL accept it only if the target event was made by that same human (HAND-12), SHALL refuse with a rule error for another person's approval (APPR-13) and for another owner's disclosure rule or its removal (PRIV-23), and SHALL keep refusing `ActionExecuted` (GATE-08).

**Hole 4**

2.6 WHEN a human requests the state THEN the system SHALL compute it on the server for that identity and SHALL include `withheld` entries and disclosure rules only where the viewer is the owner (PRIV-24).

2.7 WHEN a human requests the ledger THEN the system SHALL keep every event index, type, timestamp, actor and hash, SHALL replace the payload of `PassageWithheld`, `RuleLearned` and their compensations with an empty payload marked redacted when the viewer is not the owner, and SHALL keep chain verification on the server (`/api/ledger/verify` still reports the real chain) (PRIV-25, HTTP-09, LEDG-03).

2.8 WHEN an app is started in local mode THEN the system SHALL put no human token and no agent token into the UI bundle or its environment, SHALL give the UI one human token chosen at start (a `?as=<person>` query the local server exchanges for that person's token), SHALL issue it only to a request whose socket address is loopback and only for a person on the start-time allow-list, and SHALL refuse every other person with a rule error (AUTH-06, AUTH-07, AUTH-08).

**Hole 5**

2.9 WHEN a `test_result` has an exit code other than 0 THEN the system SHALL reject it as evidence with error EVID-10, and an integer exit code 0 with a command SHALL continue to count.

2.10 WHEN a `connector_receipt` is added or used to complete a handoff THEN the system SHALL accept it only if an `ActionExecuted` event in the ledger carries the same receipt id for an action linked to that handoff, and SHALL otherwise reject it with error EVID-11 (EVID-11, EVID-09).

**Hole 6**

2.11 WHEN an action is proposed THEN the system SHALL record the proposing agent id as `actorId`; WHEN it is executed, rejected or revised by a human THEN the system SHALL record that human's id as `actorId`; WHEN a gate check blocks an execution attempt THEN the system SHALL record the human who attempted it (GATE-22, GATE-23, GATE-24).

2.12 WHEN an action is proposed THEN the system SHALL store the proposing agent id and the human owner of that agent on the intent, and WHEN the `owner` policy is checked THEN the system SHALL resolve the owner from that stored human, never from the config order (POLICY-08).

**Hole 7**

2.13 WHEN a message reports progress as labelled items (such as "Completed: outline") and also lists what is left (such as "Left: intro and summary") THEN the system SHALL NOT raise CLAIM-01 or CLAIM-02 for those items, and WHEN a message claims that the handoff or the action itself is done or sent (such as "Done.", "The handoff is complete", "I sent it", "Completed: everything" or a report whose left list is empty or "nothing") THEN the system SHALL keep rejecting it with CLAIM-01, CLAIM-02 or CLAIM-03 (CLAIM-06, CLAIM-07).

### Unchanged Behavior (Regression Prevention)

3.1 WHEN an agent has been served every part of a body and passes the matching fingerprint THEN the system SHALL CONTINUE TO accept a New handoff (HAND-02, TEXT-07), SHALL CONTINUE TO reject a missing or wrong fingerprint with TEXT-08 without revealing the expected value (TEXT-06, TEXT-08), SHALL CONTINUE TO log each attempt without the fingerprint (TEXT-10), and SHALL CONTINUE TO show the fingerprint only in the trailer of the last part (TEXT-03, TEXT-05).

3.2 WHEN a human views or accepts a handoff in the UI THEN the system SHALL CONTINUE TO treat the human as having seen the whole body, so the read requirement of TEXT-15 applies to agent identities only (TEXT-13, TEXT-16).

3.3 WHEN an action is not rejected and its approvals satisfy the policy for the current hash and all guards pass THEN the system SHALL CONTINUE TO execute it exactly once through the connector (GATE-01 to GATE-07), and SHALL CONTINUE TO refuse a second execution (GATE-05) and refuse to edit, reject or undo an executed action (GATE-08).

3.4 WHEN a human revises an action THEN the system SHALL CONTINUE TO keep its id, give it the new hash, make earlier approvals stale, and allow new approvals on the new hash (APPR-08, APPR-11, GATE-17); WHEN a human rejects a handoff addressed to them THEN the system SHALL CONTINUE TO decline it (HAND-04).

3.5 WHEN a human undoes their own event with a reason THEN the system SHALL CONTINUE TO append `EventCompensated` and skip the target in projection (HAND-09, HAND-10, HAND-11), SHALL CONTINUE TO let the owner add and remove their own disclosure rules (PRIV-20, PRIV-22), and SHALL CONTINUE TO refuse agents (APPR-04).

3.6 WHEN the owner requests state or ledger THEN the system SHALL CONTINUE TO return their own withheld entries, rules and events in full (PRIV-19); WHEN anyone requests handoffs they are a party to THEN the system SHALL CONTINUE TO return the delivered text (TEXT-12, TEXT-13); WHEN the ledger chain is verified THEN the system SHALL CONTINUE TO verify the full chain (LEDG-03, HTTP-06); the hosted demo, which keeps all data in one browser, SHALL CONTINUE TO use the unfiltered in-browser client (DEMO-05).

3.7 WHEN a request carries a valid bearer token THEN the system SHALL CONTINUE TO authenticate it (AUTH-01 to AUTH-05, HTTP-08), SHALL CONTINUE TO bind to 127.0.0.1 and check the Host header (HTTP-01), SHALL CONTINUE TO write the tokens file with mode 600, and SHALL CONTINUE TO give agents their tokens only through the tokens file (AUTH-02).

3.8 WHEN evidence is a link, a file with a SHA-256 hash, or a passing test result, or a connector receipt that matches an executed action of that handoff THEN the system SHALL CONTINUE TO accept it (EVID-02, EVID-04, EVID-05, EVID-07), SHALL CONTINUE TO require at least one evidence item for Done (EVID-01), and SHALL CONTINUE TO validate the receipt the connector returns at execution time without a ledger lookup (GATE-07, EVID-08).

3.9 WHEN events already in a ledger have actors recorded under the old rule, or an intent has no `proposedBy` or `ownerId` THEN the system SHALL CONTINUE TO load and replay them, the hash chain SHALL CONTINUE TO verify (LEDG-03, LEDG-13), and the owner policy for such an intent SHALL fall back to its `requesterId`; the `requester`, `list`, `quorum` and `role` policies SHALL CONTINUE TO behave as before (POLICY-01, POLICY-03 to POLICY-06).

3.10 WHEN a message states a bare completion for a handoff that is not Done (such as "Done." or "I have submitted it") or an action that has not run THEN the system SHALL CONTINUE TO reject it (CLAIM-01 to CLAIM-04), and WHEN a message is future or conditional (such as "once this is done" or "will be sent after approval") THEN the system SHALL CONTINUE TO pass it (CLAIM-05).

### Root Cause

1. The accept check was specified only on the value of the fingerprint. The server never records what it served to whom, so "has read everything" cannot be checked.
2. Rejection was modelled as one more `ActionBlocked` event. That event is also written for ordinary failed gate attempts and sets the same `blocked` status, so the gate cannot treat it as final, and the `approved` status of GATE-16 has no event or projection that sets it.
3. `undoEvent` is a pure function over the ledger and has no notion of who is asking; the adapter only checks that the caller is human. The PRIV-22 check lives only in `removeRule`, and the generic route skips it.
4. Filtering was done in the screens (DUO-04) and the server returns the full projection. Local mode was built so the UI can switch viewer, so it receives every human token.
5. `validateEvidence` is a context-free pure function that checks shape, not truth, and the data model has no link between a handoff and the action that produced a receipt.
6. Event constructors take the intent and use its `requesterId` as actor, because no separate actor was passed. The workspace `owner` is one constructor option with a config-order default, not a property of the intent.
7. The claim guard looks for a keyword in every comma, colon or semicolon clause and has no idea of a report structure (a label followed by items and a list of what is left).

### Bug Condition

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type Interaction
  OUTPUT: boolean

  RETURN (X.kind = Accept AND X.actor.type = agent AND servedParts(X.actor, X.handoff, X.handoff.bodyHash) != allParts(X.handoff))        // hole 1
      OR (X.kind = ExecuteAction AND rejected(X.action, X.action.contentHash))                                                          // hole 2
      OR (X.kind = Undo AND X.actor.id != ledger[X.targetIndex].actorId)                                                                // hole 3
      OR (X.kind IN {GetState, GetLedger} AND X.viewer != owner(withheldOrRuleContentIn(X.response)))                                   // hole 4a
      OR (X.kind = StartLocalMode AND humanTokensInBundle(X.output) > 1)                                                                // hole 4b
      OR (X.kind IN {AddEvidence, Complete} AND (X.evidence.type = test_result AND X.evidence.exitCode != 0
            OR X.evidence.type = connector_receipt AND NOT receiptInLedgerFor(X.evidence.receiptId, X.handoff)))                       // hole 5
      OR (X.kind IN {ProposeAction, ExecuteAction, RejectAction, ReviseAction} AND recordedActor(X) != realActor(X))                    // hole 6a
      OR (X.kind = CheckOwnerPolicy AND resolvedOwner(X.action) != humanOwnerOfProposingAgent(X.action))                                // hole 6b
      OR (X.kind = GuardMessage AND isProgressReportWithLeftList(X.text) AND flaggedAsCompletionClaim(X.text))                         // hole 7
END FUNCTION

// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result <- F'(X)
  ASSERT (X.kind = Accept IMPLIES result.ruleId = 'TEXT-15')
     AND (X.kind = ExecuteAction IMPLIES result.ruleId = 'GATE-19' AND connectorNotCalled(X))
     AND (X.kind = Undo IMPLIES result.ok = false AND ledgerUnchanged(X))
     AND (X.kind IN {GetState, GetLedger} IMPLIES NOT containsOthersWithheldText(result))
     AND (X.kind = StartLocalMode IMPLIES humanTokensInBundle(result) = 0)
     AND (X.kind IN {AddEvidence, Complete} IMPLIES result.ruleId IN {'EVID-10', 'EVID-11'})
     AND (X.kind IN {ProposeAction, ExecuteAction, RejectAction, ReviseAction} IMPLIES recordedActor(result) = realActor(X))
     AND (X.kind = CheckOwnerPolicy IMPLIES resolvedOwner(result) = humanOwnerOfProposingAgent(X.action))
     AND (X.kind = GuardMessage IMPLIES NOT flaggedAsCompletionClaim(result))
END FOR

// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT F(X) = F'(X)      // same result; new events differ only by the new event types and actor fields named in section 2
END FOR
```

Counterexamples: an agent reads part 3 of 3 of a body and accepts; a rejected `send_email` still executes after a second approval; Mina undoes Jun's `RuleLearned` at index 4; Mina's `GET /api/state` shows Jun's withheld sentence; `VITE_CROSSBONES_TOKENS` contains both founders' tokens; `{type: 'test_result', command: 'npm test', exitCode: 1}` completes a handoff; `{type: 'connector_receipt', receiptId: 'x'}` completes a handoff; an `ActionExecuted` event has actor `jun` not `jun-agent` or the executing human; Jun's agent proposes `publish_post` under an `owner` policy and only the first config person can approve; "Completed: outline. Left: intro and summary." is rejected.

### Test Obligations

Every fix follows the project bug fix workflow: write the failing regression test first (named `RULE-##: ...` with the rule ID of the clause), then the minimal code, then run `npm run check`. A hole is not reported as fixed until `npm run check` is green and, for hole 4b, the Playwright run `npm run e2e` passes. Property tests (fast-check, named `PROP-<RULE>-##`) are required where an invariant exists: TEXT-15 (hole 1), GATE-19 and GATE-21 (hole 2), HAND-12 (hole 3), PRIV-24 (hole 4a), AUTH-07 (hole 4b), EVID-10 and EVID-11 (hole 5), GATE-22 and POLICY-08 (hole 6), CLAIM-06 (hole 7). Example-based tests cover the remaining clauses. `design.md` and `tasks.md` carry these obligations through.
