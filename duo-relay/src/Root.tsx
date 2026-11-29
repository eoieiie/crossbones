import { useCallback, useState } from 'react';
import type { LedgerStorage } from '@crossbones/adapters/browser';
import type { BrowserWorkspaceClient } from '@crossbones/ui';
import { App } from './App';
import { openDemoClient, resetDemoLedger, type StepStore } from './demo-client';

/** Demo mode root: owns the client so that "Reset demo" can reopen it on the seeded ledger. */
export function Root({
  initial,
  storage,
  stepStore,
}: {
  initial: BrowserWorkspaceClient;
  storage: LedgerStorage;
  stepStore: StepStore;
}) {
  const [state, setState] = useState({ client: initial, epoch: 0 });
  const reset = useCallback(async () => {
    await resetDemoLedger(storage);
    const client = await openDemoClient(storage);
    setState((s) => ({ client, epoch: s.epoch + 1 }));
  }, [storage]);
  return <App key={state.epoch} client={state.client} stepStore={stepStore} onReset={reset} />;
}
