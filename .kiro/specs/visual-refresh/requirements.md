# Requirements Document

## Introduction

This feature removes the generated look from Duo_Relay and Group_Gate so that both apps read like a real review tool. The direction is mockup A, the "review" style: a light theme, lines instead of cards, a shared app frame, and an approval box with checks. The source is the design memo `docs/design/VISUAL_REFRESH.md`. Design references and their licenses are listed in `docs/design/REFERENCES.md`.

Behaviour, existing rule IDs and the demo story steps do not change. This feature changes presentation only. The new rule family is VIS (VIS-01 to VIS-20). Each acceptance criterion carries one VIS rule ID, and each test name starts with that ID.

## Glossary

- **Duo_Relay**: The app in `duo-relay/` for two cofounders.
- **Group_Gate**: The app in `group-gate/` for four students.
- **Apps**: Duo_Relay and Group_Gate together.
- **Token_File**: The file `skeleton/ui/src/tokens.css`.
- **App_Theme**: The file `theme.css` of an app.
- **Accent**: The single per-app color defined by `--cb-accent` and `--cb-accent-text`.
- **Status_Color**: One of three colors with fixed meaning: green means done, orange means waiting, red means blocked.
- **Status_Label**: The text label that shows a workflow status.
- **Workflow_Status**: One of Draft, Sent, Accepted, Done, Changed after approval.
- **Kept_Back_Label**: The status label "Kept back".
- **App_Frame**: The shared frame component in `skeleton/ui` used by both Apps.
- **Top_Bar**: The 56px bar at the top of the App_Frame.
- **Navigation**: The left navigation of the App_Frame.
- **Right_Rail**: The right column of the App_Frame.
- **Activity**: The list in the Right_Rail with one line per ledger event.
- **Kept_Back_Sentence**: A sentence in a draft that the user has kept back as private.
- **Keep_Back_Button**: The visible secondary button with a lock icon and the label "Keep back" in each draft footer.
- **Selection_Mode**: The mode opened by the Keep_Back_Button in which each sentence has a checkbox.
- **Primary_Button**: A filled button in the Accent color.
- **Secondary_Button**: An outlined button.
- **Approval_Box**: The shared approval component in `skeleton/ui`.
- **Record_View**: The view shown when the URL contains `?record=1`.
- **Scripted_Demo_Label**: The plain-text label "Scripted demo" in the Top_Bar.
- **Helper_Sentence**: An explanatory sentence or empty-state sentence, such as "Keep a sentence from …", "… appear here.", "Nothing to approve.", "Nothing kept back", "Each student's AI agent is scripted in this demo.", or "Sends to Simulated LMS …".
- **Approval_Rule_Line**: The sentence "Any change after you approve needs a new approval."
- **Hex_Color_Test**: The automated test that fails on any hex color in a CSS file under an app folder other than that App_Theme's `--cb-accent` and `--cb-accent-text` values.

## Requirements

### Requirement 1: Neutral surfaces and one accent per app

**User Story:** As a reviewer, I want neutral surfaces with a single accent color per app, so that status colors stand out and the apps do not look generated.

#### Acceptance Criteria

1. VIS-01: THE Token_File SHALL define surface and text colors with these values: `--cb-bg` `#ffffff`, `--cb-subtle` `#f5f6f8`, `--cb-line` `#d7dce2`, `--cb-text` `#1b1f24`, `--cb-muted` `#5c6570`, and THE Apps SHALL use no beige and no terracotta color.
2. VIS-02: THE Apps SHALL use exactly one Accent per app, only on the brand mark, the selected navigation item, the one Primary_Button of a view and focus rings, with Duo_Relay `--cb-accent` `#2f54c8`, Group_Gate `--cb-accent` `#0e7468` and `--cb-accent-text` `#ffffff` in both, and THE Apps SHALL use only three Status_Colors: `--cb-done` `#1e7b45` on `--cb-done-bg` `#e6f4ea` for done, `--cb-wait` `#a65400` on `--cb-wait-bg` `#fff1e0` for waiting, and `--cb-block` `#c0352b` on `--cb-block-bg` `#fdeceb` for blocked.

### Requirement 2: Lines instead of cards

**User Story:** As a reviewer, I want sections separated by lines instead of nested rounded cards, so that the layout is calm and flat.

#### Acceptance Criteria

1. VIS-03: THE Apps SHALL separate sections with 1px lines using `--cb-line`, SHALL place no box inside another box, and SHALL use no shadow except focus rings.
2. VIS-04: THE Apps SHALL use a border radius of at most 6px on every element except round avatars, which use 50%.

### Requirement 3: No helper sentences

**User Story:** As a reviewer, I want the screens free of explanatory filler, so that only the information needed for a decision remains.

#### Acceptance Criteria

1. VIS-05: THE Apps SHALL render no Helper_Sentence, SHALL show an empty section as a count of 0 or hide the section, and SHALL keep the Approval_Rule_Line as the only explanatory line left, shown under an approval. Exception: THE simulated-connector disclosure "Sends to Simulated LMS. Nothing leaves this browser." is kept because the honesty steering requires it. "Nothing needs you right now." is shown only when an approval exists and waits on someone else; an empty section is hidden and its section link shows the count.

### Requirement 4: Status labels and the demo disclosure

**User Story:** As a reviewer, I want status labels reserved for workflow status, so that a label always carries meaning.

#### Acceptance Criteria

1. VIS-06: THE Apps SHALL use a Status_Label only for a Workflow_Status and for the Kept_Back_Label, SHALL render all other metadata as plain text, and SHALL use no pill shapes.
2. VIS-07: WHILE an App runs the scripted demo, THE Top_Bar SHALL show the disclosure as one plain-text Scripted_Demo_Label.

