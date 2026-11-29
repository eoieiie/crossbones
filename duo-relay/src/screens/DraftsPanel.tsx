// DUO-01 to DUO-05. Own drafts with withheld sentences, the Withheld list and the learned rules.
import { useId, useState, type FocusEvent } from 'react';
import {
  checkDisclosureRules,
  splitSegments,
  type DisclosureRule,
  type Handoff,
  type Result,
  type WithheldRecord,
} from '@crossbones/core';
import { RuleBadge, type WorkspaceSnapshot } from '@crossbones/ui';
import type { Draft } from '../../demo/seed';
import { GuardBadge } from '../GuardBadge';

export interface DraftsPanelProps {
  viewer: string;
  names: Record<string, string>;
  drafts: Draft[];
  handoffs: Handoff[];
  withheld: WithheldRecord[];
  disclosureRules: WorkspaceSnapshot['disclosureRules'];
  onDontSend: (recipientId: string, phrase: string) => Promise<Result<{ phrase: string }>>;
}

interface DraftView {
  sent: boolean;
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
  const [learned, setLearned] = useState<string | null>(null);
  const [error, setError] = useState<{ ruleId: string; message: string; hint?: string } | null>(
    null
  );
  const own = drafts.filter((d) => d.owner === viewer);
  const name = (id: string): string => names[id] ?? id;
  const myWithheld = withheld.filter((w) => w.owner === viewer);
  const myRules = disclosureRules.filter((r) => r.owner === viewer);

  async function learn(recipient: string, sentence: string): Promise<void> {
    const r = await onDontSend(recipient, sentence);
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
              <span className="cb-muted">
                {v.sent ? 'Delivered' : 'Draft'} · to {name(d.to)}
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
                    <Sentence
                      text={s.text}
                      to={name(d.to)}
                      onDontSend={(x) => void learn(d.to, x)}
                    />
                  )}
                  {i === lastStruck ? (
                    <span className="cb-chip" data-testid="withheld-chip">
                      {`Not sent to ${name(d.to)} · ${v.count} ${v.count === 1 ? 'sentence' : 'sentences'} · rule: ${v.phrases.join(', ')}`}
                    </span>
                  ) : null}
                </span>
              ))}
            </p>
          </article>
        );
      })}
      {learned ? (
        <p role="status" className="duo-learned">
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
                <RuleBadge ruleId="PRIV-19" />
                <span className="duo-struck">{w.sentence}</span>
              </div>
              <span className="cb-muted">
                Not sent to {name(w.recipient)} · rule: {w.phrase}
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
              <li key={`${r.recipient}-${i}`} data-testid="rule-line">
                {name(r.owner)} → {name(r.recipient)} · {rule.phrase}
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}
