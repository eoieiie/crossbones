// DUO-01 to DUO-05, DUO-35, DUO-38. Own drafts with withheld sentences, the Withheld list and the learned rules.
import { useId, useState, type FocusEvent } from 'react';
import {
  checkDisclosureRules,
  splitSegments,
  type DisclosureRule,
  type Handoff,
  type Result,
  type WithheldRecord,
} from '@crossbones/core';
import { RuleBadge, handoffStatusLabel, type WorkspaceSnapshot } from '@crossbones/ui';
import type { Draft } from '../../demo/seed';
import { GuardBadge } from '../GuardBadge';
import { SAVE_FAILED_RULE } from '../save-failed';
import { checkPhrase, shortText, suggestPhrase } from '../phrase';

export interface DraftsPanelProps {
  viewer: string;
  names: Record<string, string>;
  drafts: Draft[];
  handoffs: Handoff[];
  withheld: WithheldRecord[];
  disclosureRules: WorkspaceSnapshot['disclosureRules'];
  onDontSend: (recipientId: string, phrase: string) => Promise<Result<{ phrase: string }>>;
  /** Handoff ids whose text the recipient's AI has started to read. */
  opened?: Set<string>;
  /** DUO-49. The draft the Send button sends. Absent when nothing can be sent now. */
  sendDraftId?: string | undefined;
  onSend?: (() => void) | undefined;
}

interface DraftView {
  sent: boolean;
  /** The delivered handoff, when there is one. */
  delivered?: Handoff | undefined;
  segments: Array<{ text: string; struck: boolean }>;
  phrases: string[];
  count: number;
}

/** A sent draft shows what core withheld from that delivery; an unsent draft is previewed by core. */
function viewDraft(
  d: Draft,
  handoffs: Handoff[],
  withheld: WithheldRecord[],
  rules: WorkspaceSnapshot['disclosureRules']
): DraftView {
  const delivered = handoffs.find(
    (h) => h.fromPrincipal === d.owner && h.toPrincipal === d.to && h.summary === d.summary
  );
  let sentences: string[];
  let phrases: string[];
  if (delivered) {
    const own = withheld.filter(
      (w) => w.owner === d.owner && w.recipient === d.to && w.timestamp === delivered.createdAt
    );
    sentences = own.map((w) => w.sentence);
    phrases = own.map((w) => w.phrase);
  } else {
    const byRecipient = new Map<string, DisclosureRule[]>();
    for (const r of rules) if (r.owner === d.owner) byRecipient.set(r.recipient, r.rules);
    const preview = checkDisclosureRules(d.text, byRecipient, d.to);
    sentences = preview.withheldPassages.map((p) => p.sentence);
    phrases = preview.withheldPassages.map((p) => p.matchedRule.phrase);
  }
  const set = new Set(sentences);
  return {
    sent: delivered !== undefined,
    delivered,
    segments: splitSegments(d.text).map((s) => ({ text: s.text, struck: set.has(s.text.trim()) })),
    phrases: [...new Set(phrases)],
    count: sentences.length,
  };
}

function Sentence({
  text,
  to,
  onDontSend,
}: {
  text: string;
  to: string;
  onDontSend: (sentence: string) => void;
}) {
  const [active, setActive] = useState(false);
  const id = useId();
  const leave = (e: FocusEvent<HTMLElement>): void => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setActive(false);
  };
  return (
    <span
      className="duo-sentence"
      tabIndex={0}
      data-testid="sentence"
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={leave}
    >
      <span id={id}>{text.trim()}</span>{' '}
      {active ? (
        <button
          type="button"
          className="cb-btn duo-control"
          aria-describedby={id}
          onClick={() => onDontSend(text.trim())}
        >
          {`Don't send this to ${to}`}
        </button>
      ) : null}
    </span>
  );
}

