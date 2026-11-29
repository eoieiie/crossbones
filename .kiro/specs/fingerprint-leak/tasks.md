# Implementation Plan

Completion rule: every task is complete only when `npm run check` is green (typecheck, lint, Vitest, fast-check). The only exception is task 1, which is complete once its failing run is documented. All test names start with their rule ID. Tests live in `skeleton/core/src/`.

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Fingerprint disclosed in TEXT-08 error
  - **CRITICAL**: This test MUST FAIL on unfixed code. Failure confirms the bug exists.
  - **DO NOT attempt to fix the test or the code when it fails**
  - **GOAL**: Surface the counterexample where the TEXT-08 hint echoes the expected fingerprint
  - **Scoped PBT Approach**: Scope to `acceptHandoff` called on a New handoff with a wrong fingerprint (`isBugCondition`: `X.kind = AcceptMismatch AND fp IN errorMessage/errorHint`)
  - In `skeleton/core/src/handoff.test.ts`, replace the old assertion in `TEXT-08: fingerprint mismatch rejects acceptance` (line ~84, `expect(r.error.hint).toContain(HASH.slice(0, 8))`). The old assertion encodes the bug.
  - Keep `ruleId` `TEXT-08` and `ok === false` in that test
  - Add test `TEXT-08: mismatch error contains no fingerprint and tells the agent to read all parts again`
    - Inputs: wrong string, empty string, non-string (`undefined`)
    - Assert message and hint exclude the full fingerprint and its first 4 characters
    - Assert hint matches `/read all parts again/i`
  - Add property test `PROP-TEXT-08-01: mismatch error text never contains the fingerprint or its 4-character prefix` using fast-check (any body hash, any supplied string other than the correct fingerprint)
  - Run `npx vitest --run skeleton/core/src/handoff.test.ts` on UNFIXED code
  - **EXPECTED OUTCOME**: Tests FAIL (hint is `Expected: <fp>, Got: ...`). This proves the bug exists.
  - Document the counterexample (e.g. `acceptHandoff(make(), 'deadbeef', 20)` hint contains `3fa91c0e`-style fingerprint)
  - Mark complete when the tests are written, run, and the failure is documented
  - _Requirements: 1.1, 2.1_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Acceptance and rejection behavior of acceptHandoff
  - **IMPORTANT**: Follow observation-first methodology
  - Observe on UNFIXED code: matching fingerprint on a New handoff returns Accepted with the new `updatedAt`
  - Observe on UNFIXED code: missing, non-string, near-miss and random fingerprints return `ruleId` `TEXT-08` and leave the input handoff unchanged
  - Observe on UNFIXED code: Accepted, Done and Declined handoffs fail with `HAND-06` regardless of fingerprint
  - Add `PROP-TEXT-07-01: matching fingerprint accepts a New handoff, any other string fails with TEXT-08` (fast-check). Compare `ok`, `ruleId` and the returned handoff, not the hint.
  - Add `PROP-HAND-06-01: acceptHandoff on a non-New handoff fails with HAND-06 for any fingerprint` (fast-check)
  - Add `TEXT-14: fingerprint is derived from the body hash only, summary changes do not alter it` (example test through `createHandoff`)
  - Run on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (confirms baseline behavior to preserve)
  - Mark complete when the tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3_

