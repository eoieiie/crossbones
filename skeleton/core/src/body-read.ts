// TEXT rules: splitting a body into parts and rendering what an agent reads.
// The fingerprint appears only as a trailer after the last character of the body (TEXT-03, TEXT-05).
import type { Handoff, Result } from './types';
import { err, ok } from './types';

function utf8Length(codePoint: number): number {
  if (codePoint < 0x80) return 1;
  if (codePoint < 0x800) return 2;
  if (codePoint < 0x10000) return 3;
  return 4;
}

/**
 * TEXT-01, TEXT-04. Splits at code point boundaries so each part is at most `threshold` UTF-8 bytes.
 * Concatenating the parts gives the original body. A body that fits is one part; an empty body is one empty part.
 */
export function splitBody(body: string, threshold: number): Result<string[]> {
  if (!Number.isInteger(threshold) || threshold < 4) {
    return err(
      'TEXT-04',
      'Part size threshold must be an integer of at least 4 bytes',
      'Set contentSizeThreshold to 4 or more'
    );
  }
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of body) {
    const n = utf8Length(ch.codePointAt(0) as number);
    if (size + n > threshold) {
      out.push(current);
      current = '';
      size = 0;
    }
    current += ch;
    size += n;
  }
  out.push(current);
  return ok(out);
}

/**
 * TEXT-03, TEXT-05. Agent-facing text for one part. Every part carries its number and the total.
 * Only part n of n ends with the fingerprint trailer line. The summary is not part of the output.
 */
export function renderBodyRead(
  handoff: Handoff,
  partNumber: number,
  totalParts: number,
  partText: string
): string {
  const header = `Handoff: ${handoff.id}\nFrom: ${handoff.fromPrincipal}\nTo: ${handoff.toPrincipal}\nPart ${partNumber} of ${totalParts}\n\n`;
  const trailer = partNumber === totalParts ? `\nFingerprint: ${handoff.fingerprint}` : '';
  return `${header}${partText}${trailer}`;
}

/** TEXT-04, TEXT-05. Splits the handoff body and renders every part. */
export function readBodyParts(handoff: Handoff, threshold: number): Result<string[]> {
  const split = splitBody(handoff.body, threshold);
  if (!split.ok) return split;
  const total = split.value.length;
  return ok(split.value.map((text, i) => renderBodyRead(handoff, i + 1, total, text)));
}
