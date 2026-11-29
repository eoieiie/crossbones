// Demo mode: the core workspace runs in the page and persists its ledger to localStorage.
import { err, ok, type AppConfig, type LedgerEvent, type Result } from '@crossbones/core';
import {
  LocalStorageAdapter,
  Workspace,
  type DryRunInput,
  type Identity,
  type LedgerStorage,
  type WorkspaceOptions,
} from '@crossbones/adapters/browser';
import type {
  AgentInfo,
  EvidenceInput,
  VerifyView,
  WorkspaceClient,
  WorkspaceSnapshot,
} from './types';

export interface BrowserClientOptions {
  config: AppConfig;
  humanId: string;
  /** Ledger written once when the storage is empty. */
  seed?: LedgerEvent[];
  /** Defaults to localStorage under `crossbones.ledger`. */
  storage?: LedgerStorage;
  workspace?: Pick<WorkspaceOptions, 'clock' | 'ids' | 'hasher' | 'connector'>;
}

export class BrowserWorkspaceClient implements WorkspaceClient {
  readonly mode = 'demo' as const;
  readonly agents: AgentInfo[];
  private human: string;

  private constructor(
    private readonly ws: Workspace,
    humanId: string
  ) {
    this.human = humanId;
    this.agents = ws.config.people.map((p) => ({
      id: `${p.id}-agent`,
      name: `${p.name}'s agent`,
      principalId: p.id,
      scripted: true,
    }));
  }

  /** DEMO-05. An empty storage is initialized from the seeded ledger events. */
  static async open(opts: BrowserClientOptions): Promise<BrowserWorkspaceClient> {
    const storage = opts.storage ?? new LocalStorageAdapter();
    if (opts.seed && opts.seed.length > 0) {
      const existing = await storage.loadEvents();
      if (existing.ok && existing.value.length === 0) await storage.append(opts.seed);
    }
    const ws = await Workspace.open({ config: opts.config, storage, ...opts.workspace });
    return new BrowserWorkspaceClient(ws, opts.humanId);
  }

  get humanId(): string {
    return this.human;
  }

  /** The workspace behind this client, for apps that script agents against the same facade. */
  get workspace(): Workspace {
    return this.ws;
  }

  /** Identity of a person acting as a human. */
  humanIdentity(personId: string): Identity {
    return { id: personId, type: 'human', principalId: personId };
  }

  /** Identity of one of this client's agents, or an error for an unknown id. */
  agentIdentity(agentId: string): Result<Identity> {
    return this.agent(agentId);
  }

  setHuman(personId: string): Result<void> {
    this.human = personId;
    return ok(undefined);
  }

  private get actor(): Identity {
    return { id: this.human, type: 'human', principalId: this.human };
  }

  private agent(agentId: string): Result<Identity> {
    const a = this.agents.find((x) => x.id === agentId);
    if (!a) return err('AUTH-05', `Unknown agent ${agentId}`);
    return { ok: true, value: { id: a.id, type: 'agent', principalId: a.principalId } };
  }

  async snapshot(): Promise<Result<WorkspaceSnapshot>> {
    const r = await this.ws.snapshot();
    return r.ok ? { ok: true, value: r.value as unknown as WorkspaceSnapshot } : r;
  }

  async ledger(): Promise<Result<LedgerEvent[]>> {
    return { ok: true, value: await this.ws.events() };
  }

  async verify(): Promise<Result<VerifyView>> {
    const v = await this.ws.verifyLedger();
    return {
      ok: true,
      value: {
        valid: !v.readOnly,
        brokenIndex: v.brokenIndex,
        message: v.message,
        length: v.length,
      },
    };
  }

  accept(handoffId: string, fingerprint: string) {
    return this.ws.acceptHandoff(this.actor, handoffId, fingerprint);
  }

  decline(handoffId: string) {
    return this.ws.declineHandoff(this.actor, handoffId);
  }

  approve(subjectId: string, subjectHash: string) {
    return this.ws.approve(this.actor, { subjectId, subjectHash });
  }

  reject(subjectId: string, reason?: string) {
    return this.ws.reject(this.actor, { subjectId, reason });
  }

  execute(actionId: string) {
    return this.ws.executeAction(this.actor, actionId);
  }

  gateStatus(actionId: string) {
    return this.ws.gateStatus(actionId);
  }

  addEvidence(handoffId: string, input: EvidenceInput) {
    return this.ws.addEvidence(this.actor, handoffId, input);
  }

  reviseAction(actionId: string, content: string) {
    return this.ws.reviseAction(this.actor, { actionId, content });
  }

  override(ruleId: string, contentHash: string, reason: string) {
    return this.ws.recordOverride(this.actor, { ruleId, contentHash, reason });
  }

  dontSend(recipientId: string, phrase: string) {
    return this.ws.addDisclosureRule(this.actor, {
      owner: this.human,
      recipient: recipientId,
      phrase,
    });
  }

  async agentInbox(agentId: string) {
    const a = this.agent(agentId);
    return a.ok ? this.ws.inbox(a.value) : a;
  }

  async agentSend(agentId: string, input: { to: string; summary: string; body: string }) {
    const a = this.agent(agentId);
    return a.ok ? this.ws.sendHandoff(a.value, input) : a;
  }

  async agentPropose(agentId: string, input: { actionType: string; content: string }) {
    const a = this.agent(agentId);
    return a.ok ? this.ws.proposeAction(a.value, input) : a;
  }

  /** UIL-22. The same guards and gate check as a real send or proposal, recorded nowhere. */
  async dryRun(agentId: string, input: DryRunInput) {
    const a = this.agent(agentId);
    return a.ok ? this.ws.dryRun(a.value, input) : a;
  }
}
