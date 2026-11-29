# Fingerprint Leak Bugfix Design

## Overview

The body fingerprint (first 8 hex characters of the body SHA-256) proves that an agent read the whole body before accepting a handoff. Today three paths hand the fingerprint to an agent before the body has been fully delivered: the TEXT-08 error hint in `acceptHandoff` echoes the expected value, every part of a multi-part read carries the fingerprint (TEXT-05 as originally written), and a single-part read returns it as a field beside the body (TEXT-03 as originally written). An agent that read only part 1, or whose output was truncated, can still obtain the value and accept.

The fix makes disclosure depend on having delivered the complete body:

- Single-part read: the fingerprint is a trailer line after the body text (TEXT-03).
- Multi-part read: the fingerprint appears only in part n of n (TEXT-05).
- Mismatch error: never contains the expected fingerprint or a prefix of it, and tells the agent to read all parts again (TEXT-08).
- Ledger record of a verification attempt: does not contain the expected fingerprint (TEXT-10).

The `crossbones-core` requirements for TEXT-03, TEXT-05 and TEXT-08 already state the corrected wording. This design changes code and tests to match them. Acceptance logic, hashing, state transitions and the "attempts are logged" behavior stay as they are.

Current state of the code: `skeleton/core/src/handoff.ts` contains `acceptHandoff`, whose TEXT-08 branch builds the hint `Expected: ${handoff.fingerprint}, Got: ...`. The tree has no module that renders body reads or splits bodies into parts, and no ledger event type for verification attempts (`EventType` in `skeleton/core/src/types.ts` has none). The fix therefore also adds a small pure read renderer and one event constructor. `Handoff.fingerprint` stays on the stored record because the UI may show it (requirement 2.4).

## Glossary

- **Bug_Condition (C)**: An agent-facing output discloses the fingerprint before the complete body has been delivered: a TEXT-08 error containing it, a part 1..n-1 containing it, or a body read where it sits before the end of the body.
- **Property (P)**: Agent-facing output reveals the fingerprint only after the full body (trailer of a single-part read, or final part of a multi-part read), and the mismatch error never reveals it.
- **Preservation**: Behavior outside C stays identical: acceptance with the matching fingerprint, rejection (TEXT-08) for missing or wrong fingerprints, body-only hashing, verbatim storage, splitting, TEXT-09, and logging of attempts.
- **Fingerprint**: `bodyHash.slice(0, 8)`, derived from the body only (TEXT-02, TEXT-14).
- **Trailer line**: A final line of the read output, after the complete body text, in the form `Fingerprint: <8 hex>`.
- **Part**: A numbered slice of a body above `contentSizeThreshold` (TEXT-04). Part `i` of `n` carries `i` and `n`.
- **acceptHandoff**: Function in `skeleton/core/src/handoff.ts` that checks the supplied fingerprint against `handoff.fingerprint` and moves New to Accepted.
- **renderBodyRead** (new): Pure function in `skeleton/core/src/body-read.ts` that produces the agent-facing text for a single-part read or for one part of a multi-part read.
- **Agent-facing output**: Anything returned to an agent principal through adapters (REST, MCP): read responses, error messages and hints, and ledger records.

## Bug Details

### Bug Condition

The bug appears when an agent receives output that contains the fingerprint before it has received the whole body. The three leak paths are the `acceptHandoff` error hint, the per-part read output, and the single-part read output where the fingerprint is a separate field or appears before the body ends.

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type AgentReadOrAcceptEvent
  OUTPUT: boolean

  fp ← fingerprint(X.handoff)

  RETURN (X.kind = AcceptMismatch
            AND (fp IN X.errorMessage OR fp IN X.errorHint))
      OR (X.kind = PartRead
            AND X.partNumber < X.totalParts
            AND fp IN X.output)
      OR (X.kind = BodyRead
            AND X.totalParts = 1
            AND fp IN X.output
            AND positionOf(fp, X.output) < endOfBody(X.output))
