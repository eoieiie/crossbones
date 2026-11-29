import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  checkDisclosureRules,
  learnRule,
  passageWithheldEvents,
  removeRule,
  splitSegments,
  splitSentences,
  withheldListFor,
} from '../index';
import type { DisclosureRule, DisclosureRules } from '../index';

const rule = (phrase: string, timestamp = 1): DisclosureRule => ({
  phrase,
  addedBy: 'alice',
  timestamp,
});
const rulesFor = (recipient: string, ...phrases: string[]): DisclosureRules =>
  new Map([[recipient, phrases.map((p) => rule(p))]]);

describe('PRIV: sentence splitting', () => {
  it('PRIV-18: splits English endings and line breaks', () => {
    expect(splitSentences('One. Two! Three? Four…\nFive')).toEqual([
      'One.',
      'Two!',
      'Three?',
      'Four…',
      'Five',
    ]);
  });

  it('PRIV-18: splits Korean endings, with and without spaces', () => {
    expect(splitSentences('안녕하세요. 급여는 비밀입니다.다음 줄입니다。끝')).toEqual([
      '안녕하세요.',
      '급여는 비밀입니다.',
      '다음 줄입니다。',
      '끝',
    ]);
    expect(splitSentences('첫째 문장\n둘째 문장\r\n셋째 문장')).toEqual([
      '첫째 문장',
      '둘째 문장',
      '셋째 문장',
    ]);
  });

  it('PRIV-18: decimals, versions and domains do not split', () => {
    expect(splitSentences('Version 1.5 costs 3.50 at example.com today.')).toEqual([
      'Version 1.5 costs 3.50 at example.com today.',
    ]);
  });

  it('PRIV-18: segments reassemble to the original text', () => {
    fc.assert(
      fc.property(
        fc.string(),
        (s) =>
          splitSegments(s)
            .map((x) => x.text)
            .join('') === s
      )
    );
  });
});

/** PRIV-26: true when phrase occurs in text as a whole word (case-insensitive). */
const hasWholeWord = (text: string, phrase: string): boolean => {
  const esc = phrase.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const first = /^[A-Za-z0-9]/.test(phrase) ? '(?<![\\p{L}\\p{N}_])' : '';
  const last = /[A-Za-z0-9]$/.test(phrase) ? '(?![\\p{L}\\p{N}_])' : '';
  return new RegExp(`${first}${esc}${last}`, 'u').test(text.toLowerCase());
};

