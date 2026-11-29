import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { validateConfig } from './index';
import type { AppConfig } from './index';

const valid = (): AppConfig => ({
  people: [
    { id: 'mina', name: 'Mina', role: 'founder', privateTopics: ['moving'] },
    { id: 'jun', name: 'Jun', role: 'founder' },
  ],
  actions: {
    send_email: { type: 'requester' },
    publish: { type: 'quorum', k: 1, n: 2 },
    submit: { type: 'list', principals: ['mina'] },
    pay: { type: 'role', role: 'founder' },
    share: { type: 'owner' },
  },
  metaLanguagePhrases: {
    english: ['as an AI'],
    korean: ['다음과 같이'],
    patterns: ['let me \\w+'],
  },
  piiDetection: {
    enableEmail: true,
    enablePhone: true,
    enableKoreanRRN: true,
    enableCreditCard: true,
    enableBankAccount: true,
  },
  contentSizeThreshold: 4096,
});

const messageOf = (c: unknown): string => {
  const r = validateConfig(c);
  return r.ok ? '' : r.error.message;
};

describe('CONFIG: validation', () => {
  it('CONFIG-01: config accepted as typed object', () => {
    const c = valid();
    expect(validateConfig(c)).toEqual({ ok: true, value: c });
  });

  it('CONFIG-02: people structure validated', () => {
    const c = valid();
    (c.people[1] as { role: unknown }).role = '';
    delete (c.people[0] as { name?: string }).name;
    const m = messageOf(c);
    expect(m).toContain('people[1].role');
    expect(m).toContain('people[0].name');
    expect(messageOf({ ...valid(), people: [] })).toContain('people');
    const dup = valid();
    (dup.people[1] as { id: string }).id = 'mina';
    expect(messageOf(dup)).toContain('people[1].id');
  });

  it('CONFIG-03: actions have policies', () => {
    const c = valid();
    const a = c.actions as Record<string, unknown>;
    a.bad = { type: 'bogus' };
    a.missing = undefined;
    a.q = { type: 'quorum', k: 3, n: 2 };
    a.l = { type: 'list', principals: [] };
    const m = messageOf(c);
    for (const f of ['actions.bad.type', 'actions.missing', 'actions.q', 'actions.l.principals']) {
      expect(m).toContain(f);
    }
  });

  it('CONFIG-04: private topics validated', () => {
    const c = valid();
    (c.people[0] as { privateTopics: unknown }).privateTopics = ['ok', 3];
    (c.people[1] as { privateTopics: unknown }).privateTopics = 'moving';
    const m = messageOf(c);
    expect(m).toContain('people[0].privateTopics[1]');
    expect(m).toContain('people[1].privateTopics');
  });

  it('CONFIG-05: meta-language phrases validated', () => {
    const c = valid();
    (c.metaLanguagePhrases as { english: unknown }).english = 'x';
    c.metaLanguagePhrases.patterns = ['(unclosed'];
    delete (c.metaLanguagePhrases as { korean?: string[] }).korean;
    const m = messageOf(c);
    expect(m).toContain('metaLanguagePhrases.english');
    expect(m).toContain('metaLanguagePhrases.korean');
    expect(m).toContain('metaLanguagePhrases.patterns[0]');
    expect(messageOf({ ...valid(), metaLanguagePhrases: null })).toContain('metaLanguagePhrases');
  });

  it('CONFIG-06: config structure validated', () => {
    for (const bad of [null, 'x', 5, [], undefined]) {
      expect(validateConfig(bad).ok).toBe(false);
    }
    expect(messageOf({ ...valid(), contentSizeThreshold: 0 })).toContain('contentSizeThreshold');
    expect(messageOf({ ...valid(), piiDetection: { enableEmail: 'yes' } })).toContain(
      'piiDetection.enableEmail'
    );
  });

  it('CONFIG-07: invalid config returns errors', () => {
    const r = validateConfig({});
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.ruleId).toBe('CONFIG-07');
      for (const f of [
        'people',
        'actions',
        'metaLanguagePhrases',
        'piiDetection',
        'contentSizeThreshold',
      ]) {
        expect(r.error.message).toContain(f);
      }
    }
  });

  it('PROP-CONFIG-01: validateConfig never throws and accepts only objects', () => {
    fc.assert(
      fc.property(fc.anything(), (v) => {
        const r = validateConfig(v);
        if (r.ok) expect(typeof v).toBe('object');
      })
    );
  });
});

describe('POLICY-12: unlinkedActions lists action types that need no handoff', () => {
  it('POLICY-12: a list of configured action types is accepted, anything else is rejected', () => {
    expect(validateConfig({ ...valid(), unlinkedActions: ['submit'] }).ok).toBe(true);
    expect(validateConfig({ ...valid(), unlinkedActions: [] }).ok).toBe(true);
    expect(messageOf({ ...valid(), unlinkedActions: ['nope'] })).toContain('unlinkedActions');
    expect(messageOf({ ...valid(), unlinkedActions: 'submit' })).toContain('unlinkedActions');
    expect(messageOf({ ...valid(), unlinkedActions: [3] })).toContain('unlinkedActions');
  });
});
