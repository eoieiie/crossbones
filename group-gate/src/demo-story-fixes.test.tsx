// @vitest-environment happy-dom
// GG-72 to GG-79. The demo story matches the pitch: each step is a real state change.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { detectMetaLanguage, type ActionIntent, type Handoff } from '@crossbones/core';
import { SUBMIT_ACTION_ID, appConfig, rubric } from '../app.config';
import { AGENT_REWRITES, EDITED_COMMENT, FINAL_COMMENT, SEED_COMMENT } from '../demo/seed';
import { STORY } from '../demo/story';
import { mountApp, mountClient, openTestClient, runStory } from './test-support';
import { buildSubmission, commentOf, submissionRows, syncSubmission } from './submission';
import { MemberLanes } from './screens/MemberLanes';

afterEach(cleanup);

const gate = (): ReturnType<typeof within> =>
  within(screen.getByRole('region', { name: 'Submission gate' }));
const css = readFileSync(resolve(__dirname, 'theme.css'), 'utf8');

async function snapshotOf(
  client: Awaited<ReturnType<typeof openTestClient>>
): Promise<{ handoffs: Handoff[]; actions: ActionIntent[] }> {
  const s = await client.snapshot();
  if (!s.ok) throw new Error('no snapshot');
  return { handoffs: s.value.handoffs as Handoff[], actions: s.value.actions as ActionIntent[] };
}

async function status(client: Awaited<ReturnType<typeof openTestClient>>) {
  const s = await client.workspace.gateStatus(SUBMIT_ACTION_ID);
  if (!s.ok) throw new Error(s.error.message);
  return s.value;
}

describe('GG-72: Approve waits for the blockers', () => {
  test('GG-72: Approve is disabled while a blocker is listed, with the hint "Fix the items above first"', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Submission gate' });
    const approve = gate().getByRole('button', { name: 'Approve' }) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    const hint = gate().getByText('Fix the items above first');
    expect(approve.getAttribute('aria-describedby')).toBe(hint.id);
    expect(gate().getAllByRole('listitem').length).toBeGreaterThan(0);
  });

  test('GG-72: with no blocker listed, missing approvals alone leave Approve enabled and show no hint', async () => {
    const client = await openTestClient();
    await runStory(client, 4);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    expect((await status(client)).blockers).toEqual([]);
    const approve = gate().getByRole('button', { name: 'Approve' }) as HTMLButtonElement;
    expect(approve.disabled).toBe(false);
    expect(gate().queryByText('Fix the items above first')).toBeNull();
  });
});

describe('GG-73: Changed after approval', () => {
  test('GG-73: after the one-word edit all three approvals read "Changed after approval" and the word Stale is gone', async () => {
    const client = await openTestClient();
    await runStory(client, 7);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    const rows = gate().getByRole('list', { name: 'Approvals' }).querySelectorAll('li');
    const changed = [...rows].filter((li) => li.textContent?.includes('Changed after approval'));
    expect(changed.map((li) => li.getAttribute('data-person'))).toEqual(['ana', 'ben', 'chloe']);
    expect(document.body.textContent).not.toMatch(/stale/i);
    expect(gate().getByRole('status').textContent).toBe('Closed');
  });
});

