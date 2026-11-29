import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  acceptHandoff,
  appendEvents,
  createHandoff,
  exportLedger,
  fingerprintAttemptEvent,
  handoffDetail,
  hashContent,
  listHandoffs,
  projectState,
  readBodyParts,
  splitBody,
  summarizeHandoff,
} from './index';
import type { Handoff, Hasher } from './index';

const hasher: Hasher = {
  hash: (d) => createHash('sha256').update(d).digest('hex'),
  fingerprint: (d) => createHash('sha256').update(d).digest('hex').slice(0, 8),
};

function build(summary: string, body: string, id = 'h1'): Handoff {
  const c = hashContent(body, hasher);
  const r = createHandoff(id, 'mina', 'jun', summary, body, c.bodyHash, 10);
  if (!r.ok) throw new Error('setup');
  return r.value;
}

const BODY = 'x'.repeat(10) + 'y'.repeat(10) + 'z'.repeat(5);

describe('TEXT: content integrity', () => {
  it('TEXT-01: content stored verbatim', () => {
    const body = '  lead\r\n\ttab\n\n한국어 😀 trail \n\n';
    expect(build('s', body).body).toBe(body);
    const split = splitBody(body, 6);
    expect(split.ok && split.value.join('')).toBe(body);
  });

  it('TEXT-02: SHA-256 hash computed', () => {
    const c = hashContent('hello', hasher);
    expect(c.bodyHash).toBe(createHash('sha256').update('hello').digest('hex'));
    expect(build('s', 'hello').bodyHash).toBe(c.bodyHash);
  });

  it('TEXT-03: fingerprint is first 8 hex chars', () => {
    const c = hashContent('hello', hasher);
    expect(c.fingerprint).toMatch(/^[0-9a-f]{8}$/);
    expect(c.fingerprint).toBe(c.bodyHash.slice(0, 8));
    expect(c.fingerprint).toBe(hasher.fingerprint('hello'));
  });

  it('TEXT-04: large content split into parts', () => {
    const r = readBodyParts(build('s', BODY), 10);
    expect(r.ok && r.value).toHaveLength(3);
    const small = readBodyParts(build('s', 'short'), 10);
    expect(small.ok && small.value).toHaveLength(1);
  });

  it('TEXT-05: parts include number, total, fingerprint', () => {
    const h = build('s', BODY);
    const r = readBodyParts(h, 10);
    if (!r.ok) throw new Error('setup');
    r.value.forEach((p, i) => {
      expect(p).toContain(`Part ${i + 1} of 3`);
      expect(p.includes(h.fingerprint)).toBe(i === 2);
    });
  });

  it('TEXT-09: multi-part requires complete fingerprint', () => {
    const h = build('s', BODY);
    const parts = splitBody(BODY, 10);
    if (!parts.ok) throw new Error('setup');
    for (const text of parts.value) {
      const partial = acceptHandoff(h, hasher.fingerprint(text), 20);
      expect(partial.ok).toBe(false);
      if (!partial.ok) expect(partial.error.ruleId).toBe('TEXT-08');
    }
    expect(acceptHandoff(h, hasher.fingerprint(BODY), 20).ok).toBe(true);
  });

  it('TEXT-10: verification logged', () => {
    const h = build('s', BODY);
    const attempts = ['deadbeef', h.fingerprint];
    const drafts = attempts.map((fp) =>
      fingerprintAttemptEvent(h.id, 'agent-jun', acceptHandoff(h, fp, 20).ok, 20)
    );
    const ledger = appendEvents([], drafts, hasher);
    if (!ledger.ok) throw new Error(ledger.error.message);
    expect(ledger.value.map((e) => e.type)).toEqual(['FingerprintVerified', 'FingerprintVerified']);
    expect(ledger.value.map((e) => (e.payload as { matched: boolean }).matched)).toEqual([
      false,
      true,
    ]);
    const exported = exportLedger(ledger.value);
    expect(exported).not.toContain(h.fingerprint);
    expect(projectState(ledger.value).handoffs.size).toBe(0);
  });
});

describe('TEXT: summary field', () => {
  it('TEXT-11: summary stored separately', () => {
    const h = build('the summary', 'the body');
    expect(h.summary).toBe('the summary');
    expect(h.body).toBe('the body');
    expect(summarizeHandoff(h).summary).toBe('the summary');
  });

  it('TEXT-12: list returns summaries only', () => {
    const hs = [build('first', 'secret body one', 'h1'), build('second', 'secret body two', 'h2')];
    const list = listHandoffs(hs);
    expect(list.map((s) => s.summary)).toEqual(['first', 'second']);
    expect(list.map((s) => s.id)).toEqual(['h1', 'h2']);
    for (const [i, s] of list.entries()) {
      const h = hs[i] as Handoff;
      expect(s).not.toHaveProperty('body');
      expect(s).not.toHaveProperty('bodyHash');
      expect(s).not.toHaveProperty('fingerprint');
      const json = JSON.stringify(s);
      expect(json).not.toContain('secret body');
      expect(json).not.toContain(h.fingerprint);
    }
    expect(listHandoffs(new Map([['h1', hs[0] as Handoff]]).values())).toHaveLength(1);
  });

  it('TEXT-13: detail returns both', () => {
    const h = build('the summary', 'the body');
    const d = handoffDetail(h);
    expect(d.summary).toBe('the summary');
    expect(d.body).toBe('the body');
    expect(d).not.toHaveProperty('fingerprint');
    expect(d).not.toHaveProperty('bodyHash');
  });

  it('TEXT-14: fingerprint excludes summary', () => {
    const a = build('one summary', 'same body');
    const b = build('a completely different summary', 'same body');
    expect(a.fingerprint).toBe(b.fingerprint);
    expect(a.bodyHash).toBe(b.bodyHash);
    expect(build('one summary', 'other body').fingerprint).not.toBe(a.fingerprint);
    const parts = readBodyParts(a, 100);
    expect(parts.ok && parts.value.join('')).not.toContain('one summary');
  });
});
