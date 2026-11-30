# Design Document

## Overview

This feature restyles Duo_Relay and Group_Gate to the mockup A "review" direction: neutral surfaces, one accent per app, lines instead of cards, a shared app frame, status shown as icon-plus-word, and a shared approval box. No rule logic, no component props that carry behaviour, and no demo story step changes. The change is confined to:

- `skeleton/ui/src/tokens.css` (new, replaces the `:root` block in `skeleton/ui/src/styles.css`)
- `skeleton/ui/src/styles.css` (becomes structural/layout CSS only, reads tokens by var name)
- `duo-relay/src/theme.css` and `group-gate/src/theme.css` (reduced to two custom properties each)
- New shared components in `skeleton/ui/src/components/` (App_Frame, status column, Approval_Box, Keep-back selection mode, icon set, recording-view hook)
- The screens in `duo-relay/src/screens` and `group-gate/src/screens` that mount these shared components, plus `App.tsx` in each app for the frame and the `?record=1` wiring
- E2E specs and captures in `duo-relay/e2e` and `group-gate/e2e`

Everything else — `@crossbones/core`, `@crossbones/adapters`, ledger, policy, MCP/HTTP — is untouched. This is a presentation-layer refactor with testable visual/structural invariants, not new business logic.

## Architecture

```mermaid
flowchart TD
    subgraph Token layer
        TC[skeleton/ui/src/tokens.css]
        DT[duo-relay/src/theme.css --cb-accent/--cb-accent-text]
        GT[group-gate/src/theme.css --cb-accent/--cb-accent-text]
    end
    subgraph Shared UI - skeleton/ui/src
        FRAME[AppFrame: TopBar, Nav, RightRail]
        STATUS[StatusColumn: icon + word]
        APPROVAL[ApprovalBox]
        KEEPBACK[KeepBackButton + SelectionMode]
        ICONS[Icon set, 16px line icons]
        RECORD[useRecordMode hook]
    end
    subgraph Apps
        DR[duo-relay/src/App.tsx + screens]
        GG[group-gate/src/App.tsx + screens]
    end
    TC --> DT
    TC --> GT
    DT --> DR
    GT --> GG
    FRAME --> DR
    FRAME --> GG
    STATUS --> DR
    STATUS --> GG
    APPROVAL --> DR
    APPROVAL --> GG
    KEEPBACK --> DR
    ICONS --> FRAME
    ICONS --> STATUS
    ICONS --> APPROVAL
    ICONS --> KEEPBACK
    RECORD --> DR
    RECORD --> GG
```

The dependency direction stays Screens → Adapters → Core; this feature adds a layer underneath Screens (shared UI reads tokens; app `theme.css` only supplies the accent) without touching Adapters or Core.

## Components and Interfaces

### Token_File (`skeleton/ui/src/tokens.css`)

Single source for every color, font size, spacing step, radius and line value used by both apps. Replaces the `:root` block currently in `skeleton/ui/src/styles.css` (lines 2–14). `skeleton/ui/src/styles.css` keeps all structural/layout rules but stops defining color literals; it is imported after `tokens.css`.

```css
/* skeleton/ui/src/tokens.css */
:root {
  /* surfaces and text — VIS-01 */
  --cb-bg: #ffffff;
  --cb-subtle: #f5f6f8;
  --cb-line: #d7dce2;
  --cb-text: #1b1f24;
  --cb-muted: #5c6570;

  /* status colors — VIS-02 */
  --cb-done: #1e7b45;
  --cb-done-bg: #e6f4ea;
  --cb-wait: #a65400;
  --cb-wait-bg: #fff1e0;
  --cb-block: #c0352b;
  --cb-block-bg: #fdeceb;

  /* kept-back privacy mark — VIS-13 */
  --cb-kept-bg: #fff3c4;
  --cb-kept-line: #b88a00;

  /* type — VIS-15 */
  --cb-font: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  --cb-font-size-sm: 12px;
  --cb-font-size-base: 14px;
  --cb-font-size-md: 16px;
  --cb-font-size-lg: 20px;
  --cb-line-height: 1.5;
  --cb-weight-regular: 400;
  --cb-weight-bold: 600;

  /* spacing — VIS-17 */
  --cb-space-1: 4px;
  --cb-space-2: 8px;
  --cb-space-3: 12px;
  --cb-space-4: 16px;
  --cb-space-5: 24px;
  --cb-space-6: 32px;

  /* radius — VIS-04 */
  --cb-radius: 6px;
  --cb-radius-round: 50%;

  /* frame — VIS-11 */
  --cb-topbar-height: 56px;
  --cb-nav-width: 232px;
  --cb-main-max-width: 860px;
  --cb-rail-width: 320px;

  /* focus — VIS-02 */
  --cb-focus-width: 2px;
  --cb-focus-offset: 2px;
}
```

