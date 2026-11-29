import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { PAST_DEADLINE, formatDeadline, formatRemaining, remainingTime } from './countdown';

const DEADLINE = '2030-01-10T12:00:00.000Z';
const T = Date.parse(DEADLINE);

describe('GG-29: remaining time', () => {
  test('GG-29: remaining time shows days hours minutes before the deadline', () => {
    const now = T - ((2 * 24 + 3) * 60 + 4) * 60_000 - 30_000;
    expect(remainingTime(now, DEADLINE)).toEqual({ days: 2, hours: 3, minutes: 4 });
    expect(formatRemaining({ days: 2, hours: 3, minutes: 4 })).toBe('2d 3h 4m left');
  });
});

describe('GG-30: past deadline', () => {
  test('GG-30: shows Past deadline at and after the deadline', () => {
    expect(remainingTime(T, DEADLINE)).toBe('past');
    expect(remainingTime(T + 1, DEADLINE)).toBe('past');
    expect(formatRemaining('past')).toBe('Past deadline');
    expect(PAST_DEADLINE).toBe('Past deadline');
  });
});

describe('GG-28: local time', () => {
  test('GG-28: deadline is formatted without a fixed time zone', () => {
    const expected = new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(T));
    expect(formatDeadline(DEADLINE, 'en-US')).toBe(expected);
    expect(formatDeadline('not a date')).toBe('not a date');
  });
});

describe('PROP-GG-07: countdown', () => {
  test('PROP-GG-07: countdown decomposes consistently and past deadline label is exact', () => {
    // Feature: group-gate, Property 7: Deadline countdown is a pure, consistent function of now and the deadline
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 4_000_000_000_000 }),
        fc.integer({ min: -10_000_000_000, max: 10_000_000_000 }),
        (deadline, offset) => {
          const iso = new Date(deadline).toISOString();
          const now = deadline - offset;
          const r = remainingTime(now, iso);
          if (offset <= 0) {
            expect(r).toBe('past');
            expect(formatRemaining(r)).toBe('Past deadline');
            return;
          }
          if (r === 'past') throw new Error('expected a remaining time');
          expect(r.hours).toBeLessThan(24);
          expect(r.minutes).toBeLessThan(60);
          const rebuilt = ((r.days * 24 + r.hours) * 60 + r.minutes) * 60_000;
          expect(rebuilt).toBeLessThanOrEqual(offset);
          expect(offset - rebuilt).toBeLessThan(60_000);
          expect(remainingTime(now, iso)).toEqual(r);
        }
      ),
      { numRuns: 200 }
    );
  });
});
