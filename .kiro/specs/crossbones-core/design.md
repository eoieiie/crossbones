# Design Document

## Overview

Crossbones Core is a pure TypeScript skeleton for human-verified AI handoffs in small teams. The system ensures that work passed between AI agents is complete, verified, and approved by humans before external actions. The design follows a layered architecture with pure core logic, pluggable adapters, and two run modes (demo and local).

## Architecture

### Layered Architecture

```
┌─────────────────────────────────────────┐
│          UI Screens (React)             │
├─────────────────────────────────────────┤
│  Adapters (MCP, HTTP, Storage, Clock)   │
├─────────────────────────────────────────┤
│      Core (Pure TypeScript Logic)       │
└─────────────────────────────────────────┘
```

**Dependency Direction**: UI → Adapters → Core

- **Core**: Pure functions with no I/O. All dependencies (clock, ID generator, hasher, storage) are injected.
- **Adapters**: Implementations for storage (memory, localStorage, JSONL), MCP server, HTTP API, and system services.
- **UI**: React components specific to each app (duo-relay, group-gate).

### Repository Structure

```
skeleton/
  core/            # Pure TypeScript, no I/O
    handoff.ts     # Handoff lifecycle state machine
    ledger.ts      # Event log and chain verification
    guards.ts      # PRIV, META, CLAIM detection
    approval.ts    # Approval creation and validation
    gate.ts        # Action execution gate
    policy.ts      # Policy evaluation
    parser.ts      # JSONL event parser/printer
  adapters/
    storage/       # Memory, localStorage, JSONL
    mcp/           # MCP server implementation
    http/          # REST API
    clock.ts       # System clock adapter
    hasher.ts      # SHA-256 adapter using @noble/hashes
  ui/              # Shared React components
  app-template/    # Template for new apps
  scripts/
    new-app        # Creates a new app from template

duo-relay/         # App 1: two cofounders
  src/screens/     # UI screens
  app.config.ts    # People, roles, policy, private topics, actions
  demo/            # Seeded demo workspace

group-gate/        # App 2: four students
  src/screens/     # UI screens
  app.config.ts    # People, roles, policy, private topics, actions
  demo/            # Seeded demo workspace
```

## Data Models

### Core Types

```typescript
// Core types with no I/O dependencies

type HandoffState = 'New' | 'Accepted' | 'Done' | 'Declined';

interface Handoff {
  id: string;
  state: HandoffState;
  fromPrincipal: string;
  toPrincipal: string;
  summary: string;
  body: string;
  bodyHash: string;        // SHA-256
  fingerprint: string;     // First 8 hex chars
  createdAt: number;
  updatedAt: number;
}

interface Evidence {
  type: 'link' | 'file' | 'test_result' | 'connector_receipt';
  timestamp: number;
  // Type-specific fields
  url?: string;
  fileName?: string;
  fileHash?: string;
  command?: string;
  exitCode?: number;
  receiptId?: string;
}

interface Approval {
  id: string;
  approverId: string;
  subjectId: string;
  subjectHash: string;
  timestamp: number;
  stale: boolean;
}

interface ActionIntent {
  id: string;
  actionType: string;
  content: string;
  contentHash: string;
  requesterId: string;
  status: 'pending' | 'approved' | 'executed' | 'blocked';
  createdAt: number;
}

interface Override {
  id: string;
  ruleId: string;
  contentHash: string;
  reason: string;
  approverId: string;
  timestamp: number;
}

type DisclosureRule = {
  phrase: string;
  addedBy: string;
  timestamp: number;
};

type WithheldPassage = {
  sentence: string;
  matchedRule: DisclosureRule;
  recipient: string;
};

type EventType =
  | 'HandoffCreated'
  | 'HandoffAccepted'
  | 'HandoffCompleted'
  | 'HandoffDeclined'
  | 'HandoffReopened'
  | 'EvidenceAdded'
  | 'ApprovalCreated'
  | 'ActionProposed'
  | 'ActionExecuted'
  | 'ActionBlocked'
  | 'OverrideRecorded'
  | 'EventCompensated'
  | 'WorkspaceReadOnly'
  | 'RuleLearned'
  | 'PassageWithheld'
  | 'FingerprintVerified';

interface LedgerEvent {
  type: EventType;
  timestamp: number;
  actorId: string;
  hash: string;
  previousHash: string;
  payload: unknown;  // Event-specific data
}

interface AppConfig {
  people: Array<{
    id: string;
    name: string;
    role: string;
    privateTopics?: string[];
  }>;
  actions: Record<string, ApprovalPolicy>;
  metaLanguagePhrases: {
    english: string[];
    korean: string[];
    patterns: string[];
  };
  piiDetection: {
    enableEmail: boolean;
    enablePhone: boolean;
    enableKoreanRRN: boolean;
    enableCreditCard: boolean;
    enableBankAccount: boolean;
  };
  contentSizeThreshold: number;  // Bytes before splitting into parts
}

type ApprovalPolicy =
  | { type: 'requester' }
  | { type: 'owner' }
  | { type: 'list'; principals: string[] }
  | { type: 'quorum'; k: number; n: number; requiredRole?: string }
  | { type: 'role'; role: string };
```