### Requirement 5: Status as icon and word

**User Story:** As a reviewer, I want each row to show its status as one icon and one word in a fixed column, so that I can scan statuses quickly.

#### Acceptance Criteria

1. VIS-08: THE Apps SHALL show the status of each row as one icon plus one word in a fixed column, SHALL render no status sentence joined with middle dots, and SHALL show details such as who has not opened the item in the detail view.

### Requirement 6: Button hierarchy

**User Story:** As a reviewer, I want one clear primary action per view, so that I know what to do next.

#### Acceptance Criteria

1. VIS-09: THE Apps SHALL show at most one Primary_Button per view, SHALL render every other button as a Secondary_Button, SHALL give all buttons the same height, and SHALL give buttons with the same role the same width. Exception: THE recording view has one filled button per view; the demo view's stepper adds Next as a second one.

### Requirement 7: Recording view

**User Story:** As a presenter, I want a clean recording view of the demo, so that I can record the story without debugging controls.

#### Acceptance Criteria

1. VIS-10: WHEN the URL contains `?record=1`, THE Apps SHALL hide the stepper bar, the "Try to get past it" box and the Show proof switch, SHALL keep the Scripted_Demo_Label, SHALL advance the story on Right Arrow and SHALL go back on Left Arrow.
2. VIS-10: WHEN the URL does not contain `?record=1`, THE Apps SHALL behave as before this feature.

### Requirement 8: Shared app frame

**User Story:** As a user, I want both apps to share one frame, so that navigation and status are in the same place in each app.

#### Acceptance Criteria

1. VIS-11: THE App_Frame SHALL provide a 56px Top_Bar reading "Crossbones / <App> / <Person>", a Navigation of 232px with counts, a main column up to 860px and a Right_Rail of 320px, and THE App_Frame SHALL be used by both Apps.
2. VIS-11: THE Duo_Relay SHALL list Inbox, Drafts, Approvals, Rules and Ledger in the Navigation and SHALL show Needs you and Activity in the Right_Rail.
3. VIS-11: THE Group_Gate SHALL show the submission items Report, Slides, Demo video, Peer review and Submission comment in the main column, and SHALL show the Approval_Box ("Approvals n/3 · leader required") and Activity in the Right_Rail.
4. VIS-11: WHILE the viewport is narrower than 900px, THE App_Frame SHALL show the Navigation as a row of tabs under the Top_Bar.
5. VIS-12: THE Activity SHALL show one line per event with who, what and relative time, and WHEN an agent acted, THE Activity SHALL name whose AI acted, for example "Jun's AI".

### Requirement 9: Kept-back text and the Keep back button

**User Story:** As a user, I want kept-back sentences marked clearly and a visible way to keep a sentence back, so that privacy is never hidden behind hover.

#### Acceptance Criteria

1. VIS-13: THE Apps SHALL render a Kept_Back_Sentence with background `--cb-kept-bg` `#fff3c4`, a lock icon and a bottom line in `--cb-kept-line` `#b88a00`, and SHALL render no strikethrough anywhere. Exception: deleted words in a change diff keep the conventional strikethrough; a kept-back sentence never has one.
2. VIS-14: THE Apps SHALL show a visible Keep_Back_Button in each draft footer, and no feature SHALL appear only on hover.
3. VIS-14: WHEN the user activates the Keep_Back_Button, THE Apps SHALL open Selection_Mode with a checkbox on each sentence, and WHEN the user confirms, THE Apps SHALL add the rule.
4. VIS-14: WHERE a button shows only an icon, THE Apps SHALL provide a tooltip and an accessible name, and THE Apps SHALL use icon-only buttons only where the icon is unambiguous.

### Requirement 10: Type scale and icons

**User Story:** As a user, I want one type scale and one icon set, so that the interface looks consistent.

#### Acceptance Criteria

1. VIS-15: THE Token_File SHALL define a system font stack, font sizes 12, 14, 16 and 20px, line height 1.5 and weights 400 and 600, and THE Apps SHALL use tabular numbers for counts.
2. VIS-16: THE Apps SHALL use one set of 16px line icons drawn for this project and SHALL show no robot face icon.

### Requirement 11: Theme in one place

**User Story:** As a maintainer, I want all theme values in one file, so that a change there restyles both apps.

#### Acceptance Criteria

1. VIS-17: THE Token_File SHALL be the only file that defines colors, type sizes, spacing (4 / 8 / 12 / 16 / 24 / 32px), radius (6px) and line values, and each App_Theme SHALL define only `--cb-accent` and `--cb-accent-text`.
2. VIS-17: IF a CSS file in an app folder contains a hex color other than the `--cb-accent` and `--cb-accent-text` values of that App_Theme, THEN THE Hex_Color_Test SHALL fail.
3. VIS-18: WHEN a value in the Token_File changes, THE Apps SHALL both reflect the change without edits to app files, and a test SHALL render one shared component under both app themes.

### Requirement 12: Shared approval box

**User Story:** As a reviewer, I want one approval box in both apps, so that approving looks and works the same everywhere.

#### Acceptance Criteria

1. VIS-19: THE Approval_Box SHALL be used by the Duo_Relay email approval and the Group_Gate submission gate, and SHALL show the text to approve, a list of checks with one icon and one line each (read in full, nothing private, waiting for approval or approvals n/3), the Approval_Rule_Line, and two buttons of equal width. Exception: Group_Gate's submission gate is not yet the shared ApprovalBox (deferred).
2. VIS-19: THE Approval_Box SHALL label the Secondary_Button "Request changes" or "Reject" and the Primary_Button "Approve and send" or "Submit".
3. VIS-20: WHILE the viewport is 390x844, THE Duo_Relay approval of the email to Dana, including both buttons, SHALL fit within 860px of page height.
