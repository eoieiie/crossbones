// GG-08, GG-10, GG-11. Highlighting uses the core META detector; this file only splits and counts.
import {
  detectMetaLanguage,
  splitSegments,
  DEFAULT_MAX_META_REWRITES,
  type AppConfig,
} from '@crossbones/core';

export interface CommentPart {
  text: string;
  /** The META rule ID when core flags this sentence. */
  flaggedBy?: string;
}

/** GG-08. Splits the comment into sentences and marks those the core META detector flags. */
export function commentParts(
  text: string,
  phrases: AppConfig['metaLanguagePhrases']
): CommentPart[] {
  return splitSegments(text).map((s) => {
    const r = detectMetaLanguage(s.text, [...phrases.english, ...phrases.korean], phrases.patterns);
    return r.passed || !r.ruleId ? { text: s.text } : { text: s.text, flaggedBy: r.ruleId };
  });
}

export interface RewriteView {
  /** min(attempts, max) */
  shown: number;
  max: number;
  /** GG-11: a human decides once the rewrites are used up and a hit remains. */
  needsHuman: boolean;
}

export function rewriteView(
  attempts: number,
  hit: boolean,
  max: number = DEFAULT_MAX_META_REWRITES
): RewriteView {
  const safe = Number.isFinite(attempts) && attempts > 0 ? Math.floor(attempts) : 0;
  return { shown: Math.min(safe, max), max, needsHuman: hit && safe >= max };
}
