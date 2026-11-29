import { describe, expect, test } from 'vitest';
import { verifyChain } from '@crossbones/core';
import { MemoryStorageAdapter, Workspace, sha256Hasher } from '@crossbones/adapters/browser';
import { SUBMIT_ACTION_ID, appConfig, rubric } from '../app.config';
import { DEADLINE, FLAGGED_SENTENCE, buildSeed } from './seed';

async function open(): Promise<Workspace> {
  const storage = new MemoryStorageAdapter();
  await storage.append(buildSeed());
  return Workspace.open({ config: appConfig, storage });
}

describe('GG-07: seeded gate', () => {
  test('GG-07: seeded workspace has submit_to_lms gate closed', async () => {
    const ws = await open();
    const s = await ws.gateStatus(SUBMIT_ACTION_ID);
    if (!s.ok) throw new Error(s.error.message);
    expect(s.value.status).toBe('pending');
    expect(s.value.approvedBy).toEqual([]);
    expect(s.value.allowed).toBe(false);
    expect(s.value.blockers.map((b) => b.ruleId)).toEqual(['META-01']);
  });
});

describe('GG-08: META sentence', () => {
  test('GG-08: seeded Submission comment contains the META-flagged sentence', async () => {
    const ws = await open();
    const snap = await ws.snapshot();
    if (!snap.ok) throw new Error(snap.error.message);
    const actions = snap.value.actions as Array<{ content: string }>;
    expect(actions[0]?.content).toContain("I've used 90% of my session limit.");
    expect(FLAGGED_SENTENCE).toBe("I've used 90% of my session limit.");
  });
});

describe('GG-13: rubric', () => {
  test('GG-13: seeded rubric lists the five rows with owners', async () => {
    const ws = await open();
    const snap = await ws.snapshot();
    if (!snap.ok) throw new Error(snap.error.message);
    const handoffs = snap.value.handoffs as Array<{
      id: string;
      summary: string;
      toPrincipal: string;
    }>;
    expect(rubric.map((r) => r.label)).toEqual([
      'Report',
      'Slides',
      'Demo video',
      'Peer review',
      'Submission comment',
    ]);
    for (const r of rubric) {
      const h = handoffs.find((x) => x.id === r.id);
      expect(h?.summary).toBe(r.label);
      expect(h?.toPrincipal).toBe(r.owner);
    }
  });
});

describe('GG-28: deadline', () => {
  test('GG-28: the seeded deadline is an ISO timestamp', () => {
    expect(new Date(DEADLINE).toISOString()).toBe(DEADLINE);
  });
});

describe('LEDG-01: seeded ledger', () => {
  test('LEDG-01: seeded ledger chain verifies', () => {
    const r = verifyChain(buildSeed(), sha256Hasher);
    expect(r.ok && r.value === null).toBe(true);
  });
});
