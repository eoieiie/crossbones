import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GUARDS,
  DEFAULT_META_PHRASES,
  DEFAULT_PII_DETECTION,
  GUARD_ORDER,
  runGuards,
} from '../index';
import type { ActionIntent, GuardContext, GuardName, GuardSet, Handoff } from '../index';

const config = { piiDetection: DEFAULT_PII_DETECTION, metaLanguagePhrases: DEFAULT_META_PHRASES };
const ctx = (over: Partial<GuardContext> = {}): GuardContext => ({
  senderTopics: ['moving'],
  config,
  ...over,
});

const handoff = (state: Handoff['state']): Handoff => ({
  id: 'h',
  state,
  fromPrincipal: 'a',
  toPrincipal: 'b',
  summary: '',
  body: '',
  bodyHash: '',
  fingerprint: '',
  evidence: [],
  createdAt: 0,
  updatedAt: 0,
});

function instrumented(failAt?: Exclude<GuardName, 'disclosure'>): {
  guards: GuardSet;
  order: string[];
} {
  const order: string[] = [];
  const make =
    (name: Exclude<GuardName, 'disclosure'>): GuardSet[typeof name] =>
    () => {
      order.push(name);
      return name === failAt ? { passed: false, ruleId: `${name}-FAIL` } : { passed: true };
    };
  return {
    order,
    guards: {
      pii: make('pii'),
      privateTopics: make('privateTopics'),
      meta: make('meta'),
      claim: make('claim'),
    },
  };
}

describe('GATE: guard pipeline', () => {
  it('GATE-09: guards run in order PRIV → META → CLAIM', () => {
    const { guards, order } = instrumented();
    const r = runGuards('hello', ctx(), guards);
    expect(r.passed).toBe(true);
    expect(order).toEqual(['pii', 'privateTopics', 'meta', 'claim']);
    expect(r.results.map((s) => s.guard)).toEqual([...GUARD_ORDER]);
  });

  it('GATE-10: guard failure stops execution', () => {
    for (const failAt of ['pii', 'privateTopics', 'meta'] as const) {
      const { guards, order } = instrumented(failAt);
      const r = runGuards('hello', ctx(), guards);
      expect(r.passed).toBe(false);
      expect(r.ruleId).toBe(`${failAt}-FAIL`);
      expect(order[order.length - 1]).toBe(failAt);
      expect(order).not.toContain('claim');
    }
  });

  it('GATE-10: real guards return the failing rule ID', () => {
    expect(runGuards('call 010-1234-5678', ctx()).ruleId).toBe('PRIV-01');
    expect(runGuards('my moving', ctx()).ruleId).toBe('PRIV-11');
    expect(runGuards('As an AI I think', ctx()).ruleId).toBe('META-01');
    const c = ctx({ handoff: handoff('Accepted') });
    expect(runGuards('All done', c).ruleId).toBe('CLAIM-01');
  });

  it('GATE-10: PII wins over META and CLAIM when several apply', () => {
    const r = runGuards('As an AI: done, call 010-1234-5678', ctx({ handoff: handoff('New') }));
    expect(r.ruleId).toBe('PRIV-01');
    expect(r.results.map((s) => s.guard)).toEqual(['pii']);
  });

  it('GATE-11: clean content passes all guards', () => {
    const r = runGuards(
      'Accepted. Draft is ready for review by 2026-11-29.',
      ctx({ handoff: handoff('Accepted') })
    );
    expect(r.passed).toBe(true);
    expect(r.ruleId).toBeUndefined();
  });

  it('GATE-12: guard results recorded', () => {
    const ok = runGuards('hello', ctx());
    expect(ok.results).toEqual([
      { guard: 'pii', passed: true },
      { guard: 'privateTopics', passed: true },
      { guard: 'disclosure', passed: true },
      { guard: 'meta', passed: true },
      { guard: 'claim', passed: true },
    ]);
    const bad = runGuards('As an AI', ctx());
    expect(bad.results.at(-1)).toEqual({ guard: 'meta', passed: false, ruleId: 'META-01' });
  });

  it('GATE-12: claim guard checks action execution', () => {
    const action = { id: 'x', status: 'approved' } as ActionIntent;
    expect(runGuards('The email was sent', ctx({ action })).ruleId).toBe('CLAIM-03');
    const executed = { id: 'x', status: 'executed' } as ActionIntent;
    expect(runGuards('The email was sent', ctx({ action: executed })).passed).toBe(true);
  });

  it('GATE-09: disclosure withholds after private topics and before META/CLAIM', () => {
    const rules = new Map([['bob', [{ phrase: 'runway', addedBy: 'alice', timestamp: 1 }]]]);
    const r = runGuards(
      'Hi. As an AI the runway is short. Bye.',
      ctx({ ownerRules: rules, recipient: 'bob' })
    );
    expect(r.passed).toBe(true); // the meta sentence was withheld along with the rule match
    expect(r.deliveredText).toBe('Hi. Bye.');
    expect(r.withheldPassages).toHaveLength(1);
  });

  it('GATE-09: META still checks the delivered text', () => {
    const rules = new Map([['bob', [{ phrase: 'runway', addedBy: 'alice', timestamp: 1 }]]]);
    const r = runGuards(
      'Runway is short. As an AI I agree.',
      ctx({ ownerRules: rules, recipient: 'bob' })
    );
    expect(r.ruleId).toBe('META-01');
  });

  it('GATE-10: META escalates after rewrite attempts', () => {
    expect(runGuards('As an AI', ctx({ metaRewriteAttempts: 0 })).action).toBe('rewrite');
    expect(runGuards('As an AI', ctx({ metaRewriteAttempts: 2 })).action).toBe('escalate');
  });

  it('GATE-09: default guard set is exported', () => {
    expect(Object.keys(DEFAULT_GUARDS)).toEqual(['pii', 'privateTopics', 'meta', 'claim']);
  });
});
