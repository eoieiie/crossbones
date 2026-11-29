# Guarantee Holes Bugfix Design

## Overview

Seven holes weaken the four guarantees and the privacy rules. `bugfix.md` lists them with file and line, current behavior, expected behavior, unchanged behavior and root cause. This design says where each fix lives and how it is tested. It follows the project rules: core stays pure (clock, ids and hashing injected, no I/O), dependencies run Screens to Adapters to Core, tests are named `RULE-##: ...` and property tests `PROP-<RULE>-##` with fast-check, each fix starts with a failing test, and `npm run check` must be green.

Nothing here is implemented yet. Statements about current code come from reading it; no command was run while writing this design.

Fix summary:

| Hole | Rules | Core change (pure) | Adapter / UI change |
|---|---|---|---|
| 1 Full read | TEXT-15, TEXT-16, TEXT-17 | `servedPartsFor(ledger, identityId, handoffId, bodyHash)` and `checkFullyServed(...)` in `body-read.ts`; event type `BodyPartServed` | `readHandoff` records first serves; `acceptHandoff` checks before the fingerprint |
| 2 Reject is final | GATE-16, GATE-19, GATE-20, GATE-21 | status `rejected`; event types `ActionRejected`, `ActionApproved`; gate refuses a rejected hash; projection rules | `reject` writes `ActionRejected`; `approve` writes `ActionApproved` when the policy is met and refuses rejected subjects |
| 3 Undo ownership | HAND-12, APPR-13, PRIV-23 | `undoEvent` takes the actor and checks authorship | `undo` passes the identity |
| 4 Server-side filter, local tokens | PRIV-24, PRIV-25, HTTP-09, AUTH-06, AUTH-07, AUTH-08 | `visibility.ts`: `visibleStateFor`, `redactLedgerFor` | `snapshotFor`, `exportLedgerJsonlFor`; `/auth/session`; `local.mjs` x3; `HttpWorkspaceClient` |
| 5 Evidence truth | EVID-10, EVID-11 | `validateEvidenceFor(evidence, ctx)`; `ActionIntent.handoffId` | `addEvidence` and `completeHandoff` pass ledger context |
| 6 Actor and owner | GATE-22, GATE-23, GATE-24, POLICY-08 | event constructors take an actor; `ActionIntent.proposedBy`, `ownerId`; gate takes owner from the intent | `Workspace` no longer defaults an owner from the config |
| 7 CLAIM | CLAIM-06, CLAIM-07 | report-structure rule in `guards/claim.ts` and lexicon | none |
| Ledger | LEDG-15 | three new event types in `EVENT_TYPES` and the projection | none |

## Glossary

- **Bug_Condition (C)**: the inputs that trigger a hole. One predicate per hole is in `bugfix.md` under Bug Condition.
- **Property (P)**: what the fixed code does for those inputs (the Fix Checking assertions in `bugfix.md`).
- **Preservation**: all other inputs behave as before (section 3 of `bugfix.md`).
- **F / F'**: the code before and after the fix.
- **Identity**: `{ id, type, principalId }` from `skeleton/adapters/src/workspace.ts`. For an agent, `id` is the agent id (for example `jun-agent`) and `principalId` is the human it works for.
- **Served part**: a part of a handoff body that `readHandoff` returned to an identity for a given body hash.
- **Rejected for a hash**: an action with an `ActionRejected` event whose `contentHash` equals the action's current hash and which no later `ActionProposed` revision has replaced.
- **Viewer**: the human whose token made a state or ledger request.
- **Redacted event**: a ledger event whose index, type, timestamp, actor and hashes are kept and whose payload is replaced by `{}`, marked `redacted: true` in the HTTP response only.

## Bug Details

### Bug Condition

