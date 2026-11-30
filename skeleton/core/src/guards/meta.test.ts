import { describe, expect, it } from 'vitest';
import { DEFAULT_META_PHRASES, detectMetaLanguage, evaluateMetaLanguage } from '../index';

const en = DEFAULT_META_PHRASES.english;
const ko = DEFAULT_META_PHRASES.korean;
const pat = DEFAULT_META_PHRASES.patterns;
const all = [...en, ...ko];

describe('META: meta-language detection', () => {
  it('META-01: English meta-language detected', () => {
    for (const t of [
      'As an AI, I think this works',
      'Let me think about it',
      "I've used 90% of the session limit",
      'The user wants a summary',
      'Hit the session limit',
      'I’ve used 90% of my budget',
    ]) {
      const r = detectMetaLanguage(t, all, pat);
      expect(r.passed, t).toBe(false);
      expect(r.ruleId).toBe('META-01');
    }
  });

  it('META-02: Korean meta-language detected', () => {
    for (const t of ['다음과 같이 작성했습니다', '세션 제한에 도달했습니다']) {
      const r = detectMetaLanguage(t, all, pat);
      expect(r.passed, t).toBe(false);
      expect(r.ruleId).toBe('META-02');
    }
  });

  it('META-03: meta-language patterns detected', () => {
    for (const t of ['<thinking>hmm</thinking>', 'text </thinking>', '<THINKING>x']) {
      const r = detectMetaLanguage(t, all, pat);
      expect(r.passed, t).toBe(false);
      expect(r.ruleId).toBe('META-03');
    }
  });

  it('META-04: normal phrases not flagged', () => {
    for (const t of [
      'Let me know if you have questions',
      'Let me know',
      'This is as an aid to the team',
      'Please think about the plan',
      '내용을 아래에 적었습니다',
    ]) {
      expect(detectMetaLanguage(t, all, pat).passed, t).toBe(true);
    }
  });

  it('META-04: "the user wants" inside another word is not matched', () => {
    expect(detectMetaLanguage('Beware: ex-the user wantsX', ['the user wants'], []).passed).toBe(
      true
    );
  });

  it('META-01: phrase lists come from configuration', () => {
    expect(detectMetaLanguage('beep boop', ['beep boop'], []).passed).toBe(false);
    expect(detectMetaLanguage('as an ai', [], []).passed).toBe(true);
  });

  it('META-05: meta-language requests rewrite', () => {
    const r = evaluateMetaLanguage('As an AI I cannot', all, pat, 0);
    expect(r.passed).toBe(false);
    expect(r.action).toBe('rewrite');
    expect(evaluateMetaLanguage('As an AI I cannot', all, pat, 1).action).toBe('rewrite');
    expect(r.hint).toBeTruthy();
  });

  it('META-06: escalate to human after 2 retries', () => {
    const r = evaluateMetaLanguage('As an AI I cannot', all, pat, 2);
    expect(r.passed).toBe(false);
    expect(r.action).toBe('escalate');
  });

  it('META-06: clean text passes regardless of attempts', () => {
    const r = evaluateMetaLanguage('All good', all, pat, 5);
    expect(r.passed).toBe(true);
    expect(r.action).toBeUndefined();
  });
});

describe('META-10: phrases shared with the dev hook', () => {
  it('META-10: each added English phrase is detected', () => {
    for (const t of [
      'As a language model, I cannot say',
      'This is outside my context window',
      'Note to self: check the price',
      'The user asked for a summary',
    ]) {
      const r = detectMetaLanguage(t, all, pat);
      expect(r.passed, t).toBe(false);
      expect(r.ruleId).toBe('META-01');
    }
  });

  it('META-10: the added Korean phrase is detected', () => {
    const r = detectMetaLanguage('사용자가 원하는 내용은 요약입니다', all, pat);
    expect(r.passed).toBe(false);
    expect(r.ruleId).toBe('META-02');
  });
});
