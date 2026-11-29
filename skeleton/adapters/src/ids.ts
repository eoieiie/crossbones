import type { IdGenerator } from '@crossbones/core';

/** Random ids from the Web Crypto API (available in Node 20+ and browsers). */
export class RandomIdGenerator implements IdGenerator {
  next(): string {
    return globalThis.crypto.randomUUID();
  }
}
