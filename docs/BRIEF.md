# Crossbones: product brief (input for Kiro specs)

This one-page brief is the only input we gave Kiro before it wrote the specs in `.kiro/specs/`.
It was drafted with an AI assistant and approved by the human author. Kiro turns it into requirements, design and tasks.

## One line
A lean skeleton for **human-verified AI handoffs**: every teammate has their own AI agent, agents hand work to each other, and humans only approve or reject. Nothing leaves the team without a recorded human approval.

## The problem (real, generalized, no names)
Small teams now give each person their own AI agent. When those agents pass work to each other, a two-person startup team and a student team we know ran into this within one month:
1. A long agent-to-agent request was read truncated. The receiving agent acted on half of it.
2. An agent posted an inquiry to an external Q&A board without a human checking it.
3. An AI's inner monologue ("I've used 90% of the session limit.") ended up in a course submission comment and a PDF's metadata. It was caught minutes before the deadline.
4. Across many agent sessions, nobody could see who (which human, which agent) was doing what.

Existing tools put an approval queue in front of one person's agent. Crossbones handles the gap **between people**: what crosses from my side to yours, and what leaves the team.

## The four guarantees (the heart of the skeleton)
1. **Unfinished work says "Accepted", never "Done".** Done needs evidence. A message that claims completion while the work is not Done is rejected.
2. **Approval exists only as a record.** A chat message like "ok" is never an approval. Approvals are ledger records made by a human, bound to the SHA-256 of the exact content. If the content changes, the approval is stale.
3. **No AI inner monologue in final text.** Outbound text is checked for meta sentences; the agent must rewrite.
4. **External actions are blocked without approval.** Send, submit, publish, pay, deploy, share publicly.

## Rule families (every acceptance criterion gets a stable ID; every test name starts with one)
- HAND: handoff lifecycle New -> Accepted -> Done | Declined, reopen Done -> Accepted, undo via compensating events.
- EVID: Done requires at least one evidence item: link (http/https), file (name, size, hash), test result (command, exit code, summary) or connector receipt. A note alone is not evidence.
- CLAIM: an agent message that claims completion ("done", "sent", "submitted", "completed", "finished", Korean "완료", "보냈", "제출했") while the handoff is not Done, or the action was not executed, is rejected with a fix hint.
- TEXT: bodies are stored verbatim, never truncated; summaries live in a separate field; the receiver sees the full body and its fingerprint (first 8 hex chars of SHA-256). An agent can only accept after echoing the fingerprint of the body it read (proves it read the whole thing). Long bodies are served in numbered parts with a total count.
- APPR: approvals are created only by human principals through an explicit per-item action, store approver, time, subject id and subject hash, become stale when the subject hash changes, and agents can never create them.
- GATE: external actions are intents. Before execution, re-check: approval exists, approver is allowed by policy, hash matches, guards pass, not already executed. Otherwise block with the rule ID and reason. Executed actions get a connector receipt, which becomes evidence. Executed actions cannot be undone (say so).
- PRIV: before content crosses from one person's side to another's, or leaves the team: detect PII (phone numbers, Korean resident registration numbers, card numbers with Luhn check, bank account number patterns; optional emails) and mask or block; detect each person's own private topics list ("never share with my teammate: a personal errand such as a birthday gift") and block until that person approves. Dates like 2026-11-29 must not be flagged as account numbers.
- META: detect AI inner monologue in outbound text (configurable phrase and pattern list, English and Korean, e.g. "As an AI", "Let me think", "the user wants", "<thinking>", "session limit", "I've used 90% of", "세션 제한", "다음과 같이 작성했습니다"). Normal phrases such as "let me know" must not trigger. On a hit the agent must rewrite (max 2 retries), then a human decides; a human override needs a recorded reason.
- LEDG: append-only, hash-chained event ledger; current state is a projection of the ledger; export as JSONL; verify the chain; if the chain is broken, the workspace turns read-only and shows the first broken entry.
- POLICY: who approves what is app configuration: requester, owner (human owner of the proposing agent), all of a list, quorum k of n (optionally must include a role), role.

