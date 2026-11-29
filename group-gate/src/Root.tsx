import { useCallback, useState } from 'react';
import type { LedgerStorage } from '@crossbones/adapters/browser';
import type { BrowserWorkspaceClient } from '@crossbones/ui';
import { STORY, viewerAfter } from '../demo/story';
import { App } from './App';
import { openDemoClient, resetDemoLedger, type StepStore } from './demo-client';

/** Demo root: owns the client so that Reset reopens it on the seeded ledger. */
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
  const onReset = useCallback(
    async (replayTo = 0) => {
      await resetDemoLedger(storage);
      const client = await openDemoClient(storage, undefined, viewerAfter(replayTo));
      // Back: start from the seed and run the first steps again, so the ledger matches the counter.
      for (const s of STORY.slice(0, replayTo)) await s.run(client.workspace);
      stepStore.set(replayTo);
      setState((s) => ({ client, epoch: s.epoch + 1 }));
    },
    [storage, stepStore]
  );
  return (
    <App
      key={state.epoch}
      client={state.client}
      demo={{ workspace: state.client.workspace, stepStore, onReset }}
    />
  );
}
