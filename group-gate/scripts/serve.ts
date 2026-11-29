// GG-43, GG-44. Local server for Group Gate: JSONL ledger seeded once, Simulated LMS Connector.
// Binds 127.0.0.1 only (the core server never listens elsewhere).
import { resolve } from 'node:path';
import {
  JSONLAdapter,
  RandomIdGenerator,
  startLocalServer,
  systemClock,
} from '@crossbones/adapters';
import { agents, appConfig } from '../app.config';
import { buildSeed } from '../demo/seed';
import { SimulatedLmsConnector } from '../src/connector';
import { expectedSubmission } from '../src/submission';

const tokensFile = resolve(process.env.CROSSBONES_TOKENS ?? '.local/tokens.json');
const ledgerFile = resolve(process.env.CROSSBONES_LEDGER ?? '.local/ledger.jsonl');
const storage = new JSONLAdapter(ledgerFile);
const existing = await storage.loadEvents();
if (existing.ok && existing.value.length === 0) await storage.append(buildSeed());

const asList = (process.env.CROSSBONES_LOCAL_AS ?? appConfig.people[0]?.id ?? '')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);

const running = await startLocalServer({
  config: appConfig,
  agents,
  storage,
  tokensFile,
  connector: new SimulatedLmsConnector(systemClock, new RandomIdGenerator()),
  // GG-82: evidence an agent adds after approval blocks Submit until a human updates the version.
  expectedContent: expectedSubmission,
  // AUTH-06: people the UI may start a session for; default is the first person.
  localSession: { allow: asList },
});
console.log(`Group Gate server on http://127.0.0.1:${running.port} (REST /api, MCP /mcp)`);
const stop = (): void => {
  void running.close().then(() => process.exit(0));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
