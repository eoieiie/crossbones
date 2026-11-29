// HTTP-01 to HTTP-08, AUTH-05. One Node http server on 127.0.0.1: REST under /api, MCP at /mcp.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { err, ok, type AppConfig, type Result, type StorageAdapter } from '@crossbones/core';
import { TokenRegistry, writeTokensFile, type AgentSpec } from './auth';
import { createMcpServer } from './mcp';
import { Workspace, type Identity, type WorkspaceOptions } from './workspace';
import type { LedgerStorage } from './storage/ledger-storage';

const MAX_BODY_BYTES = 5 * 1024 * 1024;
export const DEFAULT_PORT = 4317;
const HOST = '127.0.0.1';

function send(res: ServerResponse, status: number, body: unknown, type = 'application/json'): void {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' });
  res.end(text);
}

/** HTTP-07: every rule violation is HTTP 400 with the rule ID and reason. */
function sendError(res: ServerResponse, ruleId: string, reason: string, hint?: string): void {
  send(res, 400, hint ? { ruleId, reason, hint } : { ruleId, reason });
}

function sendResult<T>(res: ServerResponse, r: Result<T>, status = 200): void {
  if (r.ok) send(res, status, r.value);
  else sendError(res, r.error.ruleId, r.error.message, r.error.hint);
}

async function readBody(req: IncomingMessage): Promise<Result<unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) return err('PARSE-02', 'Request body is too large');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return ok({});
  try {
    return ok(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  } catch {
    return err('PARSE-02', 'Request body is not valid JSON', 'Send a JSON object');
  }
}

