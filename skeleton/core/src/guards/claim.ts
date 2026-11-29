// CLAIM-01 to CLAIM-05: completion claims need a Done handoff and an executed action.
import type { HandoffState } from '../types';
import { DEFAULT_CLAIM_LEXICON } from './defaults';
import type { ClaimLexicon } from './defaults';
import type { GuardResult } from './types';
import { fail, pass } from './types';
import { findAll, foldCase, normalizeApostrophes, splitSentences } from './text';

function splitClauses(sentence: string): string[] {
  return sentence.split(/[,;:，；]|\s—\s|\b(?:but|however)\b/i);
}

function hasCue(clause: string, cues: string[], wholeWord: boolean): boolean {
  const hay = foldCase(normalizeApostrophes(clause));
  return cues.some((c) => findAll(hay, foldCase(c), wholeWord).length > 0);
}

function claimsIn(text: string, keywords: string[], cues: string[], wholeWord: boolean): string[] {
  const claims: string[] = [];
  for (const sentence of splitSentences(text)) {
    for (const clause of splitClauses(sentence)) {
      const hay = foldCase(normalizeApostrophes(clause));
      const hit = keywords.find((k) => findAll(hay, foldCase(k), wholeWord).length > 0);
      if (hit === undefined) continue;
      if (hasCue(clause, cues, wholeWord)) continue; // CLAIM-05
      claims.push(hit);
    }
  }
  return claims;
}

/**
 * handoffState undefined means no handoff is involved. actionExecuted is true when no action
 * is involved. Future, conditional or negated mentions are ignored (CLAIM-05).
 */
export function detectCompletionClaim(
  content: string,
  handoffState: HandoffState | undefined,
  actionExecuted: boolean,
  lexicon: ClaimLexicon = DEFAULT_CLAIM_LEXICON
): GuardResult {
  const en = claimsIn(content, lexicon.englishKeywords, lexicon.englishCues, true);
  const ko = claimsIn(content, lexicon.koreanKeywords, lexicon.koreanCues, false);
  if (en.length === 0 && ko.length === 0) return pass();
  if (handoffState !== undefined && handoffState !== 'Done') {
    if (en.length > 0) {
      return fail(
        'CLAIM-01',
        `Message claims completion ("${en[0]}") but the handoff is ${handoffState}`,
        'Say "Accepted" and list what remains, or add evidence and mark the handoff Done',
        en
      );
    }
    return fail(
      'CLAIM-02',
      `Message claims completion ("${ko[0]}") but the handoff is ${handoffState}`,
      'Say "Accepted" and list what remains, or add evidence and mark the handoff Done',
      ko
    );
  }
  if (!actionExecuted) {
    return fail(
      'CLAIM-03',
      'Message claims completion but the action has not been executed',
      'Describe the action as pending approval until it has executed',
      [...en, ...ko]
    );
  }
  return pass();
}