export function DraftsPanel(props: DraftsPanelProps) {
  const { viewer, names, drafts, handoffs, withheld, disclosureRules, onDontSend } = props;
  const opened = props.opened ?? new Set<string>();
  const [learned, setLearned] = useState<string | null>(null);
  const [marking, setMarking] = useState<{
    recipient: string;
    sentence: string;
    phrase: string;
  } | null>(null);
  const [phraseError, setPhraseError] = useState<string | null>(null);
  const [error, setError] = useState<{ ruleId: string; message: string; hint?: string } | null>(
    null
  );
  const own = drafts.filter((d) => d.owner === viewer);
  const name = (id: string): string => names[id] ?? id;
  const myWithheld = withheld.filter((w) => w.owner === viewer);
  const myRules = disclosureRules.filter((r) => r.owner === viewer);

  function mark(recipient: string, sentence: string): void {
    setMarking({ recipient, sentence, phrase: suggestPhrase(sentence) });
    setPhraseError(null);
    setLearned(null);
  }

  async function learn(): Promise<void> {
    if (!marking) return;
    const phrase = marking.phrase.trim();
    const problem = checkPhrase(marking.sentence, phrase);
    if (problem) {
      setPhraseError(problem);
      return;
    }
    const recipient = marking.recipient;
    const r = await onDontSend(recipient, phrase);
    setMarking(null);
    setPhraseError(null);
    // A storage failure is announced once by the app (STOR-01), not here.
    if (!r.ok && r.error.ruleId === SAVE_FAILED_RULE) return;
    if (r.ok) {
      setError(null);
      setLearned(`Learned: ${name(viewer)} → ${name(recipient)} · ${r.value.phrase}`);
    } else {
      setLearned(null);
      setError(r.error);
    }
  }

  return (
    <div>
      {own.length === 0 ? <p className="cb-muted">No drafts.</p> : null}
      {own.map((d) => {
        const v = viewDraft(d, handoffs, withheld, disclosureRules);
        const lastStruck = v.segments.map((s) => s.struck).lastIndexOf(true);
        return (
          <article key={d.id} className="cb-card" aria-label={`Draft ${d.summary}`}>
            <div className="cb-row cb-spread">
              <h3>{d.summary}</h3>
              <span className="cb-muted" data-testid="draft-status">
                {v.delivered
                  ? `${handoffStatusLabel({
                      state: v.delivered.state,
                      viewerId: viewer,
                      fromId: v.delivered.fromPrincipal,
                      toId: v.delivered.toPrincipal,
                      names,
                      opened: opened.has(v.delivered.id),
                    })} · to ${name(d.to)}`
                  : `Draft, not sent · to ${name(d.to)}`}
              </span>
            </div>
            <p>
              {v.segments.map((s, i) => (
                <span key={i}>
                  {s.struck ? (
                    <>
                      <s className="duo-struck" data-testid="withheld-sentence">
                        {s.text.trim()}
                      </s>{' '}
                    </>
                  ) : (
                    <Sentence text={s.text} to={name(d.to)} onDontSend={(x) => mark(d.to, x)} />
                  )}
                </span>
              ))}
            </p>
            {lastStruck >= 0 ? (
              <p className="duo-withheld-note">
                <span
                  className="cb-chip duo-plain"
                  data-testid="withheld-chip"
                  title={`Rule: ${v.phrases.join(', ')}`}
                >
                  {`${v.sent ? 'Not sent to' : 'Will not be sent to'} ${name(d.to)} · ${v.count} ${v.count === 1 ? 'sentence' : 'sentences'} · rule: ${v.phrases.map((x) => shortText(x)).join(', ')}`}
                </span>
              </p>
            ) : null}
            {!v.sent && props.sendDraftId === d.id && props.onSend ? (
              <div className="cb-row">
                <button type="button" className="cb-btn cb-btn-primary" onClick={props.onSend}>
                  Send
                </button>
                <span className="cb-muted">to {name(d.to)}</span>
              </div>
            ) : null}
          </article>
        );
      })}
      {marking ? (
        <form
          className="cb-card duo-phrase-form"
          aria-label="Confirm rule"
          onSubmit={(e) => {
            e.preventDefault();
            void learn();
          }}
        >
          <label className="cb-row">
            <span>{`Hold back from ${name(marking.recipient)} when it mentions`}</span>
            <input
              className="cb-input"
              value={marking.phrase}
              autoFocus
              aria-invalid={phraseError !== null}
              onChange={(e) => setMarking({ ...marking, phrase: e.target.value })}
            />
          </label>
          <button type="submit" className="cb-btn cb-btn-primary">
            Save rule
          </button>
          <button
            type="button"
            className="cb-btn"
            onClick={() => {
              setMarking(null);
              setPhraseError(null);
            }}
          >
            Cancel
          </button>
          {phraseError ? (
            <p className="duo-guard" role="alert" aria-live="polite">
              {phraseError}
            </p>
          ) : null}
        </form>
      ) : null}
      {learned ? (
        <p role="status" aria-live="polite" className="duo-learned">
          {learned}
        </p>
      ) : null}
      {error ? <GuardBadge error={error} /> : null}

      <section aria-label="Withheld list">
        <h3>Withheld list</h3>
        {myWithheld.length === 0 ? <p className="cb-muted">Nothing withheld.</p> : null}
        <ul className="cb-list">
          {myWithheld.map((w, i) => (
            <li key={i} className="cb-card">
              <div className="cb-row">
                <RuleBadge ruleId="PRIV-19" recipient={name(w.recipient)} />
                <span className="duo-struck">{w.sentence}</span>
              </div>
              <span className="cb-muted" title={w.phrase}>
                Rule: {shortText(w.phrase)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Learned rules">
        <h3>Rules</h3>
        {myRules.length === 0 ? <p className="cb-muted">No rules yet.</p> : null}
        <ul className="cb-list">
          {myRules.flatMap((r) =>
            r.rules.map((rule, i) => (
              <li key={`${r.recipient}-${i}`} data-testid="rule-line" title={rule.phrase}>
                {name(r.owner)} → {name(r.recipient)} · {shortText(rule.phrase)}
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}