describe('PRIV: recipient-scoped disclosure rules', () => {
  it('PRIV-16: disclosure rules stored per relationship', () => {
    const r = learnRule(new Map(), 'alice', 'bob', 'runway', { id: 'alice', type: 'human' }, 5);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.rules.get('bob')).toEqual([
      { phrase: 'runway', addedBy: 'alice', timestamp: 5 },
    ]);
    expect(r.value.rules.get('carol')).toBeUndefined();
    const text = 'Our runway is short.';
    expect(checkDisclosureRules(text, r.value.rules, 'carol').passed).toBe(true);
    expect(checkDisclosureRules(text, r.value.rules, 'bob').passed).toBe(false);
  });

  it('PRIV-17: rules checked for each delivery', () => {
    const rules = rulesFor('bob', 'moving');
    const first = checkDisclosureRules('Moving is hard.', rules, 'bob');
    const second = checkDisclosureRules('Nothing here.', rules, 'bob');
    const third = checkDisclosureRules('My moving again.', rules, 'bob');
    expect([first.passed, second.passed, third.passed]).toEqual([false, true, false]);
  });

  it('PRIV-18: matching sentences withheld from delivered text', () => {
    const rules = rulesFor('bob', 'secret plan');
    const r = checkDisclosureRules('Hello Bob. The SECRET PLAN is X! See you.', rules, 'bob');
    expect(r.deliveredText).toBe('Hello Bob. See you.');
    expect(r.ruleId).toBe('PRIV-18');
    expect(r.withheldPassages.map((w) => w.sentence)).toEqual(['The SECRET PLAN is X!']);
  });

  it('PRIV-18: Korean and line-break sentences are withheld', () => {
    const rules = rulesFor('bob', '연봉');
    const r = checkDisclosureRules(
      '안녕하세요.\n제 연봉은 비밀입니다.\n다음 주에 만나요.',
      rules,
      'bob'
    );
    expect(r.deliveredText).toBe('안녕하세요.\n다음 주에 만나요.');
    expect(r.deliveredText).not.toContain('연봉');
  });

  it('PRIV-18: a phrase spanning two sentences withholds both', () => {
    const rules = rulesFor('bob', 'end. start');
    const r = checkDisclosureRules('Keep. The end. Start here. Keep too.', rules, 'bob');
    expect(r.deliveredText.toLowerCase()).not.toContain('end. start');
    expect(r.deliveredText).toBe('Keep. Keep too.');
  });

  it('PRIV-18: removing a sentence never splices a phrase together', () => {
    const rules = rulesFor('ab', 'ab');
    const r = checkDisclosureRules('a\nab\nb', rules, 'bob');
    expect(r.deliveredText).toBe('a\nab\nb');
    const spliced = checkDisclosureRules('a\nab\nb', rulesFor('bob', 'ab'), 'bob');
    expect(spliced.deliveredText.includes('ab')).toBe(false);
  });

  it('PRIV-18: text with no match is delivered unchanged', () => {
    const r = checkDisclosureRules('Nothing to hide.\n', rulesFor('bob', 'xyz', '  '), 'bob');
    expect(r.passed).toBe(true);
    expect(r.deliveredText).toBe('Nothing to hide.\n');
    expect(r.withheldPassages).toEqual([]);
  });

  it('PRIV-18: PassageWithheld events are produced, the original is untouched', () => {
    const content = 'Hi. Runway is 3 months. Bye.';
    const r = checkDisclosureRules(content, rulesFor('bob', 'runway'), 'bob');
    const events = passageWithheldEvents(r, 'alice', 9);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'PassageWithheld', actorId: 'alice', timestamp: 9 });
    expect(content).toBe('Hi. Runway is 3 months. Bye.');
  });

  it('PRIV-19: owner receives withheld list', () => {
    const r = checkDisclosureRules(
      'A. Runway low. B. Runway ends.',
      rulesFor('bob', 'runway'),
      'bob'
    );
    const list = withheldListFor(r);
    expect(list.map((w) => w.sentence)).toEqual(['Runway low.', 'Runway ends.']);
    expect(list[0]).toMatchObject({ recipient: 'bob', matchedRule: { phrase: 'runway' } });
  });

  it('PRIV-20: learnRule adds rule on correction', () => {
    const base: DisclosureRules = rulesFor('bob', 'old');
    const r = learnRule(base, 'alice', 'bob', '  new thing ', { id: 'alice', type: 'human' }, 7);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.rules.get('bob')?.map((x) => x.phrase)).toEqual(['old', 'new thing']);
    expect(r.value.event).toMatchObject({
      type: 'RuleLearned',
      timestamp: 7,
      actorId: 'alice',
      payload: { owner: 'alice', recipient: 'bob', phrase: 'new thing', time: 7 },
    });
    expect(base.get('bob')).toHaveLength(1);
  });

  it('PRIV-20: an empty phrase is rejected', () => {
    expect(learnRule(new Map(), 'alice', 'bob', '   ', { id: 'alice', type: 'human' }, 1).ok).toBe(
      false
    );
  });

  it('PRIV-21: learned rules apply to later deliveries only', () => {
    const before = checkDisclosureRules('Runway is short.', new Map(), 'bob');
    const learned = learnRule(
      new Map(),
      'alice',
      'bob',
      'runway',
      { id: 'alice', type: 'human' },
      100
    );
    if (!learned.ok) throw new Error('setup');
    expect(before.deliveredText).toBe('Runway is short.');
    expect(checkDisclosureRules('Runway is short.', learned.value.rules, 'bob', 50).passed).toBe(
      true
    );
    expect(checkDisclosureRules('Runway is short.', learned.value.rules, 'bob', 100).passed).toBe(
      false
    );
    expect(checkDisclosureRules('Runway is short.', learned.value.rules, 'bob').passed).toBe(false);
  });

  it('PRIV-22: agents cannot add rules', () => {
    const r = learnRule(new Map(), 'alice', 'bob', 'x', { id: 'alice', type: 'agent' }, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ruleId).toBe('PRIV-22');
    const other = learnRule(new Map(), 'alice', 'bob', 'x', { id: 'bob', type: 'human' }, 1);
    expect(other.ok).toBe(false);
    if (!other.ok) expect(other.error.ruleId).toBe('PRIV-22');
  });

  it('PRIV-22: only the owner human can remove rules', () => {
    const rules = rulesFor('bob', 'x');
    const bad = removeRule(rules, 'alice', 'bob', 'x', { id: 'alice', type: 'agent' });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.ruleId).toBe('PRIV-22');
    const good = removeRule(rules, 'alice', 'bob', 'X', { id: 'alice', type: 'human' });
    expect(good.ok && good.value.get('bob')).toEqual([]);
  });

  it('PROP-PRIV-18: for any rule phrase and any text containing it, delivered text never contains the phrase', () => {
    const phrase = fc
      .string({ minLength: 1, maxLength: 12 })
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    fc.assert(
      fc.property(
        phrase,
        fc.string(),
        fc.string(),
        fc.constantFrom('', '. ', '\n', ' ', '。', '! '),
        (p, pre, post, sep) => {
          const text = `${pre}${sep}${p}${sep}${post}`;
          const { deliveredText } = checkDisclosureRules(text, rulesFor('bob', p), 'bob');
          return !hasWholeWord(deliveredText, p);
        }
      ),
      { numRuns: 500 }
    );
    fc.assert(
      fc.property(phrase, fc.string(), (p, pre) => {
        const text = `${pre} ${p.toUpperCase()}`;
        const { deliveredText } = checkDisclosureRules(text, rulesFor('bob', p), 'bob');
        return !hasWholeWord(deliveredText, p);
      })
    );
  });
});