The nine predicates in `bugfix.md` (Bug Condition) are the formal condition. In words: an accept without a full read (1); an execution of a rejected hash (2); an undo of someone else's event (3); a state or ledger response that carries another owner's withheld text or rules (4a); a local start that exposes more than one human token (4b); a test result with a non-zero exit code or a receipt that no executed action produced (5); an event with the wrong actor or an owner policy resolved from config order (6); a progress report with a left list that is flagged as a completion claim (7).

### Examples

- Hole 1: body split into 3 parts, agent reads part 3, accept with its trailer fingerprint returns the accepted summary. Expected: TEXT-15 naming parts 1 and 2.
- Hole 2: `reject(a-1)`, then a second human approves, then `executeAction(a-1)` passes the gate. Expected: GATE-19 and no connector call.
- Hole 3: Mina calls undo for the index of Jun's `RuleLearned`; the rule disappears from projection. Expected: PRIV-23.
- Hole 4: Mina calls `GET /api/state`; `withheld[0].sentence` is Jun's withheld sentence. Expected: not present.
- Hole 5: `complete_handoff` with `{type:'test_result', command:'npm test', exitCode:1}` sets Done. Expected: EVID-10.
- Hole 6: Jun's agent proposes `publish_post` (policy `owner`); the event has actor `jun`; only the first config person satisfies the policy. Expected: actor `jun-agent`; Jun satisfies it.
- Hole 7: "Completed: outline. Left: intro and summary." returns CLAIM-01. Expected: pass.

## Expected Behavior

See section 2 of `bugfix.md` (clauses 2.1 to 2.13). Preservation is section 3 (3.1 to 3.10).

## Hypothesized Root Cause

See Root Cause in `bugfix.md`. In one line each: no record of served parts (1); rejection shares the event and status with failed gate attempts and `approved` is never set (2); undo has no author check (3); filtering lives in screens and local mode ships all tokens (4); evidence validation checks shape not truth (5); constructors default the actor to the requester and the owner to `people[0]` (6); the claim guard has no report structure (7).

## Correctness Properties

Property 1: Bug Condition (Hole 1): accept requires a full read

_For any_ handoff body (generated, 1 to 5 parts), any agent identity and any subset of parts it has been served, accept with the correct fingerprint SHALL succeed if and only if the subset is every part of the current body hash. Failures carry TEXT-15 and never contain the fingerprint or a prefix of it. A body whose hash changed is not covered by earlier serves.

**Validates: Requirements 2.1, 2.2**

Property 2: Bug Condition (Hole 2): a rejection is final for its hash

_For any_ sequence of propose, approve, reject, revise and execute operations, execution of an action SHALL never be allowed while the latest `ActionRejected` hash equals the current hash, the connector SHALL not be called in that case, and status `approved` SHALL hold if and only if the valid approvals satisfy the policy and the action is not rejected or executed.

**Validates: Requirements 2.3, 2.4**

Property 3: Bug Condition (Hole 3): undo only your own events

_For any_ ledger and any human actor, undo SHALL succeed only when the target event's `actorId` equals the actor's id and the target is not `ActionExecuted`; on failure the ledger SHALL be unchanged; the projected approvals and disclosure rules of other people SHALL be identical before and after any sequence of failed undo attempts.

**Validates: Requirements 2.5**

Property 4: Bug Condition (Hole 4a): withheld text never reaches non-owners

_For any_ workspace history with withheld sentences (generated sentences with a unique marker substring), the JSON of state and the JSONL of ledger returned for a viewer who is not the owner SHALL not contain the marker, and the owner's responses SHALL contain it. The chain verification endpoint SHALL report the same result for every viewer.

**Validates: Requirements 2.6, 2.7**

Property 5: Bug Condition (Hole 4b): local sessions

_For any_ person id and any request origin, the session exchange SHALL return exactly that person's human token when the person is on the allow-list and the socket address is loopback, and SHALL return an error otherwise; the bundle environment SHALL contain no value equal to any token in the tokens file.

**Validates: Requirements 2.8**

