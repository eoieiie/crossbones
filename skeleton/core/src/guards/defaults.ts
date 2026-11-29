// Default phrase lists and settings. Apps override these through configuration.
import type { AppConfig } from '../types';

export const DEFAULT_PII_DETECTION: AppConfig['piiDetection'] = {
  enableEmail: true,
  enablePhone: true,
  enableKoreanRRN: true,
  enableCreditCard: true,
  enableBankAccount: true,
};

export const DEFAULT_META_PHRASES: AppConfig['metaLanguagePhrases'] = {
  english: [
    'as an ai',
    'let me think',
    'let me break this down',
    'the user wants',
    'session limit',
    "i've used 90% of",
  ],
  korean: ['세션 제한', '다음과 같이 작성했습니다'],
  patterns: ['<thinking>', '</thinking>'],
};

/** META-06: rewrite attempts allowed before a human decides. */
export const DEFAULT_MAX_META_REWRITES = 2;

export interface ClaimLexicon {
  englishKeywords: string[];
  koreanKeywords: string[];
  /** English words that mark a future, conditional or negated mention. */
  englishCues: string[];
  /** Korean fragments that mark a future, conditional or negated mention. */
  koreanCues: string[];
}

export const DEFAULT_CLAIM_LEXICON: ClaimLexicon = {
  englishKeywords: ['done', 'sent', 'submitted', 'completed', 'finished'],
  koreanKeywords: ['완료', '보냈', '제출했'],
  englishCues: [
    'once',
    'after',
    'when',
    'whenever',
    'if',
    'until',
    'before',
    'unless',
    'will',
    "won't",
    'going to',
    'to be',
    'should',
    'not',
    'never',
    'yet',
    'pending',
    "isn't",
    "wasn't",
    "hasn't",
    "haven't",
    "aren't",
    "didn't",
    "don't",
    "'ll",
  ],
  koreanCues: [
    '되면',
    '하면',
    '보내면',
    '낸 후',
    '한 후',
    '후에',
    '전에',
    '예정',
    '아직',
    '않',
    '못',
    '미완료',
    '할 것',
    '될 것',
    '보낼',
    '제출할',
    '완료할',
    '완료되기',
    '완료 시',
    '완료 전',
    '완료 후',
  ],
};
