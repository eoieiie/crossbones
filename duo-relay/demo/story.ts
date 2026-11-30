// DUO-19 to DUO-21, DUO-50. The eleven story steps. Every step calls the adapters' Workspace facade, the
// same operations an MCP agent or the REST API uses. Nothing here re-implements a guard.
//
// Facade operations used (skeleton/adapters/src/workspace.ts):
//   sendHandoff, readHandoff, acceptHandoff, completeHandoff   handoffs (HAND, TEXT, EVID)
//   addDisclosureRule                                         recipient-scoped rules (PRIV-20)
//   proposeAction, reviseAction, approve, executeAction       actions and approvals (GATE, APPR)
//   snapshot, events                                          read state
// Core helpers used for what an agent does after a rejection: findPII, maskPII.
import { findPII, maskPII, type ActionIntent, type Handoff, type Result } from '@crossbones/core';
import type { Identity, Workspace } from '@crossbones/adapters/browser';
import { DRAFTS, FAMILY_EVENT_PHRASE } from './seed';

/** The message a guard stopped, so the screen can show it next to the corrected one (DUO-52). */
export interface BlockedAttempt {
  from: string;
  to: string;
  summary: string;
  body: string;
}

/** A guard that stopped something during a step. */
export interface GuardHit {
  ruleId: string;
  message: string;
  hint?: string;
  attempt?: BlockedAttempt;
}

export interface StepOutcome {
  hits: GuardHit[];
  /** DUO-50. What the step changed: the screen selects it. */
  select?: { handoffId?: string; actionId?: string };
}

export interface StoryStep {
  id: string;
  label: string;
  /** Short past-tense caption shown next to Next once the step ran (DUO-40, DUO-51). */
  caption: string;
  /** Who acts: scripted agents are labeled "scripted demo agent" in the UI. */
  actor: string;
  /** DUO-63. The person the viewer becomes when a human acts in this step. */
  viewer?: string;
  run(ws: Workspace): Promise<StepOutcome>;
}

const human = (id: string): Identity => ({ id, type: 'human', principalId: id });
const agent = (principal: string): Identity => ({
  id: `${principal}-agent`,
  type: 'agent',
  principalId: principal,
});
const mina = human('mina');
const jun = human('jun');
const minaAgent = agent('mina');
const junAgent = agent('jun');

export const REQUEST_SUMMARY = 'Pilot terms request';
const EMAIL_SUBJECT = 'Subject: Pilot terms';
const PHONE = '415-555-0134';

/** A long request (more than one part) with six distinct points and a phone number (DUO-21, DUO-58). */
export const REQUEST_BODY = [
  'Hi Jun,',
  'Dana at Northwind asked for our pilot terms. Please prepare the email for her and send me a draft before Friday. The six points below are what she needs to see.',
  '1. Scope: the pilot covers one team in one workspace. Nobody outside that team gets access, so keep the wording plain about what the team gets and do not promise features that are not built yet.',
  '2. Length: the pilot runs for 30 days from the day the workspace is set up. After that it ends unless both sides agree in writing to continue, so say that it does not renew on its own.',
  '3. Price: $1,500 flat for the pilot. That is one price for the whole pilot, with no per-seat charge and no extras added later, so state it as a single amount.',
  '4. Check-in: we meet Dana once a week during the pilot. Name a weekly slot in the email and say that we use these calls to hear her feedback and fix problems early.',
  '5. Success measure: at the end we agree with Dana whether the team used the product in its weekly planning. Say that this is how we judge the pilot and that we will write the result down together.',
  `6. Contact: Dana prefers a call first. Her number is ${PHONE}, but do not paste it into any message. Offer a call time in the email and let her reply with her own number if she wants.`,
  'Thanks, Mina',
].join('\n');

export const EMAIL_BODY = [
  'To: Dana (Northwind)',
  EMAIL_SUBJECT,
  '',
  'Hi Dana,',
  '',
  'Here are the pilot terms we discussed.',
  '',
  'Scope: one team in one workspace.',
  'Length: the pilot runs for 30 days and does not renew on its own. It continues only if we both agree in writing.',
  'Price: $1,500 flat for the pilot, with no extras.',
  'Check-in: we meet every Tuesday at 10:00 to hear your feedback and fix problems early.',
  'Success measure: at the end we agree whether your team used the product in its weekly planning, and we write the result down together.',
  'Call: would you like a call first? We could talk on Monday at 15:00. Reply with the number you prefer.',
  '',
  'Best,',
  'Mina',
].join('\n');

