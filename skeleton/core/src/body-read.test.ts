import { createHash } from 'node:crypto';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createHandoff, readBodyParts, renderBodyRead, splitBody } from './index';
import type { Handoff } from './index';

const sha = (s: string): string => createHash('sha256').update(s).digest('hex');
const utf8 = (s: string): number => Buffer.byteLength(s, 'utf8');

function handoffFor(body: string): Handoff {
  const r = createHandoff('h1', 'mina', 'jun', 'a summary', body, sha(body), 10);
  if (!r.ok) throw new Error('setup');
  return r.value;
}

function parts(body: string, threshold: number): string[] {
  const r = readBodyParts(handoffFor(body), threshold);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

describe('TEXT: body read rendering', () => {
  it('TEXT-03: single-part read returns the body then a fingerprint trailer line', () => {
    const body = 'Line one\nLine two, 한국어';
    const h = handoffFor(body);
    const out = renderBodyRead(h, 1, 1, body);
    expect(out).toBe(
      `Handoff: h1\nFrom: mina\nTo: jun\nPart 1 of 1\n\n${body}\nFingerprint: ${h.fingerprint}`
    );
    expect(out.indexOf(h.fingerprint)).toBeGreaterThanOrEqual(out.indexOf(body) + body.length);
    const header = out.slice(0, out.indexOf(body));
    expect(header).not.toContain(h.fingerprint);
    expect(out).not.toContain('a summary');
  });

  it('TEXT-03: a body exactly at the threshold size is one part and has the trailer', () => {
    const body = 'x'.repeat(20);
    const h = handoffFor(body);
    const out = parts(body, 20);
    expect(out).toHaveLength(1);
    expect(out[0]).toBe(renderBodyRead(h, 1, 1, body));
    expect((out[0] as string).endsWith(`\nFingerprint: ${h.fingerprint}`)).toBe(true);
  });

  it('TEXT-05: parts 1 to n-1 omit the fingerprint and the final part ends with it', () => {
    const body = 'a'.repeat(10) + 'b'.repeat(10) + 'c'.repeat(10);
    const h = handoffFor(body);
    const out = parts(body, 10);
    expect(out).toHaveLength(3);
    out.forEach((p, i) => expect(p).toContain(`Part ${i + 1} of 3`));
    expect(out[0]).not.toContain('Fingerprint:');
    expect(out[1]).not.toContain('Fingerprint:');
    expect(out[0]).not.toContain(h.fingerprint);
    expect(out[1]).not.toContain(h.fingerprint);
    expect(out[2]).toMatch(new RegExp(`\\nFingerprint: ${h.fingerprint}$`));
  });

  it('TEXT-04: splitBody never truncates, keeps multi-byte characters whole, and respects the byte threshold', () => {
    const body = '한국어 😀 text\n\nmore 한국어';
    const r = splitBody(body, 7);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.join('')).toBe(body);
      for (const p of r.value) expect(utf8(p)).toBeLessThanOrEqual(7);
    }
  });

  it('TEXT-04: splitBody rejects a threshold that cannot hold one character', () => {
    for (const bad of [0, -1, 3, 1.5, Number.NaN]) {
      const r = splitBody('abc', bad);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.ruleId).toBe('TEXT-04');
    }
  });

  it('TEXT-04: an empty body is one empty part', () => {
    const r = splitBody('', 10);
    expect(r).toEqual({ ok: true, value: [''] });
  });
});

describe('TEXT: body read properties', () => {
  const arbBody = fc.oneof(
    fc.fullUnicodeString({ maxLength: 120 }),
    fc.stringOf(fc.constantFrom('a', 'b', '\n', '\r\n', ' ', '한', '😀', 'é'), { maxLength: 120 })
  );

  it('PROP-TEXT-05: for any body split into n parts, parts 1 to n-1 never contain the fingerprint', () => {
    fc.assert(
      fc.property(arbBody, fc.integer({ min: 4, max: 40 }), (body, threshold) => {
        fc.pre(!/^Fingerprint:/m.test(body));
        const h = handoffFor(body);
        const rendered = parts(body, threshold);
        const n = rendered.length;
        const split = splitBody(body, threshold);
        if (!split.ok) throw new Error('split');
        expect(split.value.join('')).toBe(body);
        expect(n).toBe(split.value.length);
        rendered.forEach((p, i) => {
          expect(p).toContain(`Part ${i + 1} of ${n}`);
          if (i < n - 1) {
            expect(p).not.toMatch(/^Fingerprint:/m);
            expect(p).not.toContain(`Fingerprint: ${h.fingerprint}`);
          }
        });
        const last = rendered[n - 1] as string;
        expect(last.endsWith(`\nFingerprint: ${h.fingerprint}`)).toBe(true);
        if (n === 1) {
          const bodyEnd = last.indexOf(`\n\n${body}`) + 2 + body.length;
          expect(last.slice(bodyEnd)).toBe(`\nFingerprint: ${h.fingerprint}`);
        }
      })
    );
  });
});
