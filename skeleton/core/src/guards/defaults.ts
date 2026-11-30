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
    'as a language model',
    'let me think',
    'let me break this down',
    'the user wants',
    'the user asked',
    'session limit',
    'context window',
    'note to self',
    "i've used 90% of",
  ],
  korean: ['세션 제한', '사용자가 원하는', '다음과 같이 작성했습니다'],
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
  /** CLAIM-06: labels that start a report item, as in "Completed: outline". */
  reportLabels?: string[];
  /** CLAIM-06: labels that start the list of what is left. */
  leftLabels?: string[];
  /** CLAIM-07: items that mean the whole handoff or action. */
  wholeWords?: string[];
  /** CLAIM-07: left-list items that mean nothing is left. */
  nothingWords?: string[];
}

export const DEFAULT_CLAIM_LEXICON: ClaimLexicon = {
  englishKeywords: [
    'done',
    'sent',
    'submitted',
    'completed',
    'finished',
    'emailed',
    'mailed',
    'messaged',
    'posted',
    'published',
    'paid',
    'shipped',
    'deployed',
  ],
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
  reportLabels: ['completed', 'done', 'finished', 'sent', 'submitted', '완료', '보냄', '제출'],
  leftLabels: [
    'left',
    'remaining',
    'todo',
    'to do',
    'next',
    'pending',
    'still to do',
    '남음',
    '남은 일',
    '남은 것',
  ],
  wholeWords: [
    'everything',
    'all',
    'it',
    'the handoff',
    'the task',
    'the action',
    'handoff',
    'task',
    'action',
    '전부',
    '모두',
    '전체',
  ],
  nothingWords: ['nothing', 'none', 'n/a', 'na', 'no', 'nil', '-', '없음', '없다', '없습니다'],
};
