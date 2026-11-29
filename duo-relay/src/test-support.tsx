// Shared helpers for component tests. Not a test file.
import { render } from '@testing-library/react';
import { MemoryStorageAdapter } from '@crossbones/adapters/browser';
import type { BrowserWorkspaceClient } from '@crossbones/ui';
import { App } from './App';
import { memoryStepStore, openDemoClient, type StepStore } from './demo-client';

/** Stub window.matchMedia so a test can pick the wide (>= 900 px) or the tab layout. */
export function setWide(wide: boolean): void {
  window.matchMedia = ((query: string) => ({
    matches: wide,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

export interface Mounted {
  client: BrowserWorkspaceClient;
  storage: MemoryStorageAdapter;
  stepStore: StepStore;
}

export async function mountApp(
  opts: { viewer?: string; wide?: boolean; onReset?: () => Promise<void> } = {}
): Promise<Mounted & ReturnType<typeof render>> {
  setWide(opts.wide ?? true);
  const storage = new MemoryStorageAdapter();
  const client = await openDemoClient(storage, undefined, opts.viewer ?? 'jun');
  const stepStore = memoryStepStore();
  const view = render(
    <App
      client={client}
      stepStore={stepStore}
      {...(opts.onReset ? { onReset: opts.onReset } : {})}
    />
  );
  return { client, storage, stepStore, ...view };
}
