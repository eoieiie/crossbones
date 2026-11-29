// GATE-09 to GATE-12: guard pipeline. Order: PRIV (PII, private topics, disclosure), META, CLAIM.
import type { ActionIntent, AppConfig, DisclosureRule, Handoff, WithheldPassage } from '../types';
import { DEFAULT_CLAIM_LEXICON, DEFAULT_MAX_META_REWRITES } from './defaults';
import type { ClaimLexicon } from './defaults';
import { detectCompletionClaim } from './claim';
import { checkDisclosureRules } from './disclosure';
import { evaluateMetaLanguage } from './meta';
import { detectPII } from './pii';
import { detectPrivateTopics } from './private-topics';
import type { GuardResult } from './types';
import { pass } from './types';

export type GuardName = 'pii' | 'privateTopics' | 'disclosure' | 'meta' | 'claim';

export const GUARD_ORDER: readonly GuardName[] = [
  'pii',
  'privateTopics',
  'disclosure',
  'meta',
  'claim',
];

export interface GuardContext {
  handoff?: Handoff;
  action?: ActionIntent;
  senderTopics: string[];
  /** Topics the owner already approved for this content. */
  approvedTopics?: string[];
  ownerRules?: Map<string, DisclosureRule[]>;
  recipient?: string;
  config: Pick<AppConfig, 'piiDetection' | 'metaLanguagePhrases'>;
  /** Rewrites already requested for this content (META-06). */
  metaRewriteAttempts?: number;
  maxMetaRewrites?: number;
  claimLexicon?: ClaimLexicon;
  /** Delivery time; rules learned later do not apply (PRIV-21). */
  at?: number;
}

export interface GuardStepResult {
  guard: GuardName;
  passed: boolean;
  ruleId?: string;
}

export interface PipelineResult extends GuardResult {
  /** GATE-12: one entry per guard that ran, in order. */
  results: GuardStepResult[];
  /** Text after disclosure withholding; this is what the recipient receives. */
  deliveredText: string;
  withheldPassages: WithheldPassage[];
}

/** Each guard sees the text to deliver; overridable so tests can instrument order. */
export type GuardFn = (text: string, ctx: GuardContext) => GuardResult;

export type GuardSet = Record<Exclude<GuardName, 'disclosure'>, GuardFn>;

export const DEFAULT_GUARDS: GuardSet = {
  pii: (text, ctx) => detectPII(text, ctx.config),
  privateTopics: (text, ctx) =>
    detectPrivateTopics(text, ctx.senderTopics, ctx.approvedTopics ?? []),
  meta: (text, ctx) => {
    const p = ctx.config.metaLanguagePhrases;
    return evaluateMetaLanguage(
      text,
      [...p.english, ...p.korean],
      p.patterns,
      ctx.metaRewriteAttempts ?? 0,
      ctx.maxMetaRewrites ?? DEFAULT_MAX_META_REWRITES
    );
  },
  claim: (text, ctx) =>
    detectCompletionClaim(
      text,
      ctx.handoff?.state,
      ctx.action ? ctx.action.status === 'executed' : true,
      ctx.claimLexicon ?? DEFAULT_CLAIM_LEXICON
    ),
};

export function runGuards(
  content: string,
  ctx: GuardContext,
  guards: GuardSet = DEFAULT_GUARDS
): PipelineResult {
  const results: GuardStepResult[] = [];
  let delivered = content;
  let withheld: WithheldPassage[] = [];
  const done = (r: GuardResult): PipelineResult => ({
    ...r,
    results,
    deliveredText: delivered,
    withheldPassages: withheld,
  });
  const record = (guard: GuardName, r: GuardResult): boolean => {
    const step: GuardStepResult = { guard, passed: r.passed };
    if (r.ruleId !== undefined) step.ruleId = r.ruleId;
    results.push(step);
    return r.passed;
  };

  for (const name of GUARD_ORDER) {
    if (name === 'disclosure') {
      if (ctx.ownerRules && ctx.recipient !== undefined) {
        const d = checkDisclosureRules(content, ctx.ownerRules, ctx.recipient, ctx.at);
        delivered = d.deliveredText;
        withheld = d.withheldPassages;
      }
      // Withholding is not a failure: the recipient gets the reduced text.
      record('disclosure', pass());
      continue;
    }
    // PII and private topics inspect the full original; META and CLAIM inspect what is delivered.
    const text = name === 'pii' || name === 'privateTopics' ? content : delivered;
    const r = guards[name](text, ctx);
    if (!record(name, r)) return done(r);
  }
  return done(pass());
}
