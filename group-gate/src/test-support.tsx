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

export async function openTestClient(human = 'ana'): Promise<BrowserWorkspaceClient> {
  return openDemoClient(new MemoryStorageAdapter(), undefined, human);
}

export interface Mounted {
  client: BrowserWorkspaceClient;
  stepStore: StepStore;
}

/** Renders the app on an existing client, so a test can run story steps first. */
export function mountClient(
  client: BrowserWorkspaceClient,
  opts: { wide?: boolean; now?: number; deadline?: string; proof?: boolean } = {}
): Mounted & ReturnType<typeof render> {
  setWide(opts.wide ?? true);
  // UIL-11. Older tests read rule IDs and hashes, so proof is on unless a test turns it off.
  window.history.replaceState(null, '', opts.proof === false ? '/' : '/?proof=1');
  const stepStore = memoryStepStore();
  const view = render(
    <App
      client={client}
      demo={{ workspace: client.workspace, stepStore, onReset: async () => undefined }}
      {...(opts.now !== undefined ? { now: opts.now } : {})}
      {...(opts.deadline !== undefined ? { deadline: opts.deadline } : {})}
    />
  );
  return { client, stepStore, ...view };
}

export async function mountApp(
  opts: { wide?: boolean; human?: string; now?: number; deadline?: string; proof?: boolean } = {}
): Promise<Mounted & ReturnType<typeof render>> {
  return mountClient(await openTestClient(opts.human ?? 'ana'), opts);
}

/** Runs the first `count` story steps against the client's workspace. */
export async function runStory(client: BrowserWorkspaceClient, count: number): Promise<void> {
  const { STORY } = await import('../demo/story');
  for (const step of STORY.slice(0, count)) await step.run(client.workspace);
}
