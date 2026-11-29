import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  acceptHandoff,
  completeHandoff,
  createHandoff,
  declineHandoff,
  fingerprintAttemptEvent,
  reopenHandoff,
  validateTransition,
} from './index';
import type { ActionIntent, Evidence, Handoff, HandoffState } from './index';

const HASH = 'abcdef0123456789'.repeat(4);
const EV: Evidence = { type: 'link', timestamp: 5, url: 'https://x.io' };

function make(): Handoff {
  const r = createHandoff('h1', 'mina', 'jun', 'sum', 'body text', HASH, 10);
  if (!r.ok) throw new Error('setup');
  return r.value;
}
function accepted(): Handoff {
  const r = acceptHandoff(make(), HASH.slice(0, 8), 11);
  if (!r.ok) throw new Error('setup');
  return r.value;
}
function done(): Handoff {
  const r = completeHandoff(accepted(), [EV], 12);
  if (!r.ok) throw new Error('setup');
  return r.value;
}

const hexHash = fc.stringMatching(/^[0-9a-f]{64}$/);
const STATES: HandoffState[] = ['New', 'Accepted', 'Done', 'Declined'];

describe('HAND: lifecycle', () => {
  it('HAND-01: handoff moves to New on creation', () => {
    const h = make();
    expect(h.state).toBe('New');
    expect(h.fromPrincipal).toBe('mina');
    expect(h.toPrincipal).toBe('jun');
    expect(h.createdAt).toBe(10);
  });

  it('TEXT-01: body is stored verbatim', () => {
    const body = '  line1\n\n한국어 ✓ \t end  ';
    const r = createHandoff('h', 'a', 'b', 's', body, HASH, 1);
    expect(r.ok && r.value.body).toBe(body);
  });

  it('TEXT-11: summary is stored separately from body', () => {
    const h = make();
    expect(h.summary).toBe('sum');
    expect(h.body).toBe('body text');
  });

  it('TEXT-02: createHandoff computes fingerprint as first 8 hex chars of bodyHash', () => {
    expect(make().fingerprint).toBe(HASH.slice(0, 8));
    expect(make().bodyHash).toBe(HASH);
  });

  it('TEXT-02: createHandoff rejects a bodyHash that is not SHA-256 hex', () => {
    const r = createHandoff('h', 'a', 'b', 's', 'b', 'xyz', 1);
    expect(r.ok).toBe(false);
  });

  it('HAND-02: handoff moves to Accepted on accept()', () => {
    const r = acceptHandoff(make(), HASH.slice(0, 8), 20);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.state).toBe('Accepted');
      expect(r.value.updatedAt).toBe(20);
      expect(r.value.bodyHash).toBe(HASH);
    }
  });

  it('TEXT-07: acceptance requires fingerprint', () => {
    const missing = acceptHandoff(make(), undefined as unknown as string, 20);
    expect(missing.ok).toBe(false);
    const empty = acceptHandoff(make(), '', 20);
    expect(empty.ok).toBe(false);
    expect(acceptHandoff(make(), make().fingerprint, 20).ok).toBe(true);
  });

  it('TEXT-08: fingerprint mismatch rejects acceptance', () => {
    const r = acceptHandoff(make(), 'deadbeef', 20);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.ruleId).toBe('TEXT-08');
    }
  });

  it('TEXT-08: mismatch error contains no fingerprint and tells the agent to read all parts again', () => {
    const fp = make().fingerprint;
    for (const bad of ['deadbeef', '', undefined as unknown as string]) {
      const r = acceptHandoff(make(), bad, 20);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        const text = `${r.error.message} ${r.error.hint ?? ''}`;
        expect(text).not.toContain(fp);
        expect(text).not.toContain(fp.slice(0, 4));
        expect(r.error.hint).toMatch(/read all parts\b.*\bagain/i);
      }
    }
  });

  it('PROP-TEXT-08-01: mismatch error text never contains the fingerprint or its 4-character prefix', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[0-9a-f]{64}$/), fc.string(), (hash, supplied) => {
        const c = createHandoff('h1', 'mina', 'jun', 'sum', 'body', hash, 10);
        if (!c.ok) throw new Error('setup');
        fc.pre(supplied !== c.value.fingerprint);
        const r = acceptHandoff(c.value, supplied, 20);
        expect(r.ok).toBe(false);
        if (!r.ok) {
          const text = `${r.error.message} ${r.error.hint ?? ''}`;
          expect(text).not.toContain(c.value.fingerprint);
          expect(text).not.toContain(c.value.fingerprint.slice(0, 4));
        }
      })
    );
  });

  it('PROP-TEXT-07-01: matching fingerprint accepts a New handoff, any other string fails with TEXT-08', () => {
    fc.assert(
      fc.property(fc.string(), (supplied) => {
        const h = make();
        const r = acceptHandoff(h, supplied, 20);
        if (supplied === h.fingerprint) {
          expect(r.ok).toBe(true);
          if (r.ok) expect(r.value).toEqual({ ...h, state: 'Accepted', updatedAt: 20 });
        } else {
          expect(r.ok).toBe(false);
          if (!r.ok) expect(r.error.ruleId).toBe('TEXT-08');
        }
        expect(h.state).toBe('New');
      })
    );
  });

  it('PROP-HAND-06-01: acceptHandoff on a non-New handoff fails with HAND-06 for any fingerprint', () => {
    fc.assert(
      fc.property(fc.constantFrom(accepted(), done()), fc.string(), (h, supplied) => {
        const r = acceptHandoff(h, supplied, 40);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.ruleId).toBe('HAND-06');
      })
    );
  });

  it('TEXT-14: fingerprint is derived from the body hash only, summary changes do not alter it', () => {
    const a = createHandoff('h1', 'mina', 'jun', 'one', 'body text', HASH, 10);
    const b = createHandoff('h1', 'mina', 'jun', 'two', 'body text', HASH, 10);
    if (!a.ok || !b.ok) throw new Error('setup');
    expect(a.value.fingerprint).toBe(b.value.fingerprint);
    expect(a.value.fingerprint).toBe(HASH.slice(0, 8));
  });

  it('HAND-06: accepting an already accepted handoff is rejected', () => {
    const r = acceptHandoff(accepted(), HASH.slice(0, 8), 30);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('HAND-06');
  });

  it('HAND-03: handoff moves to Done on complete()', () => {
    const r = completeHandoff(accepted(), [EV], 30);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.state).toBe('Done');
      expect(r.value.evidence).toEqual([EV]);
    }
  });

  it('EVID-01: Done requires at least one evidence item', () => {
    const r = completeHandoff(accepted(), [], 30);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('EVID-01');
  });

  it('EVID-01: evidence already attached to the handoff counts', () => {
    const h = { ...accepted(), evidence: [EV] };
    expect(completeHandoff(h, [], 30).ok).toBe(true);
  });

  it('EVID-03: Done without evidence is rejected', () => {
    const r = completeHandoff(accepted(), [], 30);
    expect(r).toMatchObject({ ok: false, error: { ruleId: 'EVID-01' } });
  });

  it('EVID-02: completing with invalid evidence is rejected', () => {
    const r = completeHandoff(accepted(), [{ type: 'link', timestamp: 1, url: 'ftp://x' }], 30);
    expect(r).toMatchObject({ ok: false, error: { ruleId: 'EVID-02' } });
  });

  it('HAND-06: completing a New handoff is rejected', () => {
    const r = completeHandoff(make(), [EV], 30);
    expect(r).toMatchObject({ ok: false, error: { ruleId: 'HAND-06' } });
  });

  it('HAND-04: handoff moves to Declined on decline()', () => {
    const r = declineHandoff(make(), 40);
    expect(r.ok && r.value.state).toBe('Declined');
  });

  it('HAND-06: declining an Accepted handoff is rejected', () => {
    expect(declineHandoff(accepted(), 40)).toMatchObject({
      ok: false,
      error: { ruleId: 'HAND-06' },
    });
  });

  it('HAND-05: handoff moves from Done to Accepted on reopen()', () => {
    const r = reopenHandoff(done(), 50, 'mina');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.handoff.state).toBe('Accepted');
      expect(r.value.handoff.evidence).toEqual([EV]);
    }
  });

  it('HAND-08: reopening Done creates HandoffReopened event', () => {
    const r = reopenHandoff(done(), 50, 'mina');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.event).toEqual({
        type: 'HandoffReopened',
        timestamp: 50,
        actorId: 'mina',
        payload: { handoffId: 'h1', from: 'Done', to: 'Accepted' },
      });
    }
  });

  it('HAND-06: reopening a non-Done handoff is rejected', () => {
    expect(reopenHandoff(accepted(), 50, 'x')).toMatchObject({
      ok: false,
      error: { ruleId: 'HAND-06' },
    });
  });

  it('HAND-06: invalid transitions are rejected', () => {
    const invalid: Array<[HandoffState, HandoffState]> = [
      ['New', 'Done'],
      ['New', 'New'],
      ['Accepted', 'New'],
      ['Accepted', 'Declined'],
      ['Done', 'New'],
      ['Done', 'Declined'],
      ['Declined', 'New'],
      ['Declined', 'Accepted'],
      ['Declined', 'Done'],
    ];
    for (const [a, b] of invalid) {
      expect(validateTransition(a, b)).toMatchObject({ ok: false, error: { ruleId: 'HAND-06' } });
    }
    const valid: Array<[HandoffState, HandoffState]> = [
      ['New', 'Accepted'],
      ['New', 'Declined'],
      ['Accepted', 'Done'],
      ['Done', 'Accepted'],
    ];
    for (const [a, b] of valid) expect(validateTransition(a, b).ok).toBe(true);
  });

  it('HAND-06: functions do not mutate their input', () => {
    const h = make();
    const snapshot = JSON.parse(JSON.stringify(h)) as Handoff;
    acceptHandoff(h, h.fingerprint, 1);
    declineHandoff(h, 1);
    expect(h).toEqual(snapshot);
  });

  it('PROP-HAND-01: all created handoffs have state New', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.string(),
        fc.string(),
        fc.string(),
        fc.string(),
        hexHash,
        fc.integer(),
        (id, f, t, s, b, h, ts) => {
          const r = createHandoff(id, f, t, s, b, h, ts);
          return (
            r.ok &&
            r.value.state === 'New' &&
            r.value.body === b &&
            r.value.fingerprint === h.slice(0, 8)
          );
        }
      )
    );
  });

  it('PROP-HAND-02: transitions are accepted IFF in the lifecycle table', () => {
    const table = new Set(['New>Accepted', 'New>Declined', 'Accepted>Done', 'Done>Accepted']);
    fc.assert(
      fc.property(fc.constantFrom(...STATES), fc.constantFrom(...STATES), (a, b) => {
        return validateTransition(a, b).ok === table.has(`${a}>${b}`);
      })
    );
  });

  it('PROP-TEXT-01: acceptance succeeds IFF fingerprint matches', () => {
    fc.assert(
      fc.property(hexHash, fc.string(), (hash, candidate) => {
        const h = createHandoff('h', 'a', 'b', 's', 'b', hash, 1);
        if (!h.ok) return false;
        const r = acceptHandoff(h.value, candidate, 2);
        return r.ok === (candidate === hash.slice(0, 8));
      })
    );
  });

  it('PROP-EVID-01: Done without evidence is rejected', () => {
    fc.assert(
      fc.property(fc.integer(), (ts) => {
        const r = completeHandoff(accepted(), [], ts);
        return !r.ok && r.error.ruleId === 'EVID-01';
      })
    );
  });

  it('PROP-EVID-04: any random operation sequence never yields Done with no evidence', () => {
    const ops = fc.array(
      fc.constantFrom('accept', 'complete', 'completeEmpty', 'decline', 'reopen'),
      { maxLength: 12 }
    );
    fc.assert(
      fc.property(ops, (seq) => {
        let h = make();
        for (const op of seq) {
          let next;
          if (op === 'accept') next = acceptHandoff(h, h.fingerprint, 1);
          else if (op === 'complete') next = completeHandoff(h, [EV], 2);
          else if (op === 'completeEmpty') next = completeHandoff(h, [], 2);
          else if (op === 'decline') next = declineHandoff(h, 3);
          else {
            const r = reopenHandoff(h, 4, 'x');
            next = r.ok ? { ok: true as const, value: r.value.handoff } : r;
          }
          if (next.ok) h = next.value;
          if (h.id !== 'h1' || h.bodyHash !== HASH) return false;
          if (h.state === 'Done' && h.evidence.length < 1) return false;
        }
        return true;
      })
    );
  });
});

