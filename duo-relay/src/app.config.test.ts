import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { isApproverAllowed, validateConfig } from '@crossbones/core';
import { accent, agents, appConfig, privateTopics, relationshipRules } from '../app.config';
import { validateDuoConfig } from './config-check';
import { GYM_PHRASE } from '../demo/seed';

const input = { appConfig, agents, relationshipRules };

describe('DUO-06: people and agents', () => {
  test('DUO-06: Mina and Jun are founders with one agent each', () => {
    expect(appConfig.people.map((p) => [p.id, p.role])).toEqual([
      ['mina', 'founder'],
      ['jun', 'founder'],
    ]);
    expect(agents.map((a) => a.principalId).sort()).toEqual(['jun', 'mina']);
  });

  test('DUO-06: the accent is amber #C26A1B', () => {
    expect(accent).toBe('#C26A1B');
  });
});

describe('DUO-07: action policies', () => {
  const people = appConfig.people;
  test('DUO-07: send_email is approved by the requester only', () => {
    const p = appConfig.actions.send_email;
    expect(p).toEqual({ type: 'requester' });
    if (!p) throw new Error('missing policy');
    expect(isApproverAllowed(p, 'mina', 'mina', 'mina', people)).toBe(true);
    expect(isApproverAllowed(p, 'jun', 'mina', 'mina', people)).toBe(false);
  });

  test('DUO-07: publish_post is approved by the owner only', () => {
    const p = appConfig.actions.publish_post;
    expect(p).toEqual({ type: 'owner' });
    if (!p) throw new Error('missing policy');
    expect(isApproverAllowed(p, 'mina', 'jun', 'mina', people)).toBe(true);
    expect(isApproverAllowed(p, 'jun', 'jun', 'mina', people)).toBe(false);
  });

  test('DUO-07: pay_invoice needs both founders', () => {
    expect(appConfig.actions.pay_invoice).toEqual({ type: 'list', principals: ['mina', 'jun'] });
  });
});

describe('DUO-08: private topics and the seeded rule', () => {
  test('DUO-08: the three private topics are defined and each is assigned or handled by a rule', () => {
    expect(privateTopics).toEqual(['birthday gift', 'gym membership', 'travel plans']);
    const assigned = new Set(appConfig.people.flatMap((p) => p.privateTopics ?? []));
    const handledByRule = new Set([...relationshipRules.map((r) => r.phrase), GYM_PHRASE]);
    for (const t of privateTopics) expect(assigned.has(t) || handledByRule.has(t)).toBe(true);
  });

  test('DUO-08: the seeded relationship rule is Jun -> Mina: birthday gift', () => {
    expect(relationshipRules).toEqual([
      { owner: 'jun', recipient: 'mina', phrase: 'birthday gift' },
    ]);
  });
});

describe('DUO-09: startup validation', () => {
  test('DUO-09: the shipped config passes the core parser and the app checks', () => {
    expect(validateConfig(appConfig).ok).toBe(true);
    expect(validateDuoConfig(input).ok).toBe(true);
  });

  test('DUO-09: an invalid config is rejected with the failing path', () => {
    const bad = { ...appConfig, people: [{ id: 'mina', name: 'Mina' }] };
    const r = validateDuoConfig({ ...input, appConfig: bad });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain('people[0].role');
  });
});

describe('PROP-DUO-04, PROP-DUO-06: config validity', () => {
  test('PROP-DUO-04: a missing action policy is rejected with its path', () => {
    fc.assert(
      fc.property(fc.constantFrom('send_email', 'publish_post', 'pay_invoice'), (name) => {
        const actions = { ...appConfig.actions };
        delete actions[name];
        const r = validateDuoConfig({ ...input, appConfig: { ...appConfig, actions } });
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.message).toContain(`actions.${name}`);
      })
    );
  });

  test('PROP-DUO-06: an unknown person is rejected with its path', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z]{3,8}$/), (id) => {
        fc.pre(id !== 'mina' && id !== 'jun');
        const a = validateDuoConfig({
          ...input,
          agents: [{ id: 'x-agent', name: 'X', principalId: id }],
        });
        expect(a.ok).toBe(false);
        if (!a.ok) expect(a.error.message).toContain('agents[0].principalId');
        const r = validateDuoConfig({
          ...input,
          relationshipRules: [{ owner: 'jun', recipient: id, phrase: 'x' }],
        });
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.message).toContain('relationshipRules[0].recipient');
      })
    );
  });
});
