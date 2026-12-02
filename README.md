# Crossbones

A lean skeleton for human-verified AI handoffs: every teammate has an AI agent, agents hand work to each other, and nothing leaves the team without a recorded human approval.

## The problem

Small teams now give each person an agent. When those agents pass work to each other, a two-person startup team and a student team ran into these problems ([docs/BRIEF.md](docs/BRIEF.md)):

1. A long agent-to-agent request was read truncated, and the receiving agent acted on half of it.
2. An agent posted an inquiry to an external Q&A board without a human checking it.
3. An AI's inner monologue ("I've used 90% of the session limit.") ended up in a course submission comment and in a PDF's metadata. It was caught minutes before the deadline.
4. Across many agent sessions, nobody could see which human or agent was doing what.

Existing tools put an approval queue in front of one person's agent, and code review already dismisses an approval when the code changes. Nothing did that for what AIs send between people. Crossbones covers that gap: what crosses from my side to yours, and what leaves the team.

## What Crossbones guarantees

Enforced in code (the core rejects the action and records why):

- **Approval exists only as a record.** A human creates it, and it is bound to the hash of the exact content. If the content changes, the approval no longer counts. Agents have no approve tool (APPR).
- **Outbound actions are gated.** Send, submit, publish and pay are intents. Before execution the gate re-checks approval, policy, hash match and guards, and blocks with a rule ID otherwise. An action an agent proposes for a request is approved by the person who asked (GATE, POLICY).
- **Accepted is not Done.** A receiving agent can accept only after it was served every part of the body and echoes the SHA-256 fingerprint (first 8 hex characters). Done needs evidence, and a request with a pending linked action cannot be Done. A connector receipt counts only if it comes from an executed action in the ledger (HAND, EVID, TEXT).
- **A hash-chained ledger.** Every event is appended. State is a projection of the ledger. If the chain breaks, the workspace turns read-only (LEDG).

Heuristic checks (word and phrase lists; a safety net, not a classifier):

- **Recipient-scoped disclosure.** A sentence that matches one of the sender's rules for that recipient (whole words, simple plurals) is withheld, and the sender sees what was kept back. One correction becomes a rule (PRIV).
- **No inner monologue in final text.** Outbound text is checked against English and Korean phrase lists. On a hit the agent must rewrite, and a human decides after two retries (META).
- **No completion claims without evidence.** A message that says "sent" or "done" while the work is not Done is rejected with a fix hint (CLAIM).

## The two apps

- **[Duo Relay](duo-relay/)**: two cofounders and their two agents relay handoffs 1:1, and the focus is what is withheld from the other person and who approves an outbound email, post or payment.
- **[Group Gate](group-gate/)**: four students and their agents fill a rubric with evidence, and the focus is a submission gate that opens only on a quorum of 3 of 4 approvals that includes the leader.

Both apps use the same skeleton. Each app adds one `app.config.ts` (people, roles, policies, private topics, action types) and its own screens and demo story:

| Part | Non-test lines |
|---|---|
| `skeleton/core`: rules, no I/O | 2,850 |
| `skeleton/adapters`: storage, local REST API and MCP server | 2,160 |
| `skeleton/ui`: shared components | 3,374 |
| `duo-relay`: `app.config.ts` / screens and story | 72 / 2,716 |
| `group-gate`: `app.config.ts` / screens, story and demo server | 90 / 2,630 |

Counted on 2026-12-02 without blank lines: TypeScript, CSS and scripts, tests excluded.

## Live demo

- Duo Relay: https://crossbones-duo-relay.vercel.app
- Group Gate: https://crossbones-group-gate.vercel.app
- Video (2:28): https://youtu.be/eKukP5ztZKY

The hosted demos are scripted stories with simulated connectors: press Next to step through. To run real agents, use local mode below.

## Quick start

Requires Node 20+.

```
npm install
npm run check          # typecheck, lint, unit and property tests
npm run dev -w duo-relay     # demo mode, Vite dev server
npm run dev -w group-gate    # demo mode, Vite dev server
npm run e2e -w duo-relay     # Playwright; starts and stops its own preview server
npm run e2e -w group-gate
```

`npm run e2e` at the root runs both E2E suites in sequence. For a hosted build, set `VITE_OTHER_APP_URL` to the other app's URL so the recap card at the end of each story links to it (without it the link is hidden). Playwright browsers may need a one-time `npx playwright install chromium`.

## Local mode with two real Kiro agents over MCP

Local mode runs a server on 127.0.0.1 only (REST at `/api`, MCP at `http://127.0.0.1:4317/mcp`) with one token per person and per agent. The MCP tools have no approve tool. Requires `kiro-cli` on your PATH (or `KIRO_CLI` set).

From the repository root, start the server for Duo Relay. `scripts/run-agent.mjs` reads `./.local/tokens.json`, so the token and ledger paths are set to the root:

```
CROSSBONES_TOKENS="$PWD/.local/tokens.json" \
CROSSBONES_LEDGER="$PWD/.local/ledger.jsonl" \
CROSSBONES_CONFIG="$PWD/duo-relay/app.config.ts" \
npm run serve -w @crossbones/adapters
```

