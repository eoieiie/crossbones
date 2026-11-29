import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addEvidence, createConnectorReceipt, createHandoff, validateEvidence } from './index';
import type { Evidence, Handoff } from './index';

const HASH = 'a'.repeat(64);

function handoff(): Handoff {
  const r = createHandoff('h1', 'a', 'b', 's', 'body', HASH, 1);
  if (!r.ok) throw new Error('setup');
  return r.value;
}

describe('EVID: evidence validation', () => {
  it('EVID-02: valid evidence types are accepted', () => {
    const items: Evidence[] = [
      { type: 'link', timestamp: 1, url: 'https://example.com/x' },
      { type: 'link', timestamp: 1, url: 'http://example.com' },
      { type: 'file', timestamp: 1, fileName: 'a.pdf', fileHash: HASH },
      { type: 'test_result', timestamp: 1, command: 'npm test', exitCode: 0 },
      { type: 'connector_receipt', timestamp: 1, receiptId: 'r1' },
    ];
    for (const item of items) expect(validateEvidence(item).ok).toBe(true);
  });

  it('EVID-02: invalid evidence is rejected', () => {
    const bad: Evidence[] = [
      { type: 'link', timestamp: 1, url: 'ftp://example.com' },
      { type: 'link', timestamp: 1, url: 'javascript:alert(1)' },
      { type: 'link', timestamp: 1, url: 'not a url' },
      { type: 'link', timestamp: 1 },
      { type: 'file', timestamp: 1, fileName: 'a.pdf' },
      { type: 'file', timestamp: 1, fileName: 'a.pdf', fileHash: 'abc' },
      { type: 'file', timestamp: 1, fileHash: HASH },
      { type: 'test_result', timestamp: 1, command: 'npm test' },
      { type: 'test_result', timestamp: 1, exitCode: 0 },
      { type: 'test_result', timestamp: 1, command: 'x', exitCode: 1.5 },
    ];
    for (const item of bad) {
      const r = validateEvidence(item);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.ruleId).toBe('EVID-02');
    }
  });

  it('EVID-04: evidence stores timestamp and type', () => {
    const r = addEvidence(handoff(), { type: 'link', timestamp: 99, url: 'https://x.io' });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.evidence).toEqual([{ type: 'link', timestamp: 99, url: 'https://x.io' }]);
      expect(r.value.updatedAt).toBe(99);
    }
  });

  it('EVID-04: addEvidence does not mutate the input handoff', () => {
    const h = handoff();
    addEvidence(h, { type: 'link', timestamp: 2, url: 'https://x.io' });
    expect(h.evidence).toEqual([]);
  });

  it('EVID-02: addEvidence rejects invalid evidence', () => {
    const r = addEvidence(handoff(), { type: 'link', timestamp: 2, url: 'ftp://x' });
    expect(r.ok).toBe(false);
  });

  it('EVID-06: connector returns receipt with ID and timestamp', () => {
    expect(createConnectorReceipt('r-9', 123)).toEqual({
      type: 'connector_receipt',
      timestamp: 123,
      receiptId: 'r-9',
    });
  });

  it('EVID-07: receipt becomes connector_receipt evidence that validates', () => {
    const e = createConnectorReceipt('r-9', 123);
    expect(e.type).toBe('connector_receipt');
    expect(validateEvidence(e).ok).toBe(true);
  });

  it('EVID-08: connector_receipt validates receiptId', () => {
    for (const receiptId of [undefined, '', '   ']) {
      const r = validateEvidence({ type: 'connector_receipt', timestamp: 1, receiptId });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.ruleId).toBe('EVID-08');
    }
  });

  it('PROP-EVID-02: any http(s) link with a host is valid, other schemes are not', () => {
    fc.assert(
      fc.property(
        fc.webUrl({ validSchemes: ['http', 'https'] }),
        fc.integer(),
        (url, timestamp) => {
          return validateEvidence({ type: 'link', timestamp, url }).ok;
        }
      )
    );
    fc.assert(
      fc.property(
        fc.constantFrom('ftp', 'file', 'javascript', 'data'),
        fc.string(),
        (scheme, rest) => {
          return !validateEvidence({ type: 'link', timestamp: 1, url: `${scheme}:${rest}` }).ok;
        }
      )
    );
  });

  it('PROP-EVID-03: a connector receipt validates IFF receiptId is non-blank', () => {
    fc.assert(
      fc.property(fc.string(), (receiptId) => {
        const r = validateEvidence({ type: 'connector_receipt', timestamp: 1, receiptId });
        return r.ok === receiptId.trim().length > 0;
      })
    );
  });
});