`--cb-accent` and `--cb-accent-text` are deliberately **not** defined here; each app's `theme.css` is the only place that sets them (VIS-02, VIS-17).

#### Mapping: existing `--cb-*` variables → new tokens

| Existing variable | Found in | Disposition | New token / note |
|---|---|---|---|
| `--cb-bg` (`#f6f3ec`, aliased to `--bone`) | `styles.css`, both `theme.css` | **Renamed / repurposed** | `--cb-bg` now `#ffffff` (VIS-01). `--bone` alias removed from app themes. |
| `--cb-surface` (`#ffffff`, aliased to `--surface`) | same | **Removed** | Folded into `--cb-bg`/`--cb-subtle`; no component needs a separate "surface" color under the flat/lines direction (VIS-03). |
| `--cb-text` (`#1f1d1a`, aliased to `--ink`) | same | **Kept, new value** | `--cb-text` `#1b1f24` (VIS-01). |
| `--cb-muted` (`#6b675f`, aliased to `--muted`) | same | **Kept, new value** | `--cb-muted` `#5c6570` (VIS-01). |
| `--cb-line` (`#e3ded3`, aliased to `--line`) | same | **Kept, new value** | `--cb-line` `#d7dce2` (VIS-03). |
| `--cb-accent` (Duo `#c26a1b`, Group Gate `#1f7a6e`, aliased to `--accent`) | both `theme.css` | **Kept, new values, scope tightened** | Duo `--cb-accent` `#2f54c8`; Group Gate `--cb-accent` `#0e7468`; both get a new paired `--cb-accent-text` `#ffffff` (VIS-02). Usage restricted to brand mark, selected nav item, one Primary_Button per view, focus rings. |
| `--cb-new` (`#64748b`, aliased `--status-new`) | `styles.css`, `duo-relay/theme.css` | **Removed** | Workflow_Status "New" shown via Status_Label text + neutral icon, no dedicated color; only done/waiting/blocked get Status_Colors (VIS-02, VIS-06). |
| `--cb-accepted` (`#b7791f`, aliased `--status-accepted`) | same | **Removed, remapped** | "Accepted"/"Sent" map to `--cb-wait`/`--cb-wait-bg` (waiting) per VIS-02. |
| `--cb-done` (`#2f855a`, aliased `--status-done`) | same | **Kept, new value** | `--cb-done` `#1e7b45` on `--cb-done-bg` `#e6f4ea` (VIS-02). |
| `--cb-declined` (`#a0aec0`, aliased `--status-declined`) | same | **Removed, remapped** | "Declined" maps to `--cb-block`/`--cb-block-bg` (blocked) per VIS-02. |
| `--cb-brick` (`#b4442b`, aliased `--guard-fg`) | `styles.css`, both `theme.css` | **Removed, remapped** | Guard/stale states reuse `--cb-block` (blocked is the only "stopped" meaning VIS-02 allows). |
| `--cb-brick-bg` (`#fbeae5`, aliased `--guard-bg`) | same | **Removed, remapped** | Reuse `--cb-block-bg`. |
| (new) `--cb-subtle` | — | **Added** | `#f5f6f8`, section headers / selected nav item background (VIS-01, VIS-11). |
| (new) `--cb-wait`, `--cb-wait-bg` | — | **Added** | `#a65400` / `#fff1e0` (VIS-02). |
| (new) `--cb-block`, `--cb-block-bg` | — | **Added** | `#c0352b` / `#fdeceb` (VIS-02). |
| (new) `--cb-kept-bg`, `--cb-kept-line` | — | **Added** | `#fff3c4` / `#b88a00` (VIS-13). |
| (new) `--cb-accent-text` | — | **Added** | `#ffffff` both apps (VIS-02). |
| (new) type/spacing/radius/frame tokens | — | **Added** | Listed in the Token_File block above (VIS-15, VIS-17, VIS-11). |

