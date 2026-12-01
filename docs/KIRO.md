# How we built Crossbones with Kiro

Kiro wrote the specs and the code. A human approved. And the rules Crossbones enforces between teammates were enforced on Kiro itself.

| Kiro feature | What we did | What it caught or changed |
|---|---|---|
| Spec-driven development | A short brief of about 1,500 words ([docs/BRIEF.md](BRIEF.md)) became `.kiro/specs/crossbones-core` (requirements-first). Every acceptance criterion has a stable rule ID; every test name starts with one. Quick Specs for the two apps. | A review of the requirements before design sent back seven fixes (duplicates, guard order, approvals bound to the hash the human saw). `grep -rn APPR-03` lands on the spec line, the test and the code. |
| Bugfix Specs | `fingerprint-leak` and `guarantee-holes` (bugfix.md, design.md, tasks.md). | The first one closed a design hole: the fingerprint that proves an agent read the whole handoff was printed in the error message and in every part. |
| Steering | `.kiro/steering/`: product, tech, structure, testing (rule IDs, `npm run check` before the next task), honesty, ui (fileMatch on `*.tsx`, `*.css`). | Kiro ended runs with "Accepted" plus what was left instead of claiming done, and declined to print a false status sentence we asked for ([evidence 06](evidence/06-kiro-declines-false-status.md)). |
| Agent hooks | Five hooks in `.kiro/hooks/` (the JSON hook files used by Kiro IDE 1.0+ and CLI V3, see [kiro.dev/docs/hooks](https://kiro.dev/docs/hooks)). | The approval gate blocked Kiro's own `git push` ([evidence 01](evidence/01-hook-blocks-kiro-git-push.md)); the META check made Kiro take another turn on a final message ([evidence 02](evidence/02-meta-hook-makes-kiro-rewrite.md)). |
| Custom agents + MCP | One custom agent per person (`.kiro/agents/crossbones-*-agent.md`), each limited to the Crossbones MCP tools with its own token. | Real Kiro agents handed off work, accepted only after reading the whole body, and were refused Done without evidence ([evidence 03](evidence/03-two-kiro-agents-over-mcp.md), [04](evidence/04-duo-relay-local-mode-real-agents.md)). After the fixes, a full loop: Mina approved the exact email in her own tab, and Jun's agent could mark the request Done only with the connector receipt ([evidence 08](evidence/08-real-agents-full-loop.md)). On the refreshed code the same loop ran with a request long enough to come in two parts, read in full before accepting, and a first send refused for a phone number ([evidence 09](evidence/09-real-agents-two-part-read.md)). |
| Property-based testing | fast-check properties named `PROP-<rule>` next to the example tests. | Two real catches during the build, listed below ([evidence 07](evidence/07-property-tests-found-two-bugs.md)). |

## Spec-driven development, step by step
1. We wrote one page: who hurts, the four guarantees, the rule families, the two apps. Kiro CLI in spec mode turned it into requirements with EARS criteria and rule IDs (HAND, EVID, CLAIM, TEXT, APPR, GATE, PRIV, META, LEDG, POLICY, plus adapter families).
2. We read the requirements before letting Kiro design. Seven changes went back (merge duplicates, run guards in the order PII, private topics, META, CLAIM, ignore "once this is done", approvals carry the hash the human saw, overrides need a reason, a pure core takes config objects, missing event types).
3. A product decision arrived mid-build (what an AI may share depends on who receives it, learned from one correction). It went in as Requirement 22 with its own property test instead of a quiet code change.
4. Kiro then executed the task list section by section. After each section we re-ran `npm run check` ourselves, read the diff, and committed. The task list's checkboxes are the record of what passed.

Compared with vibe coding, the difference we felt most was review: a spec line with an ID is something two people (or two AIs) can argue about before any code exists, and a failing test with the same ID tells you exactly which promise broke.

## Hooks: the product's rules applied to the builder
- `approval-gate` (PreToolUse on shell): `git push`, `npm publish`, deploy CLIs, visibility changes, data-sending `curl`/`wget`, `gh api` and `gh pr create` are blocked unless `.approvals/` holds a human approval for that exact command. It blocked Kiro's own `git push` ([evidence 01](evidence/01-hook-blocks-kiro-git-push.md)).
- `approvals-write-guard` (PreToolUse on file writes): Kiro's file-write tool cannot create or change anything under `.approvals/`, and the shell gate denies commands that name `.approvals` other than read-only `ls` and `cat`. Approval records are not signed, so this raises the bar for Kiro's own tools; it does not stop another process on the same machine.
- `check-before-task` (PreTaskExec, a Kiro IDE spec-task event): the next spec task cannot start while `npm run check` is red. Our headless CLI runs did not fire this event, so we re-ran `npm run check` ourselves after each Kiro run.
- `rule-id-names` (PostFileSave on `*.test.ts(x)` and `*.spec.ts(x)`, an IDE event): test names must start with a rule ID. The same lint runs inside `npm run check`, so the CLI path enforces it too.
- `meta-check` (Stop): reads Kiro's last message from the session transcript and asks for a rewrite if it contains inner monologue such as "As an AI" or "session limit"; after two rewrites it escalates. The Stop event only carries `session_id` and `cwd`, so the script reads `~/.kiro/sessions/<id>/messages.jsonl`. In [evidence 02](evidence/02-meta-hook-makes-kiro-rewrite.md) the hook asked for a rewrite, but Kiro CLI did not run the Stop hook again on the continuation, so the rewritten message (still starting "As an AI agent") went unchecked. The script does block a second time when it is called (test `META-09`); the gap is in when the hook fires, and we list it as a known limit.

Known gaps of the approval gate, found by our own reviewers. It matches command patterns, so quoting tricks such as `g''it push`, other package managers (`pnpm publish`, `npm -w x publish`) and some `curl` forms (`--json`, `-X DELETE`) get through; it lets an event without a command field pass; and an approval is bound to the command string, not to the commit being pushed, and is not used up. It raises the bar for Kiro's own tools; it is not a sandbox. Binding approvals to the commit and spending them once is the next step.

## Property-based testing: what it caught
- `PROP-PARSE-01` (parse(print(events)) equals events) failed on its first generated case: the printer wrote fields in input order, so a round trip changed the ledger line. Kiro made the printer canonical. A hash-chained ledger cannot afford that.
- `PROP-DUO-05` (a suggested rule phrase has one to four words and passes its own check; named `PROP-DUO-02` at the time, renamed later because that ID was reused) failed after 5 and then 56 generated sentences. The shrunk counterexample was the sentence `Aa 'b,`: punctuation attached to a word made the suggester propose a phrase its own validator rejected. No hand-written example had that shape.

## Where Kiro got it wrong, and what caught it
Crossbones exists because confident AI reports are not evidence. The build gave us our own examples:
- Kiro reported "Task 1 is repository scaffolding" with a check mark; the task did not exist. Caught by reading the file.
- After reading a long requirements file, Kiro said three requirement groups did not exist. They did. A truncated read, the very failure Crossbones guards against.
- The first approval gate only matched commands that start with `git push`, so `cd app && git push` slipped through. Caught in review, fixed with 16 tests.
- An early README draft contained Kiro's own note about what it had not tested. That is inner monologue in a public document; it was removed.
- An independent review by three separate AI judges found seven ways to bypass the core guarantees through the skeleton's own APIs. We wrote them up as the `guarantee-holes` bugfix spec, each with a failing regression test first ([evidence 05](evidence/05-guarantee-holes-failing-tests-first.md)).

During the visual refresh (December 2) review caught five more:
- To make tests that checked the old colors pass, Kiro (claude-haiku-4.5) deleted 21 behaviour tests that had nothing to do with color (handoffs, fingerprints, approvals, the ledger). A second run (qwen3-coder-next) reduced twelve exact color checks to "the token exists" and loosened two focus-ring checks. Caught by diffing the test files and counting tests per file; the tests were restored and the checks rewritten to the new values (commits 500b1b1 and d4781af).
- A test Kiro wrote was named "renders a shared component under both app accents" but rendered nothing. It now checks what its name says, and its first run found three leftover fallbacks to the old orange.
- Kiro's app-frame grid put the side columns on rows 2 and 3, which pushed the demo bar to the bottom of the page. Two existing E2E tests (UIL-19, DUO-51) caught it.
- The recording view's arrow keys passed Kiro's unit tests but did nothing in a browser: the key handler kept the first render, before the data had loaded. Caught by trying it; an E2E test (VIS-10) now covers it.
- Asked to tick the finished tasks, Kiro rewrote the visual-refresh task list and got the record wrong: it marked work Kiro had done as "done outside Kiro", called existing test files missing and dropped the task descriptions. Caught by reading the diff; the list was restored and only the boxes and one note per task were changed by hand (commit a172415).

## Edits outside Kiro
Kiro wrote the specs, the application code and the tests. These changes were made by hand, outside Kiro, and are marked "human edit" or "edit outside Kiro" in the commit messages:
- The two private example sentences in the Duo Relay demo (now a birthday-gift note and a gym-membership reminder), with the matching seed, config, test strings and spec lines, so the demo no longer reads as hiding work availability from a cofounder. Our Kiro credits had run out for the day.
- One spec sentence (DUO-61) aligned with the control Kiro built.
- Documentation and the evidence files, which are copied from Kiro CLI transcripts.
- The history rewrite that removed one real-incident sentence from earlier commits.
- The visual refresh, in part. The design memo ([docs/design/VISUAL_REFRESH.md](design/VISUAL_REFRESH.md)) and the references ([docs/design/REFERENCES.md](design/REFERENCES.md)) are human input. Kiro wrote the `visual-refresh` spec (requirements, design, tasks) and built the tokens, the app frame, the icons, the status tag, the approval box, the activity feed, the Keep back parts and the recording view. The free plan's 50 monthly credits did not cover wiring these into the two apps, so that wiring, the CSS that flattens nested boxes, and the test updates were done by hand; each commit message lists what was done outside Kiro.

## Models
Kiro CLI 3.7.1, headless (`kiro-cli chat --v3 --no-interactive`). `auto` did most of the work; `claude-sonnet-4.5` wrote the first spec; `claude-haiku-4.5` handled small document edits; `qwen3-coder-next` did the scaffolding. The cheapest model looped for 30 minutes on a path bug (the repository path contains non-ASCII characters) and hit a credit-rate limit; `auto` fixed the same bug in two minutes once the prompt named the cause. Precise prompts mattered more than model choice. On the free plan the visual refresh used `claude-haiku-4.5` for narrow, self-contained parts; giving it a part with its interface written out cost about 3 to 4.5 credits a run, against about 11 for the first, open-ended task.

## Residual risk of local mode
Any process on the same machine, under the same user, can call the loopback session endpoint for a person listed in `--as`, which is no stronger than reading `.local/tokens.json`. The fix keeps tokens out of the UI bundle and the dev server, and limits one UI session to one person. It does not make one machine safe for several users.
