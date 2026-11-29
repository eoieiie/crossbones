// DUO-12, DUO-14, DUO-39. One card per handoff; the detail shows the full body and the evidence list.
import type { Evidence, Handoff, LedgerEvent } from '@crossbones/core';
import {
  FingerprintChip,
  RuleBadge,
  StatusDot,
  StoryHint,
  displayText,
  evidenceOrigin,
  fingerprintKind,
  handoffStatusLabel,
  ruleLabel,
} from '@crossbones/ui';
import type { BlockedAttempt, GuardHit } from '../../demo/story';
import { Receipt } from '../Receipt';
import { labels } from '../../app.config';

/** DUO-52. A message a guard stopped, shown beside the corrected one. */
export interface BlockedCard {
  hit: GuardHit;
  attempt: BlockedAttempt;
}

export interface ThreadProps {
  /** Person id of the viewer: status words are written from their side (DUO-48). */
  viewer: string;
  /** Handoff ids whose text the recipient's AI has started to read. */
  opened: Set<string>;
  /** Messages stopped during the last step. Only their sender sees them. */
  blocked?: BlockedCard[];
  handoffs: Handoff[];
  names: Record<string, string>;
  /** Actor id that created each handoff, from the ledger. */
  createdBy: Record<string, string>;
  /** The ledger, to tell who added each piece of evidence (DUO-76). */
  events?: LedgerEvent[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function SenderIcon({ agent }: { agent: boolean }) {
  return (
    <svg
      className="duo-icon"
      role="img"
      aria-label={agent ? 'Agent' : 'Human'}
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      {agent ? (
        <>
          <rect x="3" y="5" width="12" height="9" rx="2" />
          <circle cx="7" cy="9.5" r="1" fill="currentColor" />
          <circle cx="11" cy="9.5" r="1" fill="currentColor" />
          <path d="M9 5V2.5" />
        </>
      ) : (
        <>
          <circle cx="9" cy="6" r="3" />
          <path d="M3 15c0-3 2.7-4.5 6-4.5s6 1.5 6 4.5" />
        </>
      )}
    </svg>
  );
}

const EVIDENCE_WORD: Record<string, string> = {
  link: 'Link',
  file: 'File',
  test_result: 'Test result',
};

/** EVID-02 covers link, file and test result; EVID-07 covers connector receipts. */
function evidenceRule(e: Evidence): string {
  return e.type === 'connector_receipt' ? 'EVID-07' : 'EVID-02';
}

function EvidenceItem({
  e,
  handoffId,
  events,
  names,
}: {
  e: Evidence;
  handoffId: string;
  events: LedgerEvent[];
  names: Record<string, string>;
}) {
  if (e.type === 'connector_receipt') return <Receipt receiptId={e.receiptId ?? ''} />;
  const origin = evidenceOrigin(events, handoffId, e, names);
  const detail =
    e.type === 'link'
      ? (e.url ?? '')
      : e.type === 'file'
        ? (e.fileName ?? '')
        : `${e.command ?? ''} (exit ${e.exitCode ?? '?'})`;
  return (
    <span className="cb-row">
      <RuleBadge ruleId={evidenceRule(e)} label={EVIDENCE_WORD[e.type] ?? e.type} />
      <span className="cb-muted">{detail}</span>
      {e.type === 'file' && e.fileHash ? (
        <FingerprintChip kind="file" fingerprint={e.fileHash.slice(0, 8)} />
      ) : null}
      {origin ? (
        <span
          className="cb-muted"
          data-testid={origin.byAgent ? 'agent-reported' : 'added-by'}
          title={
            origin.byAgent
              ? 'Stated by the agent, not checked by Crossbones'
              : 'Added by a person, not checked by Crossbones'
          }
        >
          {origin.label}
        </span>
      ) : null}
    </span>
  );
}

export function Thread({
  viewer,
  opened,
  blocked = [],
  handoffs,
  names,
  createdBy,
  events = [],
  selectedId,
  onSelect,
}: ThreadProps) {
  const sorted = [...handoffs].sort((a, b) => a.createdAt - b.createdAt);
  const name = (id: string): string => names[id] ?? id;
  const selected = sorted.find((h) => h.id === selectedId) ?? sorted.at(-1);
  const status = (h: Handoff): string =>
    handoffStatusLabel({
      state: h.state,
      viewerId: viewer,
      fromId: h.fromPrincipal,
      toId: h.toPrincipal,
      names,
      opened: opened.has(h.id),
    });
  // DUO-52: only the sender sees what was stopped, so a masked phone number never reaches the other side.
  const stopped = blocked.filter((b) => b.attempt.from === viewer);
  return (
    <div>
      {sorted.length === 0 ? <p className="cb-muted">{labels.empty.thread}</p> : null}
      <ul className="cb-list" aria-label="Relay thread">
        {sorted.map((h) => (
          <li key={h.id} data-focus-key={`handoff:${h.id}`}>
            {stopped
              .filter((b) => b.attempt.summary === h.summary)
              .map((b, i) => (
                <article
                  key={i}
                  className="cb-card duo-blocked"
                  aria-label={`Blocked ${b.attempt.summary}`}
                  data-testid="blocked-card"
                >
                  <div className="cb-row cb-spread">
                    <RuleBadge
                      ruleId={b.hit.ruleId}
                      title={b.hit.hint ?? b.hit.message}
                      tone="protected"
                    />
                    <span className="cb-muted">Not delivered</span>
                  </div>
                  <span style={{ display: 'block', fontWeight: 600 }}>{b.attempt.summary}</span>
                  {/^(META|CLAIM)-/.test(b.hit.ruleId) ? (
                    <s className="duo-struck">{b.attempt.body}</s>
                  ) : (
                    <span className="cb-muted">
                      {ruleLabel(b.hit.ruleId)}: {b.hit.message}
                    </span>
                  )}
                  <span className="cb-muted">
                    {name(b.attempt.from)} → {name(b.attempt.to)} · the corrected message is below
                  </span>
                </article>
              ))}
            <button
              type="button"
              className={`cb-card cb-btn cb-btn-wide${h.id === selected?.id ? ' duo-card-open' : ''}`}
              aria-pressed={h.id === selected?.id}
              onClick={() => onSelect(h.id)}
            >
              <span className="cb-row cb-spread">
                <span className="cb-row">
                  <SenderIcon agent={(createdBy[h.id] ?? '').endsWith('-agent')} />
                  <StatusDot state={h.state} label={status(h)} />
                </span>
                <FingerprintChip kind={fingerprintKind(h.state)} fingerprint={h.fingerprint} />
              </span>
              <span style={{ display: 'block', fontWeight: 600 }}>{h.summary}</span>
              <span className="cb-muted">
                {name(h.fromPrincipal)} → {name(h.toPrincipal)}
              </span>
            </button>
            <StoryHint focusKey={`handoff:${h.id}`} />
            {h.id === selected?.id ? (
              <article className="cb-card duo-detail" aria-label="Handoff detail">
                <pre className="cb-body" data-testid="handoff-body">
                  {displayText(h.body)}
                </pre>
                <h3>Evidence</h3>
                {h.evidence.length === 0 ? <p className="cb-muted">No evidence.</p> : null}
                <ul className="cb-list" aria-label="Evidence">
                  {h.evidence.map((e, i) => (
                    <li key={i}>
                      <EvidenceItem e={e} handoffId={h.id} events={events} names={names} />
                    </li>
                  ))}
                </ul>
              </article>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