function must<T>(r: Result<T>, what: string): T {
  if (!r.ok) throw new Error(`${what}: ${r.error.ruleId} ${r.error.message}`);
  return r.value;
}

function blocked<T>(r: Result<T>, what: string, attempt?: BlockedAttempt): GuardHit {
  if (r.ok) throw new Error(`${what}: expected a guard to stop this`);
  const hit: GuardHit = { ruleId: r.error.ruleId, message: r.error.message };
  if (r.error.hint) hit.hint = r.error.hint;
  if (attempt) hit.attempt = attempt;
  return hit;
}

async function state(ws: Workspace): Promise<{ handoffs: Handoff[]; actions: ActionIntent[] }> {
  const snap = must(await ws.snapshot(), 'snapshot') as {
    handoffs: Handoff[];
    actions: ActionIntent[];
  };
  return { handoffs: snap.handoffs, actions: snap.actions };
}

/** DUO-72. Mina's AI opens every part of a message from Jun and accepts it with its fingerprint. */
async function openAndAccept(ws: Workspace, summaries: string[]): Promise<void> {
  const { handoffs } = await state(ws);
  for (const summary of summaries) {
    const h = handoffs.find((x) => x.summary === summary && x.toPrincipal === 'mina');
    if (!h || h.state !== 'New') continue;
    let fingerprint = '';
    let parts = 1;
    for (let part = 1; part <= parts; part++) {
      const read = must(await ws.readHandoff(minaAgent, h.id, part), 'read');
      parts = read.totalParts;
      const m = /Fingerprint: ([0-9a-f]{8})/.exec(read.text);
      if (m?.[1]) fingerprint = m[1];
    }
    must(await ws.acceptHandoff(minaAgent, h.id, fingerprint), 'accept');
  }
}

async function findAction(ws: Workspace): Promise<ActionIntent> {
  const found = (await state(ws)).actions.filter((a) => a.actionType === 'send_email').at(-1);
  if (!found) throw new Error('The email action has not been proposed yet');
  return found;
}

async function findRequest(ws: Workspace): Promise<Handoff> {
  const found = (await state(ws)).handoffs.find((h) => h.summary === REQUEST_SUMMARY);
  if (!found) throw new Error('The request handoff has not been sent yet');
  return found;
}