describe('PRIV-26: disclosure rules match whole words', () => {
  it('PRIV-26: "removing" and "unmoving" do not match the rule "moving"', () => {
    const rules = rulesFor('bob', 'moving');
    const text = 'We are removing the old tier. The unmoving part stays.';
    const r = checkDisclosureRules(text, rules, 'bob');
    expect(r.passed).toBe(true);
    expect(r.deliveredText).toBe(text);
  });

  it('PRIV-26: "Moving" and "moving." match, multi-word phrases still match', () => {
    const rules = rulesFor('bob', 'moving', 'family event');
    expect(checkDisclosureRules('Moving soon. Ship it.', rules, 'bob').deliveredText).toBe(
      'Ship it.'
    );
    expect(checkDisclosureRules('I am moving. Ship it.', rules, 'bob').passed).toBe(false);
    expect(checkDisclosureRules('A Family Event. Ship it.', rules, 'bob').passed).toBe(false);
  });
});

describe('PRIV-27: disclosure rules match a simple plural of the last word', () => {
  it('PRIV-27: the rule "phone number" withholds "phone numbers"', () => {
    const rules = rulesFor('bob', 'phone number');
    const r = checkDisclosureRules('Her phone numbers are listed. Ship it.', rules, 'bob');
    expect(r.passed).toBe(false);
    expect(r.deliveredText).toBe('Ship it.');
  });

  it('PRIV-27: "es" plural matches and other suffixes still do not', () => {
    const rules = rulesFor('bob', 'bus pass');
    expect(checkDisclosureRules('Two bus passes. Ship it.', rules, 'bob').passed).toBe(false);
    expect(checkDisclosureRules('A bus passenger. Ship it.', rules, 'bob').passed).toBe(true);
  });
});