function obj(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

const needHuman = (actor: Identity): Result<void> =>
  actor.type === 'human'
    ? ok(undefined)
    : err('AUTH-05', 'This endpoint needs a human token', 'Use the human token');

/** AUTH-06, AUTH-07. Local mode only: lets the UI exchange a person name for that person's token. */
export interface LocalSessionOptions {
  /** People a session may be issued for. */
  allow: string[];
}

/** AUTH-07: true for the loopback address of the socket (IPv4, or IPv4-mapped IPv6). */
export function isLoopbackAddress(address: string | undefined): boolean {
  return address === '127.0.0.1' || address === '::ffff:127.0.0.1';
}

export interface ServerOptions {
  workspace: Workspace;
  tokens: TokenRegistry;
  /** Off by default. When set, POST /auth/session issues one human token per request. */
  localSession?: LocalSessionOptions;
  /** 0 picks a free port. Defaults to PORT or 4317. */
  port?: number;
}

export interface RunningServer {
  server: Server;
  port: number;
  close(): Promise<void>;
}

async function handleRest(
  ws: Workspace,
  actor: Identity,
  req: IncomingMessage,
  res: ServerResponse,
  url: URL
): Promise<void> {
  const method = req.method ?? 'GET';
  const path = url.pathname.replace(/\/+$/, '');
  const seg = path.split('/').filter(Boolean).slice(1); // drop "api"
  const bodyResult = method === 'GET' ? ok({}) : await readBody(req);
  if (!bodyResult.ok) return sendResult(res, bodyResult);
  const body = obj(bodyResult.value);
  const human = needHuman(actor);
  const is = (m: string, ...parts: string[]): boolean =>
    method === m && parts.length === seg.length && parts.every((p, i) => p === '*' || p === seg[i]);
  const id = seg[1];

  if (is('GET', 'state') || is('GET', 'workspace', 'state')) {
    return human.ok ? sendResult(res, await ws.snapshotFor(actor)) : sendResult(res, human);
  }
  if (is('GET', 'handoffs')) return sendResult(res, await ws.listHandoffs(actor));
  if (is('POST', 'handoffs')) return sendResult(res, await ws.sendHandoff(actor, body), 201);
  if (is('GET', 'handoffs', '*')) {
    if (actor.type === 'human') return sendResult(res, await ws.humanHandoffDetail(actor, id));
    const part = url.searchParams.get('part');
    return sendResult(res, await ws.readHandoff(actor, id, part === null ? 1 : Number(part)));
  }
  if (is('POST', 'handoffs', '*', 'accept'))
    return sendResult(res, await ws.acceptHandoff(actor, id, body.fingerprint));
  if (is('POST', 'handoffs', '*', 'decline'))
    return sendResult(res, await ws.declineHandoff(actor, id));
  if (is('POST', 'handoffs', '*', 'evidence'))
    return sendResult(res, await ws.addEvidence(actor, id, body.evidence ?? body));
  if (is('POST', 'handoffs', '*', 'complete'))
    return sendResult(
      res,
      await ws.completeHandoff(actor, id, Array.isArray(body.evidence) ? body.evidence : [])
    );

  if (is('GET', 'approvals'))
    return human.ok ? sendResult(res, await ws.listApprovals()) : sendResult(res, human);
  if (is('POST', 'approvals')) return sendResult(res, await ws.approve(actor, body), 201);
  if (is('POST', 'approvals', 'reject')) return sendResult(res, await ws.reject(actor, body));

  if (is('GET', 'actions'))
    return human.ok ? sendResult(res, await ws.listActions()) : sendResult(res, human);
  if (is('POST', 'actions')) return sendResult(res, await ws.proposeAction(actor, body), 201);
  if (is('GET', 'actions', '*', 'gate'))
    return human.ok ? sendResult(res, await ws.gateStatus(id)) : sendResult(res, human);
  if (is('POST', 'actions', '*', 'revise'))
    return sendResult(res, await ws.reviseAction(actor, { actionId: id, content: body.content }));
  if (is('POST', 'actions', '*', 'execute'))
    return sendResult(res, await ws.executeAction(actor, id));

  if (is('POST', 'disclosure-rules'))
    return sendResult(res, await ws.addDisclosureRule(actor, body), 201);
  if (is('DELETE', 'disclosure-rules'))
    return sendResult(res, await ws.removeDisclosureRule(actor, body));
  if (is('POST', 'overrides')) return sendResult(res, await ws.recordOverride(actor, body), 201);
  if (is('POST', 'undo')) return sendResult(res, await ws.undo(actor, body));

  if (is('GET', 'ledger')) {
    if (!human.ok) return sendResult(res, human);
    return send(res, 200, await ws.exportLedgerJsonlFor(actor), 'application/x-ndjson');
  }
  if (is('GET', 'ledger', 'verify') || is('POST', 'ledger', 'verify')) {
    if (!human.ok) return sendResult(res, human);
    const v = await ws.verifyLedger();
    return send(res, 200, { valid: !v.readOnly, ...v });
  }
  send(res, 404, { error: 'Not found' });
}

/** AUTH-06, AUTH-07. Runs before token authentication; issues the token of one allowed person. */
async function handleSession(
  tokens: TokenRegistry,
  allow: readonly string[],
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  if (!isLoopbackAddress(req.socket.remoteAddress)) {
    return sendError(res, 'AUTH-07', 'Sessions are issued only to this machine');
  }
  const origin = req.headers.origin;
  if (typeof origin === 'string') {
    let host = '';
    try {
      host = new URL(origin).host.toLowerCase();
    } catch {
      host = '';
    }
    // Any loopback origin (the UI dev server runs on its own port); never another site.
    const loopback = /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
    if (!loopback) {
      return sendError(
        res,
        'AUTH-07',
        'Sessions are issued only to pages served from this machine'
      );
    }
  }
  const body = await readBody(req);
  if (!body.ok) return sendResult(res, body);
  const as = obj(body.value).as;
  const token = typeof as === 'string' && allow.includes(as) ? tokens.humanToken(as) : undefined;
  if (typeof as !== 'string' || token === undefined) {
    return sendError(
      res,
      'AUTH-06',
      'This person has no session in local mode',
      `Start the app with --as <person>; allowed: ${allow.join(', ') || 'nobody'}`
    );
  }
  send(res, 200, { personId: as, token });
}

async function handleMcp(
  ws: Workspace,
  actor: Identity,
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  if (req.method !== 'POST') {
    res.writeHead(405, { allow: 'POST', 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'Method not allowed. Use POST (stateless mode).' },
        id: null,
      })
    );
    return;
  }
  const body = await readBody(req);
  if (!body.ok) return sendResult(res, body);
  // Stateless: a fresh MCP server per request, bound to the caller's identity.
  const mcp = createMcpServer(ws, actor);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on('close', () => {
    void transport.close();
    void mcp.close();
  });
  await mcp.connect(transport);
  await transport.handleRequest(req, res, body.value);
}