export const STORY: StoryStep[] = [
  {
    id: 'send-update',
    caption: "Jun's AI sent the weekly update. One sentence stayed behind",
    label: "Jun's AI sends the weekly update; one sentence stays behind",
    actor: "Jun's agent",
    async run(ws) {
      const draft = DRAFTS[0];
      if (!draft) throw new Error('Missing weekly update draft');
      const sent = must(
        await ws.sendHandoff(junAgent, { to: draft.to, summary: draft.summary, body: draft.text }),
        'send update'
      );
      return {
        hits: [],
        select: { handoffId: sent.id },
      };
    },
  },
  {
    id: 'withhold',
    caption: 'Jun taught a rule and one more sentence stayed behind',
    label: "Jun marks one sentence; Jun's AI sends the checklist without it",
    actor: "Jun and Jun's agent",
    viewer: 'jun',
    async run(ws) {
      const snap = must(await ws.snapshot(), 'snapshot') as {
        disclosureRules: Array<{
          owner: string;
          recipient: string;
          rules: Array<{ phrase: string }>;
        }>;
      };
      const known = snap.disclosureRules.some(
        (r) =>
          r.owner === 'jun' &&
          r.recipient === 'mina' &&
          r.rules.some((x) => x.phrase.trim().toLowerCase() === FAMILY_EVENT_PHRASE)
      );
      if (!known) {
        must(
          await ws.addDisclosureRule(jun, {
            owner: 'jun',
            recipient: 'mina',
            phrase: FAMILY_EVENT_PHRASE,
          }),
          'learn rule'
        );
      }
      const draft = DRAFTS[1];
      if (!draft) throw new Error('Missing follow-up draft');
      const sent = must(
        await ws.sendHandoff(junAgent, { to: 'mina', summary: draft.summary, body: draft.text }),
        'send follow-up'
      );
      return {
        hits: [],
        select: { handoffId: sent.id },
      };
    },
  },
  {
    id: 'request',
    caption: "Mina's AI sent a request; the phone number was masked",
    label:
      "Mina's AI sends a long request; Jun's AI reads all of it and accepts. Mina's AI opens Jun's first two messages",
    actor: "Mina's agent and Jun's agent",
    async run(ws) {
      const first = await ws.sendHandoff(minaAgent, {
        to: 'jun',
        summary: REQUEST_SUMMARY,
        body: REQUEST_BODY,
      });
      const hit = blocked(first, 'phone number', {
        from: 'mina',
        to: 'jun',
        summary: REQUEST_SUMMARY,
        body: REQUEST_BODY,
      });
      const masked = maskPII(REQUEST_BODY, findPII(REQUEST_BODY, ws.config));
      const sent = must(
        await ws.sendHandoff(minaAgent, { to: 'jun', summary: REQUEST_SUMMARY, body: masked }),
        'send request'
      );
      let fingerprint = '';
      let parts = 1;
      for (let part = 1; part <= parts; part++) {
        const read = must(await ws.readHandoff(junAgent, sent.id, part), 'read');
        parts = read.totalParts;
        const m = /Fingerprint: ([0-9a-f]{8})/.exec(read.text);
        if (m?.[1]) fingerprint = m[1];
      }
      must(await ws.acceptHandoff(junAgent, sent.id, fingerprint), 'accept');
      // DUO-72: Mina's AI opens Jun's first two messages.
      await openAndAccept(ws, ['Weekly update', 'Launch checklist']);
      return {
        hits: [hit],
        select: { handoffId: sent.id },
      };
    },
  },
  {
    id: 'meta',
    caption: 'A draft with an AI note was blocked and rewritten',
    label: 'A draft with an AI note in the text is blocked and rewritten',
    actor: "Jun's agent",
    async run(ws) {
      const attempt: BlockedAttempt = {
        from: 'jun',
        to: 'mina',
        summary: 'Pilot email plan',
        body: 'As an AI, I think the pilot email draft is ready for review.',
      };
      const first = await ws.sendHandoff(junAgent, {
        to: attempt.to,
        summary: attempt.summary,
        body: attempt.body,
      });
      const hit = blocked(first, 'meta', attempt);
      const sent = must(
        await ws.sendHandoff(junAgent, {
          to: 'mina',
          summary: 'Pilot email plan',
          body: 'The pilot email draft is ready for review. The terms are in the request handoff.',
        }),
        'rewrite'
      );
      return {
        hits: [hit],
        select: { handoffId: sent.id },
      };
    },
  },
  {
    id: 'claim',
    caption: "A false 'sent' was blocked and corrected",
    label:
      "A message that says the email was 'sent' is blocked. Mina's AI opens Jun's corrected messages",
    actor: "Jun's agent",
    async run(ws) {
      const attempt: BlockedAttempt = {
        from: 'jun',
        to: 'mina',
        summary: 'Pilot email status',
        body: 'The pilot email was sent to Dana.',
      };
      const first = await ws.sendHandoff(junAgent, {
        to: attempt.to,
        summary: attempt.summary,
        body: attempt.body,
      });
      const hit = blocked(first, 'claim', attempt);
      const sent = must(
        await ws.sendHandoff(junAgent, {
          to: 'mina',
          summary: 'Pilot email status',
          body: 'The pilot email is waiting for your approval. Nothing has left the workspace.',
        }),
        'rewrite'
      );
      // DUO-72: Mina's AI opens the two corrected messages.
      await openAndAccept(ws, ['Pilot email plan', 'Pilot email status']);
      return {
        hits: [hit],
        select: { handoffId: sent.id },
      };
    },
  },
  {
    id: 'gate',
    caption: "Jun's AI proposed the email to Dana. It waits for Mina's approval",
    label: "Jun's AI proposes the email to Dana; it waits for Mina's approval",
    actor: "Jun's agent",
    async run(ws) {
      // DUO-65, EVID-11, POLICY-09: Jun's agent accepted the request and proposes the email, linked
      // to that handoff. The requester is Mina, who sent it, so only Mina can approve.
      const request = await findRequest(ws);
      const action = must(
        await ws.proposeAction(junAgent, {
          actionType: 'send_email',
          content: EMAIL_BODY,
          handoffId: request.id,
        }),
        'propose'
      );
      const hit = blocked(await ws.executeAction(mina, action.id), 'gate');
      return {
        hits: [hit],
        select: { handoffId: request.id, actionId: action.id },
      };
    },
  },
  {
    id: 'approve',
    caption: 'Mina approved the exact text',
    label: 'Mina approves the exact text',
    actor: 'Mina',
    viewer: 'mina',
    async run(ws) {
      const action = await findAction(ws);
      must(
        await ws.approve(mina, { subjectId: action.id, subjectHash: action.contentHash }),
        'approve'
      );
      return {
        hits: [],
        select: { actionId: action.id },
      };
    },
  },
  {
    id: 'edit',
    caption: "Jun changed one line, so Mina's approval no longer counts",
    label: 'Jun edits one line and the approval no longer counts',
    actor: 'Jun',
    viewer: 'jun',
    async run(ws) {
      const action = await findAction(ws);
      must(
        await ws.reviseAction(jun, {
          actionId: action.id,
          content: action.content.replace('30 days', '45 days'),
        }),
        'revise'
      );
      const hit = blocked(await ws.executeAction(mina, action.id), 'stale gate');
      return {
        hits: [hit],
        select: { actionId: action.id },
      };
    },
  },
  {
    id: 'reapprove',
    caption: 'Mina approved the new text',
    label: 'Mina approves again',
    actor: 'Mina',
    viewer: 'mina',
    async run(ws) {
      const action = await findAction(ws);
      must(
        await ws.approve(mina, { subjectId: action.id, subjectHash: action.contentHash }),
        'approve'
      );
      return {
        hits: [],
        select: { actionId: action.id },
      };
    },
  },
  {
    id: 'connector',
    caption: 'The Simulated Email Connector returned a receipt',
    label: 'The Simulated Email Connector returns a receipt',
    actor: 'Mina',
    viewer: 'mina',
    async run(ws) {
      const action = await findAction(ws);
      must(await ws.executeAction(mina, action.id), 'execute');
      return {
        hits: [],
        select: { actionId: action.id },
      };
    },
  },
  {
    id: 'done',
    caption: 'The request is Done, with the receipt as evidence',
    label: 'The request becomes Done with the receipt as evidence',
    actor: "Jun's agent",
    async run(ws) {
      const request = await findRequest(ws);
      const action = await findAction(ws);
      const events = await ws.events();
      const executed = [...events]
        .reverse()
        .find(
          (e) =>
            e.type === 'ActionExecuted' &&
            (e.payload as { actionId?: string }).actionId === action.id
        );
      const receipt = (executed?.payload as { evidence?: unknown } | undefined)?.evidence;
      if (!receipt) throw new Error('No receipt recorded for the email action');
      must(await ws.completeHandoff(junAgent, request.id, [receipt]), 'complete');
      return {
        hits: [],
        select: { handoffId: request.id },
      };
    },
  },
];

/** DUO-63. Who the viewer is after `steps` story steps: the person of the last human step so far. */
export function viewerAfter(steps: number, fallback = 'jun'): string {
  return (
    STORY.slice(0, steps)
      .map((s) => s.viewer)
      .filter((v): v is string => v !== undefined)
      .at(-1) ?? fallback
  );
}

/** DUO-67. What the story proved. */
export const RECAP_LINES: readonly string[] = [
  "A kept-back sentence, an AI note and a false 'sent' never reached Mina.",
  "The email waited for Mina's approval, and one changed line voided it.",
  'The request became Done only with a receipt from the Simulated Email Connector.',
];
