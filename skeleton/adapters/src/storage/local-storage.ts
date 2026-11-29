import type { Hasher } from '@crossbones/core';
import { LedgerStorage } from './ledger-storage';

/** The part of the Web Storage API this adapter uses. Tests can pass a small stub. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** STOR-03. Persists the JSONL ledger under one localStorage key. */
export class LocalStorageAdapter extends LedgerStorage {
  constructor(
    private readonly storage: KeyValueStorage = globalThis.localStorage,
    private readonly key = 'crossbones.ledger',
    hasher?: Hasher
  ) {
    super(hasher);
  }

  protected async readText(): Promise<string> {
    return this.storage.getItem(this.key) ?? '';
  }

  protected async appendText(text: string): Promise<void> {
    this.storage.setItem(this.key, (this.storage.getItem(this.key) ?? '') + text);
  }

  protected async replaceText(text: string): Promise<void> {
    this.storage.setItem(this.key, text);
  }
}
