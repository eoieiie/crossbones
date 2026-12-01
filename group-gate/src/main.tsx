import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HttpWorkspaceClient, startLocalSession } from '@crossbones/ui';
import '@crossbones/ui/tokens.css';
import '@crossbones/ui/styles.css';
import './theme.css';
import { appConfig } from '../app.config';
import { App } from './App';
import { localLedgerStorage, localStepStore, openDemoClient } from './demo-client';
import { Root } from './Root';

async function main(): Promise<void> {
  const host = document.getElementById('root');
  if (!host) return;
  const root = createRoot(host);
  if (import.meta.env.VITE_CROSSBONES_MODE === 'local') {
    // AUTH-06: one human token for this tab, chosen by ?as=. No token is in the bundle.
    const as =
      new URLSearchParams(window.location.search).get('as') ?? appConfig.people[0]?.id ?? '';
    const session = await startLocalSession(as);
    if (!session.ok) {
      root.render(
        <p role="alert">
          {session.error.ruleId}: {session.error.message}. {session.error.hint ?? ''}
        </p>
      );
      return;
    }
    const client = new HttpWorkspaceClient({
      token: session.value.token,
      humanId: session.value.personId,
    });
    root.render(
      <StrictMode>
        <App client={client} />
      </StrictMode>
    );
    return;
  }
  const storage = localLedgerStorage();
  const client = await openDemoClient(storage);
  root.render(
    <StrictMode>
      <Root initial={client} storage={storage} stepStore={localStepStore()} />
    </StrictMode>
  );
}

void main();
