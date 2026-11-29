// UIL-16. Word diff between two versions of a text, and the ledger lookups that find the version
// an approval was given on. Pure: no clock, no I/O.
import type { Approval, LedgerEvent } from '@crossbones/core';

export type DiffKind = 'same' | 'del' | 'ins';
export interface DiffPart {
  kind: DiffKind;
  text: string;
}

const TOKEN = /[\p{L}\p{N}_'$]+|\s+|[^\p{L}\p{N}_'$\s]/gu;
const isWord = (t: string): boolean => /[\p{L}\p{N}]/u.test(t);
const isSpace = (t: string): boolean => /^\s+$/.test(t);

type Op = { kind: DiffKind; token: string };

function tokens(text: string): string[] {
  return text.match(TOKEN) ?? [];
}

function lcsOps(a: string[], b: string[]): Op[] {
  const n = a.length;
  const m = b.length;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i]![j] =
        a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ kind: 'same', token: a[i]! });
      i++;
      j++;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) {
      ops.push({ kind: 'del', token: a[i++]! });
    } else {
      ops.push({ kind: 'ins', token: b[j++]! });
    }
  }
  while (i < n) ops.push({ kind: 'del', token: a[i++]! });
  while (j < m) ops.push({ kind: 'ins', token: b[j++]! });
  return ops;
}

interface Hunk {
  del: string;
  ins: string;
}
type Piece = { same: string } | { hunk: Hunk };

function pieces(before: string, after: string): Piece[] {
  const ops = lcsOps(tokens(before), tokens(after));
  const out: Piece[] = [];
  let k = 0;
  while (k < ops.length) {
    const op = ops[k]!;
    if (op.kind === 'same') {
      // Whitespace between two changes belongs to the change, so "Thank you" is one hunk.
      const between =
        isSpace(op.token) &&
        out.length > 0 &&
        'hunk' in out[out.length - 1]! &&
        ops[k + 1] !== undefined &&
        ops[k + 1]!.kind !== 'same';
      if (between) {
        const h = (out[out.length - 1] as { hunk: Hunk }).hunk;
        h.del += op.token;
        h.ins += op.token;
      } else {
        const last = out[out.length - 1];
        if (last && 'same' in last) last.same += op.token;
        else out.push({ same: op.token });
      }
      k++;
      continue;
    }
    let hunk: Hunk;
    const last = out[out.length - 1];
    if (last && 'hunk' in last) hunk = last.hunk;
    else {
      hunk = { del: '', ins: '' };
      out.push({ hunk });
    }
    if (op.kind === 'del') hunk.del += op.token;
    else hunk.ins += op.token;
    k++;
  }
  return out;
}

/** UIL-16. Parts in reading order: unchanged text, struck text, inserted text. */
export function diffWords(before: string, after: string): DiffPart[] {
  const parts: DiffPart[] = [];
  for (const p of pieces(before, after)) {
    if ('same' in p) {
      parts.push({ kind: 'same', text: p.same });
    } else {
      if (p.hunk.del) parts.push({ kind: 'del', text: p.hunk.del });
      if (p.hunk.ins) parts.push({ kind: 'ins', text: p.hunk.ins });
    }
  }
  return parts;
}

const countWords = (s: string): number => tokens(s).filter(isWord).length;

/** UIL-16. Per change: the words that replaced the old ones, or the words removed. */
export function changedWords(before: string, after: string): number {
  let n = 0;
  for (const p of pieces(before, after)) {
    if ('hunk' in p) n += countWords(p.hunk.ins) || countWords(p.hunk.del);
  }
  return n;
}

export function wordsChangedText(n: number): string {
  return `${n} ${n === 1 ? 'word' : 'words'} changed`;
}

/** UIL-16. The content of the version of an action that has this hash, from its proposals. */
export function approvedContent(
  events: ReadonlyArray<LedgerEvent>,
  actionId: string,
  hash: string
): string | undefined {
  for (const e of events) {
    if (e.type !== 'ActionProposed') continue;
    const p = (e.payload ?? {}) as { id?: unknown; content?: unknown; contentHash?: unknown };
    if (p.id === actionId && p.contentHash === hash && typeof p.content === 'string') {
      return p.content;
    }
  }
  return undefined;
}

export interface ApprovalChange {
  approverId: string;
  before: string;
  after: string;
  words: number;
}

/** UIL-16. For each approver whose latest approval is on an older version: what changed since. */
export function staleApprovalChanges(
  events: ReadonlyArray<LedgerEvent>,
  approvals: ReadonlyArray<Approval>,
  action: { id: string; content: string; contentHash: string }
): ApprovalChange[] {
  const latest = new Map<string, Approval>();
  for (const a of approvals) if (a.subjectId === action.id) latest.set(a.approverId, a);
  const out: ApprovalChange[] = [];
  for (const [approverId, a] of latest) {
    if (!a.stale && a.subjectHash === action.contentHash) continue;
    const before = approvedContent(events, action.id, a.subjectHash);
    if (before === undefined) continue;
    out.push({
      approverId,
      before,
      after: action.content,
      words: changedWords(before, action.content),
    });
  }
  return out;
}