- [x] 3. Fix for fingerprint leak before the full body is delivered

  - [x] 3.1 Remove the expected fingerprint from the TEXT-08 error
    - In `acceptHandoff` (`skeleton/core/src/handoff.ts`), replace the hint with the fixed string `Read all parts of the body again, then pass the fingerprint from the end of the last part`
    - Message `Fingerprint mismatch`. Do not interpolate `handoff.fingerprint`, `handoff.bodyHash`, any slice of them, or the supplied value.
    - Keep the comparison, the New-only check, `ruleId` `TEXT-08`, and the return type unchanged
    - _Bug_Condition: isBugCondition(X) where X.kind = AcceptMismatch AND fp IN X.errorMessage/errorHint_
    - _Expected_Behavior: error message and hint contain no fingerprint or prefix, hint says to read all parts again_
    - _Preservation: ok, ruleId and returned handoff identical for all non-bug inputs_
    - _Requirements: 2.1, 3.1, 3.2_

  - [x] 3.2 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Fingerprint disclosed in TEXT-08 error
    - **IMPORTANT**: Re-run the SAME tests from task 1. Do NOT write new tests.
    - Run `npx vitest --run skeleton/core/src/handoff.test.ts`
    - **EXPECTED OUTCOME**: Tests PASS (confirms the TEXT-08 leak is fixed)
    - _Requirements: 2.1_

  - [x] 3.3 Verify preservation tests still pass
    - **Property 2: Preservation** - Acceptance and rejection behavior of acceptHandoff
    - **IMPORTANT**: Re-run the SAME tests from task 2. Do NOT write new tests.
    - **EXPECTED OUTCOME**: Tests PASS (no regressions)
    - _Requirements: 3.1, 3.2, 3.3_

  - [x] 3.4 Add `'FingerprintVerified'` to `EventType`
    - Edit `skeleton/core/src/types.ts`: one new union member
    - Update the `EventType` listing in `.kiro/specs/crossbones-core/design.md` in the same change
    - Fix any exhaustive-switch or test (`types.test.ts`) that enumerates event types
    - _Requirements: 3.4_

  - [x] 3.5 Write failing test for `fingerprintAttemptEvent` (red)
    - In `handoff.test.ts`, add `TEXT-10: fingerprintAttemptEvent payload has no fingerprint`
    - Cover matched and unmatched. Assert type `FingerprintVerified`, payload equals `{ handoffId, matched }`, and `JSON.stringify(payload)` excludes the fingerprint and the body hash.
    - Add `TEXT-10: each acceptance attempt yields exactly one FingerprintVerified draft`
    - Run it and confirm it fails (function does not exist yet)
    - _Requirements: 3.4_

  - [x] 3.6 Implement `fingerprintAttemptEvent` (green)
    - Add `fingerprintAttemptEvent(handoffId, actorId, matched, timestamp): LedgerEventDraft` to `skeleton/core/src/handoff.ts`
    - Payload is `{ handoffId, matched }` only
    - Leave `acceptHandoff` return type unchanged
    - Run the 3.5 tests and confirm they pass
    - _Requirements: 3.4_

  - [x] 3.7 Write failing tests for `renderBodyRead` (red)
    - Create `skeleton/core/src/body-read.test.ts`
    - `TEXT-03: single-part read returns the body then a fingerprint trailer line`
      - Output equals header + body + `\nFingerprint: <fp>`
      - First occurrence of the fingerprint is after the last character of the body
      - Header contains no fingerprint
      - Include a body exactly at the threshold size (one part, has trailer)
    - `TEXT-05: parts 1 to n-1 omit the fingerprint and the final part ends with it`
      - 3-part body. Each part has `Part i of 3`. Only part 3 has the trailer line.
    - Run and confirm the tests fail (module does not exist yet)
    - _Requirements: 2.2, 2.3_

  - [x] 3.8 Write failing property test `PROP-TEXT-05` (red)
    - In `body-read.test.ts`, add `PROP-TEXT-05: for any body split into n parts, parts 1 to n-1 never contain the fingerprint`
    - fast-check: generate bodies (including multi-byte and newline-heavy text) and thresholds, split into `n` parts, render every part
    - Assert every part carries its number and `n` (TEXT-04)
    - Assert parts `1..n-1` contain no `Fingerprint:` trailer and no trailer-form `Fingerprint: <fp>`
    - Assert part `n` ends with `Fingerprint: <fp>` for the fingerprint of the complete body
    - For `n = 1`, assert the trailer follows the full body
    - Filter bodies that contain a line identical to the trailer text with `fc.pre`
    - Run and confirm it fails
    - _Requirements: 2.2, 3.5_

  - [x] 3.9 Implement `renderBodyRead` and `splitBody` (green)
    - Create `skeleton/core/src/body-read.ts` (pure, no I/O, no imports outside core)
    - `splitBody(body, threshold)`: add only if no splitter exists in core. Bodies are never truncated and concatenating the parts gives the original body (TEXT-01, TEXT-04).
    - `renderBodyRead(handoff, partNumber, totalParts, partText): string`
      - `totalParts = 1`: header (no fingerprint), full body, then `Fingerprint: <fp>`
      - `partNumber < totalParts`: header with `Part i of n` and part text, no fingerprint
      - `partNumber = totalParts` (n > 1): header, part text, then `Fingerprint: <fp>` of the complete content
    - Export `renderBodyRead` and `fingerprintAttemptEvent` from `skeleton/core/src/index.ts`. Update `index.test.ts` if it checks exports.
    - Run the 3.7 and 3.8 tests and confirm they pass
    - _Bug_Condition: isBugCondition(X) where X.kind = PartRead AND partNumber < totalParts AND fp IN X.output, or X.kind = BodyRead with fp before end of body_
    - _Expected_Behavior: fingerprint only as a trailer after the full body, only in the final part_
    - _Preservation: verbatim storage, part number and total in every part, TEXT-09 requires the fingerprint of the complete content_
    - _Requirements: 2.2, 2.3, 3.5, 3.6_

  - [x] 3.10 Verify read-renderer tests pass and nothing regressed
    - **Property 1: Expected Behavior** - Fingerprint disclosed only after the full body
    - **Property 2: Preservation** - Verbatim storage and acceptance behavior
    - Re-run the tests from tasks 1, 2, 3.5, 3.7 and 3.8 without editing them
    - **EXPECTED OUTCOME**: All PASS
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

  - [x] 3.11 Update spec documents
    - Add a note in `.kiro/specs/crossbones-core/tasks.md` task 2.2 pointing to `.kiro/specs/fingerprint-leak`
    - Add `renderBodyRead` and `fingerprintAttemptEvent` to that file if it tracks core modules
    - Spec documents only, no code
    - _Requirements: 2.1, 2.2, 2.3_

