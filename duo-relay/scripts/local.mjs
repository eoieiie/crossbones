// Local mode: starts the local server (127.0.0.1) and the UI together. Stop with Ctrl+C.
import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

// AUTH-06, AUTH-08: `--as <person>` names the one person this UI may act as. The UI gets a token
// for that person from the local server; no token is passed to the UI or its bundle.
const args = process.argv.slice(2);
const asIndex = args.findIndex((a) => a === '--as' || a.startsWith('--as='));
let as = '';
if (asIndex >= 0) {
  const a = args[asIndex];
  as = a.includes('=') ? a.slice(a.indexOf('=') + 1) : (args[asIndex + 1] ?? '');
  if (!as) {
    console.error('Usage: npm run local -- --as <person>');
    process.exit(1);
  }
}

const tokensFile = resolve('.local', 'tokens.json');
rmSync(tokensFile, { force: true });

const server = spawn('npm', ['run', 'serve', '-w', '@crossbones/adapters'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    CROSSBONES_TOKENS: tokensFile,
    ...(as ? { CROSSBONES_LOCAL_AS: as } : {}),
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
console.log(`Open the UI with ?as=${as || '<first person>'}; one tab acts as one person.`);
ui = spawn('npx', ['vite'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_CROSSBONES_MODE: 'local',
  },
});
ui.on('exit', (c) => stop(c ?? 0));
server.on('exit', (c) => stop(c ?? 0));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