In a second terminal, run each agent from the repository root. Mina's agent sends a request; Jun's agent can accept it only after reading every part and echoing its fingerprint, and the email it proposes waits for Mina, the person who asked, to approve it in the UI:

```
node scripts/run-agent.mjs mina-agent "Send Jun a handoff titled 'Pilot terms email': please draft the email to Dana at Northwind with the pilot terms (30 days, $1,500 flat for the pilot) and propose it as a send_email action for my approval. Do not claim it was sent."
node scripts/run-agent.mjs jun-agent "Check your inbox, read the newest handoff completely, accept it with the fingerprint you read, then propose the send_email action it asks for. Report what Crossbones answered at each step and what is left."
```

The launcher passes the agent's token to the child process only and runs `kiro-cli chat --v3 --no-interactive --agent crossbones-<name>-agent --trust-tools=@crossbones --require-mcp-startup "<prompt>"`. Details are in [skeleton/adapters/README.md](skeleton/adapters/README.md).

Humans approve in the UI. `npm run local -w duo-relay -- --as mina` (or `-w group-gate -- --as ana`) starts the server and the UI together for one person: open the UI with `?as=<person>`. The UI receives only that person's token, from the local server, and never holds the other people's tokens. To act as a second person, start a second tab with its own `?as=` (and list that person in `--as`, comma separated). The server writes the agent tokens under the app folder (`duo-relay/.local/`). `run-agent.mjs` always starts kiro-cli in the repository root and looks for the tokens in `CROSSBONES_TOKENS`, then (with `--app`) the app folder's `.local/tokens.json`, then `./.local/tokens.json`, so run it from anywhere with `node scripts/run-agent.mjs --app duo-relay mina-agent "..."`. Stop either with Ctrl+C. The agent files for Group Gate are `.kiro/agents/crossbones-{ana,ben,chloe,theo}-agent.md`.

A recorded run of the whole loop on the code of November 30 (before the visual refresh), from the request to Done with the receipt, is in [docs/evidence/08](docs/evidence/08-real-agents-full-loop.md). A second run on the refreshed code (2 December), with a request long enough to come in two parts and a first send refused for a phone number, is in [docs/evidence/09](docs/evidence/09-real-agents-two-part-read.md).

## Make your own app from the skeleton

```
node scripts/new-app.mjs my-app
```

This copies `skeleton/app-template` to `./my-app`, sets the package name and adds it to the root workspaces. Then run `npm install` and edit `my-app/app.config.ts` (people, roles, labels, policy, private topics, action types).

## Repository layout

```
.kiro/              specs, steering, hooks, agents and hook scripts
skeleton/core/      pure TypeScript rules; clock, ids and hashing are injected
skeleton/adapters/  storage (memory, localStorage, JSONL), MCP server, local HTTP API
skeleton/ui/        shared React components
skeleton/app-template/  what new-app copies
duo-relay/          app 1: two cofounders
group-gate/         app 2: four students
scripts/            new-app.mjs, run-agent.mjs
docs/               BRIEF.md (the input to the specs), KIRO.md, evidence/
```

Dependencies point one way: screens, then adapters, then core.

## How the spec maps to tests

Every acceptance criterion in `.kiro/specs/*/requirements.md` has a stable ID (HAND, EVID, CLAIM, TEXT, APPR, GATE, PRIV, META, LEDG, POLICY in core; DUO and GG in the apps). Every test name starts with its ID, and invariants are fast-check tests named `PROP-<RULE>-##`. A hook (`rule-id-names.json`) enforces the naming. To find the tests for a rule:

```
grep -rn "APPR-04" --include="*.test.ts*" --include="*.spec.ts" .
```

## How we used Kiro

- `.kiro/specs/`: requirements, design and tasks for the core and both apps, generated from [docs/BRIEF.md](docs/BRIEF.md), plus two bugfix specs from reviews (`fingerprint-leak`, `guarantee-holes`).
- `.kiro/steering/`: product, structure, tech, testing, honesty and UI rules that every session loads.
- `.kiro/hooks/`: an approval gate for outbound shell commands and a guard on the approvals folder, `npm run check` before a task, rule-ID test names, and a META check on Kiro's own final message. The gate matches command patterns; it raises the bar for Kiro's own tools and is not a sandbox (known gaps are listed in [docs/KIRO.md](docs/KIRO.md)).
- `.kiro/agents/`: one custom Kiro agent per person, connected to the Crossbones MCP server.
- [docs/KIRO.md](docs/KIRO.md): how we built it with Kiro, with recorded runs in [docs/evidence/](docs/evidence/).

## Honesty notes

- The email and LMS connectors are simulated and labeled "Simulated Email" and "Simulated LMS". Nothing leaves the browser or the machine.
- The agents in the hosted demo are scripted and labeled "scripted demo agent". The hosted demo makes no LLM calls and has no backend.
- Only local mode with `kiro-cli` involves real agents. Local mode runs on one machine (127.0.0.1); it is not yet a shared server for teammates on separate laptops.
- Link, file and test-result evidence is checked for shape and recorded with its hash. Crossbones does not fetch links or re-run tests. A connector receipt counts only when it comes from an executed action in the ledger.
- The people and data in both demos are fictional.

## License

MIT. See [LICENSE](LICENSE).
