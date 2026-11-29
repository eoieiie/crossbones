// MCP over stdio for clients that prefer it. Run with `npm run mcp:stdio -w @crossbones/adapters`.
// Env: CROSSBONES_AGENT (agent id, default `<first person>-agent`), CROSSBONES_CONFIG, CROSSBONES_LEDGER.
// Do not run this next to the HTTP server on the same ledger file: each process keeps its own chain head.
// stdout carries the protocol, so diagnostics go to stderr.
import { resolve } from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { defaultAgents } from './auth';
import { demoConfig, loadConfigFile } from './config-file';
import { createMcpServer } from './mcp';
import { JSONLAdapter } from './storage/jsonl';
import { Workspace } from './workspace';

async function main(): Promise<void> {
  let config = demoConfig();
  if (process.env.CROSSBONES_CONFIG) {
    const loaded = await loadConfigFile(process.env.CROSSBONES_CONFIG);
    if (!loaded.ok) throw new Error(`${loaded.error.ruleId}: ${loaded.error.message}`);
    config = loaded.value;
  }
  const agents = defaultAgents(config);
  const agent = agents.find((a) => a.id === (process.env.CROSSBONES_AGENT ?? agents[0]?.id));
  if (!agent) throw new Error(`Unknown agent. Known agents: ${agents.map((a) => a.id).join(', ')}`);
  const workspace = await Workspace.open({
    config,
    storage: new JSONLAdapter(resolve(process.env.CROSSBONES_LEDGER ?? '.local/ledger.jsonl')),
  });
  const server = createMcpServer(workspace, {
    id: agent.id,
    type: 'agent',
    principalId: agent.principalId,
  });
  await server.connect(new StdioServerTransport());
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
