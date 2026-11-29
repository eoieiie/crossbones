// GG-08, GG-10 to GG-14, GG-16, GG-23, GG-27. The rubric rows with owner, evidence and status.
import { useState } from 'react';
import type { AppConfig, CrossbonesError, Evidence, Handoff, Result } from '@crossbones/core';
import { ErrorLine, FingerprintChip, RuleBadge, StatusDot } from '@crossbones/ui';
import type { RubricRow } from '../../app.config';
import { evidenceLabel } from '../evidence-label';
import { commentParts, rewriteView } from '../meta-view';

export interface CommentView {
  rowId: string;
  text: string;
  hash: string;
}

export interface RubricBoardProps {
  rubric: RubricRow[];
  handoffs: Handoff[];
  names: Record<string, string>;
  /** The current Submission comment, taken from the submission bundle. */
  comment: CommentView | null;
  metaPhrases: AppConfig['metaLanguagePhrases'];
  /** META-05: rewrite attempts recorded for the comment. */
  rewrites: number;
  /** META-07: the reason of a human decision recorded for the current comment, if any. */
  decision?: string | undefined;
  /** GG-27: the receipt ID after submission. */
  receiptId?: string | undefined;
  /** GG-12: a rejected completion claim. */
  rejection?: CrossbonesError | null;
  /** Hidden when absent (local mode has no scripted agent). */
  onRewrite?: (() => Promise<Result<unknown>>) | undefined;
  onAddEvidence: (handoffId: string, url: string) => Promise<Result<unknown>>;
  onDecide: (reason: string) => Promise<Result<unknown>>;
  onEditComment: (text: string) => Promise<Result<unknown>>;
}

function EvidenceChip({ e }: { e: Evidence }) {
  const l = evidenceLabel(e);
  return (
    <li className="gg-evidence">
      <span className="gg-kind">{l.kind}</span>
      <span className="gg-trunc" title={l.title}>
        {l.text}
      </span>
      {l.fingerprint ? <FingerprintChip fingerprint={l.fingerprint} /> : null}
    </li>
  );
}

function AddEvidence({
  label,
  onAdd,
}: {
  label: string;
  onAdd: (url: string) => Promise<Result<unknown>>;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState<CrossbonesError | null>(null);
  async function submit(): Promise<void> {
    const r = await onAdd(url);
    setError(r.ok ? null : r.error);
    if (r.ok) setUrl('');
  }
  return (
    <div className="gg-form">
      <div className="cb-row">
        <input
          className="cb-input gg-grow"
          type="url"
          aria-label={`Evidence link for ${label}`}
          placeholder="https://"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button
          type="button"
          className="cb-btn"
          aria-label={`Add link for ${label}`}
          onClick={() => void submit()}
        >
          Add link
        </button>
      </div>
      {error ? <ErrorLine error={error} /> : null}
    </div>
  );
}

function CommentBody({
  comment,
  phrases,
  rewrites,
  decision,
  onRewrite,
  onDecide,
  onEditComment,
}: {
  comment: CommentView;
  phrases: AppConfig['metaLanguagePhrases'];
  rewrites: number;
  decision?: string | undefined;
  onRewrite?: (() => Promise<Result<unknown>>) | undefined;
  onDecide: (reason: string) => Promise<Result<unknown>>;
  onEditComment: (text: string) => Promise<Result<unknown>>;
}) {
  const parts = commentParts(comment.text, phrases);
  const flagged = parts.find((p) => p.flaggedBy);
  const view = rewriteView(rewrites, Boolean(flagged) && decision === undefined);
  const [reason, setReason] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.text);
  const [error, setError] = useState<CrossbonesError | null>(null);

  async function run(p: Promise<Result<unknown>>, done?: () => void): Promise<void> {
    const r = await p;
    setError(r.ok ? null : r.error);
    if (r.ok) done?.();
  }

  return (
    <>
      <p className="gg-comment" aria-label="Submission comment text">
        {parts.map((p, i) =>
          p.flaggedBy ? (
            <mark key={i} className="gg-flag">
              {p.text}
            </mark>
          ) : (
            <span key={i}>{p.text}</span>
          )
        )}
      </p>
      {flagged?.flaggedBy ? (
        <div className="gg-chips">
          <RuleBadge ruleId={flagged.flaggedBy} title="Meta-language in the comment" />
          {decision === undefined ? (
            <span className="gg-note">
              Rewrite {view.shown} of {view.max}
            </span>
          ) : (
            <span className="gg-note" title={decision}>
              Allowed by human decision
            </span>
          )}
        </div>
      ) : null}
      {flagged && decision === undefined && !view.needsHuman && onRewrite ? (
        <div className="cb-row">
          <button type="button" className="cb-btn" onClick={() => void run(onRewrite())}>
            Ask agent to rewrite
          </button>
        </div>
      ) : null}
      {view.needsHuman ? (
        <div className="gg-form" role="group" aria-label="Human decision">
          <div className="cb-row">
            <input
              className="cb-input gg-grow"
              aria-label="Reason for the decision"
              placeholder="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <button
              type="button"
              className="cb-btn"
              onClick={() => void run(onDecide(reason), () => setReason(''))}
            >
              Allow with reason
            </button>
          </div>
        </div>
      ) : null}
      {editing ? (
        <div className="gg-form">
          <textarea
            className="cb-input"
            aria-label="Edit comment text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="cb-row">
            <button
              type="button"
              className="cb-btn cb-btn-primary"
              onClick={() => void run(onEditComment(draft), () => setEditing(false))}
            >
              Save edit
            </button>
            <button type="button" className="cb-btn" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="cb-row">
          <button
            type="button"
            className="cb-btn"
            onClick={() => {
              setDraft(comment.text);
              setEditing(true);
            }}
          >
            Edit comment
          </button>
        </div>
      )}
      {error ? <ErrorLine error={error} /> : null}
    </>
  );
}

