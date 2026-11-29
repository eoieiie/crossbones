// DEMO-01 to DEMO-05. The seeded ledger is built by calling core functions, not written by hand.
import {
  actionExecutedEvent,
  actionProposedEvent,
  appendEvents,
  approvalCreatedEvent,
  checkDisclosureRules,
  createApproval,
  createConnectorReceipt,
  createHandoff,
  evidenceAddedEvent,
  handoffAcceptedEvent,
  handoffCompletedEvent,
  handoffCreatedEvent,
  handoffDeclinedEvent,
  learnRule,
  passageWithheldEvents,
  proposeAction,
  type AppConfig,
  type Evidence,
  type Hasher,
  type LedgerEvent,
  type LedgerEventDraft,
} from '@crossbones/core';
import { sha256Hasher } from '@crossbones/adapters/browser';
import { appConfig } from '../app.config';
import { SIMULATED_NOTICE } from '../src/connector';

const T0 = Date.UTC(2025, 0, 6, 9, 0, 0);
const MIN = 60_000;

/** Fictional demo data. Deterministic: the same call gives the same ledger. */
export function buildSeed(
  config: AppConfig = appConfig,
  hasher: Hasher = sha256Hasher
): LedgerEvent[] {
  const [a, b] = config.people;
  if (!a || !b) throw new Error('The demo seed needs two people in app.config.ts');
  const drafts: LedgerEventDraft[] = [];
  let t = T0;
  const tick = (): number => (t += 5 * MIN);

  const newHandoff = (id: string, from: string, to: string, summary: string, body: string) => {
    const h = createHandoff(id, from, to, summary, body, hasher.hash(body), tick());
    if (!h.ok) throw new Error(h.error.message);
    drafts.push(handoffCreatedEvent(h.value, from));
    return h.value;
  };

  // 1. Done, with evidence.
  const h1 = newHandoff(
    'h-1',
    a.id,
    b.id,
    'Pitch deck draft',
    'Slides 1 to 12 are ready for review.'
  );
  drafts.push(handoffAcceptedEvent(h1.id, h1.fingerprint, tick(), b.id));
  const link: Evidence = { type: 'link', url: 'https://example.com/demo/deck', timestamp: tick() };
  drafts.push(evidenceAddedEvent(h1.id, link, link.timestamp, b.id));
  drafts.push(handoffCompletedEvent(h1.id, [], tick(), b.id));

  // 2. Accepted, not done.
  const h2 = newHandoff(
    'h-2',
    b.id,
    a.id,
    'Customer interview notes',
    'Five interviews, notes attached.'
  );
  drafts.push(handoffAcceptedEvent(h2.id, h2.fingerprint, tick(), a.id));

  // 3. New.
  newHandoff(
    'h-3',
    a.id,
    b.id,
    'Review the landing page copy',
    'Please read the copy and reply with edits.'
  );

  // 4. Declined.
  const h4 = newHandoff(
    'h-4',
    b.id,
    a.id,
    'Book the conference stand',
    'Stand costs 2,000 for three days.'
  );
  drafts.push(handoffDeclinedEvent(h4.id, tick(), a.id));

  // 5. A relationship rule, then a delivery with one withheld sentence (PRIV-18, PRIV-20).
  const learned = learnRule(
    new Map(),
    a.id,
    b.id,
    'Runway is 3 months.',
    { id: a.id, type: 'human' },
    tick()
  );
  if (!learned.ok) throw new Error(learned.error.message);
  drafts.push(learned.value.event);
  const original = 'Hi. Runway is 3 months. Please check the budget sheet.';
  const disclosure = checkDisclosureRules(original, learned.value.rules, b.id, t + 1);
  const delivered = disclosure.deliveredText;
  newHandoff('h-5', a.id, b.id, 'Budget sheet', delivered);
  drafts.push(...passageWithheldEvents(disclosure, a.id, tick()));

  // 6. An external action: approved by its owner, then run through the simulated connector.
  const mail = 'Subject: Intro\n\nHello from the demo team.';
  const act1 = proposeAction('a-1', 'send_email', mail, hasher.hash(mail), a.id, tick());
  drafts.push(actionProposedEvent(act1, a.id));
  const appr = createApproval(
    'ap-1',
    a.id,
    'human',
    act1.id,
    act1.contentHash,
    act1.contentHash,
    tick()
  );
  if (!appr.ok) throw new Error(appr.error.message);
  drafts.push(approvalCreatedEvent(appr.value));
  const receipt = createConnectorReceipt(`${SIMULATED_NOTICE} (a-1)`, tick());
  drafts.push(actionExecutedEvent(act1, receipt, { passed: true }, receipt.timestamp, a.id));

  // 7. A pending action that still needs approval.
  const note = 'Subject: Follow up\n\nThanks for the call.';
  drafts.push(
    actionProposedEvent(
      proposeAction('a-2', 'send_email', note, hasher.hash(note), b.id, tick()),
      b.id
    )
  );

  const ledger = appendEvents([], drafts, hasher);
  if (!ledger.ok) throw new Error(`${ledger.error.ruleId}: ${ledger.error.message}`);
  return ledger.value;
}
