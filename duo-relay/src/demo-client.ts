// DUO-24. Demo mode: localStorage via the adapters, seeded on first load. No network, no login.
import { printJSONL, type AppConfig } from '@crossbones/core';
import {
  LocalStorageAdapter,
  RandomIdGenerator,
  systemClock,
  type LedgerStorage,
} from '@crossbones/adapters/browser';
import { BrowserWorkspaceClient } from '@crossbones/ui';
import { appConfig } from '../app.config';
import { buildSeed } from '../demo/seed';
import { DuoEmailConnector } from './connector';

/** DUO-71. v2: an older stored demo ledger carries 2025 dates, so it is not reused. */
export const LEDGER_KEY = 'duo-relay.ledger.v2';
export const STEP_KEY = 'duo-relay.step.v2';

/** Where the stepper keeps its position, so a reload does not lose it. */
export interface StepStore {
  get(): number;
  set(index: number): void;
}

export function localStepStore(
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage
): StepStore {
  return {
    get: () => {
      const n = Number(storage.getItem(STEP_KEY));
      return Number.isInteger(n) && n >= 0 ? n : 0;
    },
    set: (index) => storage.setItem(STEP_KEY, String(index)),
  };
}

export function memoryStepStore(): StepStore {
  let index = 0;
  return { get: () => index, set: (i) => (index = i) };
}

export function localLedgerStorage(): LedgerStorage {
  return new LocalStorageAdapter(localStorage, LEDGER_KEY);
}

export async function openDemoClient(
  storage: LedgerStorage,
  config: AppConfig = appConfig,
  humanId = 'jun'
): Promise<BrowserWorkspaceClient> {
  return BrowserWorkspaceClient.open({
    config,
    humanId,
    seed: buildSeed(config),
    storage,
    workspace: { connector: new DuoEmailConnector(systemClock, new RandomIdGenerator()) },
  });
}

/** DUO-23. Replaces the stored ledger with the seed. */
export async function resetDemoLedger(
  storage: LedgerStorage,
  config: AppConfig = appConfig
): Promise<void> {
  await storage.importLedger(printJSONL(buildSeed(config)));
}
