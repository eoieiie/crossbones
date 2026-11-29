// GG-74. The submission version: the comment plus every rubric row's evidence, as one text.
// The skeleton hashes an action's content, so putting the evidence in the content makes the
// fingerprint cover it. Adding or changing evidence changes the text, and so voids approvals.
import { ok, type ActionIntent, type Evidence, type Handoff, type Result } from '@crossbones/core';
import { SUBMIT_ACTION_ID, rubric } from '../app.config';

const MARKER = '\n\nEvidence\n';

export interface EvidenceRowView {
  label: string;
  evidence: ReadonlyArray<Evidence>;
}

/** One short line for one evidence item: links by URL, files by name and SHA-256. */
export function evidenceText(e: Evidence): string {
  switch (e.type) {
    case 'link':
      return e.url ?? '';
    case 'file':
      return `${e.fileName ?? 'file'} sha256:${e.fileHash ?? ''}`;
    case 'test_result':
      return `${e.command ?? 'test'} exit ${e.exitCode ?? '?'}`;
    default:
      return `receipt ${e.receiptId ?? ''}`.trim();
  }
}

/** The comment, then one evidence line per rubric row. Timestamps are left out on purpose. */
export function buildSubmission(comment: string, rows: ReadonlyArray<EvidenceRowView>): string {
  const lines = rows.map(
    (r) =>
      `${r.label}: ${r.evidence.length === 0 ? 'none' : r.evidence.map(evidenceText).join('; ')}`
  );
  return `${comment}${MARKER}${lines.join('\n')}`;
}

/** The comment part of a submission text. A plain text without evidence is all comment. */
export function commentOf(content: string): string {
  const at = content.lastIndexOf(MARKER);
  return at < 0 ? content : content.slice(0, at);
}

/** Rubric rows in config order, each with the evidence its handoff holds now. */
export function submissionRows(handoffs: ReadonlyArray<Pick<Handoff, 'id' | 'evidence'>>) {
  return rubric.map((r) => ({
    label: r.label,
    evidence: handoffs.find((h) => h.id === r.id)?.evidence ?? [],
  }));
}

export interface SubmissionSnapshot {
  handoffs: ReadonlyArray<Pick<Handoff, 'id' | 'evidence'>>;
  actions: ReadonlyArray<Pick<ActionIntent, 'id' | 'content' | 'status'>>;
}

/**
 * GG-74. Brings the submission text in step with the evidence now on the handoffs.
 * `revise` is a human's reviseAction. Nothing is revised when the text already matches, or when
 * the action was executed.
 */
export async function syncSubmission(
  snap: SubmissionSnapshot,
  actionId: string,
  revise: (content: string) => Promise<Result<unknown>>,
  comment?: string
): Promise<Result<unknown>> {
  const action = snap.actions.find((a) => a.id === actionId);
  if (!action || action.status === 'executed') return ok(null);
  const next = buildSubmission(comment ?? commentOf(action.content), submissionRows(snap.handoffs));
  return next === action.content ? ok(null) : revise(next);
}

/**
 * GG-82. What the submission action should say given the evidence on the handoffs now: the
 * comment it holds, plus every row's evidence. The local server compares this with the action.
 */
export function expectedSubmission(
  action: Pick<ActionIntent, 'id' | 'content'>,
  handoffs: ReadonlyArray<Pick<Handoff, 'id' | 'evidence'>>
): string | undefined {
  if (action.id !== SUBMIT_ACTION_ID) return undefined;
  return buildSubmission(commentOf(action.content), submissionRows(handoffs));
}
