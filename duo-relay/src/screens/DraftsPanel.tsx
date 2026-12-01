// DUO-01 to DUO-05, DUO-35, DUO-38. Own drafts with withheld sentences, the Withheld list and the learned rules.
import { useState } from 'react';
import {
  checkDisclosureRules,
  splitSegments,
  type DisclosureRule,
  type Handoff,
  type Result,
  type WithheldRecord,
} from '@crossbones/core';
import {
  KeepBackButton,
  KeptBack,
  SelectionMode,
  StatusTag,
  handoffStatusLabel,
  type StatusTone,
  type WorkspaceSnapshot,
} from '@crossbones/ui';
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
  /** VIS-14. The draft in selection mode, and sentences picked after the first. */
  const [selecting, setSelecting] = useState<string | null>(null);
  const [queue, setQueue] = useState<Array<{ recipient: string; sentence: string }>>([]);
  const [error, setError] = useState<{ ruleId: string; message: string; hint?: string } | null>(
    null
  );
  const own = drafts.filter((d) => d.owner === viewer);
  const name = (id: string): string => names[id] ?? id;
  const keptFrom = keptCounts(withheld.filter((w) => w.owner === viewer)).map(
    ([r, n]) => `${n} ${n === 1 ? 'sentence' : 'sentences'} kept from ${name(r)}`
  );
  const myRules = disclosureRules.filter((r) => r.owner === viewer);

  /** VIS-14. After one picked sentence is saved or cancelled, the next one opens. */
  function nextQueued(): void {
    const [head, ...rest] = queue;
    setQueue(rest);
    if (head) mark(head.recipient, head.sentence);
  }

  /** VIS-08. The status color of a sent draft. */
  const toneOf = (state: string): StatusTone =>
    state === 'Done' ? 'done' : state === 'Declined' ? 'block' : 'wait';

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
    nextQueued();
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
          <article key={d.id} className="cb-card duo-draft" aria-label={`Draft ${d.summary}`}>
            <div className="cb-row cb-spread">
              <h3>{d.summary}</h3>
              <span className="duo-draft-status" data-testid="draft-status">
                {v.delivered ? (
                  <>
                    <StatusTag
                      tone={toneOf(v.delivered.state)}
                      label={handoffStatusLabel({
                        state: v.delivered.state,
                        viewerId: viewer,
                        fromId: v.delivered.fromPrincipal,
                        toId: v.delivered.toPrincipal,
                        names,
                        opened: opened.has(v.delivered.id),
                      })}
                    />{' '}
                    <span className="cb-muted">to {name(d.to)}</span>
                  </>
                ) : (
                  <>
                    <StatusTag tone="neutral" label="Draft, not sent" />{' '}
                    <span className="cb-muted">to {name(d.to)}</span>
                  </>
                )}
              </span>
            </div>
            {selecting === d.id ? (
              <SelectionMode
                sentences={v.segments.filter((s) => !s.struck).map((s) => s.text.trim())}
                recipientName={name(d.to)}
                onCancel={() => setSelecting(null)}
                onConfirm={(picked) => {
                  setSelecting(null);
                  const [first, ...rest] = picked;
                  if (first) mark(d.to, first);
                  setQueue(rest.map((sentence) => ({ recipient: d.to, sentence })));
                }}
              />
            ) : (
              <p>
                {v.segments.map((s, i) => (
                  <span key={i}>
                    {!s.struck &&
                    marking?.sentence === s.text.trim() &&
                    marking.recipient === d.to ? (
                      <span data-testid="held-back-sentence">
                        <KeptBack>{s.text.trim()}</KeptBack>
                      </span>
                    ) : s.struck ? (
                      <span data-testid="withheld-sentence">
                        <KeptBack>{s.text.trim()}</KeptBack>
                      </span>
                    ) : (
                      <span data-testid="sentence">{s.text.trim()}</span>
                    )}{' '}
                  </span>
                ))}
              </p>
            )}
            {lastStruck >= 0 ? (
              <p className="duo-withheld-note cb-muted" data-testid="withheld-chip">
                {`${v.sent ? 'Not sent to' : 'Will not be sent to'} ${name(d.to)} · ${v.count} ${v.count === 1 ? 'sentence' : 'sentences'} · rule: ${v.phrases.map((x) => shortText(x)).join(', ')}`}
              </p>
            ) : null}
            {selecting !== d.id &&
            (v.segments.some((s) => !s.struck) ||
              (!v.sent && props.sendDraftId === d.id && props.onSend)) ? (
              <div className="duo-draft-actions">
                {v.segments.some((s) => !s.struck) ? (
                  <KeepBackButton onClick={() => setSelecting(d.id)} />
                ) : null}
                {!v.sent && props.sendDraftId === d.id && props.onSend ? (
                  <button type="button" className="cb-btn cb-btn-primary" onClick={props.onSend}>
                    Send to {name(d.to)}
                  </button>
                ) : null}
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
              nextQueued();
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

      <section id="duo-rules" aria-label="Learned rules">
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
