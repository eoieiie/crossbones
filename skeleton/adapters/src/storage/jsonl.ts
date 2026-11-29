import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Hasher } from '@crossbones/core';
import { LedgerStorage } from './ledger-storage';

/** STOR-04. File-based ledger, one event per line. Node only. */
export class JSONLAdapter extends LedgerStorage {
  constructor(
    private readonly filePath: string,
    hasher?: Hasher
  ) {
    super(hasher);
  }

  protected async readText(): Promise<string> {
    try {
      return await readFile(this.filePath, 'utf8');
    } catch (e) {
      if ((e as { code?: string }).code === 'ENOENT') return '';
      throw e;
    }
  }

  protected async appendText(text: string): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    await appendFile(this.filePath, text, 'utf8');
  }

  protected async replaceText(text: string): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, text, 'utf8');
  }
}
