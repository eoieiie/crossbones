// DUO-01 to DUO-05, DUO-35, DUO-38. Own drafts with withheld sentences, the Withheld list and the learned rules.
import { useId, useState } from 'react';
import {
  checkDisclosureRules,
  splitSegments,
  type DisclosureRule,
  type Handoff,
  type Result,
  type WithheldRecord,
} from '@crossbones/core';
import { handoffStatusLabel, type WorkspaceSnapshot } from '@crossbones/ui';
import type { Draft } from '../../demo/seed';
import { GuardBadge } from '../GuardBadge';
import { relationshipRules } from '../../app.config';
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
  /** DUO-61. True at 900 px and wider: the control shows its text too. */
  wide?: boolean | undefined;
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

/** DUO-59. How many sentences the viewer's AI kept back, per recipient. */
function keptCounts(items: WithheldRecord[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const w of items) counts.set(w.recipient, (counts.get(w.recipient) ?? 0) + 1);
  return [...counts];
}

function KeepIcon() {
  return (
    <svg
      className="duo-icon"
      aria-hidden="true"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <path d="M2 9s2.6-4.5 7-4.5S16 9 16 9s-2.6 4.5-7 4.5S2 9 2 9z" />
      <circle cx="9" cy="9" r="2" />
      <path d="M3 15L15 3" />
    </svg>
  );
}

/** DUO-61. The control is always visible: icon and text when wide, the icon alone below 900 px. */
function Sentence({
  text,
  to,
  wide,
  onKeep,
}: {
  text: string;
  to: string;
  wide: boolean;
  onKeep: (sentence: string) => void;
}) {
  const id = useId();
  const label = `Keep from ${to}`;
  return (
    <span className="duo-sentence" data-testid="sentence">
      <span id={id}>{text.trim()}</span>{' '}
      <button
        type="button"
        className="cb-btn duo-keep"
        aria-label={label}
        aria-describedby={id}
        title={label}
        onClick={() => onKeep(text.trim())}
      >
        <KeepIcon />
        {wide ? <span>{label}</span> : null}
      </button>
    </span>
  );
}

/** DUO-62. The first rule that matches a seeded relationship rule was learned before the story. */
function isSeeded(
  owner: string,
  recipient: string,
  rules: Array<{ phrase: string }>,
  index: number
): boolean {
  const phrase = rules[index]?.phrase;
  const first = rules.findIndex((x) => x.phrase === phrase);
  return (
    first === index &&
    relationshipRules.some(
      (r) => r.owner === owner && r.recipient === recipient && r.phrase === phrase
    )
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
  const keptFrom = keptCounts(withheld.filter((w) => w.owner === viewer)).map(
    ([r, n]) => `${n} ${n === 1 ? 'sentence' : 'sentences'} kept from ${name(r)}`
  );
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
      {keptFrom.length > 0 ? (
        <p className="cb-muted duo-kept" data-testid="withheld-count">
          {keptFrom.join(' · ')}
        </p>
      ) : null}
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
                  {!s.struck &&
                  marking?.sentence === s.text.trim() &&
                  marking.recipient === d.to ? (
                    <>
                      <s className="duo-struck" data-testid="held-back-sentence">
                        {s.text.trim()}
                      </s>{' '}
                    </>
                  ) : s.struck ? (
                    <>
                      <s className="duo-struck" data-testid="withheld-sentence">
                        {s.text.trim()}
                      </s>{' '}
                    </>
                  ) : (
                    <Sentence
                      text={s.text}
                      to={name(d.to)}
                      wide={props.wide ?? true}
                      onKeep={(x) => mark(d.to, x)}
                    />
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

      <section aria-label="Learned rules">
        <h3>Rules</h3>
        {myRules.length === 0 ? <p className="cb-muted">No rules yet.</p> : null}
        <ul className="cb-list">
          {myRules.flatMap((r) =>
            r.rules.map((rule, i) => (
              <li key={`${r.recipient}-${i}`} data-testid="rule-line" title={rule.phrase}>
                {name(r.owner)} → {name(r.recipient)} · {shortText(rule.phrase)}
                {isSeeded(r.owner, r.recipient, r.rules, i)
                  ? ' · learned earlier from one correction'
                  : ''}
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}
