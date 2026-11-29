import { describe, expect, test } from 'vitest';
import { SystemClock } from './clock';
import { Sha256Hasher } from './hasher';

describe('clock and hasher adapters', () => {
  test('LEDG-12: Clock returns current timestamp', () => {
    const before = Date.now();
    const now = new SystemClock().now();
    expect(Number.isInteger(now)).toBe(true);
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
  });

  test('TEXT-02: Hasher computes SHA-256', () => {
    const h = new Sha256Hasher();
    expect(h.hash('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(h.hash('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(h.hash('한글')).toMatch(/^[0-9a-f]{64}$/);
  });

  test('TEXT-03: Hasher computes fingerprint', () => {
    const h = new Sha256Hasher();
    expect(h.fingerprint('abc')).toBe('ba7816bf');
    expect(h.fingerprint('abc')).toBe(h.hash('abc').slice(0, 8));
  });
});
