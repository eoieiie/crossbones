// Shared text helpers for guards.

export interface Segment {
  /** Exact slice of the original text, including trailing whitespace and line breaks. */
  text: string;
  start: number;
  end: number;
}

const ALWAYS_END = new Set(['。', '！', '？', '…', '¶']);
const SOFT_END = new Set(['.', '!', '?']);
const CLOSERS = new Set(['"', "'", ')', ']', '”', '’', '」', '』', '）']);
const HANGUL = /[\u3131-\u318e\uac00-\ud7a3]/;

/**
 * Split on sentence-end punctuation (. ! ? … ¶ 。) and line breaks, for English and Korean.
 * Segments concatenate back to the original text exactly.
 * A '.', '!' or '?' ends a sentence when followed by whitespace, end of text, or
 * (Korean) directly by more text after a Hangul character. "3.5" and "v1.2" do not split.
 */
export function splitSegments(text: string): Segment[] {
  const segments: Segment[] = [];
  let start = 0;
  let i = 0;
  const n = text.length;
  const push = (end: number): void => {
    if (end > start) segments.push({ text: text.slice(start, end), start, end });
    start = end;
  };
  while (i < n) {
    const ch = text.charAt(i);
    if (ch === '\n' || ch === '\r') {
      while (i < n && (text.charAt(i) === '\n' || text.charAt(i) === '\r')) i++;
      push(i);
      continue;
    }
    let isEnd = false;
    if (ALWAYS_END.has(ch)) isEnd = true;
    else if (SOFT_END.has(ch)) {
      const next = i + 1 < n ? text.charAt(i + 1) : '';
      const prev = i > 0 ? text.charAt(i - 1) : '';
      if (next === '' || /\s/.test(next) || CLOSERS.has(next)) isEnd = true;
      else if (HANGUL.test(prev) && !/\d/.test(next)) isEnd = true;
      else if (SOFT_END.has(next)) isEnd = false;
    }
    if (!isEnd) {
      i++;
      continue;
    }
    i++;
    while (
      i < n &&
      (ALWAYS_END.has(text.charAt(i)) ||
        SOFT_END.has(text.charAt(i)) ||
        CLOSERS.has(text.charAt(i)))
    ) {
      i++;
    }
    while (i < n && /\s/.test(text.charAt(i))) i++;
    push(i);
  }
  push(n);
  return segments;
}

/** Trimmed sentences, empty ones dropped. */
export function splitSentences(text: string): string[] {
  return splitSegments(text)
    .map((s) => s.text.trim())
    .filter((s) => s.length > 0);
}

/** Lowercase that keeps string length, so indexes line up with the original. */
export function foldCase(text: string): string {
  let out = '';
  for (const ch of text) {
    const lower = ch.toLowerCase();
    out += lower.length === ch.length ? lower : ch;
  }
  return out;
}

/** Normalise typographic apostrophes (length preserving). */
export function normalizeApostrophes(text: string): string {
  return text.replace(/[\u2018\u2019\u02bc]/g, "'");
}

const WORD_CHAR = /[\p{L}\p{N}_]/u;

/** Find all occurrences of needle (already case-folded) in haystack (already folded). */
export function findAll(haystack: string, needle: string, wholeWord: boolean): number[] {
  const found: number[] = [];
  if (needle.length === 0) return found;
  let from = 0;
  for (;;) {
    const idx = haystack.indexOf(needle, from);
    if (idx < 0) break;
    from = idx + 1;
    if (wholeWord) {
      const first = needle.charAt(0);
      const last = needle.charAt(needle.length - 1);
      const before = idx > 0 ? haystack.charAt(idx - 1) : '';
      const after =
        idx + needle.length < haystack.length ? haystack.charAt(idx + needle.length) : '';
      if (/[A-Za-z0-9]/.test(first) && before !== '' && WORD_CHAR.test(before)) continue;
      if (/[A-Za-z0-9]/.test(last) && after !== '' && WORD_CHAR.test(after)) continue;
    }
    found.push(idx);
  }
  return found;
}

/**
 * PRIV-26, PRIV-27. Whole-word matches of a topic or rule phrase (already folded), plus its simple
 * plural: the last word followed by "s" or "es". Returns [start, end) ranges, sorted and distinct.
 */
export function findPhraseRanges(haystack: string, phrase: string): Array<[number, number]> {
  const ranges = new Map<number, number>();
  const forms = /\p{L}$/u.test(phrase) ? [phrase, `${phrase}s`, `${phrase}es`] : [phrase];
  for (const form of forms) {
    for (const idx of findAll(haystack, form, true)) {
      ranges.set(idx, Math.max(ranges.get(idx) ?? 0, idx + form.length));
    }
  }
  return [...ranges.entries()].sort((a, b) => a[0] - b[0]);
}

export function hasHangul(text: string): boolean {
  return HANGUL.test(text);
}