## Components and Interfaces

### Core Components

The core is organized into pure modules with no I/O dependencies:

- **handoff.ts**: Handoff lifecycle state machine (HAND rules)
- **ledger.ts**: Event log and chain verification (LEDG rules)
- **guards.ts**: PRIV, META, CLAIM detection
- **approval.ts**: Approval creation and validation (APPR rules)
- **gate.ts**: Action execution gate (GATE rules)
- **policy.ts**: Policy evaluation (POLICY rules)
- **parser.ts**: JSONL event parser/printer (PARSE rules)
- **config.ts**: AppConfig validation (CONFIG rules)

### Adapter Interfaces

```typescript
// Storage abstraction
interface StorageAdapter {
  save(state: WorkspaceState): Promise<void>;
  load(): Promise<WorkspaceState>;
  exportLedger(): Promise<string>; // JSONL
  importLedger(jsonl: string): Promise<void>;
}

// Clock abstraction
interface Clock {
  now(): number; // Unix timestamp in milliseconds
}

// Hasher abstraction
interface Hasher {
  hash(data: string): string;      // SHA-256 hex
  fingerprint(data: string): string; // First 8 hex chars
}

// Connector abstraction
interface Connector {
  execute(action: ActionIntent): Promise<Evidence>; // Returns receipt
}
```

### Core Functions (Pure, No I/O)

#### Handoff Lifecycle (handoff.ts)

```typescript
// HAND-01 to HAND-11
function createHandoff(
  id: string,
  from: string,
  to: string,
  summary: string,
  body: string,
  bodyHash: string,
  timestamp: number
): Result<Handoff>;

function acceptHandoff(
  handoff: Handoff,
  fingerprint: string,
  timestamp: number
): Result<Handoff>;

function completeHandoff(
  handoff: Handoff,
  evidence: Evidence[],
  timestamp: number
): Result<Handoff>;

function declineHandoff(
  handoff: Handoff,
  timestamp: number
): Result<Handoff>;

function reopenHandoff(
  handoff: Handoff,
  timestamp: number
): Result<Handoff>;

function validateTransition(
  current: HandoffState,
  next: HandoffState
): Result<void>;
```

#### Evidence Management (evidence.ts)

```typescript
// EVID-01 to EVID-09
function validateEvidence(evidence: Evidence): Result<void>;

function addEvidence(
  handoff: Handoff,
  evidence: Evidence
): Result<Handoff>;

function createConnectorReceipt(
  receiptId: string,
  timestamp: number
): Evidence;
```

#### Content Guards (guards.ts)

```typescript
// PRIV-01 to PRIV-15, PRIV-16 to PRIV-22, META-01 to META-08, CLAIM-01 to CLAIM-05
interface GuardResult {
  passed: boolean;
  ruleId?: string;
  reason?: string;
}

function detectPII(
  content: string,
  config: AppConfig
): GuardResult;

function detectPrivateTopics(
  content: string,
  senderTopics: string[]
): GuardResult;

function detectMetaLanguage(
  content: string,
  phrases: string[],
  patterns: string[]
): GuardResult;

function detectCompletionClaim(
  content: string,
  handoffState: HandoffState,
  actionExecuted: boolean
): GuardResult;

function checkDisclosureRules(
  content: string,
  ownerRules: Map<string, DisclosureRule[]>,  // Map from recipient to rules
  recipient: string
): {
  passed: boolean;
  withheldPassages: WithheldPassage[];
  deliveredText: string;
};

function runGuards(
  content: string,
  context: {
    handoff?: Handoff;
    action?: ActionIntent;
    senderTopics: string[];
    ownerRules?: Map<string, DisclosureRule[]>;
    recipient?: string;
    config: AppConfig;
  }
): GuardResult;
```

