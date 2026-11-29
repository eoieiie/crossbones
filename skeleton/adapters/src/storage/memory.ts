import type { Hasher } from '@crossbones/core';
import { LedgerStorage } from './ledger-storage';

/** STOR-02. Keeps the JSONL ledger in an in-memory Map. */
export class MemoryStorageAdapter extends LedgerStorage {
  private readonly store = new Map<string, string>();

  constructor(hasher?: Hasher) {
    super(hasher);
  }

  protected async readText(): Promise<string> {
    return this.store.get('ledger') ?? '';
  }

  protected async appendText(text: string): Promise<void> {
    this.store.set('ledger', (this.store.get('ledger') ?? '') + text);
  }

  protected async replaceText(text: string): Promise<void> {
    this.store.set('ledger', text);
  }
}
