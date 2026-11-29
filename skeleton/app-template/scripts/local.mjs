// Local mode: starts the local server (127.0.0.1) and the UI together. Stop with Ctrl+C.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const tokensFile = resolve('.local', 'tokens.json');
rmSync(tokensFile, { force: true });

const server = spawn('npm', ['run', 'serve', '-w', '@crossbones/adapters'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    CROSSBONES_TOKENS: tokensFile,
    CROSSBONES_CONFIG: resolve('app.config.ts'),
    CROSSBONES_LEDGER: resolve('.local', 'ledger.jsonl'),
  },
});

function stop(code) {
  server.kill('SIGTERM');
  ui?.kill('SIGTERM');
  process.exit(code);
}

let ui;
for (let i = 0; i < 100 && !existsSync(tokensFile); i++)
  await new Promise((r) => setTimeout(r, 100));
if (!existsSync(tokensFile)) {
  console.error('The local server did not start.');
  stop(1);
}
const { tokens } = JSON.parse(readFileSync(tokensFile, 'utf8'));
const humans = Object.fromEntries(
  tokens.filter((t) => t.type === 'human').map((t) => [t.id, t.token])
);
ui = spawn('npx', ['vite'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_CROSSBONES_MODE: 'local',
    VITE_CROSSBONES_TOKENS: JSON.stringify(humans),
  },
});
ui.on('exit', (c) => stop(c ?? 0));
server.on('exit', (c) => stop(c ?? 0));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
