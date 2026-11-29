# Bugfix Requirements Document

## Introduction

The body fingerprint (first 8 hex characters of the SHA-256 of the handoff body) exists to prove that an agent read the whole body before accepting a handoff (TEXT-06 to TEXT-08). The `crossbones-core` requirements and the current `acceptHandoff` code hand the fingerprint to agents through channels that do not require reading the whole body. An agent whose tool output was truncated, or one that read only part 1 of a multi-part body, can still obtain the fingerprint and accept. The guarantee against truncated reads is therefore void.

Related spec: `.kiro/specs/crossbones-core` (criteria TEXT-03, TEXT-05, TEXT-08). Affected code: `acceptHandoff` in `skeleton/core/src/handoff.ts`.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN an agent accepts a handoff with a fingerprint that does not match THEN the system returns error TEXT-08 whose hint contains the expected fingerprint (`Expected: <fingerprint>, Got: <value>` in `acceptHandoff`), so the agent can retry with the correct value without reading the body.

1.2 WHEN an agent reads any part of a multi-part body THEN the system includes the fingerprint of the complete content in every part (TEXT-05), so reading part 1 alone yields the fingerprint.

1.3 WHEN an agent retrieves a handoff body THEN the system returns the fingerprint alongside the body as a separate field (TEXT-03), so a tool output truncated after the metadata still contains the fingerprint but not the full body.

### Expected Behavior (Correct)

2.1 WHEN an agent accepts a handoff with a fingerprint that does not match THEN the system SHALL return error TEXT-08 whose message and fix hint never contain the expected fingerprint (or any prefix of it), and SHALL tell the agent to read all parts again.

2.2 WHEN an agent reads a multi-part body THEN the system SHALL include the fingerprint only in the final part (part n of n) and SHALL NOT include it in parts 1 to n-1, nor in any metadata outside the part text.

2.3 WHEN an agent reads a single-part body THEN the system SHALL return the fingerprint as a trailer line placed after the complete body text, and SHALL NOT return it in a field or position before the end of the body.

2.4 WHEN a human views a handoff in the UI THEN the system SHALL CONTINUE TO be allowed to show the fingerprint, because the UI displays the whole body.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN an agent accepts a New handoff with the matching fingerprint THEN the system SHALL CONTINUE TO transition the handoff to Accepted (TEXT-07, HAND-02).

3.2 WHEN an agent accepts a handoff without a fingerprint, or with a non-matching one THEN the system SHALL CONTINUE TO reject the acceptance with error code TEXT-08 (TEXT-06, TEXT-08).

3.3 WHEN a fingerprint is computed THEN the system SHALL CONTINUE TO derive it from the body only, excluding the summary (TEXT-14), and SHALL CONTINUE TO use the first 8 hex characters of the body SHA-256 (TEXT-02).

3.4 WHEN a fingerprint verification attempt occurs, whether it matches or not THEN the system SHALL CONTINUE TO log it in the ledger (TEXT-10), and the logged record SHALL NOT contain the expected fingerprint where an agent can read it.

3.5 WHEN a body is stored THEN the system SHALL CONTINUE TO store it verbatim without truncation (TEXT-01), and SHALL CONTINUE TO split bodies over the size threshold into numbered parts with the total part count (TEXT-04).

3.6 WHEN accepting multi-part content THEN the system SHALL CONTINUE TO require the fingerprint of the complete content (TEXT-09).

### Root Cause

The fingerprint was specified as a plain attribute of the handoff and of every read response. Requirements TEXT-03, TEXT-05 and TEXT-08 never tie its disclosure to having delivered the complete body, and `acceptHandoff` implemented TEXT-08 by echoing the expected value in the error hint. Any path that discloses the fingerprint before the end of the body defeats the check.

### Bug Condition

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type AgentReadOrAcceptEvent
  OUTPUT: boolean

  RETURN (X.kind = AcceptMismatch AND fingerprint IN X.errorText)
      OR (X.kind = PartRead AND X.partNumber < X.totalParts AND fingerprint IN X.output)
      OR (X.kind = BodyRead AND fingerprint IN X.output AND fingerprintPosition(X.output) < endOfBody(X.output))
END FUNCTION

// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result ← F'(X)
  ASSERT fingerprint NOT IN result.errorText
     AND (X.kind = PartRead IMPLIES fingerprint NOT IN result.output WHEN partNumber < totalParts)
     AND (X.kind = BodyRead IMPLIES fingerprint appears only as a trailer after the full body)
END FOR

// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT F(X) = F'(X)
END FOR
```

Counterexample: an agent reads part 1 of 3, calls accept with a wrong fingerprint, reads the expected value from the TEXT-08 error, and accepts.