**Sentence Splitting**: Sentences are split on sentence-end punctuation (. ! ? … ¶) and line breaks in both English and Korean. Matching against disclosure rules is case-insensitive.

#### Approval Management (approval.ts)

```typescript
// APPR-01 to APPR-12
function createApproval(
  id: string,
  approverId: string,
  principalType: 'human' | 'agent',
  subjectId: string,
  subjectHash: string,
  currentHash: string,
  timestamp: number
): Result<Approval>;

function checkApprovalValidity(
  approval: Approval,
  currentHash: string
): boolean;

function markApprovalStale(
  approval: Approval
): Approval;
```

#### Action Gate (gate.ts)

```typescript
// GATE-01 to GATE-18
interface GateCheckResult {
  allowed: boolean;
  ruleId?: string;
  reason?: string;
}

function checkActionGate(
  action: ActionIntent,
  approvals: Approval[],
  policy: ApprovalPolicy,
  guards: GuardResult,
  alreadyExecuted: boolean
): GateCheckResult;

function proposeAction(
  id: string,
  actionType: string,
  content: string,
  contentHash: string,
  requesterId: string,
  timestamp: number
): ActionIntent;

function executeAction(
  action: ActionIntent,
  gateResult: GateCheckResult,
  receipt: Evidence
): Result<ActionIntent>;
```

#### Policy Evaluation (policy.ts)

```typescript
// POLICY-01 to POLICY-07
function evaluatePolicy(
  policy: ApprovalPolicy,
  approvals: Approval[],
  requester: string,
  owner: string,
  people: AppConfig['people']
): boolean;
```

#### Ledger Operations (ledger.ts)

```typescript
// LEDG-01 to LEDG-14
function appendEvent(
  ledger: LedgerEvent[],
  event: Omit<LedgerEvent, 'hash' | 'previousHash'>
): LedgerEvent[];

function verifyChain(ledger: LedgerEvent[]): Result<number | null>;

function projectState(ledger: LedgerEvent[]): WorkspaceState;

function exportLedger(ledger: LedgerEvent[]): string; // JSONL

interface WorkspaceState {
  handoffs: Map<string, Handoff>;
  approvals: Map<string, Approval>;
  actions: Map<string, ActionIntent>;
  overrides: Map<string, Override>;
  readOnly: boolean;
}
```

#### Parser and Pretty Printer (parser.ts)

```typescript
// PARSE-01 to PARSE-04
function parseJSONL(jsonl: string): Result<LedgerEvent[]>;

function printJSONL(events: LedgerEvent[]): string;
```

#### Config Validation (config.ts)

```typescript
// CONFIG-01 to CONFIG-08
function validateConfig(config: unknown): Result<AppConfig>;
```

## Correctness Properties

### Property 1: Handoff Lifecycle Invariants (HAND)

**Property**: Valid state transitions preserve handoff invariants.

```
FOR ALL handoff h, state s_next:
  IF transition(h.state, s_next) is valid
  THEN h' = applyTransition(h, s_next)
    AND h'.id == h.id
    AND h'.bodyHash == h.bodyHash
    AND h'.state == s_next
```

**Test Strategy**: Property-based test generating random handoff state sequences and verifying only valid transitions are accepted.

#### Property 2: Done Requires Evidence (EVID)

**Property**: No handoff can reach Done state without evidence.

```
FOR ALL handoff h:
  IF h.state == Done
  THEN evidence(h).length >= 1
    AND FOR ALL e IN evidence(h): isValidEvidence(e)
```

**Test Strategy**: Property-based test attempting to complete handoffs with invalid/missing evidence.

### Property 3: Agents Never Approve (APPR)

**Property**: Approvals are created only by humans.

```
FOR ALL approval a IN workspace:
  principalType(a.approverId) == 'human'
```

