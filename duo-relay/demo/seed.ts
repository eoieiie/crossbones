// Seeded fictional workspace. The ledger is built by calling core functions, not written by hand.
import {
  appendEvents,
  checkDisclosureRules,
  createHandoff,
  type DisclosureRule,
  handoffCreatedEvent,
  learnRule,
  passageWithheldEvents,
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

/** The sentence Jun later marks as "Don't send this to Mina" (DUO-02, DUO-03). */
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
      'I'm moving apartments this month, so I will have fewer hours.',
      FAMILY_EVENT_SENTENCE,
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

const T0 = Date.UTC(2025, 0, 6, 9, 0, 0);
const MIN = 60_000;

/** Deterministic: the same call gives the same ledger. */
export function buildSeed(
  config: AppConfig = appConfig,
  hasher: Hasher = sha256Hasher
): LedgerEvent[] {
  const drafts: LedgerEventDraft[] = [];
  let rules = new Map<string, DisclosureRule[]>();
  let t = T0;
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
  const first = DRAFTS[0];
  if (!first || !config.people.some((p) => p.id === first.owner)) {
    throw new Error('The demo seed needs its first draft owner in app.config.ts');
  }
  t += 5 * MIN;
  const delivery = checkDisclosureRules(first.text, rules, first.to, t);
  const handoff = createHandoff(
    'h-1',
    first.owner,
    first.to,
    first.summary,
    delivery.deliveredText,
    hasher.hash(delivery.deliveredText),
    t
  );
  if (!handoff.ok) throw new Error(handoff.error.message);
  drafts.push(handoffCreatedEvent(handoff.value, `${first.owner}-agent`));
  drafts.push(...passageWithheldEvents(delivery, first.owner, t));
  const ledger = appendEvents([], drafts, hasher);
  if (!ledger.ok) throw new Error(`${ledger.error.ruleId}: ${ledger.error.message}`);
  return ledger.value;
}
