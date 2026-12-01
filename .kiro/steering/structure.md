---
inclusion: always
description: Repository structure, folder layout, naming conventions
---

# Crossbones: Structure

## Repository Layout

```
skeleton/
  core/            # Pure TypeScript, no I/O, injected dependencies
  adapters/        # Storage adapters, MCP server, HTTP API
  ui/              # Shared React components
  app-template/    # Template for new apps

scripts/
  new-app.mjs      # Creates a new app from skeleton/app-template

duo-relay/         # App 1: two cofounders, 1:1 relay
  src/screens/     # UI screens
  app.config.ts    # People, roles, policy, private topics, actions
  demo/            # Seeded demo workspace

group-gate/        # App 2: four students, submission gate
  src/screens/     # UI screens
  app.config.ts    # People, roles, policy, private topics, actions
  demo/            # Seeded demo workspace

docs/              # Documentation
```

## Dependency Direction
**Screens → Adapters → Core**

Screens import from adapters; adapters import from core; core has no external dependencies (clock, IDs, hashing injected).

## Naming Conventions
- **Rule IDs:** `HAND`, `EVID`, `CLAIM`, `TEXT`, `APPR`, `GATE`, `PRIV`, `META`, `LEDG`, `POLICY` followed by `-##`.
- **Test names:** Start with rule ID. Example: `test('HAND-01: handoff moves to Accepted')`.
- **Property tests:** `PROP-<RULE>-<number>`. Example: `PROP-LEDG-01: ledger chain always verifies`.
- **Functions/types:** camelCase for functions, PascalCase for types/interfaces.
- **Files:** kebab-case for modules, PascalCase for React components.

## App Structure (each app is template + config)
- `app.config.ts`: Define people, roles, labels, policy, private topics, action types.
- `src/screens/`: App-specific screens.
- `demo/`: Seeded fictional workspace for testing/demo mode.
- Simulated connectors labeled "Simulated LMS" or "Simulated Email".