App `--bone`, `--surface`, `--ink`, `--muted`, `--line`, `--status-*`, `--guard-*` private aliases are deleted; each `theme.css` shrinks to:

```css
/* duo-relay/src/theme.css */
:root {
  --cb-accent: #2f54c8;
  --cb-accent-text: #ffffff;
}
```

```css
/* group-gate/src/theme.css */
:root {
  --cb-accent: #0e7468;
  --cb-accent-text: #ffffff;
}
```

`main.tsx` in both apps keeps importing `@crossbones/ui/styles.css` then `./theme.css`, now additionally importing `@crossbones/ui/tokens.css` first:

```ts
import '@crossbones/ui/tokens.css';
import '@crossbones/ui/styles.css';
import './theme.css';
```

### App_Frame (`skeleton/ui/src/components/AppFrame.tsx`, new)

```ts
export interface AppFrameProps {
  appName: string;      // "Duo Relay" | "Group Gate"
  personName: string;
  navItems: { id: string; label: string; count?: number; href: string; selected: boolean }[];
  rightRail: ReactNode;  // app supplies Needs-you+Activity, or Approval_Box+Activity
  recordMode: boolean;   // from useRecordMode()
  children: ReactNode;   // main column content
}
```

Renders:
- **Top_Bar** (`--cb-topbar-height` 56px): `"Crossbones / <App> / <Person>"` left-aligned, brand `Mark` in Accent; when `recordMode` the existing `Scripted_Demo_Label` ("Scripted demo") stays, plain text, no pill (VIS-07).
- **Navigation** (`--cb-nav-width` 232px): list of items with icon, label and count in tabular numerals; selected item gets `--cb-subtle` background, no second accent color beyond the one allowed use on the selected item (VIS-02, VIS-11). Below 900px (CSS media query, no JS breakpoint logic) the nav switches to `role="tablist"` row under the Top_Bar (VIS-11.4) — pure CSS, same DOM, so no behavior change.
- **Main column**: `max-width: var(--cb-main-max-width)` (860px), passed through from `children`.
- **Right_Rail** (`--cb-rail-width` 320px): opaque `ReactNode` supplied by each app so AppFrame carries no app-specific content (Duo_Relay passes Needs_You + Activity; Group_Gate passes Approval_Box + Activity, VIS-11.2/.3).

### Status column (`skeleton/ui/src/components/StatusDot.tsx`, replaced by `StatusTag.tsx`)

`StatusDot` (colored dot + word, free-floating) is replaced by `StatusTag`:

```ts
export type Workflow_Status = 'Draft' | 'Sent' | 'Accepted' | 'Done' | 'Changed after approval';

export interface StatusTagProps {
  status: Workflow_Status | 'Kept back';
  /** icon name from the shared icon set */
}
```

Mapping of `Workflow_Status` → Status_Color, fixed and exhaustive (VIS-02, VIS-06, VIS-08):

| Workflow_Status | Status_Color | Icon |
|---|---|---|
| Draft | none (neutral icon, `--cb-muted`) | pencil |
| Sent | `--cb-wait` / `--cb-wait-bg` | clock |
| Accepted | `--cb-wait` / `--cb-wait-bg` | clock |
| Done | `--cb-done` / `--cb-done-bg` | check |
| Changed after approval | `--cb-block` / `--cb-block-bg` | alert |
| Kept back (Status_Label, not a Workflow_Status) | `--cb-kept-line` on `--cb-kept-bg` | lock |

`StatusTag` renders one icon + one word in a fixed-width column (`data-testid="status-tag"`), never a sentence joined with a middot. Row-level detail ("Mina's AI hasn't opened it") moves to `HandoffDetail` (detail view), not the list row (VIS-08). Existing call sites in `HandoffCard`, `NeedsYou`, `MemberLanes`, `RubricBoard` swap `StatusDot` for `StatusTag` 1:1; the `HandoffState` → `Workflow_Status` mapping (`New`→Draft/Sent depending on read state, `Accepted`→Accepted, `Done`→Done, `Declined`→Changed after approval context or a rejected variant) is defined once in a small pure function `toWorkflowStatus(state, extra)` in `skeleton/ui/src/labels.ts`, so behaviour (what state a handoff is in) is unchanged — only the rendering changes.

