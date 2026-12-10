import { txSign } from './helpers';
import { todayStr, fromDateStr, toDateStr } from './now';
import type { Account, Transaction } from './types';

// Pure data migrations shared by boot-time hydration (`persist.ts`) and
// backup restore (`backup/index.ts`) — an old backup file carries the same
// old shapes an old install's database does.

/** The day before the earliest existing transaction (or today, if none) —
 * so a backfilled `opening_balance` sorts before every real transaction. */
function earliestDateMinusOne(transactions: Transaction[]): string {
  if (!transactions.length) return todayStr();
  const earliest = transactions.reduce((min, t) => (t.date < min ? t.date : min), transactions[0].date);
  const d = fromDateStr(earliest);
  d.setDate(d.getDate() - 1);
  return toDateStr(d);
}

/** Data from before ledger-derived balances stored each account's balance
 * as a raw number. Adds one `opening_balance` row per account sized so the
 * derived balance equals that old number. */
export function backfillOpeningBalances(accounts: Account[], transactions: Transaction[], legacy: Record<string, number>): Transaction[] {
  const additions: Transaction[] = [];
  const date = earliestDateMinusOne(transactions);
  for (const a of accounts) {
    const oldBalance = legacy[a.id] ?? 0;
    const inLedger = transactions.filter((t) => t.accountId === a.id).reduce((sum, t) => sum + txSign(t) * t.amount, 0);
    const opening = oldBalance - inLedger;
    if (opening !== 0) {
      additions.push({
        id: 'tx' + Date.now() + Math.random().toString(36).slice(2, 6),
        title: 'Opening balance', catId: '', accountId: a.id, type: 'opening_balance',
        amount: opening, date, tags: [], profileId: 'me',
      });
    }
  }
  return additions.length ? transactions.concat(additions) : transactions;
}

/** Older data keyed "this month only" budget overrides by a month offset
 * relative to the day it was saved (`budgetId:-1`). Re-keys them to the
 * calendar month they meant (`budgetId:YYYY-MM`), counting from `anchor`
 * (today for a live install; the export date for a backup). Returns the
 * same object when there's nothing to do. */
export function migrateBudgetOverrideKeys(ov: Record<string, number>, anchor: Date = new Date()): Record<string, number> {
  const isOld = (k: string) => /:-?\d+$/.test(k) && !/:\d{4}-\d{2}$/.test(k);
  const keys = Object.keys(ov);
  if (!keys.some(isOld)) return ov;
  const out: Record<string, number> = {};
  for (const k of keys) {
    const m = k.match(/^(.*):(-?\d+)$/);
    if (m && isOld(k)) {
      const d = new Date(anchor.getFullYear(), anchor.getMonth() + parseInt(m[2], 10), 1);
      out[`${m[1]}:${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`] = ov[k];
    } else out[k] = ov[k];
  }
  return out;
}