Property 6: Bug Condition (Hole 5): evidence is true

_For any_ integer exit code, a `test_result` SHALL be valid if and only if the exit code is 0 (and the command is non-blank). _For any_ receipt id, a `connector_receipt` SHALL be valid for a handoff if and only if an `ActionExecuted` event with that receipt id exists for an action whose `handoffId` equals the handoff id.

**Validates: Requirements 2.9, 2.10**

Property 7: Bug Condition (Hole 6): real actor, real owner

_For any_ sequence of workspace operations by generated identities, every appended event's `actorId` SHALL equal the id of the identity that performed it (agent id for propose, human id for approve, reject, revise and execute), and _for any_ people list order and any proposing agent, the `owner` policy SHALL be satisfied by an approval of that agent's human owner and by no other person.

**Validates: Requirements 2.11, 2.12**

Property 8: Bug Condition (Hole 7): reports versus claims

_For any_ generated progress report (label from the keyword list, one to three items, then a left label with one to three non-empty items), `detectCompletionClaim` SHALL pass for a New or Accepted handoff; _for any_ generated bare claim, claim about the whole handoff, or report with an empty left list, it SHALL fail with CLAIM-01, CLAIM-02 or CLAIM-03; the CLAIM-05 phrases SHALL still pass.

**Validates: Requirements 2.13**

Property 9: Preservation

_For any_ input where no bug condition holds, results SHALL equal those of the unfixed code, except for the new event types and actor and owner fields listed in section 2. Existing tests for HAND, TEXT, APPR, GATE, PRIV, EVID, CLAIM, POLICY, LEDG, HTTP, AUTH and MCP stay unchanged unless a test encoded a bug (see Test Changes). Clause 3.10 of `bugfix.md` (CLAIM preservation) is covered by Property 8.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9**

## Fix Implementation

### Ledger and types (LEDG-15), done first

- `skeleton/core/src/types.ts`: add event types `BodyPartServed`, `ActionRejected`, `ActionApproved` to `EventType`; add `'rejected'` to `ActionStatus`; add optional `proposedBy?: string`, `ownerId?: string`, `handoffId?: string`, `rejectedHash?: string` to `ActionIntent`. Optional fields keep old ledgers valid (3.9).
- `skeleton/core/src/ledger.ts`: add the three types to `EVENT_TYPES` (LEDG-11, LEDG-14 validation); projection rules in `applyEvent`:
  - `ActionRejected` sets `status: 'rejected'` and `rejectedHash: payload.contentHash` when that hash equals the action's current hash.
  - `ActionApproved` sets `status: 'approved'` when the action is pending and the payload hash equals the current hash.
  - `ActionBlocked` no longer changes `status` (it stays in the ledger as the record of a failed attempt). The status value `blocked` stays in the type for old data; old `ActionBlocked` events that were rejections (rule id GATE-06 with the text "Rejected by") project as before.
  - `ActionProposed` for an existing id (a revision) sets `status: 'pending'` and clears `rejectedHash` (GATE-20).
  - `BodyPartServed` and unknown future types are ignored by projection except where a function reads them directly.
- Docs: update the event list wording of LEDG-11 in `crossbones-core` is not edited; LEDG-15 here extends it.

### Hole 1: TEXT-15, TEXT-16, TEXT-17