describe('TEXT-10: fingerprint verification attempts', () => {
  it('TEXT-10: fingerprintAttemptEvent payload has no fingerprint', () => {
    const h = make();
    for (const matched of [true, false]) {
      const e = fingerprintAttemptEvent(h.id, 'agent-jun', matched, 50);
      expect(e.type).toBe('FingerprintVerified');
      expect(e.actorId).toBe('agent-jun');
      expect(e.timestamp).toBe(50);
      expect(e.payload).toEqual({ handoffId: 'h1', matched });
      const json = JSON.stringify(e.payload);
      expect(json).not.toContain(h.fingerprint);
      expect(json).not.toContain(h.bodyHash);
    }
  });

  it('TEXT-10: each acceptance attempt yields exactly one FingerprintVerified draft', () => {
    const h = make();
    const attempts = ['deadbeef', '', h.fingerprint];
    const drafts = attempts.map((fp) => {
      const r = acceptHandoff(h, fp, 60);
      return fingerprintAttemptEvent(h.id, 'agent-jun', r.ok, 60);
    });
    expect(drafts).toHaveLength(attempts.length);
    expect(drafts.map((d) => (d.payload as { matched: boolean }).matched)).toEqual([
      false,
      false,
      true,
    ]);
    expect(drafts.every((d) => d.type === 'FingerprintVerified')).toBe(true);
  });
});

