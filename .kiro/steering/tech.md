---
inclusion: always
description: Technical stack, constraints, and architecture
---

# Crossbones: Tech Stack & Constraints

## Stack
- **Language:** TypeScript (Node 20+)
- **Build:** Vite
- **UI:** React
- **Testing:** Vitest, fast-check (property-based), Playwright (E2E)
- **Hashing:** @noble/hashes (SHA-256)
- **MCP:** Official MCP TypeScript SDK
- **License:** MIT

## Core Principles
- **Core is pure:** No I/O, no side effects. Clock, IDs, hashing are injected.
- **Hosted demo:** Static in-browser storage, no backend.
- **Local server:** Binds 127.0.0.1 only. REST API, MCP endpoint. Real agents connect with per-agent tokens.

## Repository Structure
```
skeleton/
  core/          # Pure TypeScript, no I/O
  adapters/      # Storage (memory, localStorage, JSONL), MCP, HTTP API
  ui/            # Shared components
  app-template/  # Template for new apps
scripts/         # new-app.mjs and run-agent.mjs

duo-relay/       # App 1 (two cofounders)
group-gate/      # App 2 (four students)
docs/            # Documentation
```

## Dependency Direction
Screens → Adapters → Core. UI depends on adapters; adapters depend on core logic; core has no external dependencies.

## Naming Conventions
- Rule IDs: `RULE-##` (e.g., HAND-01, EVID-02)
- Test names: start with rule ID (e.g., `test('HAND-01: handoff moves to Accepted')`).
- Property tests: `PROP-<ID>` (e.g., `PROP-LEDG-01: ledger chain always verifies`).
