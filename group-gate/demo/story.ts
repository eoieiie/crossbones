// GG-41. The scripted story. Every step calls the workspace; nothing edits ledger JSON.
import { ok, type Handoff, type ActionIntent, type Result } from '@crossbones/core';
import { sha256Hasher, type Identity, type Workspace } from '@crossbones/adapters/browser';
import { SUBMIT_ACTION_ID, SUBMIT_ACTION_TYPE, rubric } from '../app.config';
import {
  buildSubmission,
  submissionRows,
  syncSubmission,
  type SubmissionSnapshot,
} from '../src/submission';
import { AGENT_REWRITES, EDITED_COMMENT, FINAL_COMMENT } from './seed';

const human = (id: string): Identity => ({ id, type: 'human', principalId: id });
const agent = (id: string): Identity => ({ id: `${id}-agent`, type: 'agent', principalId: id });

export interface StoryStep {
  id: string;
  title: string;
  /** Short past-tense caption shown next to Next once the step ran. */
  caption: string;
  /** Who acts. Agents are scripted demo agents. */
  actor: string;
  /** The rule ID the step is expected to be rejected with, when it shows a rejection. */
  rejects?: string;
  /** GG-80. The person "Acting as" becomes when humans act in this step (the last of them). */
  viewer?: string;
  /** UIL-13. The card the step changed: the rubric board or the submission gate. */
  focus?: 'board' | 'gate';
  run(ws: Workspace): Promise<Result<unknown>>;
}

async function firstFailure(
  steps: Array<() => Promise<Result<unknown>>>
): Promise<Result<unknown>> {
  for (const s of steps) {
    const r = await s();
    if (!r.ok) return r;
  }
  return ok(null);
}

async function actionHash(ws: Workspace): Promise<Result<string>> {
  const s = await ws.gateStatus(SUBMIT_ACTION_ID);
  return s.ok ? ok(s.value.contentHash) : s;
}

async function submissionSnapshot(ws: Workspace): Promise<Result<SubmissionSnapshot>> {
  const s = await ws.snapshot();
  if (!s.ok) return s;
  return ok({
    handoffs: s.value.handoffs as Handoff[],
    actions: s.value.actions as ActionIntent[],
  });
}

/** Revises the submission text as a human, so it matches the evidence now on the rows. */
async function syncAs(ws: Workspace, id: string, comment?: string): Promise<Result<unknown>> {
  const snap = await submissionSnapshot(ws);
  if (!snap.ok) return snap;
  return syncSubmission(
    snap.value,
    SUBMIT_ACTION_ID,
    (content) => ws.reviseAction(human(id), { actionId: SUBMIT_ACTION_ID, content }),
    comment
  );
}

function approveAs(ws: Workspace, ids: string[]): Promise<Result<unknown>> {
  return firstFailure(
    ids.map((id) => async () => {
      const hash = await actionHash(ws);
      if (!hash.ok) return hash;
      return ws.approve(human(id), { subjectId: SUBMIT_ACTION_ID, subjectHash: hash.value });
    })
  );
}

const EVIDENCE: Record<string, unknown> = {
  'r-slides': {
    type: 'file',
    fileName: 'slides.pdf',
    fileHash: sha256Hasher.hash('slides.pdf demo file'),
  },
  'r-video': { type: 'link', url: 'https://example.com/demo/group-4/video' },
  'r-peer': {
    type: 'file',
    fileName: 'peer-review-notes.pdf',
    fileHash: sha256Hasher.hash('peer-review-notes.pdf demo file'),
  },
};