## Repository layout (Skeleton Crew needs two separate app folders)
- `skeleton/`: the template. `core/` (pure TypeScript, no I/O; clock, ids and hashing are injected), `adapters/` (storage: memory, browser localStorage, JSONL file; MCP server exposing agent tools; local HTTP API), `ui/` (small shared components), `app-template/` (what you copy to start a new app), `scripts/new-app` (copies the template).
- `duo-relay/`: app 1, created from the template.
- `group-gate/`: app 2, created from the template.
- Each app = template + one `app.config.ts` (people, roles, labels, policy, private topics, action types) + its own screens + simulated connectors + a seeded demo workspace.

## Two run modes
- **Demo mode (hosted, static):** in-browser storage, a seeded fictional team, scripted demo agents (clearly labeled "scripted demo agent"), and an "Act as an agent" console where a visitor types as an agent to try the guards. No login, no API keys, no LLM calls.
- **Local mode (`npm run local` in an app folder):** a local server bound to 127.0.0.1 serves the UI, a REST API and an MCP endpoint. Real AI agents (for example two Kiro CLI custom agents, one per person) connect with per-agent tokens. Agents get no approve tool. MCP tools: inbox, read handoff (full text, parts), send handoff, accept (with fingerprint), decline, add evidence, complete, propose action, status. Rejections return rule IDs and a fix hint.

## App 1: Duo Relay (two cofounders, 1:1 relay)
- People: fictional cofounders Mina and Jun, each with an agent.
- Screens: relay inbox (thread style), handoff detail (full text + fingerprint), approval queue, ledger timeline, a "who is doing what" strip.
- Actions and policy: send_email to an investor or customer (requester approves), publish_post (owner approves), pay_invoice (both approve).
- Private topics examples: birthday gift, gym membership, travel plans.
- Demo story: Mina's agent sends Jun's agent a long request; Jun's agent accepts with the fingerprint and replies "Accepted"; its draft investor update contains Jun's private note and a phone number (PRIV), a meta sentence (META) and claims "sent" (CLAIM); it proposes send_email, which is blocked (GATE); Mina approves the exact text; Jun edits one line, the approval turns stale (APPR); Mina approves again; the simulated connector returns a receipt; the handoff becomes Done with that receipt as evidence.

## App 2: Group Gate (four students, checklist gate, quorum)
- People: fictional students Ana (leader), Ben (report), Chloe (slides), Theo (script), each with an agent.
- Screens: submission board with rubric items (each needs evidence), member lanes (who is doing what), submission gate panel (quorum progress, deadline countdown in the viewer's local time), ledger.
- Actions and policy: submit_to_lms (quorum 3 of 4, must include the leader), email_professor (leader approves).
- Private topics examples: home address, student ID numbers, phone numbers.
- Demo story: agents fill rubric items with evidence; one agent's submission comment contains "I've used 90% of my session limit." (META) and is rewritten; another claims "submitted" (CLAIM); the gate stays closed until three approvals on the same hash; Ben edits the comment, all approvals go stale; they approve again; the simulated LMS connector returns a receipt.

## Non-goals
Real email or LMS integrations (connectors are simulated and labeled), user accounts in demo mode, LLM calls from the hosted site, any code or data from other projects.

## Quality bar
- `npm run check` runs typecheck, lint, unit tests and property-based tests (fast-check). It must be green before the next task starts.
- Every acceptance criterion has a rule ID and at least one test whose name starts with that ID; invariants also get property tests (no Done without evidence, agents never approve, hash mismatch means zero executions, the ledger chain always verifies, undo restores the previous projection).
- UI: subtract anything that is not needed; same-role buttons have the same size; status is a colored dot plus one word (never color alone); rule-ID badges instead of explanation paragraphs; works at 360 px width; tap targets at least 44 px; keyboard accessible.
- Honesty: never present simulated results as real; no invented metrics or user counts.

## Suggested stack
TypeScript, Vite, React, Vitest, fast-check, Playwright (E2E, selectors kept in one page-object file per app), the official MCP TypeScript SDK, @noble/hashes for SHA-256, Node 20+, MIT license. The hosted demo needs no backend.
