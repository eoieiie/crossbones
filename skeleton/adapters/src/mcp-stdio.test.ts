import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { MCP_TOOL_NAMES } from './mcp';

const here = dirname(fileURLToPath(import.meta.url));
let dir: string;
let client: Client;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'cb-stdio-'));
  client = new Client({ name: 'stdio-test', version: '0.0.0' });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', join(here, 'mcp-stdio-main.ts')],
      cwd: join(here, '..'),
      env: {
        PATH: process.env.PATH ?? '',
        CROSSBONES_AGENT: 'alice-agent',
        CROSSBONES_LEDGER: join(dir, 'ledger.jsonl'),
      },
    })
  );
}, 30_000);

afterAll(async () => {
  await client.close();
  await rm(dir, { recursive: true, force: true });
});

describe('MCP stdio entry', () => {
  test('MCP-12: stdio entry exposes the same nine tools and works as its agent', async () => {
    const names = (await client.listTools()).tools.map((t) => t.name).sort();
    expect(names).toEqual([...MCP_TOOL_NAMES].sort());
    const sent = (await client.callTool({
      name: 'send_handoff',
      arguments: { to: 'bob', summary: 's', body: 'Over stdio' },
    })) as { isError?: boolean; content: Array<{ text: string }> };
    expect(sent.isError).toBeFalsy();
    expect(JSON.parse(sent.content[0]?.text ?? '{}').fromPrincipal).toBe('alice');
  }, 30_000);
});