**Test Strategy**: Property-based test generating approval requests from agent principals and verifying all are rejected with APPR-04.

### Property 4: Fingerprint Verification (TEXT)

**Property**: Acceptance requires correct fingerprint.

```
FOR ALL handoff h, fingerprint f:
  acceptHandoff(h, f) succeeds
    IFF f == h.fingerprint
```

**Test Strategy**: Property-based test generating random handoffs and fingerprints, verifying only correct matches are accepted.

### Property 5: Ledger Chain Integrity (LEDG)

**Property**: Ledger chain always verifies after valid operations.

```
FOR ALL sequence of valid operations ops:
  ledger' = applyAll(emptyLedger, ops)
  THEN verifyChain(ledger') == Success(null)
```

**Test Strategy**: Property-based test generating random sequences of valid operations and verifying chain integrity.

### Property 6: Stale Approvals Block Execution (APPR, GATE)

**Property**: Content changes invalidate approvals.

```
FOR ALL approval a, subject s:
  IF s.hash != a.subjectHash
  THEN checkActionGate(action_for(s), [a], ...) == blocked
```

**Test Strategy**: Property-based test creating approvals, modifying content, and verifying gate blocks execution.

### Property 7: Guard Order Determinism (GATE)

**Property**: Guards run in defined order and first failure stops execution.

```
FOR ALL content c, context ctx:
  result = runGuards(c, ctx)
  IF NOT result.passed
  THEN result.ruleId IN ['PRIV-*', 'META-*', 'CLAIM-*']
    AND no guards after the failing guard were executed
```

**Test Strategy**: Integration test with instrumented guards tracking execution order.

### Property 8: Parser Round-Trip (PARSE)

**Property**: Parsing then printing then parsing is identity.

```
FOR ALL valid events e:
  parse(print(e)) == e
```

**Test Strategy**: Property-based test generating random event arrays and verifying round-trip equivalence.

### Property 9: Policy Evaluation Correctness (POLICY)

**Property**: Quorum policy requires exactly k approvals.

```
FOR ALL policy p WHERE p.type == 'quorum':
  evaluatePolicy(p, approvals, ...) == true
    IFF count(approvals) >= p.k
    AND (p.requiredRole == null OR exists a IN approvals: hasRole(a.approverId, p.requiredRole))
```

**Test Strategy**: Property-based test generating random quorum configurations and approval sets.

### Property 10: Completion Claims Blocked (CLAIM)

**Property**: Completion keywords rejected when state is not Done.

```
FOR ALL message m, handoff h:
  IF containsCompletionKeyword(m) AND h.state != Done
  THEN sendMessage(m) == Err(CLAIM-01 or CLAIM-02 or CLAIM-03)
```

**Test Strategy**: Property-based test generating messages with completion keywords and verifying rejection for non-Done handoffs.

## Error Handling

### Error Types

```typescript
interface CrossbonesError {
  ruleId: string;
  message: string;
  hint?: string;
}
```

### Rule Error Codes

- **HAND-##**: Handoff lifecycle violations (invalid transitions)
- **EVID-##**: Evidence validation failures (missing or invalid evidence)
- **CLAIM-##**: Completion claim detection (premature completion claims)
- **TEXT-##**: Content integrity violations (fingerprint mismatch)
- **APPR-##**: Approval violations (agent attempted approval, stale approval)
- **GATE-##**: Action gate failures (missing approval, policy violation)
- **PRIV-##**: Privacy violations (PII detected, private topic blocked)
- **META-##**: Meta-language detected
- **LEDG-##**: Ledger integrity failures (chain break)
- **PARSE-##**: Parser errors (invalid JSONL)
- **CONFIG-##**: Configuration validation errors

### Error Handling Strategy

1. **Core functions return Result<T>**: Success or error with rule ID
2. **Adapters catch and log errors**: Map core errors to HTTP status codes or MCP error responses
3. **UI displays rule IDs as badges**: Users see rule violations inline
4. **Fix hints included**: Errors include actionable guidance when possible

Example:

```typescript
type Result<T> = { ok: true; value: T } | { ok: false; error: CrossbonesError };

// Usage
const result = acceptHandoff(handoff, fingerprint, timestamp);
if (!result.ok) {
  // result.error.ruleId === 'TEXT-08'
  // result.error.message === 'Fingerprint mismatch'
  // result.error.hint === 'Expected: a3f2b1c4, Got: xyz123ab'
}
```

