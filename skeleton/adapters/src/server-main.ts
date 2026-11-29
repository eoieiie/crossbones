// Local server process. Run with `npm run serve -w @crossbones/adapters`.
// Env: PORT (default 4317), CROSSBONES_CONFIG, CROSSBONES_LEDGER, CROSSBONES_TOKENS.
import { resolve } from 'node:path';
import { demoConfig, loadConfigFile } from './config-file';
import { startLocalServer } from './http';
import { JSONLAdapter } from './storage/jsonl';

async function main(): Promise<void> {
  const configPath = process.env.CROSSBONES_CONFIG;
  let config = demoConfig();
  if (configPath) {
    const loaded = await loadConfigFile(configPath);
    if (!loaded.ok) throw new Error(`${loaded.error.ruleId}: ${loaded.error.message}`);
    config = loaded.value;
  }
  const tokensFile = resolve(process.env.CROSSBONES_TOKENS ?? '.local/tokens.json');
  const ledgerFile = resolve(process.env.CROSSBONES_LEDGER ?? '.local/ledger.jsonl');
  const running = await startLocalServer({
    config,
    storage: new JSONLAdapter(ledgerFile),
    tokensFile,
  });
  console.log(`Crossbones listening on http://127.0.0.1:${running.port} (REST /api, MCP /mcp)`);
  console.log(`Tokens written to ${tokensFile}`);
  const stop = (): void => {
    void running.close().then(() => process.exit(0));
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
