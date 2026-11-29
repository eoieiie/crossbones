// GG-28 to GG-30. Pure: the clock value is passed in, nothing is read from the environment.

import { DATE_LOCALE } from '@crossbones/ui';

export interface Remaining {
  days: number;
  hours: number;
  minutes: number;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const PAST_DEADLINE = 'Past deadline';

/** GG-29, GG-30. Whole days, hours and minutes left, or 'past' at and after the deadline. */
export function remainingTime(now: number, deadlineIso: string): Remaining | 'past' {
  const diff = Date.parse(deadlineIso) - now;
  if (!Number.isFinite(diff) || diff <= 0) return 'past';
  return {
    days: Math.floor(diff / DAY),
    hours: Math.floor((diff % DAY) / HOUR),
    minutes: Math.floor((diff % HOUR) / MINUTE),
  };
}

/** GG-30. The text shown in place of the remaining time. */
export function formatRemaining(r: Remaining | 'past'): string {
  if (r === 'past') return PAST_DEADLINE;
  return `${r.days}d ${r.hours}h ${r.minutes}m left`;
}

/** GG-28, UIL-06. en-US, in the viewer's own time zone: no explicit zone, so the runtime picks it. */
export function formatDeadline(deadlineIso: string, locale: string = DATE_LOCALE): string {
  const t = Date.parse(deadlineIso);
  if (!Number.isFinite(t)) return deadlineIso;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(t));
}

/**
 * GG-50. Demo deadline: the first Friday 23:59 in the viewer's local time that is after `now`.
 * The runtime time zone decides "local"; tests inject `now`.
 */
export function nextFridayDeadline(now: number): string {
  const d = new Date(now);
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 0, 0);
  target.setDate(target.getDate() + ((5 - d.getDay() + 7) % 7));
  if (target.getTime() <= now) target.setDate(target.getDate() + 7);
  return target.toISOString();
}
