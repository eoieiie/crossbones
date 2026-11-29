// Seeded fictional workspace. The ledger is built by calling core functions, not written by hand.
import {
  appendEvents,
  type DisclosureRule,
  learnRule,
  type AppConfig,
  type Hasher,
  type LedgerEvent,
  type LedgerEventDraft,
} from '@crossbones/core';
import { sha256Hasher } from '@crossbones/adapters/browser';
import { appConfig, relationshipRules } from '../app.config';

/** A draft written by a person's agent for the other person. Drafts are app data, not ledger data. */
export interface Draft {
  id: string;
  owner: string;
  to: string;
  summary: string;
  text: string;
}

/** The sentence Jun marks as "Don't send this to Mina" in the second message (DUO-02, DUO-03, DUO-49). */
export const FAMILY_EVENT_SENTENCE = 'I have a family event on the 14th, so please plan around it.';
/** The short phrase the rule stores for that sentence (DUO-38). */
export const FAMILY_EVENT_PHRASE = 'family event';

export const DRAFTS: Draft[] = [
  {
    id: 'draft-update',
    owner: 'jun',
    to: 'mina',
    summary: 'Weekly update',
    text: [
      'Hi Mina, the pricing page copy is ready for your review.',
      "I'm moving apartments this month, so I will have fewer hours.",
      'Talk soon.',
    ].join(' '),
  },
  {
    id: 'draft-checklist',
    owner: 'jun',
    to: 'mina',
    summary: 'Launch checklist',
    text: [
      'The launch checklist is in the shared folder.',
      FAMILY_EVENT_SENTENCE,
      'Please review the checklist before Friday.',
    ].join(' '),
  },
];

const MIN = 60_000;
/** DUO-71. The seed ends well before now, so the story's own events always come after it. */
const SEED_AGE = 3 * 60 * MIN;
/** The moment this page loaded: every seed built in one session shares it, so a reset equals the seed. */
const SESSION_NOW = Date.now();

/** Deterministic: the same call and the same `now` give the same ledger (DUO-71). */
export function buildSeed(
  config: AppConfig = appConfig,
  hasher: Hasher = sha256Hasher,
  now: number = SESSION_NOW
): LedgerEvent[] {
  if (!config.people.some((p) => p.id === DRAFTS[0]?.owner)) {
    throw new Error('The demo seed needs the first draft owner in app.config.ts');
  }
  const drafts: LedgerEventDraft[] = [];
  let rules = new Map<string, DisclosureRule[]>();
  let t = now - SEED_AGE;
  for (const r of relationshipRules) {
    t += 5 * MIN;
    const learned = learnRule(
      new Map(rules),
      r.owner,
      r.recipient,
      r.phrase,
      { id: r.owner, type: 'human' },
      t
    );
    if (!learned.ok) throw new Error(learned.error.message);
    rules = learned.value.rules;
    drafts.push(learned.value.event);
  }
  const ledger = appendEvents([], drafts, hasher);
  if (!ledger.ok) throw new Error(`${ledger.error.ruleId}: ${ledger.error.message}`);
  return ledger.value;
}