- Core, `body-read.ts`: `servedParts(ledger, identityId, handoffId, bodyHash): Set<number>` (folds `BodyPartServed` events, honoring compensation) and `checkFullyServed(totalParts, served): Result<void>` returning `err('TEXT-15', 'Not every part has been read', 'Read parts <missing list> of <n>, then accept')`. Both pure.
- Core, `ledger.ts`: `bodyPartServedEvent(handoffId, part, totalParts, bodyHash, actorId, timestamp)`; payload has no text.
- Adapter, `readHandoff` (`workspace.ts:356-381`): after a successful read by an agent, if `(actor.id, handoffId, bodyHash, part)` is not yet served, commit one `BodyPartServed`. In a read-only workspace the commit fails; the read still returns its text (LEDG-07) and the later accept is refused anyway because writes are refused.
- Adapter, `acceptHandoff` (`workspace.ts:456-479`): for `actor.type === 'agent'`, compute `readBodyParts` length and call `checkFullyServed` before the fingerprint comparison. A TEXT-15 failure appends no `FingerprintVerified` event (no fingerprint was tried). Humans are exempt (3.2).
- Decision: serves are recorded in the ledger, not in memory. Reason: they survive a server restart and are auditable under LEDG-01. Cost: one small event per identity and part. A restart-lost in-memory map would fail safe but is invisible; rejected.
- Existing handoffs read before this fix have no records; the agent must read again. Acceptable; noted in the evidence docs.

### Hole 2: GATE-19, GATE-20, GATE-21 (and GATE-16)

- Core, `gate.ts`: `checkActionGate` gets one check after the already-executed check: `action.status === 'rejected' && action.rejectedHash === action.contentHash` returns `blocked('GATE-19', 'Action was rejected by a human', 'Revise the content and ask for approval again')`. New constructors `actionRejectedEvent(action, reason, actorId, timestamp)` and `actionApprovedEvent(action, actorId, timestamp)`.
- Adapter, `reject` (`workspace.ts:808-859`) for actions: commit `ActionRejected` with the rejecting human as actor, reason as payload, current hash; also refuse a second rejection of the same hash with GATE-19 (idempotent error, no duplicate event).
- Adapter, `approve` (`workspace.ts:775-805`): refuse with GATE-19 when the subject action is rejected for its current hash; after committing `ApprovalCreated`, if the action is pending and `evaluatePolicy` over valid approvals is true, commit `ActionApproved`. Handoff approvals are untouched.
- Adapter, `executeAction` (`workspace.ts:714-770`): on gate failure keep writing `ActionBlocked` (attempt record, GATE-12), now with the executing human as actor; on GATE-19 do not write a new event (the rejection is already recorded).
- Adapter, `gateStatus` (`:640-711`): report `rejected` in `status` and add `GATE-19` to `blockers`.
- Undo of an `ActionRejected` by its author is allowed by HAND-12 and returns the action to its earlier state. That is the one way back besides revising, and it is a deliberate, recorded human act.

### Hole 3: HAND-12, APPR-13, PRIV-23

- Core, `undo.ts`: `undoEvent(ledger, targetIndex, reason, timestamp, actor: {id: string; type: 'human' | 'agent'})`. Order of checks: reason (HAND-10), index (HAND-09), `ActionExecuted` (GATE-08), already undone (HAND-09), then authorship:
  - target type `ApprovalCreated` and `payload.approverId !== actor.id` returns APPR-13.
  - target type `RuleLearned` (or an `EventCompensated` whose target is a `RuleLearned`) and `payload.owner !== actor.id` returns PRIV-23.
  - otherwise `target.actorId !== actor.id` returns HAND-12.
  - agents return APPR-04 (kept in the adapter).
- Adapter `undo` (`workspace.ts:961-980`) and `removeDisclosureRule` (`:889-957`) pass the identity.
- Open decision (default chosen, strict): "events they made themselves" is read as `actorId === human id`. A human therefore cannot undo an event their own agent made (for example `HandoffCreated` by `jun-agent`). To allow it, the single comparison would also accept an agent whose `principalId` equals the human; that needs the agent-to-principal map in the adapter and is not done unless the user asks.
- Depends on hole 6: after it, `ActionProposed`, `ActionExecuted` and `ActionBlocked` carry the real actor, so authorship works for action events.

### Hole 4a: PRIV-24, PRIV-25, HTTP-09

