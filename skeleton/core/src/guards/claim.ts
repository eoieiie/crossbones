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

interface LabelledPart {
  kind: 'report' | 'left' | 'other';
  text: string;
  items: string;
}

function trimItems(items: string): string {
  return items.replace(/[\s.!?。！？…]+$/u, '').trim();
}

function classifyPart(part: string, lexicon: ClaimLexicon): LabelledPart {
  const m = /^\s*([^:：]{1,24}?)\s*[:：]\s*([\s\S]*)$/u.exec(part);
  if (m) {
    const label = foldCase(normalizeApostrophes((m[1] as string).trim()));
    const items = trimItems(m[2] as string);
    if (
      (lexicon.reportLabels ?? DEFAULT_CLAIM_LEXICON.reportLabels ?? []).some(
        (l) => foldCase(l) === label
      )
    ) {
      return { kind: 'report', text: part, items };
    }
    if (
      (lexicon.leftLabels ?? DEFAULT_CLAIM_LEXICON.leftLabels ?? []).some(
        (l) => foldCase(l) === label
      )
    ) {
      return { kind: 'left', text: part, items };
    }
  }
  return { kind: 'other', text: part, items: '' };
}

function itemList(items: string): string[] {
  return items
    .split(/\s*(?:,|，|;|\band\b|&|및|과|와)\s*/iu)
    .map((x) => foldCase(trimItems(x)))
    .filter((x) => x.length > 0);
}

function isWholeReport(items: string, lexicon: ClaimLexicon): boolean {
  const whole = new Set(
    (lexicon.wholeWords ?? DEFAULT_CLAIM_LEXICON.wholeWords ?? []).map((w) => foldCase(w))
  );
  const list = itemList(items);
  return list.length === 0 || list.some((i) => whole.has(i));
}

function isRealLeftList(items: string, lexicon: ClaimLexicon): boolean {
  const nothing = new Set(
    (lexicon.nothingWords ?? DEFAULT_CLAIM_LEXICON.nothingWords ?? []).map((w) => foldCase(w))
  );
  const list = itemList(items);
  return list.length > 0 && !list.every((i) => nothing.has(i));
}

/**
 * CLAIM-06, CLAIM-07. Removes labelled report items ("Completed: outline") when the message also
 * lists what is left ("Left: intro"). Anything else, including a report that names the whole
 * handoff or has an empty left list, stays in the text and goes through the keyword check.
 */
function withoutProgressReport(content: string, lexicon: ClaimLexicon): string {
  const sentences = splitSentences(content);
  const parts = sentences.map((s) => s.split(/[;；]/u).map((p) => classifyPart(p, lexicon)));
  const hasLeft = parts.some((ps) =>
    ps.some((p) => p.kind === 'left' && isRealLeftList(p.items, lexicon))
  );
  if (!hasLeft) return content;
  return sentences
    .map((s, i) => {
      const ps = parts[i] as LabelledPart[];
      if (ps.length === 1 && (ps[0] as LabelledPart).kind !== 'report') return s;
      const kept = ps.filter((p) => p.kind !== 'report' || isWholeReport(p.items, lexicon));
      return kept.map((p) => p.text).join(';');
    })
    .join(' ');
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
  const text = withoutProgressReport(content, lexicon);
  const en = claimsIn(text, lexicon.englishKeywords, lexicon.englishCues, true);
  const ko = claimsIn(text, lexicon.koreanKeywords, lexicon.koreanCues, false);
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
