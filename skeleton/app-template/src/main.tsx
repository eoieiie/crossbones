import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BrowserWorkspaceClient,
  HttpWorkspaceClient,
  startLocalSession,
  type WorkspaceClient,
} from '@crossbones/ui';
// VIS-17: the shared tokens come first; the accent is set from app.config below.
import '@crossbones/ui/tokens.css';
import '@crossbones/ui/styles.css';
import { accent, appConfig } from '../app.config';
import { buildSeed } from '../demo/seed';
import { SimulatedBrowserConnector } from './connector';
import { App } from './App';
import { systemClock, RandomIdGenerator } from '@crossbones/adapters/browser';

async function createClient(): Promise<WorkspaceClient> {
  const first = appConfig.people[0]?.id ?? '';
  if (import.meta.env.VITE_CROSSBONES_MODE === 'local') {
    // AUTH-06: one human token for this tab, chosen by ?as=. No token is in the bundle.
    const as = new URLSearchParams(window.location.search).get('as') ?? first;
    const session = await startLocalSession(as);
    if (!session.ok) throw new Error(`${session.error.ruleId}: ${session.error.message}`);
    return new HttpWorkspaceClient({
      token: session.value.token,
      humanId: session.value.personId,
    });
  }
  return BrowserWorkspaceClient.open({
    config: appConfig,
    humanId: first,
    seed: buildSeed(),
    workspace: { connector: new SimulatedBrowserConnector(systemClock, new RandomIdGenerator()) },
  });
}

document.documentElement.style.setProperty('--cb-accent', accent);
document.documentElement.style.setProperty('--cb-accent-text', '#ffffff');
void createClient().then((client) => {
  const root = document.getElementById('root');
  if (root)
    createRoot(root).render(
      <StrictMode>
        <App client={client} />
      </StrictMode>
    );
});