### Approval_Box (`skeleton/ui/src/components/ApprovalBox.tsx`, replaces `ApprovalCard.tsx`)

```ts
export interface ApprovalCheck {
  icon: 'read' | 'private' | 'waiting' | 'quorum';
  label: string; // "Read in full" | "Nothing private" | "Waiting for approval" | "Approvals 2/3"
}

export interface ApprovalBoxProps {
  title: string;              // text to approve
  content: string;            // body shown in full (TEXT-04)
  checks: ApprovalCheck[];
  secondaryLabel: 'Request changes' | 'Reject';
  primaryLabel: 'Approve and send' | 'Submit';
  onApprove: () => void;
  onSecondary: () => void;
  disabled?: boolean;
}
```

Renders the title, full content, the checks list (one icon + one line per `ApprovalCheck`), the fixed Approval_Rule_Line ("Any change after you approve needs a new approval.") as the one surviving Helper_Sentence (VIS-05), and two buttons of equal width — `Secondary_Button` (outlined) labelled "Request changes" or "Reject", `Primary_Button` (filled Accent) labelled "Approve and send" or "Submit" (VIS-19). Used by:
- Duo_Relay's email approval (`checks`: read in full, nothing private, waiting for approval), secondary "Request changes", primary "Approve and send".
- Group_Gate's submission gate, with a `quorum` check rendering "Approvals n/3" and the rail summary "Approvals n/3 · leader required" (VIS-11.3), secondary "Reject", primary "Submit".

Stale state (content changed after approval, rule APPR-08) keeps using `RuleBadge` but is rendered as a `Workflow_Status` of "Changed after approval" via `StatusTag`, replacing the ad hoc red dot + sentence in the current `ApprovalCard`.

### Keep back / Selection_Mode (`skeleton/ui/src/components/KeepBack.tsx`, new; extends `WithheldList.tsx`)

```ts
export interface KeepBackButtonProps {
  onOpen: () => void; // opens Selection_Mode — always visible, never hover-only (VIS-14)
}

export interface SelectionModeProps {
  sentences: { id: string; text: string }[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onConfirm: (selectedIds: string[]) => void; // adds the rule
  onCancel: () => void;
}
```

`Keep_Back_Button` is a visible `Secondary_Button` with a lock icon and the label "Keep back", rendered in every draft footer regardless of hover/focus state (VIS-14.1). Activating it opens `SelectionMode`: each sentence gets a checkbox; confirming calls `onConfirm` with the chosen sentence ids, which the screen turns into the existing "don't send" / withhold rule (no change to the underlying PRIV rule engine — only the entry point changes from the implicit per-sentence button in `WithheldList` to an explicit multi-select flow). `WithheldList` keeps rendering the resulting `Kept_Back_Sentence`s with `--cb-kept-bg`, lock icon, bottom line in `--cb-kept-line`, no strikethrough (VIS-13). Icon-only buttons anywhere in this flow (e.g. the lock toggle in compact layouts) carry `title` + `aria-label` (VIS-14.4).

### Icon set (`skeleton/ui/src/icons/`, new directory, `Icon.tsx`)

```ts
export type IconName =
  | 'pencil' | 'clock' | 'check' | 'alert' | 'lock'   // status
  | 'inbox' | 'drafts' | 'approvals' | 'rules' | 'ledger' // nav
  | 'read' | 'private' | 'waiting' | 'quorum';         // approval checks

export function Icon({ name, size = 16 }: { name: IconName; size?: 12 | 16 | 20 }): JSX.Element;
```

One inline-SVG component, 16px line icons drawn for this project (no imported icon library, no robot face glyph anywhere) (VIS-16). `AgentConsole`'s existing robot-face glyph (if any) is replaced with a plain "AI" text badge or the `pencil`/person icon; verified by VIS-16 test below.

### Recording view (`skeleton/ui/src/record.ts`, new hook `useRecordMode`)