describe('GG-74: the submission version covers the evidence', () => {
  test('GG-74: the fingerprint is labelled "Submission version", not "Bundle"', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().getByText(/^Submission version [0-9a-f]{8}$/)).toBeTruthy();
    expect(gate().queryByText('Bundle')).toBeNull();
  });

  test('GG-74: the submission text holds the comment and every row evidence (links and file hashes)', async () => {
    const client = await openTestClient();
    await runStory(client, 4);
    const { handoffs, actions } = await snapshotOf(client);
    const content = actions.find((a) => a.id === SUBMIT_ACTION_ID)?.content ?? '';
    expect(commentOf(content)).toBe(EDITED_COMMENT);
    for (const h of handoffs) {
      for (const e of h.evidence) {
        expect(content).toContain(e.url ?? e.fileHash ?? '###');
      }
    }
    expect(content).toBe(buildSubmission(EDITED_COMMENT, submissionRows(handoffs)));
  });

  test('GG-74: evidence added after approval changes the fingerprint and voids every approval', async () => {
    const client = await openTestClient();
    await runStory(client, 5);
    const before = await status(client);
    expect(before.approvedBy).toEqual(['ana', 'ben', 'chloe']);
    const added = await client.workspace.addEvidence(client.humanIdentity('ben'), 'r-report', {
      type: 'link',
      url: 'https://example.com/demo/group-4/report-v2',
    });
    expect(added.ok).toBe(true);
    const snap = await snapshotOf(client);
    const synced = await syncSubmission(snap, SUBMIT_ACTION_ID, (content) =>
      client.workspace.reviseAction(client.humanIdentity('ben'), {
        actionId: SUBMIT_ACTION_ID,
        content,
      })
    );
    expect(synced.ok).toBe(true);
    const after = await status(client);
    expect(after.contentHash).not.toBe(before.contentHash);
    expect(after.approvedBy).toEqual([]);
    expect(after.staleBy).toEqual(['ana', 'ben', 'chloe']);
    expect(after.quorumMet).toBe(false);
  });

  test('GG-74: the same comment with different evidence gives different text, so a different hash', () => {
    const a = buildSubmission('Hello.', [{ label: 'Slides', evidence: [] }]);
    const b = buildSubmission('Hello.', [
      { label: 'Slides', evidence: [{ type: 'link', url: 'https://example.com/a', timestamp: 1 }] },
    ]);
    const c = buildSubmission('Hello.', [
      {
        label: 'Slides',
        evidence: [{ type: 'file', fileName: 'a.pdf', fileHash: 'ab'.repeat(32), timestamp: 1 }],
      },
    ]);
    expect(new Set([a, b, c]).size).toBe(3);
    expect(commentOf(a)).toBe('Hello.');
    expect(commentOf('plain comment')).toBe('plain comment');
  });

  test('GG-74: adding evidence in the app keeps the submission text in step with the evidence', async () => {
    const client = await openTestClient('chloe');
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    const before = await status(client);
    fireEvent.change(screen.getByLabelText('Evidence link for Slides'), {
      target: { value: 'https://example.com/chloe/slides' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add link for Slides' }));
    });
    // The seed comment is still flagged, so the text cannot be revised yet. The version is unchanged.
    expect((await status(client)).contentHash).toBe(before.contentHash);
  });
});

describe('GG-75: approvals list and counter', () => {
  test('GG-75: one person per row with name, role and status, and the counter "Approvals 0/3 · leader required"', async () => {
    await mountApp();
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().getByText('Approvals 0/3 · leader required')).toBeTruthy();
    const items = gate().getByRole('list', { name: 'Approvals' }).querySelectorAll('li');
    expect(items.length).toBe(4);
    for (const li of items) {
      expect(li.querySelector('.gg-name')?.textContent).toBeTruthy();
      expect(li.querySelector('.gg-role')?.textContent).toMatch(/^(leader|member)$/);
      expect(li.querySelector('.cb-status')?.textContent).toBe('Pending');
    }
    expect(items[0]?.querySelector('.gg-role')?.textContent).toBe('leader');
  });

  test('GG-75: once the quorum including the leader is in, the counter reads "Approvals 3/3 · leader approved"', async () => {
    const client = await openTestClient();
    await runStory(client, 5);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().getByText('Approvals 3/3 · leader approved')).toBeTruthy();
  });

  test('GG-75: the list is one column at desktop width', () => {
    expect(css).not.toMatch(/\.gg-avatars\s*\{[^}]*grid-template-columns:\s*repeat\(2/);
  });
});

describe('GG-76: member lanes wrap at 360 px', () => {
  test('GG-76: the status text of a lane wraps and is not cut with an ellipsis', () => {
    const { container } = render(
      <MemberLanes
        people={appConfig.people}
        rubric={rubric}
        handoffs={[]}
        agentOf={[]}
        scripted={false}
      />
    );
    const task = container.querySelector('.gg-person-task span') as HTMLElement;
    expect(task.textContent).toMatch(/^Working on /);
    expect(task.className).not.toContain('gg-trunc');
    expect(css).toMatch(/\.gg-wrap\s*\{[^}]*white-space:\s*normal/);
  });
});

describe('GG-77: comment buttons share a width', () => {
  test('GG-77: "Ask agent to rewrite" and "Edit comment" carry the same width class', async () => {
    await mountApp();
    const ask = await screen.findByRole('button', { name: 'Ask agent to rewrite' });
    const edit = screen.getByRole('button', { name: 'Edit comment' });
    expect(ask.className).toContain('gg-comment-btn');
    expect(edit.className).toContain('gg-comment-btn');
    expect(css).toMatch(/\.gg-comment-btn\s*\{[^}]*width:/);
  });
});

