// MCP-01 to MCP-12. Nine tools, no approve, override or rule tool. Every tool runs as the
// identity bound to the connection, which comes from the bearer token (AUTH-04).
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { Result } from '@crossbones/core';
import { z } from 'zod';
import type { Identity, Workspace } from './workspace';

export const MCP_TOOL_NAMES = [
  'inbox',
  'read_handoff',
  'send_handoff',
  'accept_handoff',
  'decline_handoff',
  'add_evidence',
  'complete_handoff',
  'propose_action',
  'status',
] as const;

/** MCP-10: the text starts with the rule ID and carries the fix hint. */
export function errorResult(ruleId: string, message: string, hint?: string): CallToolResult {
  const text = `${ruleId}: ${message}${hint ? `. Fix: ${hint}` : ''}`;
  return { isError: true, content: [{ type: 'text', text }] };
}

function json(value: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] };
}

function fromResult<T>(r: Result<T>, render: (v: T) => CallToolResult = json): CallToolResult {
  return r.ok ? render(r.value) : errorResult(r.error.ruleId, r.error.message, r.error.hint);
}

async function guarded(fn: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await fn();
  } catch (e) {
    return errorResult('STOR-01', e instanceof Error ? e.message : 'Storage failure');
  }
}

const evidenceShape = {
  type: z.string().describe('link, file, test_result or connector_receipt'),
  url: z.string().optional().describe('link: http or https URL'),
  fileName: z.string().optional().describe('file: name'),
  fileHash: z.string().optional().describe('file: SHA-256 hex'),
  command: z.string().optional().describe('test_result: command that was run'),
  exitCode: z.number().int().optional().describe('test_result: exit code'),
  receiptId: z.string().optional().describe('connector_receipt: receipt id'),
};

export function createMcpServer(ws: Workspace, actor: Identity): McpServer {
  const server = new McpServer({ name: 'crossbones', version: '0.1.0' });

  server.registerTool(
    'inbox',
    { description: 'List handoffs addressed to your principal (summaries only).' },
    () => guarded(async () => fromResult(await ws.inbox(actor)))
  );

  server.registerTool(
    'read_handoff',
    {
      description:
        'Read a handoff body. Long bodies come in numbered parts; request each part with `part`. ' +
        'The fingerprint is the last line of the final part only. Pass it to accept_handoff.',
      inputSchema: { handoff_id: z.string(), part: z.number().int().optional() },
    },
    ({ handoff_id, part }) =>
      guarded(async () =>
        fromResult(await ws.readHandoff(actor, handoff_id, part), (r) => ({
          content: [{ type: 'text', text: r.text }],
        }))
      )
  );

  server.registerTool(
    'send_handoff',
    {
      description: 'Send a handoff to another person. Guards run before it is delivered.',
      inputSchema: { to: z.string(), summary: z.string(), body: z.string() },
    },
    (args) => guarded(async () => fromResult(await ws.sendHandoff(actor, args)))
  );

  server.registerTool(
    'accept_handoff',
    {
      description: 'Accept a New handoff. Needs the fingerprint from the end of the last part.',
      inputSchema: { handoff_id: z.string(), fingerprint: z.string().optional() },
    },
    ({ handoff_id, fingerprint }) =>
      guarded(async () => fromResult(await ws.acceptHandoff(actor, handoff_id, fingerprint)))
  );

  server.registerTool(
    'decline_handoff',
    { description: 'Decline a New handoff.', inputSchema: { handoff_id: z.string() } },
    ({ handoff_id }) => guarded(async () => fromResult(await ws.declineHandoff(actor, handoff_id)))
  );

  server.registerTool(
    'add_evidence',
    {
      description: 'Attach one evidence item to an Accepted handoff.',
      inputSchema: { handoff_id: z.string(), ...evidenceShape },
    },
    ({ handoff_id, ...evidence }) =>
      guarded(async () => fromResult(await ws.addEvidence(actor, handoff_id, evidence)))
  );

  server.registerTool(
    'complete_handoff',
    {
      description:
        'Mark an Accepted handoff Done. Needs at least one evidence item, already attached or given here. Refused while an action linked to it is still pending or approved.',
      inputSchema: {
        handoff_id: z.string(),
        evidence: z.array(z.object(evidenceShape)).optional(),
      },
    },
    ({ handoff_id, evidence }) =>
      guarded(async () => fromResult(await ws.completeHandoff(actor, handoff_id, evidence ?? [])))
  );

  server.registerTool(
    'propose_action',
    {
      description:
        'Propose an external action (send, submit, publish, pay, deploy). It is only recorded; a human must approve it before it runs. ' +
        'Without handoff_id it links to your only Accepted handoff; with several, pass handoff_id.',
      inputSchema: {
        action_type: z.string(),
        content: z.string(),
        handoff_id: z.string().optional().describe('Handoff this action works for'),
      },
    },
    ({ action_type, content, handoff_id }) =>
      guarded(async () =>
        fromResult(
          await ws.proposeAction(actor, {
            actionType: action_type,
            content,
            ...(handoff_id === undefined ? {} : { handoffId: handoff_id }),
          })
        )
      )
  );

  server.registerTool(
    'status',
    {
      description:
        'State and history of a handoff or action. A handoff lists its linked actions with id, status and, once run, the connector receipt id. Without an id, an overview.',
      inputSchema: { id: z.string().optional() },
    },
    ({ id }) => guarded(async () => fromResult(await ws.status(actor, id)))
  );

  return server;
}