describe('HAND-13: Done waits for linked actions that have not run', () => {
  const action = (status: ActionIntent['status'], handoffId = 'h1', id = 'a1'): ActionIntent => ({
    id,
    actionType: 'publish',
    content: 'x',
    contentHash: HASH,
    requesterId: 'mina',
    status,
    createdAt: 1,
    handoffId,
  });

  it('HAND-13: a pending or approved linked action blocks Done with a plain reason', () => {
    for (const status of ['pending', 'approved'] as const) {
      const r = completeHandoff(accepted(), [EV], 12, [action(status)]);
      expect(r.ok).toBe(false);
      if (r.ok) continue;
      expect(r.error.ruleId).toBe('HAND-13');
      expect(r.error.message).toContain('a1');
      expect(r.error.message).toContain('has not run');
      expect(r.error.hint).toBeTruthy();
    }
  });

  it('HAND-13: executed, rejected, blocked and other-handoff actions do not block Done', () => {
    const others = [
      action('executed'),
      action('rejected'),
      action('blocked'),
      action('pending', 'h2', 'a2'),
    ];
    expect(completeHandoff(accepted(), [EV], 12, others).ok).toBe(true);
    expect(completeHandoff(accepted(), [EV], 12).ok).toBe(true);
  });

  it('PROP-HAND-13: Done is never reached while a linked action is pending or approved', () => {
    const status = fc.constantFrom<ActionIntent['status']>(
      'pending',
      'approved',
      'executed',
      'blocked',
      'rejected'
    );
    fc.assert(
      fc.property(fc.array(status, { maxLength: 5 }), (statuses) => {
        const actions = statuses.map((s, i) => action(s, 'h1', `a${i}`));
        const r = completeHandoff(accepted(), [EV], 12, actions);
        const open = statuses.some((s) => s === 'pending' || s === 'approved');
        return open ? !r.ok && r.error.ruleId === 'HAND-13' : r.ok;
      })
    );
  });
});
