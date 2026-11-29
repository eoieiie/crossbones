// DEV-05. Launch a Kiro agent against Crossbones. Usage: node scripts/run-agent.mjs [--app <app>] <agent-id> <prompt>
import { spawn } from 'node:child_process';
import { accessSync, constants, existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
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

/** True when `name` is an executable file in one of the PATH directories. */
function onPath(name, pathVar) {
  return (pathVar ?? '').split(delimiter).some((dir) => {
    if (!dir) return false;
    try {
      accessSync(join(dir, name), constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

/** kiro-cli on PATH, else $KIRO_CLI, else ~/.local/bin/kiro-cli. */
export function resolveKiroCli(env = process.env, home = homedir()) {
  if (onPath('kiro-cli', env.PATH)) return 'kiro-cli';
  if (env.KIRO_CLI) return env.KIRO_CLI;
  return join(home, '.local', 'bin', 'kiro-cli');
}

/** alice-agent -> crossbones-alice-agent */
export function kiroAgentName(agentId) {
  return `crossbones-${agentId.replace(/-agent$/, '')}-agent`;
}

/** Repository root: the folder that holds .kiro/agents. */
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * RUN-01. Plan a launch without starting anything.
 * kiro-cli always runs in the repository root, where the agent files are.
 * Tokens file (RUN-02): CROSSBONES_TOKENS, else <root>/<app>/.local/tokens.json when --app is given
 * and that file exists, else <root>/.local/tokens.json.
 */
export function buildLaunch({
  argv,
  env = process.env,
  root = REPO_ROOT,
  exists = existsSync,
  readToken = findToken,
}) {
  const args = [...argv];
  let app;
  if (args[0] === '--app') {
    args.shift();
    app = args.shift();
  } else if (args[0]?.startsWith('--app=')) {
    app = args.shift().slice('--app='.length);
  }
  const [agentId, ...rest] = args;
  const prompt = rest.join(' ');
  if (!agentId || !prompt || app === '') {
    throw Object.assign(
      new Error('Usage: node scripts/run-agent.mjs [--app <app>] <agent-id> <prompt>'),
      { usage: true }
    );
  }
  const rootFile = join(root, '.local', 'tokens.json');
  const appFile = app ? join(root, app, '.local', 'tokens.json') : undefined;
  let tokensFile = rootFile;
  if (env.CROSSBONES_TOKENS) tokensFile = resolve(env.CROSSBONES_TOKENS);
  else if (appFile && exists(appFile)) tokensFile = appFile;
  const token = readToken(tokensFile, agentId);
  return {
    command: resolveKiroCli(env),
    args: [
      'chat',
      '--v3',
      '--no-interactive',
      '--agent',
      kiroAgentName(agentId),
      '--trust-tools=@crossbones',
      '--require-mcp-startup',
      prompt,
    ],
    cwd: root,
    tokensFile,
    env: { ...env, CROSSBONES_AGENT_TOKEN: token, CROSSBONES_TOKENS: tokensFile },
  };
}

function main() {
  let plan;
  try {
    plan = buildLaunch({ argv: process.argv.slice(2) });
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'Cannot read tokens file');
    process.exit(2);
  }
  const child = spawn(plan.command, plan.args, { cwd: plan.cwd, stdio: 'inherit', env: plan.env });
  child.on('error', (e) => {
    console.error(`Cannot start kiro-cli (set KIRO_CLI to its path): ${e.message}`);
    process.exit(1);
  });
  child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