## Adapter Design

### Storage Adapters

#### Interface (STOR-01)

```typescript
interface StorageAdapter {
  save(state: WorkspaceState): Promise<void>;
  load(): Promise<WorkspaceState>;
  exportLedger(): Promise<string>; // JSONL
  importLedger(jsonl: string): Promise<void>;
}
```

#### Implementations

- **MemoryStorageAdapter** (STOR-02): In-memory Map for demo mode
- **LocalStorageAdapter** (STOR-03): Browser localStorage for hosted demo
- **JSONLAdapter** (STOR-04): File-based with one event per line for local mode

### MCP Server Adapter

#### Tools (MCP-01 to MCP-12)

```typescript
// MCP server exposes these tools
const tools = [
  'inbox',           // List handoffs for agent's principal
  'read_handoff',    // Get full text, parts, fingerprint
  'send_handoff',    // Create new handoff
  'accept_handoff',  // Accept with fingerprint
  'decline_handoff', // Reject handoff
  'add_evidence',    // Attach evidence
  'complete_handoff',// Mark Done
  'propose_action',  // Create action intent
  'status'           // Get handoff state and history
];

// Agents CANNOT call approve operations (MCP-12)
```

#### Authentication (AUTH-01 to AUTH-05)

Bearer tokens map to agent identities. Tokens are validated on every tool call.

### HTTP API Adapter

#### Endpoints (HTTP-01 to HTTP-08)

```
GET  /workspace/state        # Workspace summary
GET  /handoffs               # List handoffs
GET  /handoffs/:id           # Handoff detail
POST /handoffs               # Create handoff
POST /handoffs/:id/accept    # Accept (requires fingerprint)
POST /handoffs/:id/decline   # Decline
POST /handoffs/:id/evidence  # Add evidence
POST /handoffs/:id/complete  # Mark Done
GET  /approvals              # List approvals
POST /approvals              # Create approval (humans only)
GET  /actions                # List action intents
POST /actions                # Propose action
POST /actions/:id/execute    # Execute action (gate checks)
GET  /ledger                 # Export ledger JSONL
POST /ledger/verify          # Verify chain
```

All endpoints return rule IDs and reasons on violations (HTTP-07).

### Clock and Hasher Adapters

```typescript
interface Clock {
  now(): number; // Unix timestamp in milliseconds
}

interface Hasher {
  hash(data: string): string;      // SHA-256 hex
  fingerprint(data: string): string; // First 8 hex chars
}
```

## App Template Design

### Structure (TMPL-01 to TMPL-09)

```
app-template/
  src/
    screens/
      Inbox.tsx           # Handoff list
      HandoffDetail.tsx   # Full content + fingerprint
      ApprovalQueue.tsx   # Pending approvals
      LedgerTimeline.tsx  # Event history
    App.tsx
  app.config.ts           # People, roles, policy, private topics
  demo/
    seed.jsonl            # Seeded ledger events
  package.json
  vite.config.ts
```

### app.config.ts Example

```typescript
import type { AppConfig } from '../skeleton/core/config';

export const config: AppConfig = {
  people: [
    { id: 'mina', name: 'Mina', role: 'cofounder', privateTopics: ['moving', 'travel plans'] },
    { id: 'jun', name: 'Jun', role: 'cofounder', privateTopics: ['family event', 'travel plans'] }
  ],
  actions: {
    send_email: { type: 'requester' },
    publish_post: { type: 'owner' },
    pay_invoice: { type: 'list', principals: ['mina', 'jun'] }
  },
  metaLanguagePhrases: {
    english: ['As an AI', 'Let me think', 'the user wants', 'session limit', 'I\'ve used 90% of'],
    korean: ['세션 제한', '다음과 같이 작성했습니다'],
    patterns: ['<thinking>', '</thinking>']
  },
  piiDetection: {
    enableEmail: true,
    enablePhone: true,
    enableKoreanRRN: true,
    enableCreditCard: true,
    enableBankAccount: true
  },
  contentSizeThreshold: 10000  // 10KB
};
```

