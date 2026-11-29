---
inclusion: always
description: Product purpose, users, guarantees, rule families, non-goals
---

# Crossbones: Product

A lean skeleton for **human-verified AI handoffs**: every teammate has their own AI agent, agents hand work to each other, and humans only approve or reject. Nothing leaves the team without a recorded human approval.

## Users
- Two-founder startups: each founder gets an agent; handoffs are relayed between them.
- Student group projects: 3–4 students per group; agents coordinate work and guard submissions.

## The Four Guarantees
1. **Unfinished work says "Accepted", never "Done".** Done requires evidence. A claim of completion without proof is rejected.
2. **Approval exists as a ledger record.** Human-made, bound to the content hash. If content changes, approval is stale.
3. **No AI inner monologue in final text.** Outbound text is checked for meta-language. The agent must rewrite.
4. **External actions require approval.** Send, submit, publish, pay, deploy, share publicly—all blocked without a recorded human decision.

## Rule Families
- **HAND:** Handoff lifecycle (New → Accepted → Done | Declined; reopen or undo via compensating events).
- **EVID:** Done requires at least one evidence item (link, file hash, test result, connector receipt). Notes alone don't count.
- **CLAIM:** Messages claiming completion while handoff is not Done are rejected with a fix hint.
- **TEXT:** Bodies are stored verbatim, never truncated. Receiver sees full body and its SHA-256 fingerprint (first 8 hex chars).
- **APPR:** Approvals created only by humans, store approver/time/subject-hash. Become stale if subject changes. Agents never approve.
- **GATE:** External actions are intents. Before execution: check approval exists, approver allowed by policy, hash matches, guards pass, not already executed.
- **PRIV:** Detect PII (phone, ID numbers, card numbers, bank patterns) and mask. Detect each person's private topics list and block until they approve.
- **META:** Detect AI inner monologue (English and Korean phrase lists). On hit, agent rewrites (max 2 retries); human decides after.
- **LEDG:** Append-only, hash-chained event ledger. If chain breaks, workspace turns read-only.
- **POLICY:** Configuration: who approves what (requester, owner, list, quorum k of n, role).

## Non-Goals
Real email or LMS integrations. User accounts in demo mode. LLM calls from hosted site. Code or data from other projects.