END FUNCTION
```

Note on the third clause: a "field beside the body" is modeled as the fingerprint appearing before the end of the body in the serialized output. The fixed output places the trailer line strictly after the body.

### Examples

- Agent reads part 1 of 3, calls `acceptHandoff` with `"00000000"`. Current: error hint `Expected: 3fa91c0e, Got: 00000000`; the agent accepts with `3fa91c0e`. Expected: error TEXT-08, no `3fa91c0e` anywhere, hint says to read all parts again.
- Agent reads part 1 of 3. Current: the text contains the fingerprint of the complete content. Expected: part 1 shows `Part 1 of 3` and body text only.
- Agent reads part 2 of 3. Same as above. Expected: no fingerprint.
- Agent reads part 3 of 3. Current and expected: fingerprint present. Expected placement: trailer line after the part text.
- Single-part body read with output cut off after metadata. Current: the fingerprint field sits in the metadata, ahead of the body. Expected: the metadata has no fingerprint; only the trailer after the body does, so a cut output has none.
- Edge: body is exactly the threshold size. Expected: one part, so it is a single-part read with a trailer.
- Edge: body whose text itself contains an 8-hex string equal to its own fingerprint. The check for "fingerprint absent from parts 1..n-1" would see it. Property tests must avoid this by excluding such bodies, or by checking for the trailer-line form `Fingerprint: <fp>` rather than the bare hex string.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Accepting a New handoff with the matching fingerprint moves it to Accepted and updates `updatedAt` (TEXT-07, HAND-02).
- Accepting with a missing, non-string or non-matching fingerprint returns `ruleId` `TEXT-08` and leaves the handoff unchanged (TEXT-06, TEXT-08).
- Accepting a handoff that is not New fails with HAND-06 before any fingerprint comparison, as now.
- The fingerprint is `bodyHash.slice(0, 8)`, computed from the body only; the summary is excluded (TEXT-02, TEXT-14).
- Bodies are stored verbatim (TEXT-01). Splitting at the size threshold and the part number and total in every part stay (TEXT-04, TEXT-05 first half).
- Multi-part acceptance still requires the fingerprint of the complete content (TEXT-09).
- Every fingerprint verification attempt, matched or not, is logged to the ledger (TEXT-10).
- The UI may display the fingerprint to a human, since the human sees the whole body (requirement 2.4).

**Scope:**
All inputs that do not match the bug condition are unaffected. This includes:
- Acceptance calls with the correct fingerprint.
- Acceptance calls that fail for a reason other than a fingerprint mismatch (wrong state, invalid transition).
- The final part of a multi-part read, which keeps its fingerprint (only its position and form are pinned down).
- Human-facing UI views of a handoff.

The expected correct behavior is defined in the Correctness Properties section (Property 1).

## Hypothesized Root Cause

1. **Fingerprint treated as a plain attribute**: The original spec and `Handoff` type expose `fingerprint` as a field of the handoff and of every read response. Nothing ties its disclosure to delivery of the full body. This is the confirmed cause of leak paths 2 and 3.

2. **Error hint built for convenience**: `acceptHandoff` formats the TEXT-08 hint as `Expected: ${handoff.fingerprint}, Got: ...`. This mirrors a normal "expected vs actual" error and is the confirmed cause of leak path 1. It is visible in `skeleton/core/src/handoff.ts`.

3. **Ledger payload may copy the whole comparison**: No verification event exists yet. If one is built from the same expected/got pair as the error, it would carry the expected value into a record that agent-facing ledger reads can return. This is a risk to close in the same change, not an observed defect.

4. **No central read renderer**: With no single function producing read output, each adapter could format the fingerprint on its own. Adding one renderer makes the placement rule testable in one place.

## Correctness Properties

Property 1: Bug Condition - Fingerprint disclosed only after the full body

_For any_ input where the bug condition holds (isBugCondition returns true), the fixed code SHALL NOT disclose the fingerprint early. A TEXT-08 error message and hint contain neither the expected fingerprint nor any prefix of it, and the hint tells the agent to read all parts again. A part `i` of `n` with `i < n` contains no fingerprint. A single-part read has the fingerprint only as a trailer line after the complete body text, with no fingerprint in metadata or any field before the end of the body. The final part of a multi-part read ends with the fingerprint trailer line.

**Validates: Requirements 2.1, 2.2, 2.3**

Property 2: Preservation - Acceptance, verification and logging behavior

_For any_ input where the bug condition does NOT hold (isBugCondition returns false), the fixed code SHALL produce the same result as the original code, preserving acceptance with the matching fingerprint, TEXT-08 rejection (same `ruleId`, handoff unchanged) for missing or non-matching fingerprints, body-only fingerprint derivation, verbatim storage and part splitting, TEXT-09 enforcement, and one ledger record per verification attempt that does not contain the expected fingerprint.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**

Property 3: UI Display - Human views are unaffected

_For any_ handoff shown in the human UI, the fixed code SHALL still be allowed to display the fingerprint, because the UI shows the whole body.

**Validates: Requirements 2.4**

## Fix Implementation

### Changes Required

Assuming the root cause analysis is correct:

**File**: `skeleton/core/src/handoff.ts`

**Function**: `acceptHandoff`

**Specific Changes**:
1. **Remove the expected value from the TEXT-08 error**: Replace the hint with a fixed string. Keep the signature and the `ruleId` `TEXT-08`.
   - Message: `Fingerprint mismatch`.
   - Hint: `Read all parts of the body again, then pass the fingerprint from the end of the last part`. The hint does not interpolate `handoff.fingerprint`, `handoff.bodyHash`, or any slice of them.
   - The supplied value is also not echoed. It is agent-supplied, so echoing it adds nothing, and leaving it out keeps the error free of any fingerprint-shaped text.
2. **Keep the comparison and state rules**: `typeof fingerprint !== 'string' || fingerprint !== handoff.fingerprint` and the New-only check stay unchanged, so the Result shape and success path are identical.
3. **Add a verification event constructor** `fingerprintAttemptEvent(handoffId, actorId, matched, timestamp): LedgerEventDraft` (same file). It returns type `FingerprintVerified` with payload `{ handoffId, matched }`. The payload has no expected fingerprint, no body hash and no supplied value. The caller (adapter) appends it for every acceptance attempt that reaches the fingerprint comparison, matched or not. `acceptHandoff` itself keeps its current return type, so existing callers and tests do not change.

**File**: `skeleton/core/src/types.ts`

**Specific Changes**:
4. **Add `'FingerprintVerified'` to `EventType`**: One new union member. Update the `EventType` listing in the `crossbones-core` design in the same change so the two stay consistent.

**File**: `skeleton/core/src/body-read.ts` (new, pure, no I/O)

**Function**: `renderBodyRead(handoff, partNumber, totalParts, partText): string`, plus a small `splitBody(body, threshold)` helper if the part splitter does not already exist in `crossbones-core` tasks. Splitting itself is unchanged behavior (TEXT-04); this spec only constrains what each part's output contains.

**Specific Changes**:
5. **Single-part read** (`totalParts = 1`): output is the metadata header (no fingerprint), the full body verbatim, then a final line `Fingerprint: <fp>`.
6. **Multi-part read, part `i` of `n`, `i < n`**: output is the header with `Part i of n` and the part text. No fingerprint line.
7. **Multi-part read, final part**: header with `Part n of n`, the part text, then `Fingerprint: <fp>` where `<fp>` is the fingerprint of the complete content.
8. **Structured read responses**: Any adapter that returns a structured object for agents (REST, MCP) must not add a `fingerprint` field. Agents get the fingerprint only inside the rendered text. Adapters may continue to expose `Handoff.fingerprint` to human-facing UI code.

**File**: `skeleton/core/src/index.ts`

9. **Export** `renderBodyRead` and `fingerprintAttemptEvent`.

**Ledger read path (agent-facing)**: The payload shape above contains no fingerprint, so an agent reading the ledger cannot learn it from attempt records. Adapters must also not attach `handoff.fingerprint` to any other event payload they return to agents.

**Spec documents**: Update `.kiro/specs/crossbones-core/tasks.md` task 2.2 with a note pointing to this spec, and add the read-renderer and event constructor as tasks there or in this spec's `tasks.md`.

## Testing Strategy

### Validation Approach

First run tests that expose the leaks against the unfixed code and confirm each fails for the hypothesized reason. Then apply the fix and check that the same tests pass and that the preservation tests, written from the unfixed behavior, still pass. Test names start with the rule ID. All of it runs under `npm run check`; a task is complete only when `npm run check` is green.

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples on the unfixed code and confirm or refute the root cause.

**Test Plan**: Call `acceptHandoff` with a wrong fingerprint and inspect `error.message` and `error.hint`. For reads, render a 3-part body and a single-part body and inspect each output. Run against the unfixed code. The read-renderer tests need the renderer to exist, so for the unfixed run use a stub that follows the old "fingerprint in every part / as a field" format, or run them as expected-failure until the renderer lands.

**Test Cases**:
1. **TEXT-08 echo**: wrong fingerprint on a New handoff; assert the hint does not contain `handoff.fingerprint` (fails on unfixed code, hint is `Expected: <fp>, Got: ...`).
2. **TEXT-05 early part**: render part 1 of 3; assert no fingerprint (fails on unfixed format).
3. **TEXT-03 field**: render single-part read; assert the fingerprint occurs only after the end of the body (fails when it is a field).
4. **Prefix leak (edge)**: assert that no 4+ character prefix of the fingerprint appears in the error (may fail on unfixed code).

**Expected Counterexamples**:
- Hint text `Expected: <fp>, Got: <value>` for any mismatch.
- Fingerprint text present in parts 1 and 2 of a 3-part read.
- Possible causes: fingerprint treated as a plain field, error built as expected-vs-actual, no single renderer.

### Fix Checking

**Goal**: Verify that for all inputs where the bug condition holds, the fixed code produces the expected behavior.

**Pseudocode:**
```
FOR ALL X WHERE isBugCondition(X) DO
  result := fixedFunction(X)
  ASSERT fingerprint NOT IN result.errorMessage
     AND fingerprint NOT IN result.errorHint
     AND hint tells the agent to read all parts again
     AND (X.kind = PartRead AND partNumber < totalParts
            IMPLIES fingerprint NOT IN result.output)
     AND (X.kind = BodyRead IMPLIES result.output ends with trailer line
            AND fingerprint NOT IN result.output before the trailer)