/** HTTP-01: binds to 127.0.0.1 only. */
export async function startServer(opts: ServerOptions): Promise<RunningServer> {
  const { workspace: ws, tokens } = opts;
  let boundPort = 0;
  const server = createServer((req, res) => {
    void (async () => {
      try {
        const host = (req.headers.host ?? '').toLowerCase();
        if (host !== `${HOST}:${boundPort}` && host !== `localhost:${boundPort}`) {
          return send(res, 403, { error: 'Host not allowed' });
        }
        const url = new URL(req.url ?? '/', `http://${HOST}:${boundPort}`);
        if (url.pathname === '/auth/session' && opts.localSession) {
          return await handleSession(tokens, opts.localSession.allow, req, res);
        }
        const isApi = url.pathname === '/api' || url.pathname.startsWith('/api/');
        const isMcp = url.pathname === '/mcp';
        if (!isApi && !isMcp) return send(res, 404, { error: 'Not found' });
        // AUTH-01, AUTH-03, AUTH-05, HTTP-08
        const actor = tokens.authenticate(req.headers.authorization);
        if (!actor) {
          res.setHeader('www-authenticate', 'Bearer');
          return send(res, 401, { error: 'Missing or invalid bearer token' });
        }
        if (isMcp) {
          if (actor.type !== 'agent') return send(res, 401, { error: 'MCP needs an agent token' });
          return await handleMcp(ws, actor, req, res);
        }
        await handleRest(ws, actor, req, res, url);
      } catch (e) {
        if (!res.headersSent) {
          send(res, 500, { error: e instanceof Error ? e.message : 'Internal error' });
        } else res.end();
      }
    })();
  });
  const requested = opts.port ?? (process.env.PORT ? Number(process.env.PORT) : DEFAULT_PORT);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(requested, HOST, () => resolve());
  });
  boundPort = (server.address() as AddressInfo).port;
  return {
    server,
    port: boundPort,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((e) => (e ? reject(e) : resolve()));
        server.closeAllConnections();
      }),
  };
}

export interface LocalServerOptions extends Omit<WorkspaceOptions, 'storage'> {
  storage: LedgerStorage & StorageAdapter;
  agents?: AgentSpec[];
  /** Where to write the tokens file (mode 600). */
  tokensFile: string;
  port?: number;
  /** AUTH-06: enables POST /auth/session for these people. */
  localSession?: LocalSessionOptions;
}

/** Generates tokens, writes the tokens file, opens the workspace and starts listening. */
export async function startLocalServer(
  opts: LocalServerOptions
): Promise<RunningServer & { config: AppConfig }> {
  const tokens = TokenRegistry.generate(opts.config, opts.agents);
  await writeTokensFile(opts.tokensFile, tokens);
  const workspace = await Workspace.open(opts);
  const serverOpts: ServerOptions = { workspace, tokens };
  if (opts.localSession) serverOpts.localSession = opts.localSession;
  if (opts.port !== undefined) serverOpts.port = opts.port;
  const running = await startServer(serverOpts);
  return { ...running, config: opts.config };
}
