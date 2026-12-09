import { MONTHS } from './seed';

// ─────────────────────────────────────────────────────────────────────────────
// The shared recurrence engine (PRD §20) — pure date math, no store dependency
// (same pattern as security/* and notifications/index.ts). Bill.dueDate,
// Subscription.nextDate, RecurringTransaction.nextDate, and ShoppingList.
// nextDate all store a real `YYYY-MM-DD` (see `now.ts`'s
// `toDateStr`/`fromDateStr`). The one remaining free-text spot is Recurring
// Transactions' "Next occurrence" form field — typing "14 Aug" is friendlier
// than a bare date field for that one text input, so `parseShortDate`/
// `formatShortDate` round-trip it to/from the real stored ISO date at
// save/edit time. Debt.reminderDate is free text too, parsed by
// `notifications/index.ts`'s own copy of this regex, not this module.
// ─────────────────────────────────────────────────────────────────────────────

const MONTH_ABBR = MONTHS.map((m) => m.slice(0, 3).toLowerCase());

function stripTime(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** "14 Aug", "1 Sep 2026" -> the next Date on/after `from` (mirrors
 * notifications/index.ts's `parseReminderDate`, minus the fixed 9am — this
 * one is pure date, no time-of-day). Returns null for empty/unparseable
 * text. */
export function parseShortDate(text: string | undefined | null, from: Date): Date | null {
  if (!text) return null;
  const m = text.trim().toLowerCase().match(/(\d{1,2})\s+([a-z]{3,})\.?(?:\s+(\d{4}))?/);
  if (!m) return null;
  const day = parseInt(m[1], 10);
  const monthIdx = MONTH_ABBR.indexOf(m[2].slice(0, 3));
  if (monthIdx < 0 || day < 1 || day > 31) return null;
  const explicitYear = m[3] ? parseInt(m[3], 10) : null;
  const year = explicitYear ?? from.getFullYear();
  let d = new Date(year, monthIdx, day);
  if (!explicitYear && d.getTime() < stripTime(from).getTime()) {
    d = new Date(year + 1, monthIdx, day);
  }
  return d;
}

/** "14 Aug" style — used to show/edit Recurring Transactions' "Next
 * occurrence" free-text field in a friendlier format than a raw ISO date. */
export function formatShortDate(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

/** Adds `n` months, clamping to the last day of the target month if the
 * original day doesn't exist there (PRD §20: "if that day doesn't exist in a
 * shorter month, fall back to the last day of the month"). */
function addMonthsClamped(d: Date, n: number): Date {
  const day = d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return target;
}

export type CustomUnit = 'days' | 'weeks' | 'months';

/** The Repeat control's "Custom" option is stored as a self-describing string
 * — "Every 10 days", "Every 2 weeks", "Every 3 months" — so every entity's
 * existing `repeat`/`cycle` text column carries the interval with no schema
 * change. Returns null for anything that isn't that shape (including a bare
 * legacy 'Custom' saved before the interval input existed). */
export function parseCustomRepeat(freq: string | undefined | null): { n: number; unit: CustomUnit } | null {
  const m = (freq ?? '').trim().match(/^every\s+(\d+)\s+(day|week|month)s?$/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  if (!(n >= 1)) return null;
  return { n, unit: (m[2].toLowerCase() + 's') as CustomUnit };
}

export function formatCustomRepeat(n: number, unit: CustomUnit): string {
  const singular = unit.slice(0, -1);
  return `Every ${n} ${n === 1 ? singular : unit}`;
}

/** True for a Custom interval (or the bare legacy 'Custom') — what the Repeat
 * chip group highlights as its "Custom" chip. */
export function isCustomRepeat(freq: string | undefined | null): boolean {
  return freq === 'Custom' || !!parseCustomRepeat(freq);
}

/** The one function every recurring feature (Bills, Subscriptions, Recurring
 * Transactions, Recurring Shopping Lists) advances a date through — PRD §20
 * is explicit that they all share one Repeat control, so they share the one
 * implementation that acts on it. Returns null for 'One-time' (doesn't
 * repeat) and for a bare legacy 'Custom' with no interval. */
export function nextOccurrence(d: Date, freq: string): Date | null {
  switch (freq) {
    case 'Weekly': return addDays(d, 7);
    case 'Bi-weekly': return addDays(d, 14);
    case 'Monthly': return addMonthsClamped(d, 1);
    case 'Yearly': return addMonthsClamped(d, 12);
    default: {
      const c = parseCustomRepeat(freq);
      if (!c) return null;
      if (c.unit === 'days') return addDays(d, c.n);
      if (c.unit === 'weeks') return addDays(d, 7 * c.n);
      return addMonthsClamped(d, c.n);
    }
  }
}

/** How many times per month a cycle bills, on average — turns a
 * subscription's per-cycle amount into a monthly cost (Reports, §24). */
export function monthlyFactor(freq: string): number {
  switch (freq) {
    case 'Weekly': return 52 / 12;
    case 'Bi-weekly': return 26 / 12;
    case 'Monthly': return 1;
    case 'Yearly': return 1 / 12;
    default: {
      const c = parseCustomRepeat(freq);
      if (!c) return 0;
      if (c.unit === 'days') return 365 / 12 / c.n;
      if (c.unit === 'weeks') return 52 / 12 / c.n;
      return 1 / c.n;
    }
  }
}
