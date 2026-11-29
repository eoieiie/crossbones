import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PII_DETECTION, detectPII, findPII, luhnValid, maskPII } from '../index';

const cfg = { piiDetection: DEFAULT_PII_DETECTION };

function luhnCheckDigit(partial: string): string {
  for (let d = 0; d < 10; d++) if (luhnValid(partial + String(d))) return String(d);
  throw new Error('unreachable');
}

describe('PRIV: PII detection', () => {
  it('PRIV-01: phone numbers detected', () => {
    for (const t of [
      'call +82 10-1234-5678 now',
      'call 010-1234-5678',
      'call (415) 555-2671',
      'tel +1 415 555 2671',
    ]) {
      const r = detectPII(t, cfg);
      expect(r.passed, t).toBe(false);
      expect(r.ruleId).toBe('PRIV-01');
    }
  });

  it('PRIV-01: plain numbers and versions are not phones', () => {
    for (const t of [
      'we have 12 items',
      'version 1.2.3 shipped',
      'order 12345',
      'budget 1,000,000 won',
    ]) {
      expect(detectPII(t, cfg).passed, t).toBe(true);
    }
  });

  it('PRIV-02: Korean RRN detected', () => {
    const r = detectPII('주민번호 900101-1234567 입니다', cfg);
    expect(r.passed).toBe(false);
    expect(r.ruleId).toBe('PRIV-02');
  });

  it('PRIV-02: six digits without the second block are not an RRN', () => {
    expect(detectPII('code 900101 only', cfg).passed).toBe(true);
  });

  it('PRIV-03: credit cards detected with Luhn', () => {
    for (const t of [
      'card 4111111111111111',
      'card 4111 1111 1111 1111',
      'card 4111-1111-1111-1111',
    ]) {
      const r = detectPII(t, cfg);
      expect(r.passed, t).toBe(false);
      expect(r.ruleId).toBe('PRIV-03');
    }
  });

  it('PRIV-04: Luhn check rejects invalid cards', () => {
    for (const t of ['4111111111111112', '1234 5678 9012 3456', '1234-5678-1234-5678']) {
      expect(detectPII(t, cfg).passed, t).toBe(true);
    }
  });

  it('PRIV-05: Luhn-valid digit run is flagged as PII', () => {
    expect(luhnValid('4111111111111111')).toBe(true);
    expect(luhnValid('4111111111111112')).toBe(false);
    expect(detectPII('5500 0000 0000 0004', cfg).passed).toBe(false);
  });

  it('PRIV-06: bank accounts detected', () => {
    const hyphen = detectPII('입금 110-123-456789 로', cfg);
    expect(hyphen.passed).toBe(false);
    expect(hyphen.ruleId).toBe('PRIV-06');
    const ctx = detectPII('Account number: 123456789012', cfg);
    expect(ctx.passed).toBe(false);
    expect(ctx.ruleId).toBe('PRIV-06');
    expect(detectPII('계좌 1002345678901', cfg).ruleId).toBe('PRIV-06');
  });

  it('PRIV-06: long digit runs without account context are not accounts', () => {
    expect(detectPII('tracking 123456789012', cfg).passed).toBe(true);
  });

  it('PRIV-07: dates not flagged as accounts', () => {
    for (const t of ['due 2026-11-29', 'from 2026-01-05 to 2026-12-31', '마감 2026-11-29까지']) {
      expect(detectPII(t, cfg).passed, t).toBe(true);
    }
  });

  it('PRIV-07: an account-shaped number that is not a valid date is still flagged', () => {
    expect(detectPII('acct 1234-56-789012', cfg).passed).toBe(false);
  });

  it('PRIV-08: PII is masked', () => {
    const text = 'mail a@b.com or 010-1234-5678';
    const masked = maskPII(text, findPII(text, cfg));
    expect(masked).toBe('mail [masked:email] or [masked:phone]');
  });

  it('PRIV-13: emails detected when enabled', () => {
    const r = detectPII('write to jane.doe+x@example.co.kr', cfg);
    expect(r.passed).toBe(false);
    expect(r.ruleId).toBe('PRIV-13');
  });

  it('PRIV-13: emails ignored when disabled, and plain @ text is not an email', () => {
    const off = { piiDetection: { ...DEFAULT_PII_DETECTION, enableEmail: false } };
    expect(detectPII('jane@example.com', off).passed).toBe(true);
    expect(detectPII('meet @ 5pm, ask @bob', cfg).passed).toBe(true);
  });

  it('PRIV-08: disabled detectors do not fire', () => {
    const off = {
      piiDetection: {
        enableEmail: false,
        enablePhone: false,
        enableKoreanRRN: false,
        enableCreditCard: false,
        enableBankAccount: false,
      },
    };
    expect(
      detectPII('010-1234-5678 4111111111111111 900101-1234567 110-123-456789', off).passed
    ).toBe(true);
  });

  it('PRIV-03: property: Luhn-valid 16-digit runs flagged, invalid ignored', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 9 }), { minLength: 15, maxLength: 15 }),
        (ds) => {
          const partial = '4' + ds.slice(1).join('');
          const valid = partial + luhnCheckDigit(partial);
          const invalid = partial + String((Number(luhnCheckDigit(partial)) + 1) % 10);
          const v = findPII(`n ${valid}`, cfg).some((m) => m.kind === 'credit_card');
          const i = findPII(`n ${invalid}`, cfg).some((m) => m.kind === 'credit_card');
          return v && !i;
        }
      )
    );
  });
});