### new-app Script (TMPL-06 to TMPL-09)

```bash
#!/bin/bash
# scripts/new-app

APP_NAME=$1
cp -r app-template "$APP_NAME"
cd "$APP_NAME"
sed -i '' "s/\"name\": \"app-template\"/\"name\": \"$APP_NAME\"/" package.json
mkdir -p demo
echo "✓ Created $APP_NAME"
```

## Demo Mode Design

### Seeded Workspace (DEMO-01 to DEMO-06)

Each app includes a `demo/seed.jsonl` with fictional data:

```jsonl
{"type":"HandoffCreated","timestamp":1699900000000,"actorId":"mina-agent","hash":"...","previousHash":"","payload":{"id":"h1","from":"mina","to":"jun","summary":"Investor update draft","body":"...\n\n[Jun's private travel plans info accidentally included]","bodyHash":"..."}}
{"type":"HandoffAccepted","timestamp":1699900060000,"actorId":"jun-agent","hash":"...","previousHash":"...","payload":{"handoffId":"h1","fingerprint":"a3f2b1c4"}}
{"type":"ActionProposed","timestamp":1699900120000,"actorId":"jun-agent","hash":"...","previousHash":"...","payload":{"id":"a1","actionType":"send_email","content":"Draft email with meta-language: 'I've used 90% of the session limit.'","contentHash":"...","requesterId":"jun"}}
{"type":"ActionBlocked","timestamp":1699900121000,"actorId":"system","hash":"...","previousHash":"...","payload":{"actionId":"a1","ruleId":"META-01","reason":"Detected meta-language phrase"}}
```

Simulated connectors are labeled "Simulated Email Connector" (DEMO-06).

## Run Modes

### Demo Mode (Hosted)

- In-browser storage (localStorage)
- Seeded fictional workspace
- Scripted demo agents (pre-defined responses, clearly labeled)
- "Act as an agent" console for visitors to test guards
- No login, no API keys, no LLM calls

### Local Mode

- Local server bound to 127.0.0.1
- Real AI agents connect via MCP with per-agent tokens
- JSONL file-based storage
- Agents get MCP tools, no approve operation
- Humans use UI to approve

## UI Design Principles

- Subtract anything not needed
- Same-role buttons have same size
- Status: colored dot + one word (never color alone)
- Rule-ID badges instead of explanation paragraphs
- Works at 360px width
- Tap targets at least 44px
- Keyboard accessible

## Implementation Order

1. **Core types and pure functions** (handoff, evidence, ledger)
2. **Guards** (PRIV: PII detection, then private topics, then recipient-scoped disclosure rules, then META, then CLAIM detection)
3. **Approval and policy** (human-only, stale detection)
4. **Gate** (guard pipeline, policy checks)
5. **Parser and pretty printer** (round-trip property)
6. **Storage adapters** (memory, localStorage, JSONL)
7. **MCP server** (tools, authentication)
8. **HTTP API** (endpoints, error handling)
9. **App template** (screens, config, demo seed)
10. **new-app script** (scaffolding)

## Testing Strategy

- **Unit tests**: Core pure functions with Vitest
- **Property-based tests**: Invariants with fast-check
- **Integration tests**: Adapters with real storage/MCP
- **E2E tests**: Full flows per app with Playwright

Every test name starts with its rule ID (e.g., `test('HAND-01: handoff moves to Accepted on accept()')`).

`npm run check` must be green before next task starts.

## Security Considerations

- **Core is pure**: No I/O means no unintended side effects
- **Token-based auth**: Only authorized agents can connect
- **Hash-chained ledger**: Tamper-evident audit trail
- **Approval binding**: Approvals bound to exact content hash
- **Guard pipeline**: PII, private topics, meta-language checked in order
- **Override records**: Human decisions are logged with reasons

## Performance Considerations

- **Ledger projection**: State is computed from events; consider caching for large ledgers
- **Content splitting**: Large bodies split into parts to avoid blocking
- **Guard optimization**: Short-circuit on first failure

## Extension Points

- **New guards**: Add to `runGuards` pipeline in guards.ts
- **New storage**: Implement `StorageAdapter` interface
- **New actions**: Add to app.config.ts with approval policy
- **New connectors**: Implement connector interface returning receipts
