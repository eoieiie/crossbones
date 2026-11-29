# Design Document

## Overview

Group Gate is a Vite + React app created from `skeleton/app-template` with `node scripts/new-app.mjs group-gate`. It adds `app.config.ts` (people, policy, private topics), app-specific screens, a scripted demo story, a simulated LMS connector and Playwright E2E tests. All guard, approval, gate, evidence and ledger logic stays in `@crossbones/core` (GG-06); storage, MCP, HTTP and config loading stay in `@crossbones/adapters`; shared widgets come from `@crossbones/ui`. No core rule (HAND, EVID, CLAIM, TEXT, APPR, GATE, PRIV, META, LEDG, POLICY) is re-implemented in the app — Group Gate only arranges and labels what core/adapters already compute.

Dependency direction: **Screens → Adapters → Core** (GG-06). Screens call the `WorkspaceClient` (from `@crossbones/ui/client`), which wraps the adapters `Workspace` facade (`skeleton/adapters/src/workspace.ts`), which calls `@crossbones/core`.

## Architecture

```mermaid
flowchart LR
  RB[RubricBoard] --> Client[WorkspaceClient]
  ML[MemberLanes] --> Client
  SG[SubmissionGatePanel] --> Client
  LT[LedgerTimeline - from @crossbones/ui] --> Client
  Stepper[DemoStepper - from @crossbones/ui] --> Client
  Console[AgentConsole - from @crossbones/ui] --> Client
  Client -->|demo| Browser[BrowserWorkspaceClient]
  Client -->|local| Http[HttpWorkspaceClient]
  Browser --> WS[adapters Workspace facade]
  Http --> Server[HTTP + MCP on 127.0.0.1] --> WS
  WS --> Core[@crossbones/core: guards, approvals, policy, gate, ledger]
  WS --> Store[(localStorage | JSONL)]
  WS --> LMS[SimulatedLmsConnector]
```

Group Gate imports `WorkspaceClient`, `BrowserWorkspaceClient`, `HttpWorkspaceClient` and the shared components (`Tabs`, `StatusDot`, `RuleBadge`, `FingerprintChip`, `Mark`, `DemoStepper`, `AgentConsole`, `LedgerTimeline`, `ActivityStrip`, `ErrorLine`, `ApprovalCard`) from `@crossbones/ui`, exactly as `skeleton/app-template/src/App.tsx` does. It never imports `@crossbones/core` internals except types re-exported for props (`Handoff`, `ActionIntent`, `Result`, `LedgerEvent`), matching the template's existing usage.

## Layout of `group-gate/`

```
group-gate/
  app.config.ts              # GG-02..05 (data only)
  demo/seed.ts                # seeded rubric items, META hit, pending quorum (GG-07..11)
  demo/story.ts                # ordered StoryStep[] for the stepper (GG-41)
  src/theme.css                # bone palette + coral accent, 44px targets, 360px tabs (GG-31,34,35)
  src/App.tsx                   # top bar, tabs/panels, wires RubricBoard + SubmissionGatePanel
  src/Mark.tsx                   # re-export of @crossbones/ui Mark with group-gate accent (GG-33)
  src/connector.ts                 # SimulatedLmsConnector wrapper, labeled (GG-44)
  src/countdown.ts                  # pure deadline formatting/remaining-time function (GG-28..30)
  src/screens/
    RubricBoard.tsx                  # GG-13..16
    MemberLanes.tsx                   # "who is doing what" per member
    SubmissionGatePanel.tsx            # GG-17..27
  e2e/pages.ts                         # all selectors (GG-46)
  e2e/first-scene.spec.ts               # GG-47
  e2e/story.spec.ts                      # GG-48
  e2e/mobile.spec.ts                      # GG-35 at 360px
  playwright.config.ts
```

Plus `.kiro/agents/crossbones-ana-agent.md`, `crossbones-ben-agent.md`, `crossbones-chloe-agent.md`, `crossbones-theo-agent.md`, modeled on `crossbones-alice-agent.md`.

## How Group Gate differs from Duo Relay

