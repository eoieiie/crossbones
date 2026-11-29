import type { Clock } from '@crossbones/core';

/** System clock adapter: Unix timestamp in milliseconds. */
export class SystemClock implements Clock {
  now(): number {
    return Date.now();
  }
}

export const systemClock: Clock = new SystemClock();
