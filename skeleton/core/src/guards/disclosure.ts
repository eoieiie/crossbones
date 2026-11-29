// PRIV-16 to PRIV-22: recipient-scoped disclosure rules.
import type { DisclosureRule, LedgerEventDraft, Result, WithheldPassage } from '../types';
import { err, ok } from '../types';
import { foldCase, splitSegments } from './text';

/** Rules of one owner, keyed by recipient (PRIV-16: one list per relationship). */
export type DisclosureRules = Map<string, DisclosureRule[]>;

export interface DisclosureResult {
  /** True when nothing was withheld. */
  passed: boolean;
  ruleId?: string;
  withheldPassages: WithheldPassage[];
  /** The only text the recipient receives. */
  deliveredText: string;
}

export interface RuleActor {
  id: string;
  type: 'human' | 'agent';
}

function activeRules(
  rules: DisclosureRules,
  recipient: string,
  at: number | undefined
): DisclosureRule[] {
  return (rules.get(recipient) ?? []).filter(
    (r) => r.phrase.trim().length > 0 && (at === undefined || r.timestamp <= at)
  );
}

function matchRanges(text: string, rule: DisclosureRule): Array<[number, number]> {
  const needle = foldCase(rule.phrase.trim());
  const hay = foldCase(text);
  const ranges: Array<[number, number]> = [];
  let from = 0;
  for (;;) {
    const idx = hay.indexOf(needle, from);
    if (idx < 0) break;
    ranges.push([idx, idx + needle.length]);
    from = idx + 1;
  }
  return ranges;
}

/**
 * PRIV-17, PRIV-18: withhold every sentence that overlaps a match of the recipient's rules
 * (case-insensitive). Repeats until the delivered text contains no rule phrase, so removing
 * a sentence can never splice a phrase together.
 * `at`: rules added after this time do not apply (PRIV-21).
 */
export function checkDisclosureRules(
  content: string,
  ownerRules: DisclosureRules,
  recipient: string,
  at?: number
): DisclosureResult {
  const rules = activeRules(ownerRules, recipient, at);
  const withheld: WithheldPassage[] = [];
  let text = content;
  for (;;) {
    const segments = splitSegments(text);
    const drop = new Set<number>();
    const reason = new Map<number, DisclosureRule>();
    for (const rule of rules) {
      for (const [s, e] of matchRanges(text, rule)) {
        segments.forEach((seg, i) => {
          if (seg.start < e && seg.end > s && !drop.has(i)) {
            drop.add(i);
            reason.set(i, rule);
          }
        });
      }
    }
    if (drop.size === 0) break;
    segments.forEach((seg, i) => {
      const rule = reason.get(i);
      if (rule && seg.text.trim().length > 0) {
        withheld.push({ sentence: seg.text.trim(), matchedRule: rule, recipient });
      }
    });
    text = segments
      .filter((_, i) => !drop.has(i))
      .map((s) => s.text)
      .join('');
  }
  const result: DisclosureResult = {
    passed: withheld.length === 0,
    withheldPassages: withheld,
    deliveredText: text,
  };
  if (withheld.length > 0) result.ruleId = 'PRIV-18';
  return result;
}

/** PRIV-19: the owner's Withheld list for one delivery. */
export function withheldListFor(result: DisclosureResult): WithheldPassage[] {
  return result.withheldPassages.map((w) => ({ ...w }));
}

/** PRIV-18: one PassageWithheld event per withheld sentence. The original stays with the owner. */
export function passageWithheldEvents(
  result: DisclosureResult,
  ownerId: string,
  timestamp: number
): LedgerEventDraft[] {
  return result.withheldPassages.map((w) => ({
    type: 'PassageWithheld',
    timestamp,
    actorId: ownerId,
    payload: {
      owner: ownerId,
      recipient: w.recipient,
      sentence: w.sentence,
      phrase: w.matchedRule.phrase,
    },
  }));
}

export interface RuleChange {
  rules: DisclosureRules;
  event: LedgerEventDraft;
}

function authorize(actor: RuleActor, ownerId: string): Result<void> {
  if (actor.type !== 'human' || actor.id !== ownerId) {
    return err(
      'PRIV-22',
      'Only the owner human can change disclosure rules for their relationships',
      'Ask the owner to mark the sentence themselves'
    );
  }
  return ok(undefined);
}

/**
 * PRIV-20: add one rule line for (owner, recipient) and produce a RuleLearned event.
 * PRIV-21: returns new rules only; delivered handoffs are never touched.
 * PRIV-22: agents, and humans other than the owner, are rejected.
 */
export function learnRule(
  ownerRules: DisclosureRules,
  ownerId: string,
  recipient: string,
  phrase: string,
  actor: RuleActor,
  timestamp: number
): Result<RuleChange> {
  const auth = authorize(actor, ownerId);
  if (!auth.ok) return auth;
  const trimmed = phrase.trim();
  if (trimmed.length === 0)
    return err('PRIV-20', 'Rule phrase is empty', 'Provide the sentence or phrase');
  const next: DisclosureRules = new Map(ownerRules);
  const existing = next.get(recipient) ?? [];
  const rule: DisclosureRule = { phrase: trimmed, addedBy: actor.id, timestamp };
  next.set(recipient, [...existing, rule]);
  return ok({
    rules: next,
    event: {
      type: 'RuleLearned',
      timestamp,
      actorId: actor.id,
      payload: { owner: ownerId, recipient, phrase: trimmed, time: timestamp },
    },
  });
}

/** PRIV-22: removal follows the same authorization as adding. */
export function removeRule(
  ownerRules: DisclosureRules,
  ownerId: string,
  recipient: string,
  phrase: string,
  actor: RuleActor
): Result<DisclosureRules> {
  const auth = authorize(actor, ownerId);
  if (!auth.ok) return auth;
  const next: DisclosureRules = new Map(ownerRules);
  next.set(
    recipient,
    (next.get(recipient) ?? []).filter((r) => foldCase(r.phrase) !== foldCase(phrase.trim()))
  );
  return ok(next);
}
