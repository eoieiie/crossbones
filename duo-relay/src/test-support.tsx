// Shared helpers for component tests. Not a test file.
import { act, fireEvent, render, within } from '@testing-library/react';
import { MemoryStorageAdapter } from '@crossbones/adapters/browser';
import type { BrowserWorkspaceClient } from '@crossbones/ui';
import { STORY } from '../demo/story';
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
  opts: {
    viewer?: string;
    wide?: boolean;
    onReset?: () => Promise<void>;
    /** Story steps already run before the screen opens. */
    steps?: number;
    /** UIL-11. Opens with ?proof=1 (default here, so older tests see rule IDs and hashes). */
    proof?: boolean;
  } = {}
): Promise<Mounted & ReturnType<typeof render>> {
  setWide(opts.wide ?? true);
  window.history.replaceState(null, '', opts.proof === false ? '/' : '/?proof=1');
  const storage = new MemoryStorageAdapter();
  const client = await openDemoClient(storage, undefined, opts.viewer ?? 'jun');
  const stepStore = memoryStepStore();
  for (const step of STORY.slice(0, opts.steps ?? 0)) await step.run(client.workspace);
  stepStore.set(opts.steps ?? 0);
  const view = render(
    <App
      client={client}
      stepStore={stepStore}
      {...(opts.onReset ? { onReset: opts.onReset } : {})}
    />
  );
  return { client, storage, stepStore, ...view };
}

/** VIS-14. Keep back one sentence of a draft: open selection mode, check it, confirm. */
export async function keepBack(draft: HTMLElement, includes: string): Promise<void> {
  await act(async () => {
    fireEvent.click(within(draft).getByRole('button', { name: 'Keep back' }));
  });
  const box = within(draft).getByRole('group', { name: /^Keep back from / });
  const box_ = within(box);
  const checkbox = box_
    .getAllByRole('checkbox')
    .find((c) => c.closest('label')?.textContent?.includes(includes));
  if (!checkbox) throw new Error(`No sentence with "${includes}"`);
  await act(async () => {
    fireEvent.click(checkbox);
  });
  await act(async () => {
    fireEvent.click(box_.getByRole('button', { name: 'Keep back' }));
  });
}
