# Kiro hooks

This directory contains hook files that Kiro executes during its operation. There are five.

## Hooks

| Hook | Trigger | Enforcement |
|------|---------|-------------|
| `approval-gate.json` | PreToolUse, matcher shell | DEV-01, HOOK-02: blocks outbound commands (`git push`, `npm publish`, deploy CLIs, visibility changes, data-sending `curl`/`wget`, `gh api`, `gh pr create`) unless a human approval record exists for that exact command. HOOK-04, HOOK-05: denies any shell command that names `.approvals`, whether or not an approval exists, except read-only `ls` and `cat` (this also covers `python3 -c`, `node -e`, `sed -i`, `dd`, `>`, `tee`, `cp`, `mv`, `touch`, `ln`). |
| `approvals-write-guard.json` | PreToolUse, matcher write | HOOK-03: denies any write by Kiro's file-write tools to a path under `.approvals/`, so only a human creates approval records. |
| `check-before-task.json` | PreTaskExec | Blocks the start of a spec task while `npm run check` is red. |
| `rule-id-names.json` | PostFileSave on `*.test.ts`, `*.test.tsx`, `*.spec.ts` and `*.spec.tsx` | Flags any test whose name does not start with a rule ID (for example `HAND-01:` or `PROP-LEDG-01`). The same lint runs in `npm run check`. |
| `meta-check.json` | Stop | DEV-04: blocks Kiro's final message with a rewrite request when it contains AI inner monologue; after 2 rewrites it escalates to `.local/hook-events/meta-escalations.jsonl`. |

Approval records are not signed. The hooks raise the bar for Kiro's own tools; they do not stop another process on the same machine.

## How a human approves a command

The denial message does not print a file name. A human creates the record in their own terminal, outside the agent session: a JSON file with `approvedBy`, `command` (the exact command string) and `approvedAt`, saved in `.approvals/` as the first 16 hex characters of the SHA-256 of that command, plus `.json`.
