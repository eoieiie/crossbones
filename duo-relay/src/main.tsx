import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HttpWorkspaceClient } from '@crossbones/ui';
import '@crossbones/ui/styles.css';
import './theme.css';
import { agents, appConfig, relationshipRules } from '../app.config';
import { App } from './App';
import { ConfigError } from './ConfigError';
import { validateDuoConfig } from './config-check';
import { localLedgerStorage, localStepStore, openDemoClient } from './demo-client';
import { Root } from './Root';

async function main(): Promise<void> {
  const host = document.getElementById('root');
  if (!host) return;
  const root = createRoot(host);
  // DUO-09: stop with the failing path when the config is invalid.
  const checked = validateDuoConfig({ appConfig, agents, relationshipRules });
  if (!checked.ok) {
    root.render(<ConfigError error={checked.error} />);
    return;
  }
  if (import.meta.env.VITE_CROSSBONES_MODE === 'local') {
    const tokens = JSON.parse(import.meta.env.VITE_CROSSBONES_TOKENS ?? '{}') as Record<
      string,
      string
    >;
    const client = new HttpWorkspaceClient({ tokens, humanId: appConfig.people[0]?.id ?? '' });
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
