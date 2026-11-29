import { describe, expect, it } from 'vitest';
import type {
  ActionIntent,
  Clock,
  Connector,
  Evidence,
  Hasher,
  StorageAdapter,
  WorkspaceState,
} from './index';
import { createConnectorReceipt } from './index';

describe('STOR-01: adapter interfaces are implementable with injected dependencies', () => {
  it('STOR-01: StorageAdapter saves and loads workspace state', async () => {
    let saved: WorkspaceState | undefined;
    let ledger = '';
    const adapter: StorageAdapter = {
      save: async (s) => {
        saved = s;
      },
      load: async () => saved as WorkspaceState,
      exportLedger: async () => ledger,
      importLedger: async (j) => {
        ledger = j;
      },
    };
    const state: WorkspaceState = {
      handoffs: new Map(),
      approvals: new Map(),
      actions: new Map(),
      overrides: new Map(),
      disclosureRules: new Map(),
      withheld: [],
      readOnly: false,
    };
    await adapter.save(state);
    expect(await adapter.load()).toBe(state);
    await adapter.importLedger('x');
    expect(await adapter.exportLedger()).toBe('x');
  });

  it('EVID-06: Connector returns a receipt with ID and timestamp', async () => {
    const clock: Clock = { now: () => 42 };
    const connector: Connector = {
      execute: async (_a: ActionIntent): Promise<Evidence> =>
        createConnectorReceipt('r-1', clock.now()),
    };
    const receipt = await connector.execute({} as ActionIntent);
    expect(receipt).toEqual({ type: 'connector_receipt', timestamp: 42, receiptId: 'r-1' });
  });

  it('TEXT-03: Hasher exposes hash and an 8-char fingerprint', () => {
    const hasher: Hasher = { hash: (d) => d.padEnd(64, '0'), fingerprint: (d) => d.slice(0, 8) };
    expect(hasher.fingerprint('abcdefghij')).toHaveLength(8);
  });
});
