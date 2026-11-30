# Design Document

## Overview

Duo Relay is a Vite + React app created from `skeleton/app-template` with `node scripts/new-app.mjs duo-relay`. It contains configuration, screens, a scripted demo runner, a simulated connector and E2E tests. All guard logic (PRIV, META, CLAIM, TEXT, APPR, GATE, EVID, HAND, LEDG, POLICY) stays in `@crossbones/core`. Storage, MCP, HTTP and config parsing stay in `@crossbones/adapters`. Shared components come from `@crossbones/ui`.

Dependency direction: screens → adapters → core. The app never imports core internals that bypass adapters' workspace facade.

## Architecture

```mermaid
flowchart LR
  Screens[src/screens] --> Facade[adapters workspace facade]
  Stepper[demo/stepper] --> Facade
  Console[Act as agent console] --> Facade
  Facade --> Core[@crossbones/core]
  Facade --> Store[(localStorage | JSONL)]
  Local[npm run local] --> Server[HTTP + MCP on 127.0.0.1]
  Server --> Facade
```

Before implementation the exact names of the facade functions are read from `skeleton/adapters/src/workspace.ts` and `skeleton/adapters/src/index.ts`; this design names operations, not signatures.

## Layout of `duo-relay/`

```
duo-relay/
  app.config.ts            # DUO-06..09 (data only)
  demo/seed.ts             # seeded workspace, Jun -> Mina rule: birthday gift
  demo/story.ts            # ordered step list (DUO-20)
  src/theme.css            # tokens (DUO-28/29), focus, 44px targets
  src/App.tsx              # top bar, viewer switch, panels/tabs
  src/Mark.tsx             # crossed bones SVG (DUO-30)
  src/connector.ts         # Simulated Email Connector wrapper (DUO-22)
  src/screens/
    DraftsPanel.tsx        # own drafts + Withheld list (DUO-01..05)
    Thread.tsx             # relay cards (DUO-12), detail (DUO-14)
    NeedsYou.tsx           # approval cards (DUO-15..18)
    AgentConsole.tsx       # DUO-25
    DemoStepper.tsx        # DUO-19, 23
  e2e/pages.ts             # all selectors (DUO-33)
  e2e/first-scene.spec.ts
  e2e/story.spec.ts
  e2e/mobile.spec.ts
  playwright.config.ts
```

Plus `.kiro/agents/crossbones-mina-agent.md` and `crossbones-jun-agent.md`, modeled on the existing `crossbones-alice-agent.md`.

## Components and Interfaces

- **Sentence** (DraftsPanel): renders one sentence of the draft. Withheld sentences render struck through in gray with the chip text from core's withheld record. Each sentence is a focusable element; on hover or focus it shows a "Don't send this to Mina" button (44 px target). Activation calls the disclosure-learning operation, then renders `Learned: Jun → Mina · <phrase>`. The phrase is the sentence's key phrase returned by core; the UI does not compute matches.
- **ThreadCard**: sender icon (human vs agent), title, `StatusDot` (UI package) with word, `FingerprintChip` (monospace).
- **ApprovalCard**: shows action, recipient, full text, fingerprint, required approver from POLICY evaluation, Approve and Reject (same size). Stale state is derived from the core approval status; the card only displays it and its rule ID.
- **GuardBadge**: rule ID in brick #B4442B on #FBEAE5, plus fix hint as title text.
- **DemoStepper**: holds the step index in the workspace (so reload keeps position). Each step calls the same facade operations as an MCP agent tool would, under the Scripted demo agent principal. Human steps (approve, edit) run under the human principal named by the step, so APPR remains human only.
- **AgentConsole**: form per agent tool (send, accept, evidence, complete, propose); outputs core errors as GuardBadge plus hint.
- **Viewer switch**: changes the Viewer principal only; visibility rules come from core (PRIV-18, PRIV-22), not from UI filtering.

## Data Models

No new core types. App-owned data:

- `AppConfig` (from adapters config schema): people, agents, roles, labels, policy per action, private topics, relationship rules.
- `StoryStep { id, label, actor, run(workspace) }` for the stepper.
- `ViewerState { viewer: 'mina' | 'jun', tab: 'drafts' | 'thread' | 'needs' }` in React state only.

## Design Tokens

Defined once as CSS custom properties in `src/theme.css`: `--bone #F6F3EC`, `--surface #FFFFFF`, `--ink #1F1D1A`, `--muted #6B675F`, `--line #E3DED3`, `--accent #C26A1B`, status colors, `--guard-fg #B4442B`, `--guard-bg #FBEAE5`. Base font 15px, system stack, titles 600. `button` has `min-height: 44px; min-width: 44px`. Breakpoint 900 px switches panels to tabs.

## Run Modes

- **Demo**: `vite build` static output. Local-storage adapter, seeded by `demo/seed.ts` on first load, "Reset demo" re-seeds. No network calls.
- **Local**: `npm run local` (script from the template) starts the server on 127.0.0.1 with the JSONL adapter, REST, MCP and per-agent tokens from `.local/tokens.json`. The two Kiro agents use one token each.

## Correctness Properties

*A property is a behavior that holds for all valid executions.* Core owns the invariants; the app only needs these:

### Property 1: Viewer isolation

For any viewer and any state, the rendered text for Mina never contains a sentence that core recorded as withheld for Jun → Mina.

**Validates: Requirements 1.4**

### Property 2: Stepper uses guards

For any prefix of story steps, the resulting ledger verifies and no external action has executed without a matching approval at the current hash.

**Validates: Requirements 5.1, 5.2**

### Property 3: Reset restores the seed

Reset after any step count yields a workspace equal to the seed.

**Validates: Requirements 5.5**

### Property 4: Config validity

Configs with a missing action policy or unknown person are rejected with the failing path.

**Validates: Requirements 2.4**

## Error Handling

- Core rejection: show GuardBadge with rule ID and fix hint, keep user input.
- Ledger chain broken (LEDG): UI shows read-only banner with first broken entry; all action buttons disabled.
- Invalid config: full-page error with the failing path.
- Connector failure: no Done transition; handoff stays Accepted and the error shows.

## Testing Strategy

- Unit (Vitest + Testing Library or equivalent already in the repo): component rendering for DUO-01..05, 12, 15..18, 28..31; test names start with the DUO ID.
- Property tests (fast-check): `PROP-DUO-01` to `PROP-DUO-07` for the properties above. One ID per property: 01 viewer isolation, 02 stepper keeps the ledger valid and runs no action without an approval at its hash, 03 reset equals seed, 04 a missing action policy is rejected with its path, 05 a suggested rule phrase has one to four words and passes its own check, 06 an unknown person is rejected with its path, 07 no button under "Needs you" is disabled.
- Config tests: `DUO-06..09`.
- E2E (Playwright, `npm run e2e -w duo-relay`): selectors only in `e2e/pages.ts`; tests: `DUO-01`, `DUO-02`, `DUO-03` first scene; `DUO-20` whole story; `DUO-11` at 360 px.
- `npm run check` must be green before each task is closed.

## Assumptions

- The skeleton packages expose a workspace facade covering disclosure rules (PRIV-16 to PRIV-22), approval, gate execution and connector receipts. If a needed operation is missing in core or adapters, the task stops and reports it instead of re-implementing it in the app.
- The `@crossbones/ui` package already provides or will be asked to provide StatusDot, FingerprintChip and RuleBadge; if not, they are added to `skeleton/ui` (not to the app).
- `scripts/new-app.mjs` produces a runnable app with `npm run local`, `dev`, `build`, and workspace registration; `e2e` script is added by this spec.