```ts
export function useRecordMode(): {
  active: boolean;              // true iff location.search has record=1
  onKeyDown: (e: KeyboardEvent) => void; // ArrowRight -> advance, ArrowLeft -> back
};
```

`App.tsx` in both apps calls `useRecordMode()`. When `active`:
- `DemoStepper`'s stepper bar is not rendered (the parent hides it, `DemoStepper` itself is unchanged).
- `TryToGetPastIt` is not rendered.
- The "Show proof" switch (`useProof`/its toggle control) is not rendered.
- `Scripted_Demo_Label` in the Top_Bar still renders.
- `ArrowRight`/`ArrowLeft` key handlers call the same `onNext`/`onBack` the stepper already uses — reusing existing story-advance callbacks, not new story logic (VIS-10).

When `active` is false, every one of the above renders exactly as it does today — this is a pure additive gate, so pre-existing behaviour and tests are unaffected (VIS-10.2).

## Data Models

No new persisted data model. All changes are presentational props/CSS. The only new "model" values are the fixed enumerations used above:

```ts
type Workflow_Status = 'Draft' | 'Sent' | 'Accepted' | 'Done' | 'Changed after approval';
type Status_Label = Workflow_Status | 'Kept back';
type ApprovalCheckIcon = 'read' | 'private' | 'waiting' | 'quorum';
type IconName = /* fixed string union, see Icon set above */;
```

`HandoffState` (`New | Accepted | Done | Declined`, from `@crossbones/core`) is unchanged; `toWorkflowStatus` is a pure, total mapping function from `HandoffState` (+ read/changed context already available in props) to `Workflow_Status`, added to `skeleton/ui/src/labels.ts`.

## Correctness Properties

PBT applies to one piece of this feature: the pure mapping function `toWorkflowStatus` and the icon/color lookup tables, which are total functions over small fixed-input domains with a universal invariant (every input maps to exactly one defined, fixed-color/fixed-icon output). The rest of the feature (frame layout, CSS tokens, viewport behavior, hex-color scanning) is structural/visual and is covered by unit, snapshot and E2E tests instead, per the Testing Strategy below — these are not pure functions over a meaningfully large input space, so a "for all inputs" statement would be vacuous (`HandoffState` has 4 values; the status/color/icon table is a finite lookup already enumerated in this document).

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Every status maps to exactly one fixed color and icon

For all `HandoffState` values (and the `Kept_Back_Label` case) passed through `toWorkflowStatus` and then through the Status_Color / icon lookup, the function returns a defined `Workflow_Status` (or `Kept back`) whose Status_Color and icon pairing is one of the six fixed rows in the status table above, and no input produces an undefined or multi-color result.

**Validates: Requirements VIS-02, VIS-06, VIS-08**

### Property 2: Hex-color scan is consistent with the token/theme split

For all CSS files under an app folder (`duo-relay/src/**/*.css`, `group-gate/src/**/*.css`), the only hex color literals present, if any, are the current app's `--cb-accent` and `--cb-accent-text` values; for all other declarations, scanning finds zero raw hex colors.

**Validates: Requirements VIS-17**

## Error Handling

- `toWorkflowStatus` is total: every `HandoffState` has a defined mapping; there is no "unknown status" branch to reach, so no runtime error path is introduced. A `never`-exhaustiveness check (TypeScript `switch` with a `never` default) makes an unmapped state a compile-time error, not a runtime one.
- `Icon` throws no error for an unknown `IconName` at runtime because `IconName` is a closed string union checked by the compiler; there is no dynamic icon lookup by arbitrary string.
- `useRecordMode` treats any `location.search` not containing `record=1` as inactive (`active: false`); a malformed query string (e.g. `?record=` or `?record=2`) is treated as inactive, matching VIS-10.2's "without the parameter nothing changes" (and `record=1` is the only value that activates it, so `record=0`/`record=2` are correctly inactive).
- `SelectionMode.onConfirm` with an empty selection is a no-op confirm (adds no rule) rather than an error, consistent with EVID/PRIV rules being unchanged by this feature — the screen, not this component, owns what "confirm with nothing selected" means, and this design does not change that existing behavior.
- The Hex_Color_Test failure is a build/CI-time test failure (not a runtime error): it fails the `npm run check` step, blocking merge, per the repo's testing rule.

