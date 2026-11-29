import { createHash } from 'node:crypto';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { appendEvent, checkOverride, projectState, recordOverride } from './index';
import type { Hasher, OverrideInput } from './index';

const hasher: Hasher = {
  hash: (d) => createHash('sha256').update(d).digest('hex'),
  fingerprint: (d) => createHash('sha256').update(d).digest('hex').slice(0, 8),
};
const H1 = hasher.hash('content one');
const H2 = hasher.hash('content two');

const input = (over: Partial<OverrideInput> = {}): OverrideInput => ({
  id: 'o1',
  ruleId: 'PRIV-01',
  contentHash: H1,
  reason: 'Number belongs to the team phone line',
  approverId: 'mina',
  principalType: 'human',
  timestamp: 100,
  ...over,
});

function failure(r: ReturnType<typeof recordOverride>): string {
  if (r.ok) throw new Error('expected failure');
  return r.error.ruleId;
}

describe('PRIV: PII override', () => {
  it('PRIV-14: PII override requires reason', () => {
    for (const reason of ['', '   \n', undefined as unknown as string]) {
      expect(failure(recordOverride(input({ reason })))).toBe('PRIV-14');
    }
    const ok = recordOverride(input());
    expect(ok.ok && ok.value.override.reason).toBe('Number belongs to the team phone line');
  });

  it('PRIV-15: override bound to content hash', () => {
    const r = recordOverride(input());
    if (!r.ok) throw new Error('setup');
    expect(r.value.override.contentHash).toBe(H1);
    expect(checkOverride(r.value.override, 'PRIV-01', H1).ok).toBe(true);
    const changed = checkOverride(r.value.override, 'PRIV-01', H2);
    expect(changed.ok).toBe(false);
    if (!changed.ok) expect(changed.error.ruleId).toBe('PRIV-15');
    expect(failure(recordOverride(input({ contentHash: '' })))).toBe('PRIV-15');
    expect(failure(recordOverride(input({ contentHash: 'abc' })))).toBe('PRIV-15');
  });
});

describe('META: meta-language override', () => {
  it('META-07: meta-language override requires reason', () => {
    for (const reason of ['', ' ']) {
      expect(failure(recordOverride(input({ ruleId: 'META-01', reason })))).toBe('META-07');
    }
    expect(recordOverride(input({ ruleId: 'META-01' })).ok).toBe(true);
  });

  it('META-08: override bound to content hash', () => {
    const r = recordOverride(input({ ruleId: 'META-03' }));
    if (!r.ok) throw new Error('setup');
    expect(r.value.override.contentHash).toBe(H1);
    const changed = checkOverride(r.value.override, 'META-03', H2);
    expect(changed.ok).toBe(false);
    if (!changed.ok) expect(changed.error.ruleId).toBe('META-08');
    expect(failure(recordOverride(input({ ruleId: 'META-03', contentHash: 'zz' })))).toBe(
      'META-08'
    );
  });
});

describe('PRIV: override recording', () => {
  it('PRIV-14: override records OverrideRecorded event', () => {
    const r = recordOverride(input());
    if (!r.ok) throw new Error('setup');
    expect(r.value.event).toMatchObject({
      type: 'OverrideRecorded',
      actorId: 'mina',
      timestamp: 100,
    });
    const ledger = appendEvent([], r.value.event, hasher);
    if (!ledger.ok) throw new Error(ledger.error.message);
    expect(projectState(ledger.value).overrides.get('o1')).toEqual(r.value.override);
  });

  it('PRIV-14: agents cannot record overrides and other rules cannot be overridden', () => {
    expect(failure(recordOverride(input({ principalType: 'agent' })))).toBe('APPR-04');
    expect(failure(recordOverride(input({ principalType: 'robot' as 'human' })))).toBe('APPR-03');
    expect(failure(recordOverride(input({ ruleId: 'CLAIM-01' })))).toBe('GATE-06');
  });

  it('PROP-PRIV-15: an override applies IFF the content hash is unchanged', () => {
    const hex = fc.stringMatching(/^[0-9a-f]{64}$/);
    fc.assert(
      fc.property(
        hex,
        hex,
        fc.constantFrom('PRIV-01', 'PRIV-13', 'META-01', 'META-03'),
        (bound, current, ruleId) => {
          const r = recordOverride(input({ ruleId, contentHash: bound }));
          if (!r.ok) throw new Error('setup');
          expect(checkOverride(r.value.override, ruleId, current).ok).toBe(bound === current);
        }
      )
    );
  });
});
