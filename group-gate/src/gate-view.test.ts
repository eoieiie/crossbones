import { describe, expect, test } from 'vitest';
import { deriveGate, evidenceBlockers, guardBlockers } from './gate-view';

const people = [{ id: 'ana' }, { id: 'ben' }, { id: 'chloe' }, { id: 'theo' }];
const met = {
  approvedBy: ['ana', 'ben', 'chloe'],
  staleBy: [],
  quorumMet: true,
  blockers: [],
  status: 'approved' as const,
};

describe('GG-15: a rubric item without evidence is an EVID blocker', () => {
  test('GG-15: one EVID blocker per item with no evidence, none for items with evidence', () => {
    const rows = [
      { id: 'r-report', label: 'Report', evidenceCount: 1 },
      { id: 'r-slides', label: 'Slides', evidenceCount: 0 },
      { id: 'r-video', label: 'Demo video', evidenceCount: 0 },
    ];
    const blockers = evidenceBlockers(rows);
    expect(blockers.map((b) => b.ruleId)).toEqual(['EVID-01', 'EVID-01']);
    expect(blockers.map((b) => b.key)).toEqual(['EVID-01:r-slides', 'EVID-01:r-video']);
    expect(blockers[0]?.label).toContain('Slides');
    expect(evidenceBlockers(rows.map((r) => ({ ...r, evidenceCount: 1 })))).toEqual([]);
  });

  test('GG-15: the gate stays closed with the quorum met while an EVID blocker is listed', () => {
    const extra = evidenceBlockers([{ id: 'r-slides', label: 'Slides', evidenceCount: 0 }]);
    const closed = deriveGate(met, extra, people);
    expect(closed.quorumMet).toBe(true);
    expect(closed.state).toBe('closed');
    expect(closed.blockers.map((b) => b.ruleId)).toEqual(['EVID-01']);
    expect(deriveGate(met, [], people).state).toBe('open');
  });
});

describe('GG-38: blockers are a rule badge and a one-line label', () => {
  test('GG-38: every blocker has a rule ID and a short label without a sentence', () => {
    const guard = guardBlockers({
      blockers: [
        { ruleId: 'META-01', reason: 'Inner monologue found', hint: 'Rewrite it' },
        { ruleId: 'PRIV-11', reason: 'Private topic' },
      ],
    });
    const evidence = evidenceBlockers([{ id: 'r', label: 'Slides', evidenceCount: 0 }]);
    for (const b of [...guard, ...evidence]) {
      expect(b.ruleId).toMatch(/^[A-Z]+-\d+$/);
      expect(b.label.split(/\s+/).length).toBeLessThanOrEqual(6);
      expect(b.label).not.toMatch(/[.!?]/);
    }
  });
});