## Testing Strategy

Dual approach: unit/component tests for concrete rendering and lookup-table behavior, snapshot/structural tests for CSS and layout invariants (PBT is not used for layout/CSS — see Correctness Properties above for the two places it is used), and Playwright E2E at 1440×900 and 390×844 for the frame, recording view and approval box fit. Test names start with the VIS rule ID per the repo testing rule (`test('VIS-01: ...')`).

### VIS ID → test table

| VIS ID | Test type | Test location | What it checks |
|---|---|---|---|
| VIS-01 | Unit (CSS parse) | `skeleton/ui/src/tokens.test.ts` | `tokens.css` defines `--cb-bg #ffffff`, `--cb-subtle #f5f6f8`, `--cb-line #d7dce2`, `--cb-text #1b1f24`, `--cb-muted #5c6570`; no beige/terracotta hex (`#f6f3ec`, `#c26a1b`, `#b4442b` etc.) appears anywhere under `duo-relay/src` or `group-gate/src` |
| VIS-02 | Unit + Property | `skeleton/ui/src/tokens.test.ts`, `skeleton/ui/src/labels.test.ts` (Property 1) | Each theme defines exactly `--cb-accent`/`--cb-accent-text` with the specified values; `toWorkflowStatus`/status-color property test (`PROP-VIS-02-01`, fast-check, 100+ runs over `HandoffState` domain); grep-based check that Accent is referenced only in brand mark, selected nav item, one primary-button rule, and focus-ring CSS rules |
| VIS-03 | Unit (CSS) | `skeleton/ui/src/styles.test.ts` | No CSS rule sets `box-shadow` except `:focus-visible`; no nested `.cb-card`-like selector inside another; section separators use `border` with `var(--cb-line)` |
| VIS-04 | Unit (CSS) | `skeleton/ui/src/styles.test.ts` | Every `border-radius` declaration is `<= 6px` or `50%` (avatar class) |
| VIS-05 | Component | `duo-relay/src/*.test.tsx`, `group-gate/src/*.test.tsx` | Rendered output contains none of the listed Helper_Sentences; empty sections render a `0` count or are absent; the Approval_Rule_Line is present under `ApprovalBox` and nowhere else |
| VIS-06 | Component | `skeleton/ui/src/components/StatusTag.test.tsx` | `StatusTag` is the only component rendering a pill/label-shaped element for status text; other metadata (names, counts, timestamps) renders as plain `<span>`/text nodes without the status pill class |
| VIS-07 | Component + E2E | `duo-relay/src/*.test.tsx`; `duo-relay/e2e/*.spec.ts` | Top_Bar shows plain text "Scripted demo" (no pill class) while the scripted demo runs |
| VIS-08 | Unit + Property | `skeleton/ui/src/labels.test.tsx` (Property 1) | Row renders one icon + one word in a fixed-width column; no middot-joined sentence string appears; "hasn't opened it" text is absent from list rows and present only in detail view test |
| VIS-09 | Component | `skeleton/ui/src/components.test.tsx` | Per rendered view, at most one `.cb-btn-primary`; all buttons of a given role share `height`/`width` computed style |
| VIS-10 | Unit + E2E | `skeleton/ui/src/record.test.ts`; `duo-relay/e2e/record.spec.ts`, `group-gate/e2e/record.spec.ts` | `useRecordMode` activates only on `?record=1`; with it active, stepper bar / Try-to-get-past-it / Show-proof switch are absent, Scripted_Demo_Label remains, `ArrowRight`/`ArrowLeft` call next/back; without it, DOM is byte-identical to pre-feature snapshot |
| VIS-11 | Component + E2E | `skeleton/ui/src/components/AppFrame.test.tsx`; `duo-relay/e2e/frame.spec.ts`, `group-gate/e2e/frame.spec.ts` | Top_Bar 56px, Nav 232px with counts, main column ≤860px, rail 320px; Duo_Relay nav lists Inbox/Drafts/Approvals/Rules/Ledger; Group_Gate main column lists Report/Slides/Demo video/Peer review/Submission comment and rail shows Approval_Box text "Approvals n/3 · leader required" + Activity; at 390×844 viewport nav renders as `role="tablist"` row |
| VIS-12 | Component | `skeleton/ui/src/components/ActivityStrip.test.tsx` | Each Activity line includes who, what, relative time; an agent-caused event's line includes the possessive "'s AI" form (e.g. "Jun's AI") |
| VIS-13 | Component | `skeleton/ui/src/components/WithheldList.test.tsx` | Kept_Back_Sentence node has `--cb-kept-bg` background, lock icon, bottom-line style using `--cb-kept-line`; no `text-decoration: line-through` anywhere in rendered output |
| VIS-14 | Component + E2E | `skeleton/ui/src/components/KeepBack.test.tsx`; `duo-relay/e2e/keep-back.spec.ts` | Keep_Back_Button is present in default (non-hover) render; activating it opens Selection_Mode with one checkbox per sentence; confirming calls `onConfirm`/adds the rule; icon-only buttons have `title` and `aria-label` |
| VIS-15 | Unit (CSS) | `skeleton/ui/src/tokens.test.ts` | Font stack is `system-ui, ...`; only sizes 12/14/16/20px appear; `line-height: 1.5`; only weights 400/600; counts use `font-variant-numeric: tabular-nums` |
| VIS-16 | Component | `skeleton/ui/src/icons/Icon.test.tsx` | Icon set renders only names from the fixed `IconName` union at 16px; no robot-face icon/glyph present anywhere in either app's rendered output |
| VIS-17 | Unit (static scan) + Property | `skeleton/ui/src/hex-color.test.ts` (Property 2) | `tokens.css` is the only file defining color/type/spacing/radius/line values; each `theme.css` defines only `--cb-accent`/`--cb-accent-text`; **Hex_Color_Test**: scanning every `*.css` under `duo-relay/src` and `group-gate/src` finds no hex color other than that app's accent pair — failing build on violation |
| VIS-18 | Component (dual-theme render) | `skeleton/ui/src/components.test.tsx` | One shared component (e.g. `ApprovalBox`) is rendered once under Duo_Relay's `theme.css` values and once under Group_Gate's, asserting the rendered accent color differs while every other token-derived style matches; changing a `tokens.css` value and re-rendering both changes both outputs identically |
| VIS-19 | Component + E2E | `skeleton/ui/src/components/ApprovalBox.test.tsx`; `duo-relay/e2e/approval.spec.ts`, `group-gate/e2e/approval.spec.ts` | `ApprovalBox` renders text to approve, one line per check with icon, the Approval_Rule_Line, two equal-width buttons labelled per app ("Request changes"/"Approve and send" for Duo_Relay, "Reject"/"Submit" for Group_Gate) |
| VIS-20 | E2E (viewport) | `duo-relay/e2e/approval.spec.ts` | At 390×844, the Duo_Relay approval of the email to Dana (including both buttons) has total rendered height ≤860px |

