// PRIV-01 to PRIV-08, PRIV-13: PII detection and masking.
import type { AppConfig } from '../types';
import type { GuardResult } from './types';
import { fail, pass } from './types';

export type PiiKind = 'phone' | 'rrn' | 'credit_card' | 'bank_account' | 'email';

export interface PiiMatch {
  kind: PiiKind;
  start: number;
  end: number;
  value: string;
}

const RULE_BY_KIND: Record<PiiKind, string> = {
  phone: 'PRIV-01',
  rrn: 'PRIV-02',
  credit_card: 'PRIV-03',
  bank_account: 'PRIV-06',
  email: 'PRIV-13',
};

/** PRIV-03: Luhn checksum over a digit string. */
export function luhnValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

// PRIV-07: valid YYYY-MM-DD dates are never account numbers.
const DATE = /(?<![\d-])(?:19|20)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])(?![\d-])/g;
const RRN = /(?<![\d-])\d{6}-[1-8]\d{6}(?!\d)/g;
const CARD = /(?<![\d-])\d(?:[ -]?\d){12,18}(?![\d-])/g;
const PHONE_INTL = /(?<![\w+])\+\d{1,3}[\s.-]?\(?\d{1,4}\)?(?:[\s.-]?\d{2,4}){2,3}(?!\d)/g;
const PHONE_KR = /(?<![\d-])0\d{1,2}-\d{3,4}-\d{4}(?![\d-])/g;
const PHONE_US = /(?<![\d-])\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?![\d-])/g;
const BANK_HYPHEN = /(?<![\d-])\d{2,6}-\d{2,6}-\d{2,8}(?:-\d{1,3})?(?![\d-])/g;
const BANK_CONTEXT = /(?:account|acct|a\/c|계좌)[^\d\n]{0,15}(\d{8,16})(?!\d)/gi;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

function blankDates(content: string): string {
  return content.replace(DATE, (m) => ' '.repeat(m.length));
}

function overlaps(claimed: PiiMatch[], start: number, end: number): boolean {
  return claimed.some((m) => start < m.end && end > m.start);
}

/** Return every PII match, ordered by position. */
export function findPII(content: string, config: Pick<AppConfig, 'piiDetection'>): PiiMatch[] {
  const cfg = config.piiDetection;
  const text = blankDates(content);
  const found: PiiMatch[] = [];
  const collect = (
    kind: PiiKind,
    re: RegExp,
    accept: (m: RegExpExecArray) => { start: number; end: number } | null
  ): void => {
    for (const m of text.matchAll(re)) {
      const range = accept(m as RegExpExecArray);
      if (!range) continue;
      if (overlaps(found, range.start, range.end)) continue;
      found.push({
        kind,
        start: range.start,
        end: range.end,
        value: content.slice(range.start, range.end),
      });
    }
  };
  const whole = (m: RegExpExecArray): { start: number; end: number } => ({
    start: m.index,
    end: m.index + m[0].length,
  });

  if (cfg.enableKoreanRRN) collect('rrn', RRN, whole);
  if (cfg.enableCreditCard) {
    collect('credit_card', CARD, (m) => {
      const digits = m[0].replace(/[ -]/g, '');
      if (digits.length < 13 || digits.length > 19) return null;
      return luhnValid(digits) ? whole(m) : null; // PRIV-04
    });
  }
  if (cfg.enablePhone) {
    collect('phone', PHONE_INTL, whole);
    collect('phone', PHONE_KR, whole);
    collect('phone', PHONE_US, whole);
  }
  if (cfg.enableBankAccount) {
    collect('bank_account', BANK_HYPHEN, (m) => {
      const digits = m[0].replace(/-/g, '').length;
      return digits >= 10 && digits <= 16 ? whole(m) : null;
    });
    collect('bank_account', BANK_CONTEXT, (m) => {
      const num = m[1] ?? '';
      const start = m.index + m[0].length - num.length;
      return { start, end: start + num.length };
    });
  }
  if (cfg.enableEmail) collect('email', EMAIL, whole);
  return found.sort((a, b) => a.start - b.start);
}

/** PRIV-08: replace each match with a marker. */
export function maskPII(content: string, matches: PiiMatch[]): string {
  let out = '';
  let cursor = 0;
  for (const m of [...matches].sort((a, b) => a.start - b.start)) {
    if (m.start < cursor) continue;
    out += content.slice(cursor, m.start) + `[masked:${m.kind}]`;
    cursor = m.end;
  }
  return out + content.slice(cursor);
}

export function detectPII(content: string, config: Pick<AppConfig, 'piiDetection'>): GuardResult {
  const matches = findPII(content, config);
  const first = matches[0];
  if (!first) return pass();
  return fail(
    RULE_BY_KIND[first.kind],
    `Content contains ${first.kind.replace('_', ' ')} PII`,
    'Mask the value or have a human override with a recorded reason',
    matches.map((m) => m.value)
  );
}
