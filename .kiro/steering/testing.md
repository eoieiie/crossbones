---
inclusion: always
description: Testing strategy, rule IDs, test naming, property-based tests
---

# Crossbones: Testing

## Rule IDs in Tests
Every acceptance criterion has a stable rule ID. Every test name starts with its rule ID.

Format: `test('RULE-##: description')` where `RULE` is from the core or implementation families below.

### Core Families
HAND, EVID, CLAIM, TEXT, APPR, GATE, PRIV, META, LEDG, POLICY

### Implementation Families
STOR, MCP, HTTP, AUTH, TMPL, PARSE, CONFIG, DEMO

Example: `test('HAND-01: handoff moves to Accepted on accept()')`.

## Property-Based Tests
Invariants are tested with fast-check. Name them `PROP-<RULE>-##`.

Examples:
- `PROP-EVID-01: Done without evidence is rejected`
- `PROP-LEDG-01: ledger chain always verifies after any sequence of valid operations`
- `PROP-APPR-01: agents never create approvals`
- `PROP-GATE-01: external action never executes without approval`

## One Command
```
npm run check
```

This runs:
- Typecheck (`tsc`)
- Linting
- Unit tests (Vitest)
- Property-based tests (fast-check)

E2E tests (Playwright): two suites run by hand before each commit in `duo-relay/` and `group-gate/`.

## Completion Criteria
A task is not complete until `npm run check` is green. No exceptions.

## Bug Fix Workflow
1. Write the failing test first (rule ID in the name).
2. Write minimal code to make it pass.
3. Run `npm run check` to verify no regressions.

## Test Organization
- Unit tests in `core/` cover pure logic.
- Integration tests in `adapters/` cover storage and MCP.
- E2E tests in Playwright cover full user flows per app.
- Property tests cover invariants across all layers.
