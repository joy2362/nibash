import { useStore } from './useStore';
import {
  accountsRepo, categoriesRepo, profilesRepo, peopleRepo, debtsRepo, billsRepo,
  subscriptionsRepo, recurringTransactionsRepo, goalsRepo, budgetsRepo, budgetOverridesRepo, shoppingListsRepo,
  shoppingTemplatesRepo, notesRepo, transactionsRepo, settingsRepo, readLegacyAccountBalances,
} from '../db/repo';
import { seedProfiles, seedWidgets } from './seed';
import { backfillOpeningBalances, migrateBudgetOverrideKeys } from './migrations';
import type { AppState, Account, Transaction } from './types';

type PersistedSlice = keyof Pick<AppState,
  | 'accounts' | 'categories' | 'profiles' | 'people' | 'debts' | 'bills' | 'subscriptions'
  | 'recurringTransactions' | 'goals' | 'budgets' | 'budgetOverrides' | 'shoppingLists' | 'shoppingTemplates'
  | 'notesList' | 'transactions'
>;

const SETTINGS_KEYS = ['currency', 'pinLockOn', 'biometricOn', 'notifOn', 'weeklyEmailOn', 'lastWeeklySummaryAt', 'autoBackupOption', 'lastExportAt', 'lastAutoBackupAt', 'ledgerBalancesMigrated', 'welcomeTourSeen', 'hideBalances', 'widgets', 'budgetAlertsSent'] as const;

/** One-time backfill for an install that predates ledger-derived balances
 * (PLAN.md's "Part D") — reads the old raw `balance` column and adds the
 * matching `opening_balance` rows. Gated by `ledgerBalancesMigrated`. */
async function migrateLedgerBalances(accounts: Account[], transactions: Transaction[]): Promise<Transaction[]> {
  return backfillOpeningBalances(accounts, transactions, await readLegacyAccountBalances());
}

let hydrated = false;
let unsubscribe: (() => void) | null = null;

/** Loads persisted data into the store on boot, seeding the database with the
 * sample dataset on a genuinely first run so the out-of-box experience is
 * unchanged. Must be awaited before rendering past the splash screen.
 * Resolves whether this was a first run — App.tsx uses that to skip the
 * recurrence sync on the same boot as a fresh seed (see
 * `recurrenceSync.ts`'s `initRecurrenceSync`). */
export async function hydrateStore(): Promise<boolean> {
  const [
    accounts, categories, profiles, people, debts, bills, subscriptions, recurringTransactions,
    goals, budgets, budgetOverrides, shoppingLists, shoppingTemplates, notesList,
    transactions, settings,
  ] = await Promise.all([
    accountsRepo.getAll(), categoriesRepo.getAll(), profilesRepo.getAll(), peopleRepo.getAll(),
    debtsRepo.getAll(), billsRepo.getAll(), subscriptionsRepo.getAll(), recurringTransactionsRepo.getAll(),
    goalsRepo.getAll(), budgetsRepo.getAll(), budgetOverridesRepo.getAll(), shoppingListsRepo.getAll(),
    shoppingTemplatesRepo.getAll(), notesRepo.getAll(), transactionsRepo.getAll(), settingsRepo.get(),
  ]);

  // A genuinely fresh install now leaves accounts/categories/transactions
  // empty indefinitely (no auto-seeded demo data), so their emptiness can no
  // longer signal "first run" — every subsequent launch before the user adds
  // anything would otherwise be misdetected as first-run too, re-seeding
  // `widgets`/`profiles` and stomping every setting the user had already
  // changed. `settings` is only ever null before `persistAll()`'s first
  // write, making it the one reliable "has this database ever been
  // initialized" signal.
  const isFirstRun = settings === null;

  if (isFirstRun) {
    // A genuinely fresh install starts completely empty — no demo accounts,
    // transactions, bills, etc. The one exception is a single "Me" profile
    // (filtered out of seedProfiles, which also has a demo "Nadia" entry):
    // profileId defaults to 'me' throughout the app and Home's avatar/name
    // reads profiles[0], so that's a structural baseline, not sample content.
    // widgets keeps seedWidgets' toggle defaults for the same reason — a
    // settings default, not fake financial data.
    useStore.setState({
      accounts: [], categories: [], profiles: seedProfiles.filter((p) => p.id === 'me'), people: [],
      debts: [], bills: [], subscriptions: [], recurringTransactions: [],
      goals: [], budgets: [], budgetOverrides: {}, shoppingLists: [],
      shoppingTemplates: [], notesList: [], transactions: [],
      widgets: seedWidgets, ledgerBalancesMigrated: true,
    });
    await persistAll(useStore.getState());
  } else {
    const alreadyMigrated = !!(settings as (Partial<AppState> | null))?.ledgerBalancesMigrated;
    const ledgerTransactions = alreadyMigrated ? transactions : await migrateLedgerBalances(accounts, transactions);
    // Older builds saved new expenses/income with no profile (the form's
    // "Me" chip started unselected) — treat those as Me, the documented
    // default, so per-profile totals include them.
    const finalTransactions = ledgerTransactions.some((t) => !t.profileId)
      ? ledgerTransactions.map((t) => (t.profileId ? t : { ...t, profileId: 'me' }))
      : ledgerTransactions;
    const finalOverrides = migrateBudgetOverrideKeys(budgetOverrides);
    useStore.setState({
      accounts, categories, profiles, people, debts, bills, subscriptions, recurringTransactions, goals, budgets,
      budgetOverrides: finalOverrides, shoppingLists, shoppingTemplates, notesList: notesList, transactions: finalTransactions,
      ...(settings ?? {}),
      ledgerBalancesMigrated: true,
    });
    if (finalOverrides !== budgetOverrides) await budgetOverridesRepo.replaceAll(finalOverrides);
    if (finalTransactions !== transactions) {
      await transactionsRepo.replaceAll(finalTransactions);
      await settingsRepo.set(pickSettings(useStore.getState()));
    }
  }

  hydrated = true;
  startAutoPersist();
  return isFirstRun;
}

