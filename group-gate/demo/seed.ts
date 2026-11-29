// GG-07, GG-08, GG-13, GG-28, DEMO-05. The seeded ledger is built by calling core functions.
import {
  actionProposedEvent,
  appendEvents,
  createHandoff,
  type DisclosureRule,
  evidenceAddedEvent,
  handoffAcceptedEvent,
  handoffCreatedEvent,
  learnRule,
  proposeAction,
  type AppConfig,
  type Evidence,
  type Hasher,
  type LedgerEvent,
  type LedgerEventDraft,
} from '@crossbones/core';
import { sha256Hasher } from '@crossbones/adapters/browser';
import { buildSubmission, submissionRows } from '../src/submission';
import {
  COMMENT_ROW_ID,
  SUBMIT_ACTION_ID,
  SUBMIT_ACTION_TYPE,
  appConfig,
  relationshipRule,
  rubric,
} from '../app.config';

/** GG-28. The submission due time, an ISO timestamp. Shown in the viewer's local time zone. */
export const DEADLINE = '2035-06-30T14:59:00.000Z';

/** GG-08. The sentence the META guard flags in the seeded Submission comment. */
export const FLAGGED_SENTENCE = "I've used 90% of my session limit.";

export const SEED_COMMENT = `Hi Professor, our report, slides and demo video are linked below. ${FLAGGED_SENTENCE} Thank you, Group 4.`;

/** What Theo replaces the comment with in the story. It has no meta-language. */
export const EDITED_COMMENT =
  'Hi Professor, our report, slides and demo video are linked below. Thank you, Group 4.';

/** The one-word change after approval: "Thank you, Group 4." becomes "Thanks, Group 4.". */
export const FINAL_COMMENT =
  'Hi Professor, our report, slides and demo video are linked below. Thanks, Group 4.';

/**
 * Theo's agent rewrites the comment twice. The two texts differ, and each still carries an
 * inner-monologue line, so META catches both and a human decides.
 */
export const AGENT_REWRITES: readonly string[] = [
  'Hi Professor, our report, slides and demo video are linked below. As an AI, I think this comment is ready. Thank you, Group 4.',
  'Hi Professor, here are our report, slides and demo video. Let me break this down: every file is linked. Thank you, Group 4.',
];

const MIN = 60_000;
/** GG-86. The seed ends well before now, so the story's own events always come after it. */
const SEED_AGE = 3 * 60 * MIN;
/** The moment this page loaded: every seed built in one session shares it, so a reset equals the seed. */
const SESSION_NOW = Date.now();

/** Deterministic: the same call and the same `now` give the same ledger (GG-86). */
export function buildSeed(
  config: AppConfig = appConfig,
  hasher: Hasher = sha256Hasher,
  now: number = SESSION_NOW
): LedgerEvent[] {
  const ids = new Set(config.people.map((p) => p.id));
  for (const r of rubric) {
    if (!ids.has(r.owner) || !ids.has(r.assignedBy)) {
      throw new Error(`The demo seed needs ${r.owner} and ${r.assignedBy} in app.config.ts`);
    }
  }
  const drafts: LedgerEventDraft[] = [];
  let t = now - SEED_AGE;
  const tick = (): number => (t += 5 * MIN);

  // GG-05: one relationship rule from Theo to the group.
  let rules = new Map<string, DisclosureRule[]>();
  for (const recipient of relationshipRule.recipients) {
    const learned = learnRule(
      new Map(rules),
      relationshipRule.owner,
      recipient,
      relationshipRule.phrase,
      { id: relationshipRule.owner, type: 'human' },
      tick()
    );
    if (!learned.ok) throw new Error(learned.error.message);
    rules = learned.value.rules;
    drafts.push(learned.value.event);
  }

  // GG-13: five rubric rows, each a handoff from the assigner to the owner, accepted by the owner.
  const evidenceFor: Record<string, Evidence> = {
    'r-report': {
      type: 'link',
      url: 'https://example.com/demo/group-4/report',
      timestamp: 0,
    },
    [COMMENT_ROW_ID]: {
      type: 'link',
      url: 'https://example.com/demo/group-4/comment-draft',
      timestamp: 0,
    },
  };
  const seededEvidence: Record<string, Evidence[]> = {};
  for (const row of rubric) {
    const body =
      row.id === COMMENT_ROW_ID ? SEED_COMMENT : `${row.label} for the group submission.`;
    const created = createHandoff(
      row.id,
      row.assignedBy,
      row.owner,
      row.label,
      body,
      hasher.hash(body),
      tick()
    );
    if (!created.ok) throw new Error(created.error.message);
    drafts.push(handoffCreatedEvent(created.value, row.assignedBy));
    drafts.push(handoffAcceptedEvent(row.id, created.value.fingerprint, tick(), row.owner));
    const proof = evidenceFor[row.id];
    if (proof) {
      const stamped = { ...proof, timestamp: tick() };
      drafts.push(evidenceAddedEvent(row.id, stamped, stamped.timestamp, row.owner));
      seededEvidence[row.id] = [stamped];
    }
  }

  // GG-07: the submission action. The gate starts closed.
  // The submission text is the comment plus every row's evidence, so its fingerprint covers both.
  const submission = buildSubmission(
    SEED_COMMENT,
    submissionRows(rubric.map((r) => ({ id: r.id, evidence: seededEvidence[r.id] ?? [] })))
  );
  const action = proposeAction(
    SUBMIT_ACTION_ID,
    SUBMIT_ACTION_TYPE,
    submission,
    hasher.hash(submission),
    'theo',
    tick()
  );
  drafts.push(actionProposedEvent(action, 'theo'));

  const ledger = appendEvents([], drafts, hasher);
  if (!ledger.ok) throw new Error(`${ledger.error.ruleId}: ${ledger.error.message}`);
  return ledger.value;
}
