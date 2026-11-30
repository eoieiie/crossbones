# Design references

We looked at these open design systems and products while removing the "generated" look from Crossbones. We take principles only. We do not copy logos, icons, illustrations, fonts or brand colors; the icons in Crossbones are drawn for this project. If open-source CSS or icons are ever used directly, their license is named here.

| Reference | Principles we take | Where we read it | License |
|---|---|---|---|
| GitHub pull request reviews and Primer | 1. An approval belongs to the exact version that was reviewed: when the diff changes, the approving review is dismissed as stale and the work must be approved again. This is the same rule as "Changed after approval". 2. Each status has one fixed label and icon (Primer StateLabel), so state reads the same everywhere. | [About protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), [Primer StateLabel](https://primer.style/product/components/state-label/) | Primer CSS, Primer Primitives and Octicons: MIT. None of their files are used. |
| GOV.UK Design System | 1. "Check answers" before sending: a summary list of what will go out, a button that says exactly what it does ("Accept and send"), and a two-thirds-width column so lines stay readable. 2. An error summary at the top that links to each problem and uses the same words as the message next to the item. | [Check answers](https://design-system.service.gov.uk/patterns/check-answers/), [Error summary](https://design-system.service.gov.uk/components/error-summary/) | GOV.UK Frontend: MIT. The GOV.UK brand, crown and typeface are not used. |
| Atlassian Design System | A status label (lozenge) is only for a meaningful attribute such as workflow status or a permission like "Private"; descriptive metadata is plain text, not a label. Never rely on color alone; use sentence case and short labels. | [Lozenge usage](https://atlassian.design/components/lozenge/usage) | @atlaskit/lozenge and @atlaskit/tokens: Apache-2.0. Not used. |
| IBM Carbon | Four notification statuses, each with one color and one icon; inline notifications sit next to the item they concern; the body does not repeat the title and says what to do next. | [Notification usage](https://carbondesignsystem.com/components/notification/usage/) | Carbon: Apache-2.0. Not used. |
| Linear (product, not open source) | A fixed app frame with a left navigation (Inbox, Reviews) and a quiet one-line activity log ("who did what · when"); work done by an agent says on whose behalf it was done. | [linear.app](https://linear.app/) (public product page) | Proprietary. Principles only, no assets. |

House rules that sit on top of these:
1. Remove before adding: cut every element and sentence that is not needed.
2. Buttons with the same role have the same size, whatever their label length.
3. Prefer a clear icon to a sentence; add a short label only where the icon is ambiguous.
4. Emphasize with one accent color and lines, not with explanatory text.