- Core, new `visibility.ts` (pure): `visibleStateFor(state, viewerId)` returns the state with `withheld` limited to `owner === viewerId` and `disclosureRules` limited to `owner === viewerId`; `redactLedgerFor(events, viewerId)` returns events where `PassageWithheld`, `RuleLearned` and `EventCompensated` events that target one of them have `payload: {}` unless `payload.owner === viewerId`.
- Adapter: `snapshotFor(actor)` replaces `snapshot()` on the HTTP path; `exportLedgerJsonlFor(actor)` replaces `exportLedgerJsonl()`; `http.ts:89-91` and `:133-136` call them with the authenticated identity. `GET /api/approvals` and `GET /api/actions` keep their content (group approval queue) and are listed in the test that proves state and ledger are the only channels for withheld text.
- Redacted events keep their `hash` and `prevHash`, so a client cannot recompute the chain from the response. Therefore `HttpWorkspaceClient.ledger()` (`skeleton/ui/src/client/http.ts`) must not chain-verify the filtered export, and chain status comes from `/api/ledger/verify`, which verifies the full ledger on the server. A test pins this.
- Not changed: handoffs between other pairs of people are still in the state for a human token (`workspace.ts:1038`). In a two-person app this is moot; in `group-gate` it exposes the delivered text of other pairs. This is reported as a finding and left for a separate decision, because the group approval screens may rely on it.
- Not changed: `BrowserWorkspaceClient` (hosted demo). All data lives in the visitor's own browser, there is no server boundary to filter at, and the viewer switch is a screen feature (DUO-04).

### Hole 4b: AUTH-06, AUTH-07, AUTH-08

- Adapter, `http.ts`: before token authentication in `startServer`, handle `POST /auth/session` when the server was started with `localSession: { allow: string[] }`. Conditions, in order: `req.socket.remoteAddress` is `127.0.0.1` or `::ffff:127.0.0.1` (AUTH-07); the Host check already passed; if an `Origin` header is present its host is `127.0.0.1` or `localhost`; the body `{ as }` names a person in `allow` (AUTH-06). Success returns `{ personId, token }` for that human only. The endpoint is off by default so MCP-only or other deployments do not expose it.
- Adapter, `server-main.ts` and `group-gate/scripts/serve.ts`: read `CROSSBONES_LOCAL_AS` (comma list, default the first person) and pass it as the allow-list.
- Apps, `scripts/local.mjs` in `duo-relay`, `group-gate`, `skeleton/app-template`: accept `--as <person>` (default first person), set `CROSSBONES_LOCAL_AS`, and stop reading `tokens.json` for the UI. The Vite environment keeps only `VITE_CROSSBONES_MODE=local` (AUTH-08). `src/main.tsx` in the three apps reads `?as=` (falling back to the allowed default), calls the session endpoint, and builds the client with that one token held in memory.
- `HttpWorkspaceClient` takes `{ token, humanId }` instead of a token map; `setHuman` in local mode becomes a no-op that returns an error badge, because a second person needs a second tab with its own `?as=` and its own allow-list entry.
- Residual risk, stated plainly: any process on the same machine can call the loopback session endpoint for an allowed person, which is no stronger than reading `.local/tokens.json` as the same user. The fix removes tokens from the bundle and the network-reachable dev server and limits a session to the chosen person. It does not make one machine multi-user safe. Documented in the app README and `docs/`.
- Behavior change to announce: the viewer switch no longer works in local mode. Evidence doc 04 (`docs/evidence/04-duo-relay-local-mode-real-agents.md`) describes the old flow and gets a dated note, not a rewrite.

### Hole 5: EVID-10, EVID-11

