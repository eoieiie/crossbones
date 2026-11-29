# Kiro hooks

This directory contains hook files that Kiro executes during its operation.

## Hooks

| Hook | Trigger | Enforcement |
|------|---------|-------------|
| `approval-gate.json` | PreToolUse (shell) | Blocks outbound commands (git push, npm publish, etc.) without recorded human approval |
| `approval-gate.json` (HOOK-04) | PreToolUse (shell) | Blocks shell commands that write into `.approvals/` (`>`, `>>`, `tee`, `cp`, `mv`, `touch`, `ln`), since the file-write hook does not see shell redirects |
| `check-before-task.json` | PreTaskExec | Requires `npm run check` to pass before starting a task |
| `rule-id-names.json` | PostFileSave (*.test.ts) | Ensures test names start with a rule ID (e.g., `HAND-01:` or `PROP-LEDG-01`) |
| `meta-check.json` | Stop | Checks Kiro's final message for AI inner monologue (DEV-04). Blocks with a rewrite request on a hit; escalates to `.local/hook-events/meta-escalations.jsonl` after 2 rewrites |
