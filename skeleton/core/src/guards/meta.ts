// META-01 to META-06: AI inner-monologue detection.
import { DEFAULT_MAX_META_REWRITES } from './defaults';
import type { GuardResult } from './types';
import { fail, pass } from './types';
import { findAll, foldCase, hasHangul, normalizeApostrophes } from './text';

function prep(text: string): string {
  return foldCase(normalizeApostrophes(text));
}

/**
 * META-01..03: phrases match case-insensitively on word boundaries (so "as an aid" is not
 * "as an ai"); patterns match as literal case-insensitive text. Korean phrases match as substrings.
 * Returns META-02 for Korean phrases, META-03 for patterns, META-01 otherwise.
 */
export function detectMetaLanguage(
  content: string,
  phrases: string[],
  patterns: string[]
): GuardResult {
  const hay = prep(content);
  const hits: { id: string; text: string }[] = [];
  for (const p of phrases) {
    const needle = prep(p.trim());
    if (needle && findAll(hay, needle, true).length > 0) {
      hits.push({ id: hasHangul(needle) ? 'META-02' : 'META-01', text: p });
    }
  }
  for (const p of patterns) {
    const needle = prep(p.trim());
    if (needle && hay.includes(needle)) hits.push({ id: 'META-03', text: p });
  }
  const first = hits[0];
  if (!first) return pass();
  return fail(
    first.id,
    'Outbound text contains AI meta-language',
    'Rewrite the message without references to the AI, its reasoning, or session limits',
    hits.map((h) => h.text)
  );
}

/**
 * META-05: detection requests a rewrite. META-06: once rewriteAttempts reaches the limit
 * (default 2), a human decides instead.
 */
export function evaluateMetaLanguage(
  content: string,
  phrases: string[],
  patterns: string[],
  rewriteAttempts: number,
  maxRewrites: number = DEFAULT_MAX_META_REWRITES
): GuardResult {
  const detected = detectMetaLanguage(content, phrases, patterns);
  if (detected.passed) return detected;
  if (rewriteAttempts >= maxRewrites) {
    return {
      ...detected,
      action: 'escalate',
      hint: `Rewrite limit (${maxRewrites}) reached. A human must decide and record a reason (META-06)`,
    };
  }
  return { ...detected, action: 'rewrite' };
}
