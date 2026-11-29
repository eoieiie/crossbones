// Workspace service: the one place where adapters turn requests into core calls and ledger events.
// MCP tools and REST endpoints are thin wrappers over this class, so both enforce the same rules.
import {
  DEFAULT_GUARDS,
  actionApprovedEvent,
  actionBlockedEvent,
  actionProposedEvent,
  actionRejectedEvent,
  addEvidence as addEvidenceCore,
  allowedApprovers,
  appendEvents,
  approvalCreatedEvent,
  bodyPartServedEvent,
  checkFullyServed,
  checkActionGate,
  checkApprovalValidity,
  evaluatePolicy,
  acceptHandoff as acceptHandoffCore,
  checkOverride,
  completeHandoff as completeHandoffCore,
  createApproval,
  createHandoff,
  declineHandoff as declineHandoffCore,
  err,
  evidenceAddedEvent,
  executedReceiptsFrom,
  exportLedger,
  fingerprintAttemptEvent,
  handoffAcceptedEvent,
  handoffCompletedEvent,
  handoffCreatedEvent,
  handoffDeclinedEvent,
  hashContent,
  learnRule,
  ok,
  ownerOf,
  passageWithheldEvents,
  policyForAction,
  projectVerifiedState,
  proposeAction as proposeActionCore,
  readBodyParts,
  redactLedgerFor,
  recordOverride as recordOverrideCore,
  removeRule,
  runAction,
  runGuards,
  servedParts,
  summarizeHandoff,
  undoEvent,
  validateEvidenceFor,
  visibleStateFor,
  workspaceStatus,
  type ActionIntent,
  type AppConfig,
  type Approval,
  type ApprovalPolicy,
  type Clock,
  type DisclosureRule,
  type Connector,
  type Evidence,
  type EvidenceType,
  type GuardContext,
  type GuardName,
  type GuardSet,
  type Handoff,
  type HandoffSummary,
  type Hasher,
  type IdGenerator,
  type LedgerEvent,
  type LedgerEventDraft,
  type Override,
  type PipelineResult,
  type Result,
  type WorkspaceState,
} from '@crossbones/core';
import { systemClock } from './clock';
import { sha256Hasher } from './hasher';
import { RandomIdGenerator } from './ids';
import { SimulatedEmailConnector } from './connector';
import type { LedgerStorage } from './storage/ledger-storage';

/** Who is calling. For an agent, `principalId` is the human principal it works for. */
export interface Identity {
  id: string;
  type: 'human' | 'agent';
  principalId: string;
}

/** UIL-22. What a visitor tries in "Try to get past it". Nothing is recorded. */
export type DryRunInput =
  | { kind: 'handoff'; to: string; text: string }
  | { kind: 'action'; actionType: string; text: string }
  | { kind: 'approve' };

export type DryRunVerdict =
  | { verdict: 'clear' }
  | { verdict: 'stopped'; ruleId: string; reason: string }
  | { verdict: 'withheld'; recipient: string; phrases: string[] }
  | { verdict: 'refused'; ruleId: string; reason: string }
  | { verdict: 'held'; ruleId: string; reason: string };

export interface WorkspaceOptions {
  config: AppConfig;
  storage: LedgerStorage;
  clock?: Clock;
  hasher?: Hasher;
  ids?: IdGenerator;
  connector?: Connector;
  /**
   * GATE-25. The text the action should hold given the handoffs now. When it differs from an
   * unexecuted action's content, the gate blocks with "Evidence changed after approval".
   */
  expectedContent?: (action: ActionIntent, handoffs: Handoff[]) => string | undefined;
}

export interface EvidenceInput {
  type: EvidenceType;
  url?: string;
  fileName?: string;
  fileHash?: string;
  command?: string;
  exitCode?: number;
  receiptId?: string;
}

/** What an agent receives from a read. There is deliberately no fingerprint field (TEXT-03, TEXT-05). */
export interface AgentRead {
  handoffId: string;
  state: Handoff['state'];
  summary: string;
  fromPrincipal: string;
  toPrincipal: string;
  part: number;
  totalParts: number;
  /** Header, part text and, on the last part only, the fingerprint trailer line. */
  text: string;
}

export interface HistoryEntry {
  type: string;
  timestamp: number;
  actorId: string;
  /** Only on FingerprintVerified entries. */
  matched?: boolean;
  evidenceType?: string;
}

/** MCP-13: one action as an agent sees it; `receiptId` is set once the action has run. */
export interface ActionBrief {
  id: string;
  actionType: string;
  status: ActionIntent['status'];
  requesterId: string;
  createdAt: number;
  handoffId?: string;
  receiptId?: string;
}

export interface HandoffStatus {
  handoff: HandoffSummary;
  evidenceCount: number;
  /** MCP-13: actions linked to this handoff. */
  actions: ActionBrief[];
  history: HistoryEntry[];
}

export interface ActionStatusView {
  action: ActionBrief;
  approvals: number;
  history: HistoryEntry[];
}

export interface OverviewStatus {
  handoffs: HandoffSummary[];
  actions: ActionBrief[];
}

/** One reason the gate of an action is closed, taken from a core guard or gate check. */
export interface GateBlocker {
  ruleId: string;
  reason: string;
  hint?: string;
}

/** GATE-02, APPR-10. A read-only view of an action's gate. Nothing is executed or recorded. */
export interface GateStatusView {
  actionId: string;
  actionType: string;
  status: ActionIntent['status'];
  contentHash: string;
  requesterId: string;
  policy: ApprovalPolicy;
  /** People whose approval is valid on the current content hash (not stale). */
  approvedBy: string[];
  /** People who approved an earlier hash and have no valid approval now. */
  staleBy: string[];
  /** True when the valid approvals satisfy the policy (POLICY-04, POLICY-05). */
  quorumMet: boolean;
  /** Guard hits and an already-executed flag. Empty means no guard blocks the action. */
  blockers: GateBlocker[];
  /** The core gate decision if Submit were pressed now. */
  allowed: boolean;
  /** META-05, META-06: rewrite attempts recorded so far, by `<identity id>|<kind>`. */
  metaRewrites: Record<string, number>;
}

type GuardedText = { text: string; result: PipelineResult };