- Core, `evidence.ts`: `validateEvidence` keeps its shape checks and gains the exit-code rule: `test_result` requires `exitCode === 0` (EVID-10). Failing runs are not evidence; if a team wants to record a failing run it is a note, not evidence.
- Core: `validateEvidenceFor(evidence, ctx: { handoffId: string; executedReceipts: ReadonlyMap<string, string | undefined> })` calls `validateEvidence`, then for `connector_receipt` requires `executedReceipts.get(receiptId) === handoffId` (EVID-11). `executedReceipts` maps receipt id to the `handoffId` of the executed action and is built by a pure `executedReceiptsFrom(ledger, actions)`.
- `GATE-07` path: `executeAction` in `gate.ts` keeps calling the context-free `validateEvidence` for the receipt the connector just returned, so execution does not depend on a ledger lookup (3.8). The exit-code rule does not apply there (connector receipts only).
- Link between action and handoff: `proposeAction` (`workspace.ts:559-596`), the MCP `propose_action` tool and `POST /api/actions` accept an optional `handoff_id` / `handoffId`, validated as a handoff the caller is a party to, and store it on the intent. Without it a receipt can never match a handoff, which is the intended failure.
- Adapter: `addEvidence` (`workspace.ts:510-528`) and `completeHandoff` (`:531-556`) call `validateEvidenceFor` with context built from the current ledger and state. Core `addEvidence` and `completeHandoff` keep their signatures; the adapter validates first.
- Still agent-asserted, not fixed here (out of scope, listed so it is not mistaken for covered): link URLs and file hashes cannot be checked by the server.

### Hole 6: GATE-22, GATE-23, GATE-24, POLICY-08

- Core, `gate.ts`: `actionProposedEvent(action, actorId)`, `actionExecutedEvent(action, evidence, guards, timestamp, actorId)`, `actionBlockedEvent(action, result, guards, timestamp, actorId)`, plus the two new constructors from hole 2. The default of `action.requesterId` is removed so a missed call site fails typecheck.
- Core, `runAction` takes `actorId` (the executing human) and passes it to the executed event.
- `proposeAction` (core) takes `proposedBy` and `ownerId` and stores them; the adapter passes `actor.id` and `actor.principalId`.
- `checkActionGate` and `gateStatus` use `owner = action.ownerId ?? action.requesterId` (3.9 fallback). `GateContext.owner` stays but is computed per action by the caller.
- `WorkspaceOptions.owner` (`workspace.ts:207`) and the `this.owner` field are removed. Callers and tests that pass `owner` are updated in task 6; a search for `owner:` in `Workspace.open` call sites lists them.
- `reviseAction` (`workspace.ts:601-635`) records the revising human as actor on its `ActionProposed` event and keeps `requesterId`, `proposedBy` and `ownerId` of the original intent.
- Seeds (`skeleton/app-template/demo/seed.ts`, app seeds) that build `ActionProposed` events directly are checked: they may keep the old shape (3.9) unless a test needs agent actors.

### Hole 7: CLAIM-06, CLAIM-07

- Core, `guards/claim.ts` and `guards/defaults.ts`: add `reportLabels` (English: completed, done, finished, sent, submitted; Korean: 완료, 보냄, 제출) and `leftLabels` (English: left, remaining, todo, to do, next, pending, still to do; Korean: 남음, 남은 일, 남은 것). Before keyword detection, parse the message into labelled segments (`Label: items`, separated by sentence ends). A report clause is ignored by the claim check only when all of these hold: its label is in `reportLabels`; the message also has a `leftLabels` segment with at least one non-empty item that is not "nothing", "none", "n/a", "없음"; and the items of the report clause are not a whole-handoff word (everything, all, it, the handoff, the task, the action, 전부, 모두). Everything else goes through the existing keyword path unchanged, so "Done.", "I sent it", "The handoff is complete" and "Completed: everything. Left: nothing." still fail, and CLAIM-05 cues still pass.
- The error codes and hints (CLAIM-04) are unchanged.
- Pure and deterministic; the property test generates reports and claims from the lexicon.

## Testing Strategy

### Validation Approach

