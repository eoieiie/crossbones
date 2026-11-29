// GG-40. Demo mode: localStorage through the adapters, seeded on first load. No network.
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
import { SimulatedLmsConnector } from './connector';

/** GG-86. v2: an older stored demo ledger carries 2025 dates, so it is not reused. */
export const LEDGER_KEY = 'group-gate.ledger.v2';
export const STEP_KEY = 'group-gate.step.v2';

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
  humanId = 'ana'
): Promise<BrowserWorkspaceClient> {
  return BrowserWorkspaceClient.open({
    config,
    humanId,
    seed: buildSeed(config),
    storage,
    workspace: { connector: new SimulatedLmsConnector(systemClock, new RandomIdGenerator()) },
  });
}

export async function resetDemoLedger(
  storage: LedgerStorage,
  config: AppConfig = appConfig
): Promise<void> {
  await storage.importLedger(printJSONL(buildSeed(config)));
}