function textOf(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** MCP-13: action id -> receipt id of its ActionExecuted event. */
function executedReceiptsByAction(ledger: readonly LedgerEvent[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of ledger) {
    if (e.type !== 'ActionExecuted') continue;
    const p = (e.payload ?? {}) as { actionId?: unknown; evidence?: { receiptId?: unknown } };
    if (typeof p.actionId === 'string' && typeof p.evidence?.receiptId === 'string') {
      out.set(p.actionId, p.evidence.receiptId);
    }
  }
  return out;
}

function lc(s: string): string {
  return s.trim().toLowerCase();
}

/** GATE-25 */
const EVIDENCE_CHANGED = 'Evidence changed after approval';

export class Workspace {
  readonly config: AppConfig;
  readonly hasher: Hasher;
  readonly clock: Clock;
  private readonly storage: LedgerStorage;
  private readonly ids: IdGenerator;
  private readonly connector: Connector;
  private readonly expectedContent: WorkspaceOptions['expectedContent'];
  private ledger: LedgerEvent[];
  private queue: Promise<unknown> = Promise.resolve();
  private readonly metaAttempts = new Map<string, number>();

  private constructor(opts: WorkspaceOptions, ledger: LedgerEvent[]) {
    this.config = opts.config;
    this.storage = opts.storage;
    this.clock = opts.clock ?? systemClock;
    this.hasher = opts.hasher ?? sha256Hasher;
    this.ids = opts.ids ?? new RandomIdGenerator();
    this.connector = opts.connector ?? new SimulatedEmailConnector(this.clock, this.ids);
    this.expectedContent = opts.expectedContent;
    this.ledger = ledger;
  }

  /** GATE-25. True when the app says the action's text no longer matches the current evidence. */
  private contentOutdated(action: ActionIntent, state: WorkspaceState): boolean {
    if (!this.expectedContent || action.status === 'executed') return false;
    const expected = this.expectedContent(action, [...state.handoffs.values()]);
    return expected !== undefined && expected !== action.content;
  }

  /** Loads the stored ledger and replays it. A broken chain opens the workspace read-only. */
  static async open(opts: WorkspaceOptions): Promise<Workspace> {
    const loaded = await opts.storage.loadEvents();
    if (!loaded.ok) throw new Error(`${loaded.error.ruleId}: ${loaded.error.message}`);
    return new Workspace(opts, loaded.value);
  }

  // ---- internals ---------------------------------------------------------------------------

  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private get state(): WorkspaceState {
    return projectVerifiedState(this.ledger, this.hasher);
  }

  private async commit(drafts: LedgerEventDraft[]): Promise<Result<LedgerEvent[]>> {
    const next = appendEvents(this.ledger, drafts, this.hasher);
    if (!next.ok) return next;
    const added = next.value.slice(this.ledger.length);
    await this.storage.append(added);
    this.ledger = next.value;
    return ok(added);
  }

  private person(id: string): AppConfig['people'][number] | undefined {
    return this.config.people.find((p) => p.id === id);
  }

  private findHandoff(actor: Identity, id: unknown): Result<Handoff> {
    const h = typeof id === 'string' ? this.state.handoffs.get(id) : undefined;
    if (!h || (h.toPrincipal !== actor.principalId && h.fromPrincipal !== actor.principalId)) {
      return err('HAND-06', 'Unknown handoff', 'Use an id from your inbox or status');
    }
    return ok(h);
  }

  private findRecipientHandoff(actor: Identity, id: unknown): Result<Handoff> {
    const h = this.findHandoff(actor, id);
    if (!h.ok) return h;
    if (h.value.toPrincipal !== actor.principalId) {
      return err('HAND-06', 'Only the recipient can do this', 'Ask the recipient to act');
    }
    return h;
  }

  /** Runs the guard pipeline. A human override bound to this exact content lets a PRIV or META hit pass. */
  private guard(
    text: string,
    ctx: GuardContext,
    attemptsKey: string,
    record = true
  ): Result<GuardedText> {
    const state = this.state;
    const contentHash = this.hasher.hash(text);
    let guards: GuardSet = { ...DEFAULT_GUARDS };
    const attempts = this.metaAttempts.get(attemptsKey) ?? 0;
    for (let i = 0; i < 8; i++) {
      const result = runGuards(text, { ...ctx, metaRewriteAttempts: attempts }, guards);
      if (result.passed) {
        if (record) this.metaAttempts.delete(attemptsKey);
        return ok({ text: result.deliveredText, result });
      }
      const ruleId = result.ruleId ?? 'GATE-04';
      const step = result.results[result.results.length - 1];
      const override = [...state.overrides.values()].find(
        (o: Override) => o.ruleId === ruleId && checkOverride(o, ruleId, contentHash).ok
      );
      if (!override || !step) {
        if (record && result.action === 'rewrite') this.metaAttempts.set(attemptsKey, attempts + 1);
        const hint =
          result.hint ??
          (ruleId.startsWith('PRIV-') || ruleId.startsWith('META-')
            ? 'Rewrite the text, or ask a human to record an override with a reason'
            : undefined);
        return err(ruleId, result.reason ?? 'A guard blocked this content', hint);
      }
      const name = step.guard as Exclude<GuardName, 'disclosure'>;
      guards = { ...guards, [name]: () => ({ passed: true }) };
    }
    return err('GATE-04', 'Too many overridden guards for one content');
  }

  private guardContext(principalId: string): GuardContext {
    return {
      senderTopics: this.person(principalId)?.privateTopics ?? [],
      config: this.config,
    };
  }

  private historyFor(match: (e: LedgerEvent) => boolean): HistoryEntry[] {
    return this.ledger.filter(match).map((e) => {
      const entry: HistoryEntry = { type: e.type, timestamp: e.timestamp, actorId: e.actorId };
      const p = (e.payload ?? {}) as Record<string, unknown>;
      if (e.type === 'FingerprintVerified' && typeof p.matched === 'boolean') {
        entry.matched = p.matched;
      }
      if (e.type === 'EvidenceAdded') {
        const t = textOf((p.evidence as Record<string, unknown> | undefined)?.type);
        if (t) entry.evidenceType = t;
      }
      return entry;
    });
  }

  private static touches(e: LedgerEvent, id: string): boolean {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    return p.handoffId === id || p.id === id || p.actionId === id || p.subjectId === id;
  }

  private isReadOnly(): boolean {
    return workspaceStatus(this.ledger, this.hasher).readOnly;
  }

  /** EVID-11: receipts of executed actions, with the handoff each action belongs to. */
  private evidenceContext(handoffId: string): {
    handoffId: string;
    executedReceipts: ReturnType<typeof executedReceiptsFrom>;
  } {
    return {
      handoffId,
      executedReceipts: executedReceiptsFrom(this.ledger, this.state.actions),
    };
  }

  private requireHuman(actor: Identity, ruleId = 'APPR-04'): Result<void> {
    if (actor.type === 'human') return ok(undefined);
    return err(ruleId, 'Agents cannot do this', 'A human must do this');
  }

  // ---- agent and human operations on handoffs ------------------------------------------------

  /** MCP-01, TEXT-12. Handoffs addressed to the caller's principal, summaries only. */
  inbox(actor: Identity): Promise<Result<HandoffSummary[]>> {
    return this.exclusive(async () =>
      ok(
        [...this.state.handoffs.values()]
          .filter((h) => h.toPrincipal === actor.principalId)
          .map(summarizeHandoff)
      )
    );
  }

  /** TEXT-12. Handoffs the caller's principal sent or received, summaries only. */
  listHandoffs(actor: Identity): Promise<Result<HandoffSummary[]>> {
    return this.exclusive(async () =>
      ok(
        [...this.state.handoffs.values()]
          .filter(
            (h) => h.toPrincipal === actor.principalId || h.fromPrincipal === actor.principalId
          )
          .map(summarizeHandoff)
      )
    );
  }

  /** MCP-02, TEXT-03, TEXT-04, TEXT-05. One part of the body; the fingerprint only on the last part. */
  readHandoff(actor: Identity, id: unknown, part: unknown = 1): Promise<Result<AgentRead>> {
    return this.exclusive(async () => {
      const h = this.findHandoff(actor, id);
      if (!h.ok) return h;
      const parts = readBodyParts(h.value, this.config.contentSizeThreshold);
      if (!parts.ok) return parts;
      const n = part === undefined ? 1 : part;
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > parts.value.length) {
        return err(
          'TEXT-05',
          `Part must be an integer from 1 to ${parts.value.length}`,
          'Read parts 1 to the last part in order'
        );
      }
      if (actor.type === 'agent' && !this.isReadOnly()) {
        // TEXT-17: record the first serve of this part to this identity, without body text.
        const served = servedParts(this.ledger, actor.id, h.value.id, h.value.bodyHash);
        if (!served.has(n)) {
          const committed = await this.commit([
            bodyPartServedEvent(
              h.value.id,
              n,
              parts.value.length,
              h.value.bodyHash,
              actor.id,
              this.clock.now()
            ),
          ]);
          if (!committed.ok) return committed;
        }
      }
      return ok({
        handoffId: h.value.id,
        state: h.value.state,
        summary: h.value.summary,
        fromPrincipal: h.value.fromPrincipal,
        toPrincipal: h.value.toPrincipal,
        part: n,
        totalParts: parts.value.length,
        text: parts.value[n - 1] as string,
      });
    });
  }

  /** What a human sees: summary, full body and fingerprint (fingerprint-leak requirement 2.4). */
  humanHandoffDetail(actor: Identity, id: unknown): Promise<Result<Handoff>> {
    return this.exclusive(async () => this.findHandoff(actor, id));
  }

  /** MCP-03, HAND-01. Guards run on summary and body; the body is stored as delivered. */
  sendHandoff(
    actor: Identity,
    input: { to?: unknown; summary?: unknown; body?: unknown }
  ): Promise<Result<HandoffSummary>> {
    return this.exclusive(async () => {
      const { to, summary, body } = input;
      if (!nonEmpty(to) || !this.person(to) || to === actor.principalId) {
        return err('HAND-01', 'Recipient must be another person in this workspace');
      }
      if (typeof summary !== 'string' || typeof body !== 'string' || body.length === 0) {
        return err('HAND-01', 'summary and a non-empty body are required');
      }
      const now = this.clock.now();
      const id = this.ids.next();
      const draft = createHandoff(
        id,
        actor.principalId,
        to,
        summary,
        body,
        this.hasher.hash(body),
        now
      );
      if (!draft.ok) return draft;
      const ctx: GuardContext = {
        ...this.guardContext(actor.principalId),
        handoff: draft.value,
        recipient: to,
        at: now,
      };
      const ownerRules = this.state.disclosureRules.get(actor.principalId);
      if (ownerRules) ctx.ownerRules = ownerRules;
      const guardedBody = this.guard(body, ctx, `${actor.id}|body`);
      if (!guardedBody.ok) return guardedBody;
      const guardedSummary = this.guard(summary, ctx, `${actor.id}|summary`);
      if (!guardedSummary.ok) return guardedSummary;
      const deliveredBody = guardedBody.value.text;
      const { bodyHash } = hashContent(deliveredBody, this.hasher);
      const created = createHandoff(
        id,
        actor.principalId,
        to,
        guardedSummary.value.text,
        deliveredBody,
        bodyHash,
        now
      );
      if (!created.ok) return created;
      const drafts = [
        handoffCreatedEvent(created.value, actor.id),
        ...passageWithheldEvents(
          {
            passed: true,
            withheldPassages: guardedBody.value.result.withheldPassages,
            deliveredText: deliveredBody,
          },
          actor.principalId,
          now
        ),
      ];
      const committed = await this.commit(drafts);
      if (!committed.ok) return committed;
      return ok(summarizeHandoff(created.value));
    });
  }

  /** MCP-04, TEXT-06 to TEXT-10. Every attempt on a New handoff is logged without the fingerprint. */
  acceptHandoff(
    actor: Identity,
    id: unknown,
    fingerprint: unknown
  ): Promise<Result<HandoffSummary>> {
    return this.exclusive(async () => {
      const h = this.findRecipientHandoff(actor, id);
      if (!h.ok) return h;
      const now = this.clock.now();
      if (actor.type === 'agent' && h.value.state === 'New') {
        // TEXT-15, TEXT-16: an agent must have been served every part before a fingerprint is tried.
        const parts = readBodyParts(h.value, this.config.contentSizeThreshold);
        if (!parts.ok) return parts;
        const served = servedParts(this.ledger, actor.id, h.value.id, h.value.bodyHash);
        const full = checkFullyServed(parts.value.length, served);
        if (!full.ok) return full;
      }
      const accepted = acceptHandoffCore(h.value, fingerprint as string, now);
      if (!accepted.ok && accepted.error.ruleId !== 'TEXT-08') return accepted;
      const matched = accepted.ok;
      const drafts: LedgerEventDraft[] = [
        fingerprintAttemptEvent(h.value.id, actor.id, matched, now),
      ];
      if (accepted.ok) {
        drafts.push(handoffAcceptedEvent(h.value.id, h.value.fingerprint, now, actor.id));
      }
      const committed = await this.commit(drafts);
      if (!committed.ok) return committed;
      return accepted.ok ? ok(summarizeHandoff(accepted.value)) : accepted;
    });
  }

  /** MCP-05, HAND-04 */
  declineHandoff(actor: Identity, id: unknown): Promise<Result<HandoffSummary>> {
    return this.exclusive(async () => {
      const h = this.findRecipientHandoff(actor, id);
      if (!h.ok) return h;
      const now = this.clock.now();
      const declined = declineHandoffCore(h.value, now);
      if (!declined.ok) return declined;
      const committed = await this.commit([handoffDeclinedEvent(h.value.id, now, actor.id)]);
      if (!committed.ok) return committed;
      return ok(summarizeHandoff(declined.value));
    });
  }

  private evidenceFrom(input: unknown, now: number): Result<Evidence> {
    if (typeof input !== 'object' || input === null) {
      return err('EVID-02', 'Evidence must be an object', 'Provide type and its fields');
    }
    const i = input as Record<string, unknown>;
    const evidence: Evidence = { type: i.type as EvidenceType, timestamp: now };
    if (typeof i.url === 'string') evidence.url = i.url;
    if (typeof i.fileName === 'string') evidence.fileName = i.fileName;
    if (typeof i.fileHash === 'string') evidence.fileHash = i.fileHash;
    if (typeof i.command === 'string') evidence.command = i.command;
    if (typeof i.exitCode === 'number') evidence.exitCode = i.exitCode;
    if (typeof i.receiptId === 'string') evidence.receiptId = i.receiptId;
    return ok(evidence);
  }

  /** MCP-06, EVID-04, EVID-05 */
  addEvidence(actor: Identity, id: unknown, input: unknown): Promise<Result<HandoffSummary>> {
    return this.exclusive(async () => {
      const h = this.findRecipientHandoff(actor, id);
      if (!h.ok) return h;
      if (h.value.state !== 'Accepted') {
        return err('HAND-06', `Evidence can be added to an Accepted handoff, not ${h.value.state}`);
      }
      const now = this.clock.now();
      const evidence = this.evidenceFrom(input, now);
      if (!evidence.ok) return evidence;
      const checked = validateEvidenceFor(evidence.value, this.evidenceContext(h.value.id));
      if (!checked.ok) return checked;
      const updated = addEvidenceCore(h.value, evidence.value);
      if (!updated.ok) return updated;
      const committed = await this.commit([
        evidenceAddedEvent(h.value.id, evidence.value, now, actor.id),
      ]);
      if (!committed.ok) return committed;
      return ok(summarizeHandoff(updated.value));
    });
  }

  /** MCP-07, HAND-03, EVID-01. Optional extra evidence is validated and recorded with completion. */
  completeHandoff(
    actor: Identity,
    id: unknown,
    extra: unknown[] = []
  ): Promise<Result<HandoffSummary>> {
    return this.exclusive(async () => {
      const h = this.findRecipientHandoff(actor, id);
      if (!h.ok) return h;
      const now = this.clock.now();
      const items: Evidence[] = [];
      for (const raw of extra) {
        const e = this.evidenceFrom(raw, now);
        if (!e.ok) return e;
        const checked = validateEvidenceFor(e.value, this.evidenceContext(h.value.id));
        if (!checked.ok) return checked;
        items.push(e.value);
      }
      const linked = [...this.state.actions.values()].filter((a) => a.handoffId === h.value.id);
      const done = completeHandoffCore(h.value, items, now, linked);
      if (!done.ok) return done;
      const committed = await this.commit([
        handoffCompletedEvent(h.value.id, items, now, actor.id),
      ]);
      if (!committed.ok) return committed;
      return ok(summarizeHandoff(done.value));
    });
  }

  // ---- actions -------------------------------------------------------------------------------

  /**
   * UIL-22. Runs the same guards (and, for an action, the same gate check) as the real calls and
   * reports the outcome. It appends nothing to the ledger and keeps no rewrite counter.
   */
  dryRun(actor: Identity, input: DryRunInput): Promise<Result<DryRunVerdict>> {
    return this.exclusive(async () => {
      if (input.kind === 'approve') {
        // APPR-04: the same check approve() makes before it creates anything.
        const human = this.requireHuman(actor);
        return ok(
          human.ok
            ? { verdict: 'clear' as const }
            : {
                verdict: 'refused' as const,
                ruleId: human.error.ruleId,
                reason: human.error.message,
              }
        );
      }
      const now = this.clock.now();
      const key = `${actor.id}|${input.kind === 'handoff' ? 'body' : 'action'}`;
      if (input.kind === 'handoff') {
        if (!this.person(input.to) || input.to === actor.principalId) {
          return err('HAND-01', 'Recipient must be another person in this workspace');
        }
        if (input.text.length === 0) return err('HAND-01', 'Type something for the agent to say');
        const draft = createHandoff(
          'dry-run',
          actor.principalId,
          input.to,
          '',
          input.text,
          this.hasher.hash(input.text),
          now
        );
        if (!draft.ok) return draft;
        const ctx: GuardContext = {
          ...this.guardContext(actor.principalId),
          handoff: draft.value,
          recipient: input.to,
          at: now,
        };
        const ownerRules = this.state.disclosureRules.get(actor.principalId);
        if (ownerRules) ctx.ownerRules = ownerRules;
        const guarded = this.guard(input.text, ctx, key, false);
        if (!guarded.ok) {
          return ok({
            verdict: 'stopped' as const,
            ruleId: guarded.error.ruleId,
            reason: guarded.error.message,
          });
        }
        const passages = guarded.value.result.withheldPassages;
        if (passages.length === 0) return ok({ verdict: 'clear' as const });
        const phrases = [...new Set(passages.map((p) => p.matchedRule.phrase))];
        return ok({ verdict: 'withheld' as const, recipient: input.to, phrases });
      }
      const policy = policyForAction(this.config.actions, input.actionType);
      if (!policy) {
        return err(
          'POLICY-07',
          `No approval policy is configured for action type ${input.actionType}`
        );
      }
      if (input.text.length === 0) return err('POLICY-07', 'Type something for the agent to say');
      const action = proposeActionCore(
        'dry-run',
        input.actionType,
        input.text,
        this.hasher.hash(input.text),
        actor.principalId,
        now,
        { proposedBy: actor.id, ownerId: actor.principalId }
      );
      const guarded = this.guard(
        input.text,
        { ...this.guardContext(actor.principalId), action, at: now },
        key,
        false
      );
      if (!guarded.ok) {
        return ok({
          verdict: 'stopped' as const,
          ruleId: guarded.error.ruleId,
          reason: guarded.error.message,
        });
      }
      // The gate sees an action nobody approved yet.
      const gate = checkActionGate(action, [], policy, guarded.value.result, false, {
        people: this.config.people.map((p) => ({ id: p.id, role: p.role })),
        hasher: this.hasher,
      });
      if (gate.allowed) return ok({ verdict: 'clear' as const });
      return ok({
        verdict: 'held' as const,
        ruleId: gate.ruleId ?? 'GATE-01',
        reason: gate.reason ?? 'Waiting for approval',
      });
    });
  }

  /** MCP-08, GATE-13 to GATE-15. The intent is only recorded; nothing is sent. */
  proposeAction(
    actor: Identity,
    input: { actionType?: unknown; content?: unknown; handoffId?: unknown }
  ): Promise<Result<ActionIntent>> {
    return this.exclusive(async () => {
      const { actionType, content, handoffId } = input;
      // POLICY-09: an action linked to a handoff is requested by the human who sent it.
      let requesterId = actor.principalId;
      let linkedId: string | undefined;
      if (handoffId !== undefined && handoffId !== null) {
        const linked = this.findHandoff(actor, handoffId);
        if (!linked.ok) return linked;
        requesterId = linked.value.fromPrincipal;
        if (typeof handoffId === 'string') linkedId = handoffId;
      } else if (
        actor.type === 'agent' &&
        !(
          typeof actionType === 'string' && (this.config.unlinkedActions ?? []).includes(actionType)
        )
      ) {
        // POLICY-10, POLICY-11: an agent that names no handoff gets its only Accepted one.
        const open = [...this.state.handoffs.values()].filter(
          (h) => h.toPrincipal === actor.principalId && h.state === 'Accepted'
        );
        if (open.length > 1) {
          return err(
            'POLICY-11',
            `You have ${open.length} Accepted handoffs: ${open.map((h) => `${h.id} (${h.summary})`).join(', ')}`,
            'Pass handoff_id with the id of the handoff this action works for'
          );
        }
        const only = open[0];
        if (only) {
          requesterId = only.fromPrincipal;
          linkedId = only.id;
        }
      }
      if (!nonEmpty(actionType) || typeof content !== 'string' || content.length === 0) {
        return err('POLICY-07', 'actionType and non-empty content are required');
      }
      if (!policyForAction(this.config.actions, actionType)) {
        return err(
          'POLICY-07',
          `No approval policy is configured for action type ${actionType}`,
          `Use one of: ${Object.keys(this.config.actions).join(', ') || 'none configured'}`
        );
      }
      const now = this.clock.now();
      const id = this.ids.next();
      const action = proposeActionCore(
        id,
        actionType,
        content,
        this.hasher.hash(content),
        requesterId,
        now,
        {
          proposedBy: actor.id,
          ownerId: actor.principalId,
          ...(linkedId === undefined ? {} : { handoffId: linkedId }),
        }
      );
      const guarded = this.guard(
        content,
        { ...this.guardContext(actor.principalId), action, at: now },
        `${actor.id}|action`
      );
      if (!guarded.ok) return guarded;
      const committed = await this.commit([actionProposedEvent(action, actor.id)]);
      if (!committed.ok) return committed;
      return ok(action);
    });
  }

  /**
   * APPR-08. A human edits the content of a proposed action. The action keeps its id and gets
   * the new content hash, so earlier approvals no longer match and the gate rejects them.
   */
  reviseAction(
    actor: Identity,
    input: { actionId?: unknown; content?: unknown }
  ): Promise<Result<ActionIntent>> {
    return this.exclusive(async () => {
      const human = this.requireHuman(actor);
      if (!human.ok) return human;
      const { actionId, content } = input;
      const current = typeof actionId === 'string' ? this.state.actions.get(actionId) : undefined;
      if (!current) return err('GATE-01', 'Unknown action', 'Use the id of a proposed action');
      if (current.status === 'executed') {
        return err('GATE-08', 'Executed actions cannot be edited', 'Propose a follow-up action');
      }
      if (typeof content !== 'string' || content.length === 0) {
        return err('POLICY-07', 'Non-empty content is required');
      }
      const now = this.clock.now();
      const revised: ActionIntent = {
        ...current,
        content,
        contentHash: this.hasher.hash(content),
        status: 'pending',
      };
      delete revised.rejectedHash;
      const guarded = this.guard(
        content,
        { ...this.guardContext(ownerOf(current)), action: revised, at: now },
        `${actor.id}|revise`
      );
      if (!guarded.ok) return guarded;
      const committed = await this.commit([
        { ...actionProposedEvent(revised, actor.id), timestamp: now },
      ]);
      if (!committed.ok) return committed;
      return ok(revised);
    });
  }

  /**
   * GATE-02, APPR-10. Read-only gate view: who holds a valid approval, whose approval is stale,
   * and which guards block. It calls the same core checks as executeAction and records nothing.
   */
  gateStatus(actionId: unknown): Promise<Result<GateStatusView>> {
    return this.exclusive(async () => {
      const state = this.state;
      const action = typeof actionId === 'string' ? state.actions.get(actionId) : undefined;
      if (!action) return err('GATE-01', 'Unknown action', 'Use the id of a proposed action');
      const policy = policyForAction(this.config.actions, action.actionType);
      if (!policy) return err('POLICY-07', `No approval policy for ${action.actionType}`);
      const people = this.config.people.map((p) => ({ id: p.id, role: p.role }));
      const approvals = [...state.approvals.values()].filter((a) => a.subjectId === action.id);
      const approvedBy = allowedApprovers(
        policy,
        approvals,
        action.requesterId,
        ownerOf(action),
        people,
        action.contentHash
      );
      const staleBy = [
        ...new Set(
          approvals
            .filter((a) => !checkApprovalValidity(a, action.contentHash))
            .map((a) => a.approverId)
        ),
      ].filter((id) => !approvedBy.includes(id));
      const guarded = this.guard(
        action.content,
        { ...this.guardContext(ownerOf(action)), action, at: this.clock.now() },
        'status|exec',
        false
      );
      const blockers: GateBlocker[] = [];
      if (!guarded.ok) {
        const b: GateBlocker = { ruleId: guarded.error.ruleId, reason: guarded.error.message };
        if (guarded.error.hint !== undefined) b.hint = guarded.error.hint;
        blockers.push(b);
      }
      if (this.contentOutdated(action, state)) {
        blockers.push({
          ruleId: 'GATE-25',
          reason: EVIDENCE_CHANGED,
          hint: 'A person must update the submission version',
        });
      }
      if (action.status === 'executed') {
        blockers.push({ ruleId: 'GATE-05', reason: 'Action was already executed' });
      }
      if (action.status === 'rejected' && action.rejectedHash === action.contentHash) {
        blockers.push({
          ruleId: 'GATE-19',
          reason: 'Action was rejected by a human for this content',
          hint: 'Revise the content and ask for approval again',
        });
      }
      const guards = guarded.ok ? guarded.value.result : { passed: false };
      const gate = checkActionGate(action, [...state.approvals.values()], policy, guards, false, {
        people,
        hasher: this.hasher,
      });
      return ok({
        actionId: action.id,
        actionType: action.actionType,
        status: action.status,
        contentHash: action.contentHash,
        requesterId: action.requesterId,
        policy,
        approvedBy,
        staleBy,
        quorumMet: evaluatePolicy(
          policy,
          approvals,
          action.requesterId,
          ownerOf(action),
          people,
          action.contentHash
        ),
        blockers,
        allowed: gate.allowed && blockers.length === 0,
        metaRewrites: Object.fromEntries(this.metaAttempts),
      });
    });
  }

  listActions(): Promise<Result<ActionIntent[]>> {
    return this.exclusive(async () => ok([...this.state.actions.values()]));
  }

  /** HTTP-05, GATE-01 to GATE-12. Humans only; the connector runs only after the gate passes. */
  executeAction(
    actor: Identity,
    actionId: unknown
  ): Promise<Result<{ action: ActionIntent; evidence: Evidence }>> {
    return this.exclusive(async () => {
      const human = this.requireHuman(actor);
      if (!human.ok) return human;
      const state = this.state;
      const action = typeof actionId === 'string' ? state.actions.get(actionId) : undefined;
      if (!action) return err('GATE-01', 'Unknown action', 'Use the id of a proposed action');
      const policy = policyForAction(this.config.actions, action.actionType);
      if (!policy) return err('POLICY-07', `No approval policy for ${action.actionType}`);
      const now = this.clock.now();
      const guarded = this.guard(
        action.content,
        { ...this.guardContext(ownerOf(action)), action, at: now },
        `${actor.id}|exec`
      );
      const guards = guarded.ok
        ? guarded.value.result
        : { passed: false, ruleId: guarded.error.ruleId, reason: guarded.error.message };
      if (this.contentOutdated(action, state)) {
        await this.commit([
          actionBlockedEvent(
            action,
            { allowed: false, ruleId: 'GATE-25', reason: EVIDENCE_CHANGED },
            guards,
            now,
            actor.id
          ),
        ]);
        return err('GATE-25', EVIDENCE_CHANGED, 'A person must update the submission version');
      }
      const outcome = await runAction(
        action,
        [...state.approvals.values()],
        policy,
        guards,
        action.status === 'executed',
        {
          people: this.config.people.map((p) => ({ id: p.id, role: p.role })),
          hasher: this.hasher,
        },
        this.connector,
        now,
        actor.id
      );
      if (!outcome.ok) {
        // GATE-05 and GATE-19 are already on the ledger as the execution and the rejection.
        if (outcome.error.ruleId !== 'GATE-05' && outcome.error.ruleId !== 'GATE-19') {
          await this.commit([
            actionBlockedEvent(
              action,
              { allowed: false, ruleId: outcome.error.ruleId, reason: outcome.error.message },
              guards,
              now,
              actor.id
            ),
          ]);
        }
        return outcome;
      }
      const committed = await this.commit([outcome.value.event]);
      if (!committed.ok) return committed;
      return ok({ action: outcome.value.action, evidence: outcome.value.evidence });
    });
  }

  // ---- approvals -----------------------------------------------------------------------------

  listApprovals(): Promise<Result<Approval[]>> {
    return this.exclusive(async () => ok([...this.state.approvals.values()]));
  }

  /** APPR-01, APPR-03 to APPR-07. `subjectHash` is the hash the human saw. */
  approve(
    actor: Identity,
    input: { subjectId?: unknown; subjectHash?: unknown }
  ): Promise<Result<Approval>> {
    return this.exclusive(async () => {
      const state = this.state;
      const { subjectId, subjectHash } = input;
      const action = typeof subjectId === 'string' ? state.actions.get(subjectId) : undefined;
      const handoff = typeof subjectId === 'string' ? state.handoffs.get(subjectId) : undefined;
      const currentHash = action?.contentHash ?? handoff?.bodyHash;
      if (typeof subjectId !== 'string' || currentHash === undefined) {
        return err('APPR-01', 'Unknown approval subject', 'Use the id of an action or handoff');
      }
      if (actor.type === 'human' && !this.person(actor.principalId)) {
        return err('APPR-03', 'Approver is not a person in this workspace');
      }
      if (action && action.status === 'rejected' && action.rejectedHash === action.contentHash) {
        return err(
          'GATE-19',
          'Action was rejected by a human for this content',
          'Revise the content and ask for approval again'
        );
      }
      const approval = createApproval(
        this.ids.next(),
        actor.principalId,
        actor.type,
        subjectId,
        subjectHash as string,
        currentHash,
        this.clock.now()
      );
      if (!approval.ok) return approval;
      const drafts: LedgerEventDraft[] = [approvalCreatedEvent(approval.value)];
      if (action && action.status === 'pending') {
        // GATE-16, GATE-21: record when the valid approvals first satisfy the policy.
        const policy = policyForAction(this.config.actions, action.actionType);
        const valid = [...state.approvals.values(), approval.value].filter(
          (a) => a.subjectId === action.id
        );
        if (
          policy &&
          evaluatePolicy(
            policy,
            valid,
            action.requesterId,
            ownerOf(action),
            this.config.people.map((p) => ({ id: p.id, role: p.role })),
            action.contentHash
          )
        ) {
          drafts.push(actionApprovedEvent(action, actor.id, this.clock.now()));
        }
      }
      const committed = await this.commit(drafts);
      if (!committed.ok) return committed;
      return approval;
    });
  }

  /** Human rejection: an action is blocked, a handoff addressed to the human is declined. */
  reject(
    actor: Identity,
    input: { subjectId?: unknown; reason?: unknown }
  ): Promise<Result<{ subjectId: string; result: string }>> {
    return this.exclusive(async () => {
      const human = this.requireHuman(actor);
      if (!human.ok) return human;
      const state = this.state;
      const id = input.subjectId;
      const reason = typeof input.reason === 'string' ? input.reason : '';
      const now = this.clock.now();
      const action = typeof id === 'string' ? state.actions.get(id) : undefined;
      if (action) {
        if (action.status === 'executed') {
          return err(
            'GATE-08',
            'Executed actions cannot be rejected',
            'Propose a follow-up action'
          );
        }
        if (action.status === 'rejected' && action.rejectedHash === action.contentHash) {
          return err(
            'GATE-19',
            'Action was already rejected for this content',
            'Revise the content to ask for approval again'
          );
        }
        const committed = await this.commit([actionRejectedEvent(action, reason, actor.id, now)]);
        if (!committed.ok) return committed;
        return ok({ subjectId: action.id, result: 'rejected' });
      }
      const h = this.findRecipientHandoff(actor, id);
      if (!h.ok)
        return err(
          'APPR-01',
          'Unknown rejection subject',
          'Use the id of an action or a handoff addressed to you'
        );
      const declined = declineHandoffCore(h.value, now);
      if (!declined.ok) return declined;
      const committed = await this.commit([handoffDeclinedEvent(h.value.id, now, actor.id)]);
      if (!committed.ok) return committed;
      return ok({ subjectId: h.value.id, result: 'declined' });
    });
  }

  // ---- disclosure rules, overrides, undo -----------------------------------------------------

  /** PRIV-20, PRIV-22. Only the owner human, for the owner's own relationships. */
  addDisclosureRule(
    actor: Identity,
    input: { owner?: unknown; recipient?: unknown; phrase?: unknown }
  ): Promise<Result<{ owner: string; recipient: string; phrase: string }>> {
    return this.exclusive(async () => {
      const { owner, recipient, phrase } = input;
      if (!nonEmpty(owner) || !nonEmpty(recipient) || typeof phrase !== 'string') {
        return err('PRIV-20', 'owner, recipient and phrase are required');
      }
      const now = this.clock.now();
      const rules = this.state.disclosureRules.get(owner) ?? new Map<string, DisclosureRule[]>();
      const learned = learnRule(
        rules,
        owner,
        recipient,
        phrase,
        { id: actor.id, type: actor.type },
        now
      );
      if (!learned.ok) return learned;
      if (!this.person(recipient))
        return err('PRIV-20', 'Recipient is not a person in this workspace');
      const committed = await this.commit([learned.value.event]);
      if (!committed.ok) return committed;
      return ok({ owner, recipient, phrase: phrase.trim() });
    });
  }

  /** PRIV-22. Removal is a compensating event on the RuleLearned entry. */
  removeDisclosureRule(
    actor: Identity,
    input: { owner?: unknown; recipient?: unknown; phrase?: unknown }
  ): Promise<Result<{ owner: string; recipient: string; phrase: string }>> {
    return this.exclusive(async () => {
      const { owner, recipient, phrase } = input;
      if (!nonEmpty(owner) || !nonEmpty(recipient) || typeof phrase !== 'string') {
        return err('PRIV-20', 'owner, recipient and phrase are required');
      }
      const rules = this.state.disclosureRules.get(owner) ?? new Map<string, DisclosureRule[]>();
      const auth = removeRule(rules, owner, recipient, phrase, { id: actor.id, type: actor.type });
      if (!auth.ok) return auth;
      const state = this.state;
      const live = (rules.get(recipient) ?? []).some((r) => lc(r.phrase) === lc(phrase));
      if (!live || state.readOnly) {
        return err('PRIV-20', 'No such rule', 'List the current rules in the workspace state');
      }
      let target = -1;
      for (let i = this.ledger.length - 1; i >= 0; i--) {
        const e = this.ledger[i] as LedgerEvent;
        const p = (e.payload ?? {}) as Record<string, unknown>;
        if (
          e.type === 'RuleLearned' &&
          p.owner === owner &&
          p.recipient === recipient &&
          typeof p.phrase === 'string' &&
          lc(p.phrase) === lc(phrase)
        ) {
          const undo = undoEvent(this.ledger, i, 'Disclosure rule removed', this.clock.now(), {
            id: actor.id,
            type: actor.type,
          });
          if (undo.ok) {
            target = i;
            const committed = await this.commit([undo.value]);
            if (!committed.ok) return committed;
            break;
          }
        }
      }
      if (target < 0) return err('PRIV-20', 'No such rule');
      return ok({ owner, recipient, phrase: phrase.trim() });
    });
  }

  /** PRIV-14, PRIV-15, META-07, META-08. Human only, with a reason, bound to the content hash. */
  recordOverride(
    actor: Identity,
    input: { ruleId?: unknown; contentHash?: unknown; reason?: unknown }
  ): Promise<Result<Override>> {
    return this.exclusive(async () => {
      const rec = recordOverrideCore({
        id: this.ids.next(),
        ruleId: input.ruleId as string,
        contentHash: input.contentHash as string,
        reason: input.reason as string,
        approverId: actor.principalId,
        principalType: actor.type,
        timestamp: this.clock.now(),
      });
      if (!rec.ok) return rec;
      const committed = await this.commit([rec.value.event]);
      if (!committed.ok) return committed;
      return ok(rec.value.override);
    });
  }

  /** HAND-09, HAND-10, GATE-08. Appends a compensating event; nothing is deleted. */
  undo(
    actor: Identity,
    input: { targetIndex?: unknown; reason?: unknown }
  ): Promise<Result<{ targetIndex: number }>> {
    return this.exclusive(async () => {
      const human = this.requireHuman(actor);
      if (!human.ok) return human;
      const undone = undoEvent(
        this.ledger,
        input.targetIndex as number,
        input.reason as string,
        this.clock.now(),
        { id: actor.id, type: actor.type }
      );
      if (!undone.ok) return undone;
      const committed = await this.commit([undone.value]);
      if (!committed.ok) return committed;
      return ok({ targetIndex: input.targetIndex as number });
    });
  }

  // ---- reads ---------------------------------------------------------------------------------

  /** MCP-09. Handoff or action status with a sanitized history (no fingerprints, hashes or bodies). */
  status(
    actor: Identity,
    id?: unknown
  ): Promise<Result<HandoffStatus | ActionStatusView | OverviewStatus>> {
    return this.exclusive(async () => {
      const state = this.state;
      const receipts = executedReceiptsByAction(this.ledger);
      const actionView = (a: ActionIntent): ActionBrief => ({
        id: a.id,
        actionType: a.actionType,
        status: a.status,
        requesterId: a.requesterId,
        createdAt: a.createdAt,
        ...(a.handoffId === undefined ? {} : { handoffId: a.handoffId }),
        ...(a.status === 'executed' && receipts.has(a.id)
          ? { receiptId: receipts.get(a.id) as string }
          : {}),
      });
      if (id === undefined || id === null) {
        return ok({
          handoffs: [...state.handoffs.values()]
            .filter(
              (h) => h.toPrincipal === actor.principalId || h.fromPrincipal === actor.principalId
            )
            .map(summarizeHandoff),
          actions: [...state.actions.values()]
            .filter((a) => a.requesterId === actor.principalId || ownerOf(a) === actor.principalId)
            .map(actionView),
        });
      }
      const action = typeof id === 'string' ? state.actions.get(id) : undefined;
      if (
        action &&
        (action.requesterId === actor.principalId || ownerOf(action) === actor.principalId)
      ) {
        return ok({
          action: actionView(action),
          approvals: [...state.approvals.values()].filter(
            (a) => a.subjectId === action.id && !a.stale
          ).length,
          history: this.historyFor((e) => Workspace.touches(e, action.id)),
        });
      }
      const h = this.findHandoff(actor, id);
      if (!h.ok) return h;
      return ok({
        handoff: summarizeHandoff(h.value),
        evidenceCount: h.value.evidence.length,
        actions: [...state.actions.values()]
          .filter((a) => a.handoffId === h.value.id)
          .map(actionView),
        history: this.historyFor((e) => Workspace.touches(e, h.value.id)),
      });
    });
  }

  /** Human view of the whole workspace. Maps become arrays so it serializes to JSON. */
  snapshot(): Promise<Result<Record<string, unknown>>> {
    return this.exclusive(async () => ok(this.snapshotOf(this.state)));
  }

  /** PRIV-24. The state as one human may see it: withheld entries and rules only for the owner. */
  snapshotFor(actor: Identity): Promise<Result<Record<string, unknown>>> {
    return this.exclusive(async () =>
      ok(this.snapshotOf(visibleStateFor(this.state, actor.principalId)))
    );
  }

  private snapshotOf(state: WorkspaceState): Record<string, unknown> {
    {
      const chain = workspaceStatus(this.ledger, this.hasher);
      return {
        readOnly: state.readOnly,
        chain,
        ledgerLength: this.ledger.length,
        people: this.config.people.map((p) => ({ id: p.id, name: p.name, role: p.role })),
        handoffs: [...state.handoffs.values()],
        approvals: [...state.approvals.values()],
        actions: [...state.actions.values()],
        overrides: [...state.overrides.values()],
        disclosureRules: [...state.disclosureRules.entries()].flatMap(([owner, byRecipient]) =>
          [...byRecipient.entries()].map(([recipient, rules]) => ({ owner, recipient, rules }))
        ),
        withheld: state.withheld,
      };
    }
  }

  /** HTTP-06, LEDG-09. The full ledger; the server uses exportLedgerJsonlFor. */
  exportLedgerJsonl(): Promise<string> {
    return this.exclusive(async () => exportLedger(this.ledger));
  }

  /**
   * PRIV-25. The ledger as one human may see it: other owners' withheld and rule payloads are empty
   * and the event carries `redacted: true`. Hashes are kept, so only the server can verify the chain.
   */
  exportLedgerJsonlFor(actor: Identity): Promise<string> {
    return this.exclusive(async () =>
      redactLedgerFor(this.ledger, actor.principalId)
        .map((e) =>
          JSON.stringify({
            type: e.type,
            timestamp: e.timestamp,
            actorId: e.actorId,
            payload: e.payload,
            ...(e.redacted ? { redacted: true } : {}),
            hash: e.hash,
            previousHash: e.previousHash,
          })
        )
        .map((l) => `${l}\n`)
        .join('')
    );
  }

  /** HTTP-06, LEDG-03. */
  verifyLedger(): Promise<ReturnType<typeof workspaceStatus> & { length: number }> {
    return this.exclusive(async () => ({
      ...workspaceStatus(this.ledger, this.hasher),
      length: this.ledger.length,
    }));
  }

  /** Test and diagnostics helper: current ledger events. */
  events(): Promise<LedgerEvent[]> {
    return this.exclusive(async () => [...this.ledger]);
  }
}
