// TEXT rules: content hashing and the summary/body separation. Hashing is injected.
import type { Hasher } from './interfaces';
import type { Handoff, HandoffState } from './types';

export interface ContentHash {
  /** SHA-256 hex of the body */
  bodyHash: string;
  /** First 8 hex chars of bodyHash */
  fingerprint: string;
}

/** TEXT-02, TEXT-03, TEXT-14. Hashes the body only; a summary is never an input. */
export function hashContent(body: string, hasher: Hasher): ContentHash {
  const bodyHash = hasher.hash(body);
  return { bodyHash, fingerprint: bodyHash.slice(0, 8) };
}

/** TEXT-12. A handoff without its body, body hash or fingerprint. */
export interface HandoffSummary {
  id: string;
  state: HandoffState;
  fromPrincipal: string;
  toPrincipal: string;
  summary: string;
  createdAt: number;
  updatedAt: number;
}

/** TEXT-13. Summary and full body. The fingerprint is only delivered through renderBodyRead. */
export interface HandoffDetail extends HandoffSummary {
  body: string;
}

/** TEXT-11, TEXT-12 */
export function summarizeHandoff(handoff: Handoff): HandoffSummary {
  return {
    id: handoff.id,
    state: handoff.state,
    fromPrincipal: handoff.fromPrincipal,
    toPrincipal: handoff.toPrincipal,
    summary: handoff.summary,
    createdAt: handoff.createdAt,
    updatedAt: handoff.updatedAt,
  };
}

/** TEXT-12: list view returns summaries only, in input order. */
export function listHandoffs(handoffs: Iterable<Handoff>): HandoffSummary[] {
  return Array.from(handoffs, summarizeHandoff);
}

/** TEXT-13: detail view returns the summary and the body. */
export function handoffDetail(handoff: Handoff): HandoffDetail {
  return { ...summarizeHandoff(handoff), body: handoff.body };
}
