---
inclusion: fileMatch
fileMatchPattern: ["**/*.tsx", "**/*.css"]
description: UI design guidelines, accessibility, component patterns
---

# Crossbones: UI

## Design Principles
Subtract anything not needed. Every component serves a clear purpose.

## Buttons and Controls
- Same-role buttons have the same size (44 px minimum tap target).
- Use consistent spacing and visual weight.
- Avoid multiple sizes for similar actions.

## Status Representation
Status is always a **colored dot + one word**. Never use color alone.

Examples:
- 🟢 Approved
- 🟡 Pending
- 🔴 Declined
- ⚪ New

## Documentation
Use rule-ID badges instead of explanation paragraphs. Example: `[EVID-02]` appears next to evidence items.

## Responsive Design
- Works at 360 px width (mobile-first).
- Tap targets at least 44 px × 44 px.
- Readable text size; sufficient contrast.

## Accessibility
- Keyboard navigation throughout (Tab, Enter, Escape).
- Screen reader support (semantic HTML, ARIA labels where needed).
- Focus indicators visible.
- No keyboard traps.

## Color Palette
- **Primary:** Bone (off-white, `#f5f1ed`)
- **Secondary:** Charcoal (dark, `#2a2a2a`)
- **Accent:** One per app (e.g., teal for Duo Relay, coral for Group Gate)
- Use sparingly; don't overload with color.

## Component Patterns
- Modals for critical actions (approval, rejection).
- Timeline for ledger events.
- Badge with rule ID for validation feedback.
- Spinner for loading state (not text).
