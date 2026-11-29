import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { evaluatePolicy, isApproverAllowed, policyForAction } from './index';
import type { Approval, ApprovalPolicy, PolicyPerson } from './index';

const H = 'a'.repeat(64);
const OLD = 'b'.repeat(64);
const people: PolicyPerson[] = [
  { id: 'req', role: 'dev' },
  { id: 'own', role: 'lead' },
  { id: 'c', role: 'dev' },
  { id: 'bot', role: 'lead', type: 'agent' },
];

function ap(approverId: string, hash = H, stale = false): Approval {
  return {
    id: `ap-${approverId}`,
    approverId,
    subjectId: 's',
    subjectHash: hash,
    timestamp: 1,
    stale,
  };
}

const ev = (p: ApprovalPolicy, a: Approval[]) => evaluatePolicy(p, a, 'req', 'own', people, H);

describe('POLICY: evaluation', () => {
  it('POLICY-01: requester policy allows requester', () => {
    expect(ev({ type: 'requester' }, [ap('req')])).toBe(true);
    expect(ev({ type: 'requester' }, [ap('own')])).toBe(false);
  });

  it('POLICY-02: owner policy allows owner', () => {
    expect(ev({ type: 'owner' }, [ap('own')])).toBe(true);
    expect(ev({ type: 'owner' }, [ap('req')])).toBe(false);
  });

  it('POLICY-03: list policy requires all principals', () => {
    const p: ApprovalPolicy = { type: 'list', principals: ['req', 'own'] };
    expect(ev(p, [ap('req')])).toBe(false);
    expect(ev(p, [ap('req'), ap('own')])).toBe(true);
    expect(ev({ type: 'list', principals: [] }, [ap('req')])).toBe(false);
  });

  it('POLICY-04: quorum policy requires k of n', () => {
    const p: ApprovalPolicy = { type: 'quorum', k: 2, n: 3 };
    expect(ev(p, [ap('req')])).toBe(false);
    expect(ev(p, [ap('req'), ap('req')])).toBe(false);
    expect(ev(p, [ap('req'), ap('c')])).toBe(true);
    expect(ev({ type: 'quorum', k: 4, n: 3 }, [ap('req'), ap('c'), ap('own')])).toBe(false);
  });

  it('POLICY-05: quorum verifies role requirement', () => {
    const p: ApprovalPolicy = { type: 'quorum', k: 2, n: 3, requiredRole: 'lead' };
    expect(ev(p, [ap('req'), ap('c')])).toBe(false);
    expect(ev(p, [ap('req'), ap('own')])).toBe(true);
  });

  it('POLICY-06: role policy allows any with role', () => {
    expect(ev({ type: 'role', role: 'lead' }, [ap('own')])).toBe(true);
    expect(ev({ type: 'role', role: 'lead' }, [ap('req')])).toBe(false);
  });

  it('POLICY-07: policy applied per action type', () => {
    const actions: Record<string, ApprovalPolicy> = {
      send: { type: 'owner' },
      pay: { type: 'requester' },
    };
    expect(policyForAction(actions, 'send')).toEqual({ type: 'owner' });
    expect(policyForAction(actions, 'pay')).toEqual({ type: 'requester' });
    expect(policyForAction(actions, 'unknown')).toBeUndefined();
    expect(policyForAction(actions, 'toString')).toBeUndefined();
  });

  it('POLICY-01: stale, other-hash and agent approvals never count', () => {
    expect(ev({ type: 'requester' }, [ap('req', H, true)])).toBe(false);
    expect(ev({ type: 'requester' }, [ap('req', OLD)])).toBe(false);
    expect(ev({ type: 'role', role: 'lead' }, [ap('bot')])).toBe(false);
    expect(isApproverAllowed({ type: 'quorum', k: 1, n: 1 }, 'ghost', 'req', 'own', people)).toBe(
      false
    );
  });

  it('PROP-POLICY-01: quorum satisfied exactly when k distinct allowed humans approved the same hash', () => {
    const personArb = fc.record({
      role: fc.constantFrom('dev', 'lead'),
      type: fc.constantFrom<'human' | 'agent'>('human', 'agent'),
    });
    fc.assert(
      fc.property(
        fc.array(personArb, { minLength: 1, maxLength: 6 }),
        fc.array(
          fc.record({
            who: fc.nat(8),
            hash: fc.constantFrom(H, OLD),
            stale: fc.boolean(),
          }),
          { maxLength: 12 }
        ),
        fc.integer({ min: 1, max: 6 }),
        fc.option(fc.constantFrom('dev', 'lead'), { nil: undefined }),
        (rawPeople, rawApprovals, k, requiredRole) => {
          const ppl: PolicyPerson[] = rawPeople.map((p, i) => ({ id: `p${i}`, ...p }));
          const approvals = rawApprovals.map((a, i) => ({
            ...ap(`p${a.who}`, a.hash, a.stale),
            id: `a${i}`,
          }));
          const n = Math.max(k, ppl.length);
          const policy: ApprovalPolicy =
            requiredRole === undefined
              ? { type: 'quorum', k, n }
              : { type: 'quorum', k, n, requiredRole };
          const humans = new Set(
            approvals
              .filter((a) => !a.stale && a.subjectHash === H)
              .map((a) => ppl.find((p) => p.id === a.approverId))
              .filter((p): p is PolicyPerson => p !== undefined && p.type === 'human')
              .map((p) => p.id)
          );
          const roleOk =
            requiredRole === undefined ||
            [...humans].some((id) => ppl.find((p) => p.id === id)?.role === requiredRole);
          const expected = humans.size >= k && roleOk;
          return evaluatePolicy(policy, approvals, 'p0', 'p0', ppl, H) === expected;
        }
      )
    );
  });
});