- [x] 4. Checkpoint - Ensure all tests pass
  - Run `npm run check` and confirm it is green
  - Adapter and UI items from the design (REST and MCP reads without a `fingerprint` field, ledger read after a wrong attempt, UI shows the fingerprint to humans, requirement 2.4) belong to the adapters and UI tasks, which do not exist in the tree yet. Carry them into those specs as acceptance tests. Do not mark them done here.
  - Ask the user if questions arise.
- [x] 5. Adapter acceptance tests (`skeleton/adapters/src`)
  - [x] 5.1 REST read of a 3-part handoff has no `fingerprint` field, no fingerprint in parts 1 and 2, trailer at the end of part 3 (`http.test.ts`, `TEXT-05: a REST read of a 3-part handoff ...`)
  - [x] 5.2 MCP read of a 3-part handoff, same assertions (`mcp.test.ts`, `TEXT-05: an MCP read of a 3-part handoff ...`)
  - [x] 5.3 Wrong accept after reading only part 1 returns TEXT-08 without the fingerprint; the agent-visible history and the ledger hold `FingerprintVerified` with `matched: false` and no fingerprint (`mcp.test.ts` and `http.test.ts`, `TEXT-10 ...`)
  - [x] 5.4 Reading all parts and accepting with the trailer value succeeds and logs `matched: true` (`mcp.test.ts`, `TEXT-10 ...`)
  - [ ] 5.5 UI test: the human handoff view still shows the fingerprint. Accepted: needs the UI tasks. The REST detail for a human token returns `fingerprint` (`http.test.ts`, `HTTP-03`).
