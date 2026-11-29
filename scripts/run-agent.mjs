// DEV-05. Launch a Kiro agent against Crossbones. Usage: node scripts/run-agent.mjs <agent-id> <prompt>
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Return the token whose id equals agentId, or throw without including any token. */
export function findToken(tokensFile, agentId) {
  const data = JSON.parse(readFileSync(tokensFile, 'utf8'));
  const entry = (data.tokens ?? []).find((t) => t.id === agentId);
  if (!entry || typeof entry.token !== 'string') {
    throw new Error(`No token for "${agentId}" in ${tokensFile}`);
  }
  return entry.token;
}

/** alice-agent -> crossbones-alice-agent */
export function kiroAgentName(agentId) {
  return `crossbones-${agentId.replace(/-agent$/, '')}-agent`;
}

function main() {
  const [agentId, ...rest] = process.argv.slice(2);
  const prompt = rest.join(' ');
  if (!agentId || !prompt) {
    console.error('Usage: node scripts/run-agent.mjs <agent-id> <prompt>');
    process.exit(2);
  }
  let token;
  try {
    token = findToken(resolve(process.cwd(), '.local', 'tokens.json'), agentId);
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'Cannot read tokens file');
    process.exit(2);
  }
  const child = spawn(
    'kiro-cli',
    [
      'chat',
      '--v3',
      '--no-interactive',
      '--agent',
      kiroAgentName(agentId),
      '--trust-tools=@crossbones',
      '--require-mcp-startup',
      prompt,
    ],
    { cwd: process.cwd(), stdio: 'inherit', env: { ...process.env, CROSSBONES_AGENT_TOKEN: token } }
  );
  child.on('error', (e) => {
    console.error(`Cannot start kiro-cli: ${e.message}`);
    process.exit(1);
  });
  child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
