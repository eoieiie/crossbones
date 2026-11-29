// DUO-12, DUO-14, DUO-39. One card per handoff; the detail shows the full body and the evidence list.
import type { Evidence, Handoff } from '@crossbones/core';
import { FingerprintChip, RuleBadge, StatusDot } from '@crossbones/ui';
import { Receipt } from '../Receipt';

export interface ThreadProps {
  handoffs: Handoff[];
  names: Record<string, string>;
  /** Actor id that created each handoff, from the ledger. */
  createdBy: Record<string, string>;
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

/** EVID-02 covers link, file and test result; EVID-07 covers connector receipts. */
function evidenceRule(e: Evidence): string {
  return e.type === 'connector_receipt' ? 'EVID-07' : 'EVID-02';
}

function EvidenceItem({ e }: { e: Evidence }) {
  if (e.type === 'connector_receipt') return <Receipt receiptId={e.receiptId ?? ''} />;
  const detail =
    e.type === 'link'
      ? (e.url ?? '')
      : e.type === 'file'
        ? `${e.fileName ?? ''} ${e.fileHash ?? ''}`
        : `${e.command ?? ''} (exit ${e.exitCode ?? '?'})`;
  return (
    <span className="cb-row">
      <RuleBadge ruleId={evidenceRule(e)} />
      <span>{e.type}</span>
      <span className="cb-muted">{detail}</span>
    </span>
  );
}

export function Thread({ handoffs, names, createdBy, selectedId, onSelect }: ThreadProps) {
  const sorted = [...handoffs].sort((a, b) => a.createdAt - b.createdAt);
  const name = (id: string): string => names[id] ?? id;
  const selected = sorted.find((h) => h.id === selectedId) ?? sorted.at(-1);
  return (
    <div>
      {sorted.length === 0 ? <p className="cb-muted">No handoffs.</p> : null}
      <ul className="cb-list" aria-label="Relay thread">
        {sorted.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              className={`cb-card cb-btn cb-btn-wide${h.id === selected?.id ? ' duo-card-open' : ''}`}
              aria-pressed={h.id === selected?.id}
              onClick={() => onSelect(h.id)}
            >
              <span className="cb-row cb-spread">
                <span className="cb-row">
                  <SenderIcon agent={(createdBy[h.id] ?? '').endsWith('-agent')} />
                  <StatusDot state={h.state} />
                </span>
                <FingerprintChip fingerprint={h.fingerprint} />
              </span>
              <span style={{ display: 'block', fontWeight: 600 }}>{h.summary}</span>
              <span className="cb-muted">
                {name(h.fromPrincipal)} → {name(h.toPrincipal)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {selected ? (
        <article className="cb-card duo-detail" aria-label="Handoff detail">
          <h3 className="duo-selected">Selected</h3>
          <div className="cb-row cb-spread">
            <StatusDot state={selected.state} />
            <FingerprintChip fingerprint={selected.fingerprint} />
          </div>
          <h3>{selected.summary}</h3>
          <pre className="cb-body" data-testid="handoff-body">
            {selected.body}
          </pre>
          <h3>Evidence</h3>
          {selected.evidence.length === 0 ? <p className="cb-muted">No evidence.</p> : null}
          <ul className="cb-list" aria-label="Evidence">
            {selected.evidence.map((e, i) => (
              <li key={i}>
                <EvidenceItem e={e} />
              </li>
            ))}
          </ul>
        </article>
      ) : null}
    </div>
  );
}
