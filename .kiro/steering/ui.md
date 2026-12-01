---
inclusion: fileMatch
fileMatchPattern: ["**/*.tsx", "**/*.css"]
description: UI design guidelines, accessibility, component patterns
---

# Crossbones: UI

## Tokens and Colors
- **Token file:** All colors, type sizes, spacing (4 / 8 / 12 / 16 / 24 / 32 px), radius (6 px), and line values come from `skeleton/ui/src/tokens.css`.
- **App theme:** Each app's `theme.css` sets only `--cb-accent` and `--cb-accent-text`. Duo Relay: `#2f54c8` / `#ffffff`. Group Gate: `#0e7468` / `#ffffff`. Theme.css is where the color is applied.
- **Status:** One tone icon (green done, orange waiting, red blocked) plus words, never color alone.

## Layout: AppFrame
- **Top bar:** 56 px with crumbs and app name.
- **Navigation:** 232 px sidebar with counts (tabular-nums). Below 900 px: tabs under the top bar.
- **Main column:** Up to 860 px.
- **Right rail:** 320 px. Sections with counts; empty sections hidden.

## Interaction
- **Buttons:** Same-role buttons share size; 44 px minimum tap target. One primary (filled accent) per view; all others secondary (outlined).
- **Icons:** 16 px line icons; no hover-only controls; no pills.
- **Kept-back:** Lock icon, yellow background (`--cb-kept-bg`), bottom line. Never struck through.

## Responsive
- 360 px: works without scroll; nav as tabs; kept-back and counts wrap instead of cut off.
- Recording view (`?record=1`): no stepper bar, no "Try to get past it", no show-proof switch; arrow keys navigate.

## Demo and Disclosure
- One plain "Scripted demo" label in top bar during demo.
- Simulated connector disclosure: "Sends to Simulated LMS. Nothing leaves this browser."
- "Nothing needs you right now." shown only when approval waits on someone else.