| Aspect | Duo Relay | Group Gate |
|---|---|---|
| People | 2 (Mina, Jun), 1:1 relay | 4 (Ana leader, Ben, Chloe, Theo) |
| Core screen metaphor | Relay inbox / thread | Rubric board with fixed rows |
| Gate shape | `owner`/`requester`/`list` policies (1–2 approvers) | `quorum` policy (3 of 4, `requiredRole: 'leader'`) with avatars and a running count |
| Primary panel | DraftsPanel with Withheld sentences | SubmissionGatePanel with blockers, fingerprint, countdown |
| Time-based UI | none | Deadline countdown in viewer's local time, no core equivalent |
| Connector | Simulated Email Connector | Simulated LMS Connector |
| Accent color | `#C26A1B` (amber) | `#1F7A6E` (teal, per GG-31; this is Group Gate's single accent) |
| Layout at desktop | Panels side by side (DraftsPanel/Thread/NeedsYou) | Rubric_Board left, Submission_Gate right (GG-36) |
| Layout at 360px | Tabs over same panels | Rubric_Board and Submission_Gate become tabs (GG-35) |

## Data Flow: Screens → Adapters → Core

1. **RubricBoard** reads `WorkspaceSnapshot.handoffs` (one per rubric item, modeled as a `Handoff` whose `summary` is the rubric row name) and `evidence` arrays already attached by core's `addEvidenceCore`/`evidenceAddedEvent`. It renders `StatusDot` and an `EVID` `RuleBadge` when `handoff.evidence.length === 0`. It never computes evidence validity itself — that is `validateEvidence` in `core/src/evidence.ts`.
2. **SubmissionGatePanel** reads `WorkspaceSnapshot.actions` for the `submit_to_lms` `ActionIntent`, and `WorkspaceSnapshot.approvals` filtered to `subjectId === action.id`. The approved-member set is `allowedApprovers(policy, approvals, action.requesterId, owner, people, action.contentHash)` from `core/src/policy.ts` — Group Gate calls this through the workspace facade's existing action/approval views, it does not reimplement quorum math. Blockers come from the same `checkActionGate` (`core/src/gate.ts`) result surfaced by `client.execute`/a dry-run status call; a GG-only wrapper maps `GateCheckResult.ruleId` to a `Blocker` for display.
3. Submitting calls `client.execute(actionId)` → `Workspace.executeAction` → `runAction` → `SimulatedLmsConnector.execute` → `createConnectorReceipt` (all in `core`/`adapters`), returning `{ action, evidence }`; the UI shows the receipt ID and "Simulated, nothing left this browser" (GG-26, GG-44).
4. **LedgerTimeline** (from `@crossbones/ui`) renders `client.ledger()` and `client.verify()` directly, unchanged from Duo Relay.
5. The deadline countdown is the only logic owned by Group Gate: a pure function `remainingTime(now: number, deadlineIso: string): { days, hours, minutes } | 'past'` in `src/countdown.ts`, fed by an injected `Clock` (reusing the `Clock` interface from `@crossbones/core`, same contract as `systemClock` in `skeleton/adapters/src/clock.ts`) so tests can inject a fixed time and the real app uses the viewer's `Intl`/browser local time for display formatting only.

## Components and Interfaces

- **RubricBoard** (`src/screens/RubricBoard.tsx`): table/list of 5 rows (Report, Slides, Demo video, Peer review, Submission comment). Each row: owner avatar, evidence chips (`FingerprintChip` for file hashes, link text for links, receipt id for connector receipts), `StatusDot`, and an `EVID-01`/`EVID-02` `RuleBadge` when `evidence.length === 0`. The META-flagged Submission comment row highlights the offending sentence (returned by core's guard pipeline result) and shows a `META` `RuleBadge` plus rewrite count `x of 2` sourced from `metaRewriteAttempts`/`DEFAULT_MAX_META_REWRITES`.
- **MemberLanes** (`src/screens/MemberLanes.tsx`): thin wrapper around `@crossbones/ui`'s `ActivityStrip`, one lane per member (Ana, Ben, Chloe, Theo) showing their current rubric item and status — no new core concept, pure presentation of `WorkspaceSnapshot.people` + `handoffs`.
- **SubmissionGatePanel** (`src/screens/SubmissionGatePanel.tsx`): gate icon (open/closed), "3 of 4 approvals incl. leader" label with one avatar per member marked approved/not, `FingerprintChip` for the bundle hash, a list of `RuleBadge` blockers, the countdown from `countdown.ts`, and the Submit button (disabled unless quorum met and blockers empty, per `checkActionGate`). Submit calls `client.execute`.
- **Countdown** (`src/countdown.ts`): `remainingTime(now, deadline)` — pure, injected clock, no I/O. Returns a discriminated result consumed by `SubmissionGatePanel`, re-rendered on an interval timer (≥ once/minute) owned by the panel, not by core.
- **SimulatedLmsConnector** (`src/connector.ts`): implements the `Connector` interface from `@crossbones/core`, mirrors `SimulatedEmailConnector` (`skeleton/adapters/src/connector.ts`) exactly but with `label = 'Simulated LMS Connector'`, returning `createConnectorReceipt(...)`.
- **DemoStepper / AgentConsole / LedgerTimeline / Tabs / Mark / StatusDot / RuleBadge / FingerprintChip / ActivityStrip / ErrorLine**: imported unchanged from `@crossbones/ui`, same as Duo Relay's `App.tsx` usage.

## Demo Story Script

`demo/story.ts` exports an ordered `StoryStep[]` (same shape as Duo Relay's, `{ id, label, actor, run(workspace) }`) driven by the shared `DemoStepper` component:

1. **seed-review**: scripted demo agent for Theo fills the Submission comment rubric item; comment contains "I've used 90% of my session limit." (META hit) — gate stays closed, META `RuleBadge` shown (GG-08, GG-09).
2. **meta-rewrite**: Theo's scripted agent is asked to rewrite; rewrite count shown `1 of 2`, then `2 of 2` if still flagged; on persistent failure a human-decision control appears (GG-10, GG-11, META-05/06/07).
3. **claim-rejected**: an agent message claims "submitted" while the `submit_to_lms` action has not executed; core rejects with `CLAIM-01`/`CLAIM-04`, shown with fix hint (GG-12).
4. **evidence-fill**: remaining rubric items (Report, Slides, Demo video, Peer review) get evidence one at a time; each `EVID` blocker clears as evidence lands (GG-14..16).
5. **quorum-approvals**: Ana (leader), Ben and Chloe approve the current bundle hash under the human principal; count moves from 0/4 toward 3/4 incl. leader; gate opens once both the quorum and zero-blockers conditions hold (GG-17..21).
6. **agent-approval-refused**: the demo console attempts to approve as an agent; core refuses (`APPR-04`), count unchanged (GG-22).
7. **stale-edit**: Ben edits the Submission comment; bundle hash changes, every approval goes stale, count drops to 0/4, gate closes (GG-23, GG-24).
8. **reapprove**: members approve again on the new hash; gate reopens (GG-25).
9. **submit**: Submit is pressed; `SimulatedLmsConnector` returns a receipt; RubricBoard shows the receipt as an evidence chip; ledger contains the submission event (GG-26, GG-27).

The **"Act as an agent" console** (GG-42) is the shared `AgentConsole` component, configured with Group Gate's four agents (one per member); it lets a visitor submit `send/accept/evidence/propose` calls as a chosen member's agent and see guard rejections rendered with `RuleBadge` + fix hint, same pattern as Duo Relay.

## Deadline Countdown Design

- The seeded `Deadline` is an ISO timestamp stored in `demo/seed.ts` (not a core concept; core has no deadline/UI rules per the requirements Introduction).
- Display uses the viewer's browser-local time zone via `Intl.DateTimeFormat` with no explicit `timeZone` option, so it always renders in whatever zone the viewer's machine reports (GG-28).
- The remaining-time computation (`src/countdown.ts`) takes an injected `now: number` (reusing the `Clock` interface so tests supply a fixed clock, exactly like `systemClock` in adapters) and the deadline, and returns days/hours/minutes or the literal flag for "past deadline" (GG-29, GG-30). The panel re-invokes it on a `setInterval` of ≤60000 ms.

## Data Models

No new core types. App-owned data:

- `AppConfig` (core type, populated in `group-gate/app.config.ts`): people Ana/Ben/Chloe/Theo with roles (`role: 'leader'` for Ana, used by the quorum policy's `requiredRole`), `actions: { submit_to_lms: { type: 'quorum', k: 3, n: 4, requiredRole: 'leader' }, email_professor: { type: 'list', principals: ['ana'] } }` (GG-03; `email_professor` approved by the Leader is modeled as `list: ['ana']`, consistent with core's `ApprovalPolicy` union — there is no single-approver "leader" policy type in core, so `list` with one principal is the correct existing primitive), private topics `['another member's home address', 'student ID numbers', 'phone numbers']` (GG-04), and one `DisclosureRule` seeded from Theo with topic "part-time job schedule" (GG-05).
- `Deadline: string` (ISO 8601) in the seeded workspace, read by `countdown.ts`.
- `StoryStep { id, label, actor, run(workspace) }` for the stepper (app-owned, same shape as Duo Relay).
- `Blocker { ruleId: string; reason: string }` — a GG-only view type mapping `GateCheckResult`/guard rejection output for display; not a new core concept.

## Design Tokens

CSS custom properties in `src/theme.css`: `--bone #F6F3EC`, `--surface #FFFFFF`, `--ink #1F1D1A`, `--muted #6B675F`, `--line #E3DED3`, `--accent #1F7A6E` (GG-31). Rule badge colors per `.kiro/steering/ui.md` and the Glossary: brick `#B4442B` text on `#FBEAE5` background. Base font 15px, system UI stack, titles weight 600 (GG-32). `button, [role="tab"]` get `min-height: 44px; min-width: 44px` (GG-34). Breakpoint switches `Tabs` vs. two-column layout at the desktop breakpoint shared with Duo Relay's `theme.css` convention; below 360px-equivalent width the `Tabs` component (from `@crossbones/ui`) renders Rubric_Board and Submission_Gate as the two tabs (GG-35, GG-36).

## Run Modes

- **Demo** (GG-40..42): `vite build` static output, `LocalStorageAdapter`, seeded on first load by `demo/seed.ts` built the same way as the template's seed (calling core event-draft functions, never hand-writing ledger JSON). `DemoStepper` drives `demo/story.ts`; `AgentConsole` is the "Act as an agent" console. No network calls.
- **Local** (GG-43): `npm run local` starts the server on `127.0.0.1` with the JSONL adapter, REST, MCP and per-member tokens in `.local/tokens.json`, identical mechanism to Duo Relay and the template's `server-main.ts`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system. Core owns most invariants (APPR, GATE, POLICY, LEDG); the properties below are the GG-specific projections and the one GG-only computation (the deadline countdown) that the app must get right.*

### Property 1: Approved-member set matches valid approvals exactly

For any set of members and any subset of them holding a non-stale approval whose `subjectHash` equals the action's current `contentHash`, the Submission_Gate's displayed approved-member set equals exactly that subset, and its size is used as the "X of 4" count.

**Validates: Requirements 4.1**

### Property 2: Gate opens iff quorum-with-leader is met and no blocker is listed

For any combination of valid member approvals and any set of Blockers, the Submission_Gate shows the gate open and the Submit button enabled if and only if the valid approver set has size at least 3, includes the Leader, and the Blocker list is empty; otherwise the gate is closed and Submit is disabled.

**Validates: Requirements 4.2, 4.3**

### Property 3: Agent approval attempts never change the approved count

For any action and any agent identity (as opposed to a human principal) that attempts to approve it, the attempt is refused with the core rule badge and the approved-member count before and after the attempt is unchanged.

**Validates: Requirements 4.4**

### Property 4: Editing the bundle stales every prior approval and resets the count to zero

For any prior set of valid approvals on a bundle and any edit that changes the bundle's content hash, every previously valid approval becomes stale, and the Submission_Gate's displayed approved count recomputes to 0 of 4 regardless of how many members had approved before the edit.

**Validates: Requirements 5.1**

### Property 5: Missing evidence is always blocked and reported per item

For any set of Rubric_Items and any subset of them with zero evidence items, the Submission_Gate's blocker list contains exactly one EVID blocker per item in that subset, and the gate is closed whenever that subset is non-empty.

**Validates: Requirements 3.3**

### Property 6: Adding evidence removes exactly that item's blocker

For any Rubric_Item currently blocked for missing evidence, adding one valid evidence item to it yields a new blocker list equal to the previous blocker list with exactly that item's EVID blocker removed, and no other blocker changed.

**Validates: Requirements 3.5**

### Property 7: Deadline countdown is a pure, consistent function of now and the deadline

For any injected clock time and any deadline timestamp, if the clock time is strictly before the deadline, the displayed remaining time's days/hours/minutes decompose consistently from the same total millisecond difference; if the clock time is at or after the deadline, the displayed label is exactly "Past deadline".

**Validates: Requirements 6.1**

### Property 8: Rewrite count never exceeds the configured maximum and escalates at the boundary

For any number of recorded rewrite attempts from 0 up to and beyond the configured maximum (2), the displayed count equals `min(attempts, 2)` out of 2, and once attempts exceed the maximum the human-decision control is shown.

**Validates: Requirements 2.4, 2.5**

## Error Handling

- Core rejection (any guard, gate, or approval check): show `RuleBadge` with rule ID and fix hint from the `Result` error, keep user input (same pattern as Duo Relay).
- Ledger chain broken (LEDG): read-only banner with first broken entry index; Submit and approve buttons disabled.
- Invalid `app.config.ts` (CONFIG-06/07): full-page error listing the failing field path.
- Simulated LMS failure (none expected in demo, but local mode may surface a connector error): no Done transition on the Submission comment rubric item; the action stays `pending`/un-executed and the error is shown via `ErrorLine`.

## Testing Strategy

- Unit tests (Vitest): rendering/behavior for GG-02..05 (config), GG-13..16 (RubricBoard), GG-17..27 (SubmissionGatePanel), GG-28..30 (`countdown.ts`), GG-31..39 (visual/accessibility assertions); test names start with the GG ID.
- Property tests (fast-check, ≥100 iterations): `PROP-GG-01` through `PROP-GG-08` for the eight properties above, each tagged `Feature: group-gate, Property N: <title>`.
- Config tests: `GG-02`, `GG-03`, `GG-04`, `GG-05`.
- E2E (Playwright, `npm run e2e -w group-gate`): selectors only in `e2e/pages.ts` (GG-46); `GG-47` first scene (closed gate, META badge, highlighted sentence); `GG-48` whole story (META rewrite, CLAIM, EVID per item, 3-of-4 quorum incl. leader, Ben's edit staling approvals, re-approval, simulated receipt); `GG-35`/mobile.spec.ts at 360px.
- `npm run check` must be green before each task is closed.

## Assumptions

- The adapters `Workspace` facade exposes (or will be extended to expose, without new core logic) a read of the current `GateCheckResult`/blocker list for a given action, analogous to how `executeAction` already computes it internally; if a dry-run/status view is missing, the task that implements `SubmissionGatePanel` adds a thin read-only method to `Workspace` that calls the existing `checkActionGate`/`runAction` guard+policy evaluation without executing, rather than re-implementing the logic in the app.
- `core`'s `ApprovalPolicy` has no single-approver "leader" policy variant; `email_professor` (Leader approves) is modeled as `{ type: 'list', principals: ['ana'] }`, consistent with POLICY-03.
- `scripts/new-app.mjs` and `skeleton/app-template` produce a runnable app with `dev`, `build`, `local`, and workspace registration; the `e2e` script is added by this spec, matching Duo Relay's `tasks.md` precedent.