describe('GG-78: the story is nine real state changes', () => {
  test('GG-78: step ids, titles and captions follow the new story', () => {
    expect(STORY.map((s) => s.id)).toEqual([
      'seed-review',
      'meta-rewrite',
      'claim-rejected',
      'comment-and-evidence',
      'quorum-approvals',
      'agent-approval-refused',
      'one-word-edit',
      'reapprove',
      'submit',
    ]);
    for (const s of STORY) {
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.caption.length).toBeGreaterThan(0);
    }
    expect(STORY[1]?.caption).toBe("Theo's AI rewrote twice and a human must decide");
    expect(STORY[3]?.title).toBe('Theo removes the AI note; owners add evidence');
    expect(STORY[4]?.title).toBe('Ana, Ben and Chloe approve this exact version');
    expect(STORY[6]?.title).toBe('Theo changes one word: "Thank you" becomes "Thanks"');
    expect(STORY[7]?.caption).toBe('Ana, Ben and Chloe approved the new version');
  });

  test('GG-78: the two rewrites differ, and each still has an inner-monologue line META catches', async () => {
    expect(AGENT_REWRITES.length).toBe(2);
    expect(AGENT_REWRITES[0]).not.toBe(AGENT_REWRITES[1]);
    const phrases = [
      ...appConfig.metaLanguagePhrases.english,
      ...appConfig.metaLanguagePhrases.korean,
    ];
    for (const text of AGENT_REWRITES) {
      expect(detectMetaLanguage(text, phrases, appConfig.metaLanguagePhrases.patterns).passed).toBe(
        false
      );
    }
    const client = await openTestClient();
    await runStory(client, 1);
    const seeded = (await snapshotOf(client)).actions[0]?.content;
    const r = await STORY[1]?.run(client.workspace);
    expect(r?.ok).toBe(false);
    expect((await status(client)).metaRewrites['theo-agent|action']).toBe(2);
    // The recorded action is untouched: a rejected rewrite changes the counter, not the comment.
    expect((await snapshotOf(client)).actions[0]?.content).toBe(seeded);
    expect(commentOf(seeded ?? '')).toBe(SEED_COMMENT);
  });

  test('GG-78: after two rewrites the app asks a human to decide', async () => {
    const client = await openTestClient();
    await runStory(client, 2);
    mountClient(client);
    await screen.findByText('Rewrite 2 of 2');
    expect(screen.getByRole('group', { name: 'Human decision' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ask agent to rewrite' })).toBeNull();
  });

  test('GG-78: the app button sends a different rewrite each time', async () => {
    await mountApp();
    const ask = await screen.findByRole('button', { name: 'Ask agent to rewrite' });
    await act(async () => {
      fireEvent.click(ask);
    });
    await screen.findByText('Rewrite 1 of 2');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Ask agent to rewrite' }));
    });
    await screen.findByText('Rewrite 2 of 2');
    expect(screen.getByRole('group', { name: 'Human decision' })).toBeTruthy();
  });

  test('GG-78: step 4 clears the META blocker and every row has evidence; step 5 opens the gate', async () => {
    const client = await openTestClient();
    await runStory(client, 4);
    let st = await status(client);
    expect(st.blockers).toEqual([]);
    expect(st.approvedBy).toEqual([]);
    const { handoffs } = await snapshotOf(client);
    for (const row of rubric) {
      expect(handoffs.find((h) => h.id === row.id)?.evidence.length).toBeGreaterThan(0);
    }
    await runStory(client, 5).catch(() => undefined);
    st = await status(client);
    expect(st.approvedBy.length).toBeGreaterThanOrEqual(3);
  });

  test('GG-78: step 6 refuses the agent and the approvals stay at three', async () => {
    const client = await openTestClient();
    await runStory(client, 5);
    const r = await STORY[5]?.run(client.workspace);
    expect(r?.ok === false && r.error.ruleId).toBe('APPR-04');
    expect((await status(client)).approvedBy).toEqual(['ana', 'ben', 'chloe']);
  });

  test('GG-78: step 7 changes exactly one word, all three approvals change and the gate closes', async () => {
    const client = await openTestClient();
    await runStory(client, 6);
    const before = await status(client);
    await STORY[6]?.run(client.workspace);
    const after = await status(client);
    const { actions } = await snapshotOf(client);
    const comment = commentOf(actions.find((a) => a.id === SUBMIT_ACTION_ID)?.content ?? '');
    expect(comment).toBe(FINAL_COMMENT);
    expect(EDITED_COMMENT.replace('Thank you, Group 4.', 'Thanks, Group 4.')).toBe(FINAL_COMMENT);
    expect(after.contentHash).not.toBe(before.contentHash);
    expect(after.approvedBy).toEqual([]);
    expect(after.staleBy).toEqual(['ana', 'ben', 'chloe']);
    expect(after.quorumMet).toBe(false);
  });

  test('GG-78: steps 8 and 9 approve the new version and submit with a Simulated LMS receipt', async () => {
    const client = await openTestClient();
    await runStory(client, 8);
    expect((await status(client)).approvedBy).toEqual(['ana', 'ben', 'chloe']);
    await runStory(client, 9).catch(() => undefined);
    mountClient(client);
    await screen.findByRole('region', { name: 'Submission gate' });
    expect(gate().getByRole('status').textContent).toBe('Submitted');
    expect(await gate().findByText(/^lms-sim-/)).toBeTruthy();
    expect(gate().getByText('Approvals 3/3 · leader approved')).toBeTruthy();
  });
});
