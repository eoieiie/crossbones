# Visual refresh: design memo (input for a Kiro spec)

Goal: remove the generated look from both apps so they read like a real review tool. Direction: mockup A, "review" style (light, lines instead of cards, an app frame, an approval box with checks). References and licenses: [REFERENCES.md](REFERENCES.md). Behaviour, rule IDs and the story steps do not change. Proposed rule family: VIS.

This memo is the human input. Kiro turns it into the spec `.kiro/specs/visual-refresh/` (requirements, design, tasks) and implements it.

## 1. What looks generated today, and the acceptance criteria that fix it

| # | Generated look today | Acceptance criteria |
|---|---|---|
| 1 | Warm beige background with terracotta orange and teal. | VIS-01: Surfaces and text use the neutral token values below; no beige and no terracotta. VIS-02: Each app has exactly one accent color, used only on the brand mark, the selected navigation item, the one primary button of a view and focus rings. Status colors are only three, with fixed meaning: green = done, orange = waiting, red = blocked. |
| 2 | Every block is a rounded card; cards inside cards. | VIS-03: Sections are separated by 1px lines; no box inside another box; no shadows except focus rings. VIS-04: Radius at most 6px, except round avatars. |
| 3 | Grey explanatory sentences everywhere. | VIS-05: No helper or empty-state sentences ("Keep a sentence from …", "… appear here.", "Nothing to approve.", "Nothing kept back", "Each student's AI agent is scripted in this demo.", "Sends to Simulated LMS …"). Empty sections show a count of 0 or are hidden. The only explanatory line left is the rule under an approval: "Any change after you approve needs a new approval." |
| 4 | Many pills and chips. | VIS-06: A status label is used only for workflow status (Draft, Sent, Accepted, Done, Changed after approval) and for "Kept back"; other metadata is plain text; no pill shapes. VIS-07: The scripted-demo disclosure is one plain-text label in the top bar ("Scripted demo"). |
| 5 | Status sentences joined with middle dots. | VIS-08: A row shows its status as one icon plus one word in a fixed column; details such as who has not opened it move to the detail view. |
| 6 | Several large filled buttons. | VIS-09: At most one primary (filled accent) button per view; all others are secondary (outlined) with the same height; buttons with the same role have the same width. |
| 7 | The demo control bar looks like a debugger. | VIS-10: With `?record=1` the stepper bar, the "Try to get past it" box and the Show proof switch are hidden, "Scripted demo" stays, Right Arrow advances the story and Left Arrow goes back. Without the parameter nothing changes. |
| 8 | No app frame; three equal columns, two of them empty. | VIS-11: Both apps use one shared frame from `skeleton/ui`: a 56px top bar ("Crossbones / <App> / <Person>"), a left navigation with counts, a main column and a right rail. Duo Relay: Inbox, Drafts, Approvals, Rules, Ledger in the navigation; Needs you and Activity in the rail. Group Gate: the submission items (Report, Slides, Demo video, Peer review, Submission comment) in the main column; the approval box ("Approvals n/3 · leader required") and Activity in the rail. Below 900px the navigation becomes a row of tabs under the top bar. VIS-12: Activity shows one line per event: who, what, relative time; agent events say whose AI acted ("Jun's AI"). |
| 9 | Kept-back text struck through; a small icon after every sentence. | VIS-13: A kept-back sentence has a soft yellow background, a lock icon and a bottom line; no strikethrough anywhere. VIS-14: No feature appears only on hover. Each draft footer has a visible secondary "Keep back" button (lock icon plus label) that opens a selection mode where each sentence has a checkbox; confirming adds the rule. Icon-only buttons are used only where the icon is unambiguous, and always have a tooltip and an accessible name. |
| 10 | No type scale; robot-face icons and colored dots everywhere. | VIS-15: System font stack; sizes 12, 14, 16 and 20px only; line height 1.5; weights 400 and 600; tabular numbers for counts. VIS-16: One set of simple 16px line icons drawn for this project; no robot face. |

Theme in one place:

- VIS-17: `skeleton/ui/src/tokens.css` is the only file that defines colors, type sizes, spacing, radius and line values. An app's `theme.css` defines only its accent (`--cb-accent`, `--cb-accent-text`). A test fails if any CSS file in an app folder contains another hex color.
- VIS-18: Changing a value in `tokens.css` changes both apps without editing app files (a test renders one shared component under both app themes).

Shared approval box:

- VIS-19: Duo Relay's email approval and Group Gate's submission gate use one approval box from `skeleton/ui`: the text to approve, a list of checks (one icon and one line each: read in full, nothing private, waiting for approval or approvals n/3), the rule line from VIS-05, and two buttons of equal width (secondary "Request changes" or "Reject", primary "Approve and send" or "Submit").
- VIS-20: At 390x844 the Duo Relay approval of the email to Dana, including both buttons, fits within 860px of page height.

## 2. Token values (ours; not copied from any design system)

| Token | Value | Use |
|---|---|---|
| `--cb-bg` | `#ffffff` | page |
| `--cb-subtle` | `#f5f6f8` | headers of sections, selected navigation item |
| `--cb-line` | `#d7dce2` | 1px separators and borders |
| `--cb-text` | `#1b1f24` | body text |
| `--cb-muted` | `#5c6570` | secondary text (never for whole sentences of instructions) |
| `--cb-done` / `--cb-done-bg` | `#1e7b45` / `#e6f4ea` | green, done |
| `--cb-wait` / `--cb-wait-bg` | `#a65400` / `#fff1e0` | orange, waiting |
| `--cb-block` / `--cb-block-bg` | `#c0352b` / `#fdeceb` | red, blocked |
| `--cb-kept-bg` / `--cb-kept-line` | `#fff3c4` / `#b88a00` | kept-back highlight (privacy mark, not a status) |
| `--cb-accent` / `--cb-accent-text` | Duo Relay `#2f54c8` / `#ffffff`; Group Gate `#0e7468` / `#ffffff` | the one accent per app |
| type | system-ui stack; 12 / 14 / 16 / 20px; line height 1.5; weights 400 / 600 | |
| spacing | 4 / 8 / 12 / 16 / 24 / 32px | |
| radius | 6px; avatars 50% | |
| frame | top bar 56px; navigation 232px; right rail 320px; main column up to 860px | |
| focus | 2px solid accent, 2px offset | |

Links are underlined text in `--cb-text`, so there is no second accent.

## 3. Work order (small tasks, each verified by unit tests, both E2E suites and captures at 1440 and 390)

1. `tokens.css` and accent-only app themes, with the hex-color test (VIS-17, VIS-18).
2. Shared frame in `skeleton/ui`, used by Duo Relay (VIS-11, VIS-12).
3. The same frame in Group Gate.
4. Status icon-and-word column; remove middle-dot status phrases (VIS-08).
5. Primary and secondary buttons from tokens; one primary per view (VIS-09).
6. Kept-back highlight and the "Keep back" selection mode (VIS-13, VIS-14).
7. Remove helper and empty-state sentences and pills (VIS-05, VIS-06, VIS-07).
8. Shared approval box in both apps, phone fit (VIS-19, VIS-20).
9. Icon set; remove the robot face (VIS-15, VIS-16).
10. Recording view `?record=1` (VIS-10).
11. Update E2E selectors and captures; run the full check.