export const STORY: StoryStep[] = [
  {
    id: 'seed-review',
    caption: "Theo's AI read the gate",
    title: "Theo's agent reads the gate",
    actor: 'theo-agent',
    run: async (ws) => ws.gateStatus(SUBMIT_ACTION_ID),
  },
  {
    id: 'meta-rewrite',
    focus: 'board',
    caption: "Theo's AI rewrote twice and a human must decide",
    title: "Theo's agent rewrites the comment twice",
    actor: 'theo-agent',
    rejects: 'META-01',
    run: async (ws) => {
      const snap = await submissionSnapshot(ws);
      if (!snap.ok) return snap;
      const rows = submissionRows(snap.value.handoffs);
      let last: Result<unknown> = ok(null);
      for (const rewrite of AGENT_REWRITES) {
        last = await ws.proposeAction(agent('theo'), {
          actionType: SUBMIT_ACTION_TYPE,
          content: buildSubmission(rewrite, rows),
        });
      }
      return last;
    },
  },
  {
    id: 'claim-rejected',
    focus: 'board',
    caption: "Theo's AI claimed 'submitted' and was blocked",
    title: "Theo's agent claims it is submitted",
    actor: 'theo-agent',
    rejects: 'CLAIM-01',
    run: (ws) =>
      ws.sendHandoff(agent('theo'), {
        to: 'ana',
        summary: 'Submission status',
        body: 'The group submission is submitted to the LMS.',
      }),
  },
  {
    id: 'comment-and-evidence',
    viewer: 'ana',
    focus: 'board',
    caption: 'Theo removed the AI note; Chloe, Theo and Ana added evidence and finished their rows',
    title: 'Theo removes the AI note; owners add evidence',
    actor: 'theo, chloe, ana',
    run: async (ws) => {
      const edited = await syncAs(ws, 'theo', EDITED_COMMENT);
      if (!edited.ok) return edited;
      const owners = ['chloe', 'theo', 'ana'];
      const filled = await firstFailure(
        rubric
          .filter((row) => owners.includes(row.owner))
          .flatMap((row) => {
            const owner = human(row.owner);
            const evidence = EVIDENCE[row.id];
            return [
              ...(evidence ? [() => ws.addEvidence(owner, row.id, evidence)] : []),
              () => ws.completeHandoff(owner, row.id),
            ];
          })
      );
      if (!filled.ok) return filled;
      // The evidence is part of the submission version, so the text follows it.
      return syncAs(ws, 'theo');
    },
  },
  {
    id: 'quorum-approvals',
    viewer: 'chloe',
    focus: 'gate',
    caption: 'Ana, Ben and Chloe approved this exact version',
    title: 'Ana, Ben and Chloe approve this exact version',
    actor: 'ana, ben, chloe',
    run: (ws) => approveAs(ws, ['ana', 'ben', 'chloe']),
  },
  {
    id: 'agent-approval-refused',
    focus: 'gate',
    caption: "Theo's AI tried to approve and was refused",
    title: "Theo's agent tries to approve",
    actor: 'theo-agent',
    rejects: 'APPR-04',
    run: async (ws) => {
      const hash = await actionHash(ws);
      if (!hash.ok) return hash;
      return ws.approve(agent('theo'), { subjectId: SUBMIT_ACTION_ID, subjectHash: hash.value });
    },
  },
  {
    id: 'one-word-edit',
    viewer: 'theo',
    focus: 'board',
    caption: 'Theo changed one word; all three approvals read "Changed after approval"',
    title: 'Theo changes one word: "Thank you" becomes "Thanks"',
    actor: 'theo',
    run: (ws) => syncAs(ws, 'theo', FINAL_COMMENT),
  },
  {
    id: 'reapprove',
    viewer: 'chloe',
    focus: 'gate',
    caption: 'Ana, Ben and Chloe approved the new version',
    title: 'Ana, Ben and Chloe approve the new version',
    actor: 'ana, ben, chloe',
    run: (ws) => approveAs(ws, ['ana', 'ben', 'chloe']),
  },
  {
    id: 'submit',
    viewer: 'ana',
    focus: 'gate',
    caption: 'Ana submitted through the Simulated LMS; the receipt is the evidence',
    title: 'Ana submits through the Simulated LMS',
    actor: 'ana',
    run: (ws) => ws.executeAction(human('ana'), SUBMIT_ACTION_ID),
  },
];

/** GG-80. Who "Acting as" shows after `steps` story steps: the last human step so far, else `fallback`. */
export function viewerAfter(steps: number, fallback = 'ana'): string {
  return (
    STORY.slice(0, steps)
      .map((s) => s.viewer)
      .filter((v): v is string => v !== undefined)
      .at(-1) ?? fallback
  );
}

/** GG-81. What the story proved. */
export const RECAP_LINES: readonly string[] = [
  'AI notes and a false "submitted" were blocked, and an AI agent could not approve.',
  'Approvals counted only on the exact version, so one changed word reset them.',
  'Submit ran once through the Simulated LMS, and the receipt is the evidence.',
];
