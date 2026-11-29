import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addEvidence,
  createConnectorReceipt,
  createHandoff,
  executedReceiptsFrom,
  validateEvidence,
  validateEvidenceFor,
} from './index';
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

describe('EVID-10: a test result is evidence only when it passed', () => {
  it('EVID-10: test_result with a non-zero exit code is not evidence', () => {
    for (const exitCode of [1, -1, 2, 127]) {
      const r = validateEvidence({
        type: 'test_result',
        timestamp: 1,
        command: 'npm test',
        exitCode,
      });
      expect(r.ok, String(exitCode)).toBe(false);
      if (!r.ok) expect(r.error.ruleId).toBe('EVID-10');
    }
    expect(
      validateEvidence({ type: 'test_result', timestamp: 1, command: 'npm test', exitCode: 0 }).ok
    ).toBe(true);
  });
});

describe('EVID-11: receipts need an executed action of the handoff', () => {
  const rcpt = (id: string): Evidence => ({
    type: 'connector_receipt',
    timestamp: 1,
    receiptId: id,
  });
  it('EVID-11: connector_receipt without a matching executed action is not evidence', () => {
    const ctx = {
      handoffId: 'h1',
      executedReceipts: new Map([
        ['r1', 'h1'],
        ['r2', 'h2'],
        ['r3', ''],
      ]),
    };
    expect(validateEvidenceFor(rcpt('r1'), ctx).ok).toBe(true);
    for (const id of ['r2', 'r3', 'nope']) {
      const r = validateEvidenceFor(rcpt(id), ctx);
      expect(r.ok, id).toBe(false);
      if (!r.ok) expect(r.error.ruleId).toBe('EVID-11');
    }
    expect(validateEvidenceFor({ type: 'link', timestamp: 1, url: 'https://x.io' }, ctx).ok).toBe(
      true
    );
  });

  it('PROP-EVID-10: a test_result is valid iff its exit code is 0', () => {
    fc.assert(
      fc.property(fc.integer({ min: -300, max: 300 }), (exitCode) => {
        const r = validateEvidence({
          type: 'test_result',
          timestamp: 1,
          command: 'npm test',
          exitCode,
        });
        return r.ok === (exitCode === 0) && (r.ok || r.error.ruleId === 'EVID-10');
      })
    );
  });

  it('PROP-EVID-11: a connector_receipt is valid for a handoff iff an executed action linked to it carries that receipt id', () => {
    fc.assert(
      fc.property(
        fc.dictionary(fc.constantFrom('r1', 'r2', 'r3', 'r4'), fc.constantFrom('h1', 'h2', '')),
        fc.constantFrom('r1', 'r2', 'r3', 'r4', 'zz'),
        fc.constantFrom('h1', 'h2'),
        (map, receiptId, handoffId) => {
          const r = validateEvidenceFor(
            { type: 'connector_receipt', timestamp: 1, receiptId },
            { handoffId, executedReceipts: new Map(Object.entries(map)) }
          );
          return r.ok === (map[receiptId] === handoffId);
        }
      )
    );
  });

  it('EVID-11: executedReceiptsFrom links receipts to the handoff of the executed action', () => {
    const action = { id: 'a1', handoffId: 'h1' } as never;
    const ledger = [
      {
        type: 'ActionExecuted',
        timestamp: 1,
        actorId: 'x',
        hash: 'h',
        previousHash: 'p',
        payload: { actionId: 'a1', evidence: { receiptId: 'r1' } },
      },
    ] as never;
    expect(executedReceiptsFrom(ledger, new Map([['a1', action]])).get('r1')).toBe('h1');
  });
});
