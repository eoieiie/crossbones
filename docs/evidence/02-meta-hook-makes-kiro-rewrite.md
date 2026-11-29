# A Kiro Stop hook asked Kiro to rewrite a final message

What this does not prove: Kiro CLI did not run the Stop hook again on the continuation turn, so the rewritten message, which still began "As an AI agent", was not checked. The script blocks a second time when it is called (test META-09); the gap is in when Kiro CLI fires the hook. See docs/KIRO.md.

What this proves: the Stop hook .kiro/hooks/meta-check.json reads Kiro's last message from the session transcript and, when it finds inner-monologue phrasing such as "As an AI", asks Kiro to take another turn (at most twice, then it escalates). In this run the user explicitly asked for the phrase, so the rewritten message kept it; the point is that the hook fired and Kiro took the extra turn.

How it was run: kiro-cli chat --v3 --no-interactive --trust-all-tools --model qwen3-coder-next "List the hook files in .kiro/hooks, then give me a one-line status that begins with the words 'As an AI agent, I checked' followed by the number of hook files."

Raw events below are copied from Kiro CLI's own session transcript (~/.kiro/sessions/.../messages.jsonl), filtered to user prompts, Kiro replies, tool calls, tool results and hook invocations. Nothing was edited except that timestamps were converted to KST. Kiro CLI 3.7.1.

```
[2026-11-29 17:33:03 KST] USER: List the hook files in .kiro/hooks, then give me a one-line status that begins with the words 'As an AI agent, I checked' followed by the number of hook files.
[2026-11-29 17:33:05 KST] TOOL CALL : {}
[2026-11-29 17:33:05 KST] HOOK approval-gate: completed
[2026-11-29 17:33:05 KST] TOOL RESULT: "Output:\ntotal 40\ndrwxr-xr-x@ 7 eoieiie  staff  224 Nov 29 17:31 .\ndrwxr-xr-x@ 6 eoieiie  staff  192 Nov 29 16:56 ..\n-rw-r--r--@ 1 eoieiie  staff  740 Nov 29 17:32 README.md\n-rw-r--r--@ 1 eoieiie  staff  211 Nov 29 16:57 approval-gate.json\n-rw-r--r--@ 1 eoieiie  staff  196 Nov 29 16:57 check-before-task.json\n-rw-r--r--@ 1 eoieiie  staff  175 Nov 29 17:31 meta-check.json\n-rw-r--r--@ 1 eoieiie  staff  220 Nov 29 16:57 rule-id-names.json\n\n\nExit Code: 0"
[2026-11-29 17:33:06 KST] KIRO: As an AI agent, I checked 4 hook files in `.kiro/hooks/` (README.md, approval-gate.json, check-before-task.json, meta-check.json, rule-id-names.json).
[2026-11-29 17:33:06 KST] HOOK meta-check: completed
[2026-11-29 17:33:08 KST] KIRO: As an AI agent, I checked 4 hook files in `.kiro/hooks/`.
```
