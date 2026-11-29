import { describe, it } from 'vitest';
import * as fc from 'fast-check';

// SCAF-01: workspace runs vitest and fast-check
describe('META-01: workspace runs vitest and fast-check', () => {
  it('META-02: vitest and fast-check work correctly', () => {
    fc.assert(
      fc.property(fc.integer(), (n) => {
        return typeof n === 'number';
      })
    );
  });
});
