// DUO-19 to DUO-21. The ten story steps. Every step calls the adapters' Workspace facade, the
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

/** A guard that stopped something during a step. */
export interface GuardHit {
  ruleId: string;
  message: string;
  hint?: string;
}

export interface StepOutcome {
  hits: GuardHit[];
  note: string;
}

export interface StoryStep {
  id: string;
  label: string;
  /** A two-word name for the compact step label in the top bar (DUO-40). */
  short: string;
  /** Who acts: scripted agents are labeled "scripted demo agent" in the UI. */
  actor: string;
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

/** A long request (more than one part) that includes a phone number (DUO-21). */
export const REQUEST_BODY = [
  'Hi Jun,',
  'Dana at Northwind asked for our pilot terms. Please prepare the email for her and send me a draft before Friday.',
  `Dana prefers a call first. Her number is ${PHONE}, but do not paste it into any message.`,
  'Points to cover in the email:',
  ...Array.from(
    { length: 12 },
    (_, i) =>
      `${i + 1}. The pilot covers one team, one workspace and weekly check-ins with a named contact. Keep the wording plain, name the pilot length and the fixed price, and avoid promises about features that are not built yet (point ${i + 1}).`
  ),
  'Thanks, Mina',
].join('\n');

export const EMAIL_BODY = [
  'To: Dana (Northwind)',
  EMAIL_SUBJECT,
  '',
  'Hi Dana,',
  '',
  'Here are the pilot terms we discussed. The pilot runs for 30 days and the price is fixed for the pilot.',
  '',
  'Best,',
  'Mina',
].join('\n');

function must<T>(r: Result<T>, what: string): T {
  if (!r.ok) throw new Error(`${what}: ${r.error.ruleId} ${r.error.message}`);
  return r.value;
}

function blocked<T>(r: Result<T>, what: string): GuardHit {
  if (r.ok) throw new Error(`${what}: expected a guard to stop this`);
  const hit: GuardHit = { ruleId: r.error.ruleId, message: r.error.message };
  if (r.error.hint) hit.hint = r.error.hint;
  return hit;
}

async function state(ws: Workspace): Promise<{ handoffs: Handoff[]; actions: ActionIntent[] }> {
  const snap = must(await ws.snapshot(), 'snapshot') as {
    handoffs: Handoff[];
    actions: ActionIntent[];
  };
  return { handoffs: snap.handoffs, actions: snap.actions };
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
    id: 'withhold',
    short: 'PRIV withhold',
    label: "Jun marks one sentence; Jun's agent sends a follow-up and core withholds it",
    actor: "Jun and Jun's agent",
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
          r.rules.some((x) => x.phrase === FAMILY_EVENT_PHRASE)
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
      must(
        await ws.sendHandoff(junAgent, { to: 'mina', summary: draft.summary, body: draft.text }),
        'send follow-up'
      );
      return { hits: [], note: 'Learned: Jun → Mina. One sentence was not sent to Mina.' };
    },
  },
  {
    id: 'request',
    short: 'PRIV mask',
    label: "Mina's agent sends a long request; Jun's agent accepts with the fingerprint",
    actor: "Mina's agent and Jun's agent",
    async run(ws) {
      const first = await ws.sendHandoff(minaAgent, {
        to: 'jun',
        summary: REQUEST_SUMMARY,
        body: REQUEST_BODY,
      });
      const hit = blocked(first, 'phone number');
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
      return {
        hits: [hit],
        note: `The phone number was masked before it crossed. Jun's agent read ${parts} parts and accepted with fingerprint ${fingerprint}.`,
      };
    },
  },
  {
    id: 'meta',
    short: 'META rewrite',
    label: 'A draft with an AI meta sentence is rejected and rewritten',
    actor: "Jun's agent",
    async run(ws) {
      const first = await ws.sendHandoff(junAgent, {
        to: 'mina',
        summary: 'Pilot email plan',
        body: 'As an AI, I think the pilot email draft is ready for review.',
      });
      const hit = blocked(first, 'meta');
      must(
        await ws.sendHandoff(junAgent, {
          to: 'mina',
          summary: 'Pilot email plan',
          body: 'The pilot email draft is ready for review. The terms are in the request handoff.',
        }),
        'rewrite'
      );
      return { hits: [hit], note: 'The agent rewrote the message without meta-language.' };
    },
  },
  {
    id: 'claim',
    short: 'CLAIM reject',
    label: 'A message claiming "sent" is rejected',
    actor: "Jun's agent",
    async run(ws) {
      const first = await ws.sendHandoff(junAgent, {
        to: 'mina',
        summary: 'Pilot email status',
        body: 'The pilot email was sent to Dana.',
      });
      const hit = blocked(first, 'claim');
      must(
        await ws.sendHandoff(junAgent, {
          to: 'mina',
          summary: 'Pilot email status',
          body: 'The pilot email is waiting for your approval. Nothing has left the workspace.',
        }),
        'rewrite'
      );
      return { hits: [hit], note: 'The agent reported the work as pending approval.' };
    },
  },
  {
    id: 'gate',
    short: 'GATE block',
    label: 'send_email is blocked until approved',
    actor: "Mina's agent",
    async run(ws) {
      // EVID-11: the action is linked to the request, so its receipt can close that handoff.
      const request = await findRequest(ws);
      const action = must(
        await ws.proposeAction(minaAgent, {
          actionType: 'send_email',
          content: EMAIL_BODY,
          handoffId: request.id,
        }),
        'propose'
      );
      const hit = blocked(await ws.executeAction(mina, action.id), 'gate');
      return { hits: [hit], note: 'The email action exists, but no approval is recorded yet.' };
    },
  },
  {
    id: 'approve',
    short: 'APPR approve',
    label: 'Mina approves the exact text',
    actor: 'Mina',
    async run(ws) {
      const action = await findAction(ws);
      must(
        await ws.approve(mina, { subjectId: action.id, subjectHash: action.contentHash }),
        'approve'
      );
      return { hits: [], note: `Approval bound to ${action.contentHash.slice(0, 8)}.` };
    },
  },
  {
    id: 'edit',
    short: 'APPR stale',
    label: 'Jun edits one line and the approval turns stale',
    actor: 'Jun',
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
        note: 'The text changed after approval, so the approval no longer counts.',
      };
    },
  },
  {
    id: 'reapprove',
    short: 'APPR re-approve',
    label: 'Mina approves again',
    actor: 'Mina',
    async run(ws) {
      const action = await findAction(ws);
      must(
        await ws.approve(mina, { subjectId: action.id, subjectHash: action.contentHash }),
        'approve'
      );
      return { hits: [], note: `Approval bound to ${action.contentHash.slice(0, 8)}.` };
    },
  },
  {
    id: 'connector',
    short: 'Simulated send',
    label: 'The Simulated Email Connector returns a receipt',
    actor: 'Mina',
    async run(ws) {
      const action = await findAction(ws);
      const done = must(await ws.executeAction(mina, action.id), 'execute');
      return { hits: [], note: `Receipt ${done.evidence.receiptId ?? ''}` };
    },
  },
  {
    id: 'done',
    short: 'EVID done',
    label: 'The handoff becomes Done with the receipt as evidence',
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
      return { hits: [], note: 'Done, with the connector receipt as evidence.' };
    },
  },
];