Per hole: write the exploration test first and run it on the unfixed code to see it fail (task 1); write preservation tests first (task 2); then fix and run `npm run check`. Nothing is called fixed without that run. If the exploration test passes on unfixed code, the hole was not real as described and `bugfix.md` is corrected before the fix.

### Exploration tests (must fail before the fix)

One test per hole, named with the new rule ID, in the file that owns the layer: `skeleton/core/src/{handoff,gate,undo,evidence,ledger,visibility}.test.ts`, `skeleton/core/src/guards/claim.test.ts`, `skeleton/adapters/src/{workspace-guarantees,http,local-session}.test.ts`, and the local-mode tests of the apps (`duo-relay/src/local-mode.test.ts`, the group-gate equivalent, and a static check of each `scripts/local.mjs`).

### Unit tests

- TEXT-15, TEXT-16, TEXT-17: part subsets, single part, changed hash, human exemption, no body text in the event.
- GATE-19 to GATE-21 and GATE-16: reject then approve then execute; revise clears; status transitions; `ActionBlocked` leaves the status alone.
- HAND-12, APPR-13, PRIV-23, GATE-08: undo matrix of actor against target type.
- PRIV-24, PRIV-25, HTTP-09: owner, recipient and third human views of state and ledger; redacted event shape; verify endpoint unaffected.
- AUTH-06, AUTH-07, AUTH-08: allowed and disallowed person, non-loopback address, foreign Origin, tokens file mode 600, no token in the Vite environment.
- EVID-10, EVID-11: exit codes 0, 1, -1; receipts matching, unknown, belonging to another handoff.
- GATE-22 to GATE-24, POLICY-08: actor of each event type; owner resolution with shuffled people.
- CLAIM-06, CLAIM-07: the example from the report, Korean form, empty left list, "Left: nothing", "once this is done", "will be sent after approval".

### Property-based tests (fast-check)

`PROP-TEXT-15`, `PROP-GATE-19`, `PROP-GATE-21`, `PROP-HAND-12`, `PROP-PRIV-24`, `PROP-AUTH-07`, `PROP-EVID-10`, `PROP-EVID-11`, `PROP-GATE-22`, `PROP-POLICY-08`, `PROP-CLAIM-06`. Each number equals the rule number it covers, to avoid clashing with existing `PROP-` names; task 0 checks that. Existing `PROP-APPR-01`, `PROP-GATE-01` and `PROP-LEDG-01` must still pass unchanged, since they cover the same invariants these fixes touch.

### Test Changes (tests that encoded a bug)

The reading found these existing tests likely need edits, to be confirmed when they fail: `skeleton/adapters/src/http.test.ts` around the undo test (line ~360 to 375, undoes an event across actors), tests that pass `owner` to `Workspace.open`, tests that read `actorId` of action events, and the duo-relay and group-gate tests that call `client.snapshot()` as one viewer and read another person's withheld list (hosted-demo path, unaffected by the filter). Each edit is listed in the commit with the rule ID that required it.

### Integration and E2E

- Adapters integration: two agent identities and two humans over HTTP, covering the full chain of hole 2 and hole 4a.
- Playwright (`npm run e2e` in each app): local mode with `--as`, viewer cannot see the other person's withheld sentence in the DOM or in the network responses. Run before merge.

### Risks

- Hole 4b removes the local-mode viewer switch. The two-person demo flow then needs two tabs. Stated in the app README.
- Redacted ledger entries cannot be chain-verified by the client. Mitigated by server-side verify and a test.
- Hole 6 changes the `actorId` of newly written action events; tools that read `actorId` as a person id break. The search for readers is part of task 6.
- Hole 3 strict reading blocks a human from undoing their own agent's events. See the open decision under hole 3.
- Non-party handoff visibility in `group-gate` is a finding left open.
- The CLAIM-06 report grammar is a heuristic. It is deliberately narrow: only labelled items with a non-empty left list are exempt, and anything else keeps the old strict behavior.