/** Only used for the first-run seed and for tests; ordinary changes flow
 * through the auto-persist subscription below. */
async function persistAll(state: AppState): Promise<void> {
  await Promise.all([
    accountsRepo.replaceAll(state.accounts),
    categoriesRepo.replaceAll(state.categories),
    profilesRepo.replaceAll(state.profiles),
    peopleRepo.replaceAll(state.people),
    debtsRepo.replaceAll(state.debts),
    billsRepo.replaceAll(state.bills),
    subscriptionsRepo.replaceAll(state.subscriptions),
    recurringTransactionsRepo.replaceAll(state.recurringTransactions),
    goalsRepo.replaceAll(state.goals),
    budgetsRepo.replaceAll(state.budgets),
    budgetOverridesRepo.replaceAll(state.budgetOverrides),
    shoppingListsRepo.replaceAll(state.shoppingLists),
    shoppingTemplatesRepo.replaceAll(state.shoppingTemplates),
    notesRepo.replaceAll(state.notesList),
    transactionsRepo.replaceAll(state.transactions),
    settingsRepo.set(pickSettings(state)),
  ]);
}

function pickSettings(state: AppState) {
  return {
    currency: state.currency,
    pinLockOn: state.pinLockOn,
    biometricOn: state.biometricOn,
    notifOn: state.notifOn,
    weeklyEmailOn: state.weeklyEmailOn,
    lastWeeklySummaryAt: state.lastWeeklySummaryAt,
    autoBackupOption: state.autoBackupOption,
    lastExportAt: state.lastExportAt,
    lastAutoBackupAt: state.lastAutoBackupAt,
    ledgerBalancesMigrated: state.ledgerBalancesMigrated,
    welcomeTourSeen: state.welcomeTourSeen,
    hideBalances: state.hideBalances,
    widgets: state.widgets,
    budgetAlertsSent: state.budgetAlertsSent,
  };
}

const SLICE_REPOS: Record<PersistedSlice, { replaceAll: (v: any) => Promise<void> }> = {
  accounts: accountsRepo, categories: categoriesRepo, profiles: profilesRepo, people: peopleRepo,
  debts: debtsRepo, bills: billsRepo, subscriptions: subscriptionsRepo,
  recurringTransactions: recurringTransactionsRepo, goals: goalsRepo,
  budgets: budgetsRepo, budgetOverrides: budgetOverridesRepo, shoppingLists: shoppingListsRepo,
  shoppingTemplates: shoppingTemplatesRepo, notesList: notesRepo, transactions: transactionsRepo,
};

/** Watches the store and writes through to SQLite whenever a persisted slice
 * changes reference — i.e. whenever any action mutates it. This is deliberately
 * derived from state shape rather than hand-added to each of the ~50 store
 * actions, so a new action can never "forget" to persist its effect. */
function startAutoPersist() {
  unsubscribe?.();
  unsubscribe = useStore.subscribe((state, prev) => {
    if (!hydrated) return;
    for (const key of Object.keys(SLICE_REPOS) as PersistedSlice[]) {
      if (state[key] !== prev[key]) SLICE_REPOS[key].replaceAll(state[key] as any);
    }
    if (SETTINGS_KEYS.some((k) => state[k] !== prev[k])) {
      settingsRepo.set(pickSettings(state));
    }
  });
}
