# Seven guarantee holes, each with a failing test before the fix

What this proves: an independent review found seven ways around the core guarantees. Each was written up in the bugfix spec `.kiro/specs/guarantee-holes/` and got an exploration test first. All of them failed on the unfixed code in one run, before Kiro changed any source file. The fix landed in the commit "fix(core,adapters,apps): guarantee-holes bugfix spec closes seven bypasses".

How it was run: Kiro CLI 3.7.1 in headless mode (`kiro-cli chat --v3 --no-interactive --model auto`), working through task 1 of `.kiro/specs/guarantee-holes/tasks.md` ("These tests MUST FAIL on unfixed code").

| Hole (from bugfix.md) | Tests that failed first |
|---|---|
| 1. Accept after a partial read | TEXT-15, TEXT-16, TEXT-17 |
| 2. A rejected action could still run | GATE-19, GATE-20, GATE-21 |
| 3. Anyone could undo anyone's event | HAND-12, APPR-13, PRIV-23 |
| 4. Withheld text reachable through the API, every token in the local UI | PRIV-24, PRIV-25, HTTP-09, AUTH-06, AUTH-07, AUTH-08 |
| 5. Any test result or receipt counted as evidence | EVID-10, EVID-11 |
| 6. Wrong actor in the ledger, owner policy read from the first person | GATE-22, GATE-23, GATE-24, POLICY-08 |
| 7. A progress report was treated as a false completion claim | CLAIM-06 |

The test run below is copied from Kiro CLI's own session transcript (`~/.kiro/sessions/.../messages.jsonl`), result at 2026-11-30 02:31:19 KST, filtered to the failing test lines. Nothing else was edited.

```
× CLAIM-06, CLAIM-07: progress reports versus claims > CLAIM-06: a progress report with a left list is not a completion claim
× EVID-10: a test result is evidence only when it passed > EVID-10: test_result with a non-zero exit code is not evidence
× TEXT-15 to TEXT-17: accept needs a full read (hole 1) > TEXT-15: accept after reading only the last part is rejected
× TEXT-15 to TEXT-17: accept needs a full read (hole 1) > TEXT-16: accept without any read is rejected for an agent, single part body counts once read
× TEXT-15 to TEXT-17: accept needs a full read (hole 1) > TEXT-17: first serve of a part appends one BodyPartServed event without body text
× GATE-19 to GATE-21: a rejection is final for its hash (hole 2) > GATE-19: a rejected action is not executed even with valid approvals
× GATE-19 to GATE-21: a rejection is final for its hash (hole 2) > GATE-20: revising a rejected action allows approval and execution again
× GATE-19 to GATE-21: a rejection is final for its hash (hole 2) > GATE-21: status is approved once approvals satisfy the policy, and a failed gate check does not change it
× HAND-12, APPR-13, PRIV-23: undo only your own events (hole 3) > HAND-12: a human cannot undo another actor event
× HAND-12, APPR-13, PRIV-23: undo only your own events (hole 3) > APPR-13: a human cannot undo another person approval
× HAND-12, APPR-13, PRIV-23: undo only your own events (hole 3) > PRIV-23: a human cannot undo another owner disclosure rule through generic undo
× EVID-11: a connector receipt must come from an executed action of that handoff (hole 5) > EVID-11: connector_receipt without a matching ActionExecuted for that handoff is not evidence
× EVID-11: a connector receipt must come from an executed action of that handoff (hole 5) > EVID-10: a failing test run does not complete a handoff
× GATE-22 to GATE-24, POLICY-08: real actor and real owner (hole 6) > GATE-22: ActionProposed records the proposing agent as actor
× GATE-22 to GATE-24, POLICY-08: real actor and real owner (hole 6) > GATE-23: ActionExecuted records the executing human as actor
× GATE-22 to GATE-24, POLICY-08: real actor and real owner (hole 6) > GATE-24: rejection, revision and blocked attempts record the human who did them
× GATE-22 to GATE-24, POLICY-08: real actor and real owner (hole 6) > POLICY-08: owner policy resolves to the human owner of the proposing agent, not people[0]
× AUTH-06, AUTH-07: session exchange > AUTH-06: session exchange returns only the allowed person token
× AUTH-06, AUTH-07: session exchange > AUTH-07: session exchange refuses a non-loopback socket address
× AUTH-08: local scripts keep tokens out of the UI bundle > AUTH-08: duo-relay scripts/local.mjs does not set VITE_CROSSBONES_TOKENS
× AUTH-08: local scripts keep tokens out of the UI bundle > AUTH-08: group-gate scripts/local.mjs does not set VITE_CROSSBONES_TOKENS
× AUTH-08: local scripts keep tokens out of the UI bundle > AUTH-08: skeleton/app-template scripts/local.mjs does not set VITE_CROSSBONES_TOKENS
× PRIV-24, PRIV-25, HTTP-09: the server filters withheld text per viewer > PRIV-24: state for a recipient has no withheld entries or rules of the owner
× PRIV-24, PRIV-25, HTTP-09: the server filters withheld text per viewer > PRIV-25: ledger for a recipient has redacted PassageWithheld and RuleLearned payloads
× PRIV-24, PRIV-25, HTTP-09: the server filters withheld text per viewer > HTTP-09: ledger verify reports the same result for every viewer
```

After the fix, the same tests pass with the rest of the suite (`npm run check`: 650 tests at the fix commit, all green; both E2E suites green).