### Unit vs. property-based balance

- Unit/component tests cover concrete examples (exact token values, exact labels, exact nav items, exact button text) and edge cases (empty sections, stale approvals, record-mode off).
- Property-based tests (fast-check, `skeleton/ui/package.json` already a workspace package — add `fast-check` as a devDependency there) cover only the two genuinely input-varying, pure-function surfaces: the status/color/icon lookup (`PROP-VIS-02-01` / `PROP-VIS-08-01`, same underlying property, see Property 1) and the hex-color scanner's consistency across arbitrary generated CSS file content (`PROP-VIS-17-01`, see Property 2). Both run at 100+ iterations and are tagged:
  - `// Feature: visual-refresh, Property 1: every status maps to exactly one fixed color and icon`
  - `// Feature: visual-refresh, Property 2: hex-color scan is consistent with the token/theme split`
- E2E (Playwright) re-runs the existing `clarity`, `first-scene`, `mobile`, `polish`, `product`, `story`, `try-it` specs in both `duo-relay/e2e` and `group-gate/e2e` unchanged (behaviour/story steps are not touched) plus new specs for frame, record mode, keep-back and approval fit, each captured at 1440×900 and 390×844 per the memo's work-order step 11.
- `npm run check` (tsc, lint, Vitest unit + property tests) must be green; `npm run e2e` runs separately before merge, per the repo testing rule.
