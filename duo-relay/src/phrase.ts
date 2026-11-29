// DUO-38. A short phrase for a learned rule: one to four words taken from the marked sentence.

const STOP = new Set(
  `a an the i me my we our you your he she it its they them their this that these those and or but so
   if then of on in at to for from with by as about around into over under is am are was were be been
   have has had do does did will would can could should may might not no please also just very more
   most some any each than too`.split(/\s+/)
);

export const MAX_PHRASE_WORDS = 4;
export const SHORT_TEXT_LIMIT = 32;

const words = (text: string): string[] => text.split(/\s+/).filter(Boolean);
const normalize = (text: string): string => words(text).join(' ').toLowerCase();

/** Picks the longest run of plain content words, at most four, or the first words as a fallback. */
export function suggestPhrase(sentence: string): string {
  const runs: string[][] = [];
  let run: string[] = [];
  const close = (): void => {
    if (run.length > 0) runs.push(run);
    run = [];
  };
  for (const token of words(sentence)) {
    const word = token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    const plain = /^\p{L}+$/u.test(word) && !STOP.has(word.toLowerCase());
    if (/^[^\p{L}\p{N}]/u.test(token)) close();
    if (plain) run.push(word);
    else close();
    if (/[^\p{L}\p{N}]$/u.test(token)) close();
  }
  close();
  const best = runs.reduce<string[]>((a, b) => (b.length > a.length ? b : a), []);
  if (best.length > 0) return best.slice(0, MAX_PHRASE_WORDS).join(' ');
  // No plain content words: the first words as written, without punctuation at either end.
  return words(sentence)
    .slice(0, 3)
    .join(' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

/** The phrase must be one to four words that appear in the sentence, so the rule still matches it. */
export function checkPhrase(sentence: string, phrase: string): string | null {
  const n = words(phrase).length;
  if (n < 1 || n > MAX_PHRASE_WORDS) return 'Use one to four words from the sentence.';
  if (!normalize(sentence).includes(normalize(phrase))) {
    return 'Use words that appear in the sentence.';
  }
  return null;
}

/** Long text is cut for display; callers put the full text in a title attribute. */
export function shortText(text: string, limit = SHORT_TEXT_LIMIT): string {
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
}
