import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserWorkspaceClient, HttpWorkspaceClient, type WorkspaceClient } from '@crossbones/ui';
import '@crossbones/ui/styles.css';
import { accent, appConfig } from '../app.config';
import { buildSeed } from '../demo/seed';
import { SimulatedBrowserConnector } from './connector';
import { App } from './App';
import { systemClock, RandomIdGenerator } from '@crossbones/adapters/browser';

async function createClient(): Promise<WorkspaceClient> {
  const first = appConfig.people[0]?.id ?? '';
  if (import.meta.env.VITE_CROSSBONES_MODE === 'local') {
    const tokens = JSON.parse(import.meta.env.VITE_CROSSBONES_TOKENS ?? '{}') as Record<
      string,
      string
    >;
    return new HttpWorkspaceClient({ tokens, humanId: first });
  }
  return BrowserWorkspaceClient.open({
    config: appConfig,
    humanId: first,
    seed: buildSeed(),
    workspace: { connector: new SimulatedBrowserConnector(systemClock, new RandomIdGenerator()) },
  });
}

document.documentElement.style.setProperty('--cb-accent', accent);
void createClient().then((client) => {
  const root = document.getElementById('root');
  if (root)
    createRoot(root).render(
      <StrictMode>
        <App client={client} />
      </StrictMode>
    );
});
