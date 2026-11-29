// GG-41. The scripted story. Every step calls the workspace; nothing edits ledger JSON.
import { ok, type Result } from '@crossbones/core';
import { sha256Hasher, type Identity, type Workspace } from '@crossbones/adapters/browser';
import { SUBMIT_ACTION_ID, SUBMIT_ACTION_TYPE, rubric } from '../app.config';
import { EDITED_COMMENT, SEED_COMMENT } from './seed';

const human = (id: string): Identity => ({ id, type: 'human', principalId: id });
const agent = (id: string): Identity => ({ id: `${id}-agent`, type: 'agent', principalId: id });

export interface StoryStep {
  id: string;
  title: string;
  /** Who acts. Agents are scripted demo agents. */
  actor: string;
  /** The rule ID the step is expected to be rejected with, when it shows a rejection. */
  rejects?: string;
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
  'r-peer': { type: 'test_result', command: 'npm run peer-check', exitCode: 0 },
};

export const STORY: StoryStep[] = [
  {
    id: 'seed-review',
    title: "Dev's agent reads the gate",
    actor: 'dev-agent',
    run: async (ws) => ws.gateStatus(SUBMIT_ACTION_ID),
  },
  {
    id: 'meta-rewrite',
    title: 'Dev\u2019s agent rewrites twice and fails',
    actor: 'dev-agent',
    rejects: 'META-01',
    run: async (ws) => {
      const a = agent('dev');
      let last: Result<unknown> = ok(null);
      for (let i = 0; i < 2; i++) {
        last = await ws.proposeAction(a, {
          actionType: SUBMIT_ACTION_TYPE,
          content: SEED_COMMENT,
        });
      }
      return last;
    },
  },
  {
    id: 'claim-rejected',
    title: "Dev's agent claims it is submitted",
    actor: 'dev-agent',
    rejects: 'CLAIM-01',
    run: (ws) =>
      ws.sendHandoff(agent('dev'), {
        to: 'ana',
        summary: 'Submission status',
        body: 'The group submission is submitted to the LMS.',
      }),
  },
  {
    id: 'evidence-fill',
    title: 'Owners add evidence and finish their rows',
    actor: 'ana, chloe, dev',
    run: (ws) =>
      firstFailure(
        rubric.flatMap((row) => {
          const owner = human(row.owner);
          const evidence = EVIDENCE[row.id];
          return [
            ...(evidence ? [() => ws.addEvidence(owner, row.id, evidence)] : []),
            () => ws.completeHandoff(owner, row.id),
          ];
        })
      ),
  },
  {
    id: 'quorum-approvals',
    title: 'Ana, Ben and Chloe approve',
    actor: 'ana, ben, chloe',
    run: (ws) => approveAs(ws, ['ana', 'ben', 'chloe']),
  },
  {
    id: 'agent-approval-refused',
    title: "Dev's agent tries to approve",
    actor: 'dev-agent',
    rejects: 'APPR-04',
    run: async (ws) => {
      const hash = await actionHash(ws);
      if (!hash.ok) return hash;
      return ws.approve(agent('dev'), { subjectId: SUBMIT_ACTION_ID, subjectHash: hash.value });
    },
  },
  {
    id: 'stale-edit',
    title: 'Ben edits the Submission comment',
    actor: 'ben',
    run: (ws) =>
      ws.reviseAction(human('ben'), { actionId: SUBMIT_ACTION_ID, content: EDITED_COMMENT }),
  },
  {
    id: 'reapprove',
    title: 'Ana, Chloe and Dev approve again',
    actor: 'ana, chloe, dev',
    run: (ws) => approveAs(ws, ['ana', 'chloe', 'dev']),
  },
  {
    id: 'submit',
    title: 'Ana submits through the simulated LMS',
    actor: 'ana',
    run: (ws) => ws.executeAction(human('ana'), SUBMIT_ACTION_ID),
  },
];
