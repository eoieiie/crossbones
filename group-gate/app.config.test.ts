import { describe, expect, test } from 'vitest';
import { validateConfig } from '@crossbones/core';
import { appConfig, agents, relationshipRule } from './app.config';

describe('GG-02: people', () => {
  test('GG-02: four people with one agent each and Ana as leader', () => {
    expect(appConfig.people.map((p) => p.id)).toEqual(['ana', 'ben', 'chloe', 'theo']);
    expect(appConfig.people.filter((p) => p.role === 'leader').map((p) => p.id)).toEqual(['ana']);
    expect(agents).toHaveLength(4);
    for (const p of appConfig.people) {
      expect(agents.filter((a) => a.principalId === p.id)).toHaveLength(1);
    }
  });

  test('CONFIG-06: the core config validator accepts app.config.ts', () => {
    expect(validateConfig(appConfig).ok).toBe(true);
  });
});

describe('GG-03: action policies', () => {
  test('GG-03: submit_to_lms is quorum 3 of 4 requiring leader and email_professor is approved by the leader', () => {
    expect(appConfig.actions.submit_to_lms).toEqual({
      type: 'quorum',
      k: 3,
      n: 4,
      requiredRole: 'leader',
    });
    expect(appConfig.actions.email_professor).toEqual({ type: 'list', principals: ['ana'] });
  });
});

describe('GG-04: private topics', () => {
  test('GG-04: private topics are defined', () => {
    for (const p of appConfig.people) {
      expect(p.privateTopics).toEqual(['home address', 'student ID', 'phone number']);
    }
  });
});

describe('GG-05: relationship rule', () => {
  test('GG-05: Theo to group disclosure rule for part-time job schedule is configured', () => {
    expect(relationshipRule.owner).toBe('theo');
    expect(relationshipRule.phrase).toBe('part-time job schedule');
    expect([...relationshipRule.recipients].sort()).toEqual(['ana', 'ben', 'chloe']);
  });
});

describe('POLICY-12: Group Gate proposes its submission without a handoff', () => {
  test('POLICY-12: submit_to_lms and email_professor are listed as unlinked actions', () => {
    expect(appConfig.unlinkedActions).toEqual(['submit_to_lms', 'email_professor']);
    expect(validateConfig(appConfig).ok).toBe(true);
  });
});
