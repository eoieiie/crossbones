import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import type { Hasher } from '@crossbones/core';

/** SHA-256 hasher adapter backed by @noble/hashes. */
export class Sha256Hasher implements Hasher {
  hash(data: string): string {
    return bytesToHex(sha256(utf8ToBytes(data)));
  }

  fingerprint(data: string): string {
    return this.hash(data).slice(0, 8);
  }
}

export const sha256Hasher: Hasher = new Sha256Hasher();
