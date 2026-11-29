// Local mode: talks to the local server REST API with a human token. Agent tokens are never held here.
import {
  err,
  ok,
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
  /** The one human bearer token of this session (AUTH-06). Held in memory, never in the bundle. */
  token: string;
  humanId: string;
  /** Empty means same origin (the dev server proxies /api). */
  baseUrl?: string;
  fetch?: typeof fetch;
}

/**
 * AUTH-06. Asks the local server for the token of one person. The server answers only for the
 * person it was started with (`--as`) and only to this machine.
 */
export async function startLocalSession(
  personId: string,
  opts: { baseUrl?: string; fetch?: typeof fetch } = {}
): Promise<Result<{ personId: string; token: string }>> {
  const doFetch = opts.fetch ?? ((...a) => globalThis.fetch(...a));
  const base = (opts.baseUrl ?? '').replace(/\/+$/, '');
  let res: Response;
  try {
    res = await doFetch(`${base}/auth/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ as: personId }),
    });
  } catch (e) {
    return err(
      'HTTP-01',
      `Cannot reach the local server: ${e instanceof Error ? e.message : String(e)}`
    );
  }
  let data: { ruleId?: string; reason?: string; hint?: string; personId?: string; token?: string };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    return err('PARSE-02', 'The local server sent invalid JSON');
  }
  if (res.status !== 200 || typeof data.token !== 'string' || typeof data.personId !== 'string') {
    return err(data.ruleId ?? 'AUTH-06', data.reason ?? `HTTP ${res.status}`, data.hint);
  }
  return ok({ personId: data.personId, token: data.token });
}

export class HttpWorkspaceClient implements WorkspaceClient {
  readonly mode = 'local' as const;
  readonly agents: AgentInfo[] = [];
  private readonly human: string;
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

  /** AUTH-06: one tab acts as one person. Switching needs another tab with its own ?as=. */
  setHuman(personId: string): Result<void> {
    if (personId === this.human) return ok(undefined);
    return err(
      'AUTH-06',
      'Local mode acts as one person per tab',
      `Open another tab with ?as=${personId}, and start the app with --as ${personId} as well`
    );
  }

  private async raw(method: string, path: string, body?: unknown): Promise<Result<Response>> {
    const token = this.opts.token;
    if (!token) {
      return err('AUTH-05', `No token for ${this.human}`, 'Start the app with npm run local');
    }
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

  /**
   * PRIV-25. The export is filtered for this viewer: other owners' withheld and rule events have
   * empty payloads, so the hash chain cannot be re-checked here. Chain status comes from verify().
   */
  async ledger(): Promise<Result<LedgerEvent[]>> {
    const r = await this.raw('GET', '/ledger');
    if (!r.ok) return r;
    if (r.value.status >= 400) return err('HTTP-07', `HTTP ${r.value.status}`);
    const events: LedgerEvent[] = [];
    for (const line of (await r.value.text()).split('\n')) {
      if (line.trim().length === 0) continue;
      try {
        events.push(JSON.parse(line) as LedgerEvent);
      } catch {
        return err('PARSE-02', 'The local server sent an invalid ledger line');
      }
    }
    return ok(events);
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