export function RubricBoard(props: RubricBoardProps) {
  const { rubric, handoffs, names, comment, receiptId, rejection } = props;
  return (
    <section className="gg-board" aria-label="Rubric board">
      <h2>Rubric board</h2>
      {rejection ? (
        <div className="gg-rejection">
          <ErrorLine error={rejection} />
        </div>
      ) : null}
      <ul className="cb-list gg-rows">
        {/* GG-51: the submission comment comes first, so the first scene shows it without scrolling. */}
        {[...rubric]
          .sort((a, b) => Number(b.id === comment?.rowId) - Number(a.id === comment?.rowId))
          .map((row) => {
            const h = handoffs.find((x) => x.id === row.id);
            const evidence = h?.evidence ?? [];
            const isComment = comment !== null && row.id === comment.rowId;
            return (
              <li key={row.id}>
                <article className="cb-card gg-row" aria-label={`Rubric ${row.label}`}>
                  <div className="cb-row cb-spread">
                    <h3 className="gg-trunc" title={row.label}>
                      {row.label}
                    </h3>
                    {h ? <StatusDot state={h.state} /> : null}
                  </div>
                  <p className="cb-muted gg-owner">Owner {names[row.owner] ?? row.owner}</p>
                  {isComment && comment ? (
                    <CommentBody
                      comment={comment}
                      phrases={props.metaPhrases}
                      rewrites={props.rewrites}
                      decision={props.decision}
                      onRewrite={props.onRewrite}
                      onDecide={props.onDecide}
                      onEditComment={props.onEditComment}
                    />
                  ) : null}
                  {evidence.length > 0 || (isComment && receiptId) ? (
                    <ul
                      className="cb-list gg-evidence-list"
                      aria-label={`Evidence for ${row.label}`}
                    >
                      {evidence.map((e, i) => (
                        <EvidenceChip key={i} e={e} />
                      ))}
                      {isComment && receiptId ? (
                        <li className="gg-evidence">
                          <span className="gg-kind">Receipt</span>
                          <span className="gg-trunc" title={receiptId}>
                            {receiptId}
                          </span>
                          <RuleBadge ruleId="EVID-07" title="Connector receipt" />
                        </li>
                      ) : null}
                    </ul>
                  ) : (
                    <>
                      <div className="gg-chips">
                        <RuleBadge
                          ruleId="EVID-01"
                          title="No evidence item, so this is not counted"
                        />
                        <span className="gg-note">Not counted</span>
                      </div>
                      <AddEvidence
                        label={row.label}
                        onAdd={(url) => props.onAddEvidence(row.id, url)}
                      />
                    </>
                  )}
                </article>
              </li>
            );
          })}
      </ul>
    </section>
  );
}
