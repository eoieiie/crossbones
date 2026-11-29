import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  approvalCreatedEvent,
  approvalFromText,
  checkApprovalValidity,
  createApproval,
  createHandoff,
  markApprovalStale,
  markStaleApprovals,
} from './index';
import type { Approval } from './index';

const H1 = 'a'.repeat(64);
const H2 = 'b'.repeat(64);

function approve(hash = H1, current = H1): Approval {
  const r = createApproval('ap1', 'alice', 'human', 'act1', hash, current, 10);
  if (!r.ok) throw new Error('setup');
  return r.value;
}

describe('APPR: approval creation', () => {
  it('APPR-01: approval created only through explicit operation', () => {
    const a = approve();
    expect(a).toEqual({
      id: 'ap1',
      approverId: 'alice',
      subjectId: 'act1',
      subjectHash: H1,
      timestamp: 10,
      stale: false,
    });
  });

  it('APPR-02: approval-like text does not create approval', () => {
    for (const text of ['ok', 'approved', 'LGTM', 'ㅇㅇ']) {
      const r = approvalFromText(text);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.ruleId).toBe('APPR-02');
      const h = createHandoff('h', 'a', 'b', text, text, H1, 1);
      expect(h.ok).toBe(true);
      if (h.ok) expect(h.value).not.toHaveProperty('approvals');
    }
  });

  it('APPR-03: approval created only for humans', () => {
    const r = createApproval('x', 'bob', 'robot' as 'human', 's', H1, H1, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('APPR-03');
  });

  it('APPR-04: agent approval rejected', () => {
    const r = createApproval('x', 'agent-a', 'agent', 's', H1, H1, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('APPR-04');
  });

  it('APPR-05: approval records approver, time, subject and hash', () => {
    const a = approve();
    expect([a.approverId, a.timestamp, a.subjectId, a.subjectHash]).toEqual([
      'alice',
      10,
      'act1',
      H1,
    ]);
  });

  it('APPR-06: approval requires subject hash', () => {
    const r = createApproval('x', 'alice', 'human', 's', '', H1, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('APPR-06');
  });

  it('APPR-07: approval rejected if hash differs', () => {
    const r = createApproval('x', 'alice', 'human', 's', H1, H2, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('APPR-07');
  });

  it('APPR-12: approval recorded as ApprovalCreated event', () => {
    const e = approvalCreatedEvent(approve());
    expect(e.type).toBe('ApprovalCreated');
    expect(e.actorId).toBe('alice');
    expect(e.timestamp).toBe(10);
  });

  it('PROP-APPR-01: agents never create approvals', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.string(),
        fc.string(),
        fc.string(),
        fc.string(),
        fc.integer(),
        (id, approver, subject, seen, current, ts) => {
          const r = createApproval(id, approver, 'agent', subject, seen, current, ts);
          const same = createApproval(id, approver, 'agent', subject, current, current, ts);
          return (
            !r.ok && r.error.ruleId === 'APPR-04' && !same.ok && same.error.ruleId === 'APPR-04'
          );
        }
      )
    );
  });

  it('PROP-APPR-02: approval-like text never creates an approval', () => {
    fc.assert(fc.property(fc.string(), (text) => !approvalFromText(text).ok));
  });

  it('PROP-APPR-03: a mismatched hash is always rejected', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1 }), fc.string(), (seen, current) => {
        fc.pre(seen !== current);
        const r = createApproval('i', 'alice', 'human', 's', seen, current, 1);
        return !r.ok && r.error.ruleId === 'APPR-07';
      })
    );
  });
});

describe('APPR: stale detection', () => {
  it('APPR-08: subject hash recomputed on content change', () => {
    const a = approve();
    const other: Approval = { ...a, id: 'ap2', subjectId: 'other' };
    const out = markStaleApprovals([a, other], 'act1', H2);
    expect(out[0]?.stale).toBe(true);
    expect(out[1]?.stale).toBe(false);
  });

  it('APPR-09: validity compares stored hash with current hash', () => {
    expect(checkApprovalValidity(approve(), H1)).toBe(true);
    expect(checkApprovalValidity(approve(), H2)).toBe(false);
  });

  it('APPR-10: approval stale when hashes differ', () => {
    const a = approve();
    expect(markApprovalStale(a).stale).toBe(true);
    expect(checkApprovalValidity(markApprovalStale(a), H1)).toBe(false);
  });

  it('PROP-APPR-04: content change invalidates approvals', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1 }), fc.string({ minLength: 1 }), (h1, h2) => {
        fc.pre(h1 !== h2);
        const a = createApproval('i', 'alice', 'human', 's', h1, h1, 1);
        if (!a.ok) return false;
        const [after] = markStaleApprovals([a.value], 's', h2);
        return after !== undefined && after.stale && !checkApprovalValidity(a.value, h2);
      })
    );
  });
});
