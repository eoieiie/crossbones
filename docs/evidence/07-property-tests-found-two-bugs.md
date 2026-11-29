# Two property-based tests that found real bugs

What this proves: two fast-check properties failed on generated inputs that no hand-written example covered, and Kiro fixed the code, not the test.

1. `PROP-PARSE-01` (parse(print(events)) equals events) failed on its first generated case. The printer wrote fields in input order, so a round trip could change a ledger line, which a hash-chained ledger cannot afford. Kiro made the printer write one event per line with a fixed field order (LEDG-09), and the property passed.
2. `PROP-DUO-02` at the time, now `PROP-DUO-05` (a suggested rule phrase has one to four words and passes its own check), failed after 5 and then 56 generated sentences. The shrunk counterexample was the sentence `Aa 'b,`: punctuation attached to a word made the suggester propose a phrase that its own validator rejected. Kiro changed the suggester in `duo-relay/src/phrase.ts`.

How it was run: Kiro CLI 3.7.1, headless, while executing spec tasks. Raw lines below are copied from Kiro CLI's own session transcripts, filtered to the failing test output, the fix and the green run. Long tool output is cut with " …". Timestamps are KST, and the local repository path is shown as <repo>.

## PROP-PARSE-01 (2026-11-29)

```
[2026-11-29 22:23:29 KST] TEST OUTPUT:
 FAIL  skeleton/core/src/parser.test.ts > PARSE: JSONL > PROP-PARSE-01: parse(print(events)) equals events
Error: Property failed after 1 tests
{ seed: 1483153285, path: "0:1:0:0:0:1:1:1:1 …" }
Counterexample: [[{"type":"HandoffCreated","timestamp":0,"actorId":" ", …}]]
[2026-11-29 22:23:36 KST] TOOL CALL execute_bash: {"command":"cd <repo>/skeleton/core/src && python3 - <<'E'\ns=open('ledger.ts').read()\na=s.index(\"/** LEDG-09 */\")\nb=s.index(\"// ---- Event drafts\")\ns=s[:a]+\"\"\"/** LEDG-09: one event per line with a fixed field order, so printing is canon …
[2026-11-29 22:23:43 KST] TOOL RESULT: Output:
 ✓ skeleton/core/src/interfaces.test.ts (3 tests) 3ms
 ✓ skeleton/core/src/guards/private-topics.test.ts (5 tests) 3ms
 ✓ skeleton/core/src/parser.test.ts (6 tests) 218ms
 ✓ skeleton/core/src/index.test.ts (1 test) 4ms
 ✓ .kiro/scripts/__tests__/approval-gate.test.ts (16 tests) 1843ms

 Test …
```

## PROP-DUO-02 (2026-11-30)

```
[2026-11-30 01:26:09 KST] TOOL RESULT: Output:
duo-relay/src/polish.test.tsx(363,29): error TS2339: Property 'ok' does not exist on type '{ readOnly: boolean; brokenIndex: number | null; message: string; }'.
   × DUO-38: a learned rule stores a short phrase > PROP-DUO-02: a suggestion has one to four words and passes its own check 14ms
G …
[2026-11-30 01:26:21 KST] TOOL CALL execute_bash: {"command":"cd <repo>/duo-relay && python3 - <<'EOF'\np='src/phrase.ts'\ns=open(p).read()\na=s.index(\"  const best =\")\nb=s.index(\"/** The phrase must\")\ns=s[:a]+\"\"\"  const best = runs.reduce<string[]>((a, b) => (b.length > a.length ? b : a) …
[2026-11-30 01:26:25 KST] TOOL RESULT: Output:
   × DUO-38: a learned rule stores a short phrase > PROP-DUO-02: a suggestion has one to four words and passes its own check 24ms
Got AssertionError: expected 'Use words that appear in the sentence.' to be null
Hint: Enable verbose mode in order to have the list of all failing values encount …
[2026-11-30 01:26:28 KST] TOOL CALL execute_bash: {"command":"cd <repo> && npx vitest run duo-relay/src/polish.test.tsx -t PROP-DUO-02 2>&1 | grep -E \"Counterexample\" -A3"}
[2026-11-30 01:26:29 KST] TOOL RESULT: Output:
Counterexample: ["Aa 'b,"]
Shrunk 12 time(s)
Got AssertionError: expected 'Use words that appear in the sentence.' to be null
    at <repo>/duo-relay/src/polish.test.tsx:93:47
--
Counterexample: ["Aa 'b,"]
Shrunk 12 time(s)
Got AssertionErr …
```
