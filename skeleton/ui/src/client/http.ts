// Local mode: talks to the local server REST API with a human token. Agent tokens are never held here.
import {
  err,
  ok,
  parseJSONL,
  type ActionIntent,
  type Approval,
  type Evidence,
  type Override,
  type HandoffSummary,
  type LedgerEvent,
  type Result,
} from '@crossbones/core';
import type {
  AgentInfo,
  EvidenceInput,
  GateStatusView,
  VerifyView,
  WorkspaceClient,
  WorkspaceSnapshot,
} from './types';

export interface HttpClientOptions {
  /** Human bearer tokens by person id. */
  tokens: Record<string, string>;
  humanId: string;
  /** Empty means same origin (the dev server proxies /api). */
  baseUrl?: string;
  fetch?: typeof fetch;
}

export class HttpWorkspaceClient implements WorkspaceClient {
  readonly mode = 'local' as const;
  readonly agents: AgentInfo[] = [];
  private human: string;
  private readonly base: string;
  private readonly doFetch: typeof fetch;

  constructor(private readonly opts: HttpClientOptions) {
    this.human = opts.humanId;
    this.base = (opts.baseUrl ?? '').replace(/\/+$/, '');
    this.doFetch = opts.fetch ?? ((...a) => globalThis.fetch(...a));
  }

  get humanId(): string {
    return this.human;
  }

  setHuman(personId: string): void {
    this.human = personId;
  }

  private async raw(method: string, path: string, body?: unknown): Promise<Result<Response>> {
    const token = this.opts.tokens[this.human];
    if (!token)
      return err('AUTH-05', `No token for ${this.human}`, 'Start the app with npm run local');
    const init: NonNullable<Parameters<typeof fetch>[1]> = {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
    };
    if (body !== undefined) init.body = JSON.stringify(body);
    let res: Response;
    try {
      res = await this.doFetch(`${this.base}/api${path}`, init);
    } catch (e) {
      return err(
        'HTTP-01',
        `Cannot reach the local server: ${e instanceof Error ? e.message : String(e)}`
      );
    }
    if (res.status === 401) return err('AUTH-05', 'The local server rejected the token');
    return ok(res);
  }

  private async json<T>(method: string, path: string, body?: unknown): Promise<Result<T>> {
    const r = await this.raw(method, path, body);
    if (!r.ok) return r;
    let data: unknown;
    try {
      data = await r.value.json();
    } catch {
      return err('PARSE-02', 'The local server sent invalid JSON');
    }
    if (r.value.status >= 400) {
      const e = (data ?? {}) as { ruleId?: string; reason?: string; hint?: string; error?: string };
      return err(e.ruleId ?? 'HTTP-07', e.reason ?? e.error ?? `HTTP ${r.value.status}`, e.hint);
    }
    return ok(data as T);
  }

  snapshot() {
    return this.json<WorkspaceSnapshot>('GET', '/state');
  }

  async ledger(): Promise<Result<LedgerEvent[]>> {
    const r = await this.raw('GET', '/ledger');
    if (!r.ok) return r;
    if (r.value.status >= 400) return err('HTTP-07', `HTTP ${r.value.status}`);
    return parseJSONL(await r.value.text());
  }

  verify() {
    return this.json<VerifyView>('GET', '/ledger/verify');
  }

  accept(handoffId: string, fingerprint: string) {
    return this.json<HandoffSummary>('POST', `/handoffs/${encodeURIComponent(handoffId)}/accept`, {
      fingerprint,
    });
  }

  decline(handoffId: string) {
    return this.json<HandoffSummary>(
      'POST',
      `/handoffs/${encodeURIComponent(handoffId)}/decline`,
      {}
    );
  }

  approve(subjectId: string, subjectHash: string) {
    return this.json<Approval>('POST', '/approvals', { subjectId, subjectHash });
  }

  reject(subjectId: string, reason?: string) {
    return this.json<{ subjectId: string; result: string }>('POST', '/approvals/reject', {
      subjectId,
      reason,
    });
  }

  execute(actionId: string) {
    return this.json<{ action: ActionIntent; evidence: Evidence }>(
      'POST',
      `/actions/${encodeURIComponent(actionId)}/execute`,
      {}
    );
  }

  gateStatus(actionId: string) {
    return this.json<GateStatusView>('GET', `/actions/${encodeURIComponent(actionId)}/gate`);
  }

  addEvidence(handoffId: string, input: EvidenceInput) {
    return this.json<HandoffSummary>(
      'POST',
      `/handoffs/${encodeURIComponent(handoffId)}/evidence`,
      { evidence: input }
    );
  }

  reviseAction(actionId: string, content: string) {
    return this.json<ActionIntent>('POST', `/actions/${encodeURIComponent(actionId)}/revise`, {
      content,
    });
  }

  override(ruleId: string, contentHash: string, reason: string) {
    return this.json<Override>('POST', '/overrides', { ruleId, contentHash, reason });
  }

  dontSend(recipientId: string, phrase: string) {
    return this.json<{ phrase: string }>('POST', '/disclosure-rules', {
      owner: this.human,
      recipient: recipientId,
      phrase,
    });
  }

  private noAgents<T>(): Promise<Result<T>> {
    return Promise.resolve(
      err(
        'AUTH-05',
        'The browser holds no agent tokens',
        'Run a real agent with scripts/run-agent.mjs'
      )
    );
  }

  agentInbox() {
    return this.noAgents<HandoffSummary[]>();
  }

  agentSend() {
    return this.noAgents<HandoffSummary>();
  }

  agentPropose() {
    return this.noAgents<ActionIntent>();
  }
}
