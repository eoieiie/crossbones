import { describe, it } from 'vitest';
import * as fc from 'fast-check';
// SCAF-01: workspace runs vitest and fast-check
describe('SCAF-01', () => {
    it('workspace runs vitest and fast-check', () => {
        fc.assert(fc.property(fc.integer(), (n) => {
            return typeof n === 'number';
        }));
    });
});
//# sourceMappingURL=index.test.js.map