END FOR
```

**Regression tests (unit, Vitest, in `skeleton/core/src/`)**:
- `TEXT-08: mismatch error contains no fingerprint and tells the agent to read all parts again` : wrong, empty and non-string inputs; assert message and hint exclude the full fingerprint and its first 4 characters, and the hint matches `/read all parts again/i`.
- `TEXT-05: parts 1 to n-1 omit the fingerprint and the final part ends with it` : 3-part body; check each part has `Part i of 3`, only part 3 has the trailer line.
- `TEXT-03: single-part read returns the body then a fingerprint trailer line` : output equals header + body + `\nFingerprint: <fp>`; the fingerprint's first occurrence is after the last character of the body; no field or header contains it.
- `TEXT-10: fingerprintAttemptEvent payload has no fingerprint` : matched and unmatched, `JSON.stringify(payload)` excludes the fingerprint and body hash.

**Property test**:
- `PROP-TEXT-05: for any body and threshold, only the final part includes the fingerprint`. Generate bodies (fast-check strings, including multi-byte and newline-heavy text) and thresholds, split into `n` parts, render all parts. Assert every part carries its number and `n` (TEXT-04), parts `1..n-1` contain no `Fingerprint:` trailer and not the trailer-form fingerprint, and part `n` ends with `Fingerprint: <fp>` where `<fp>` is the fingerprint of the complete body. For `n = 1`, assert the trailer follows the full body. Bodies that contain a line identical to the trailer text are filtered out with `fc.pre`.

### Preservation Checking

**Goal**: Verify that for all inputs where the bug condition does NOT hold, the fixed code matches the original.

**Pseudocode:**
```
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT originalFunction(X) = fixedFunction(X)
END FOR
```

**Testing Approach**: Property-based testing, because acceptance inputs (state, fingerprint string, timestamp) have a large domain. The only intended difference in `acceptHandoff` is the hint text of TEXT-08 errors, so preservation compares `ok`, `ruleId` and the returned handoff, not the hint.

**Test Plan**: Capture the behavior of the unfixed `acceptHandoff` for each state and fingerprint class, then assert the fixed one matches on `ok`, `error.ruleId` and the handoff value.

**Test Cases**:
1. **Matching acceptance**: New handoff, correct fingerprint, still returns Accepted with the new `updatedAt` (TEXT-07, HAND-02).
2. **Rejected fingerprints**: missing, non-string, near-miss and random strings still return `TEXT-08` (TEXT-06, TEXT-08), handoff not mutated.
3. **State errors**: Accepted, Done and Declined handoffs still fail with HAND-06 regardless of fingerprint.
4. **Hash scope**: changing only the summary leaves the fingerprint unchanged; changing the body changes it (TEXT-14, TEXT-02).
5. **Attempt logging**: each attempt, matched or not, yields exactly one `FingerprintVerified` draft (TEXT-10).

### Unit Tests

- `acceptHandoff` error shape for each wrong-input class (TEXT-08).
- `renderBodyRead` single-part, first, middle and last parts, and a body exactly at the threshold (TEXT-03, TEXT-04, TEXT-05).
- `fingerprintAttemptEvent` payload contents (TEXT-10).
- Existing tests in `skeleton/core/src/handoff.test.ts` that assert on the old `Expected:` hint are updated to the new rule: hint present, no fingerprint.

### Property-Based Tests

- `PROP-TEXT-05`: only the final part carries the fingerprint (above).
- `PROP-TEXT-08-01`: for any handoff body and any supplied fingerprint other than the correct one, the TEXT-08 error text contains neither the fingerprint nor its 4-character prefix.
- `PROP-TEXT-07-01`: for any body, `acceptHandoff` with `fingerprint(body)` on a New handoff succeeds, and with any other string fails with `TEXT-08` (preservation of the existing Property 4 of `crossbones-core`).

### Integration Tests

- Adapter test (`adapters/`): a REST and an MCP read of a 3-part handoff returns no `fingerprint` field and no fingerprint in parts 1 and 2; part 3 ends with the trailer.
- Adapter test: an agent that reads only part 1, then calls accept with a wrong fingerprint, gets TEXT-08 with no fingerprint in the response, and the ledger read returned to that agent contains a `FingerprintVerified` record with `matched: false` and no fingerprint.
- Adapter test: reading all parts and accepting with the trailer value succeeds and logs `matched: true`.
- UI test: the human handoff view still shows the fingerprint.
