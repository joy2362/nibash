import { create } from 'zustand';
import type {
  AppState, FormState, ModalKind, DashKey, Account, Category, Profile, Person, Transaction,
} from './types';
import {
  seedAccounts, seedCategories, seedProfiles, seedPeople, seedDebts, buildSeedBills,
  buildSeedSubscriptions, buildSeedRecurring, seedGoals, seedBudgets, seedShoppingLists, seedShoppingTemplates,
  seedNotes, buildSeedTransactions, seedWidgets,
} from './seed';
import {
  accById, catById, dayFmt, monthKey, personById, namesAreSimilar, activeAccounts, activeCategories,
  accountBalances, debtRemaining, fmtAbs, activePeople, budgetOverrideKey, BALANCE_ADJUSTMENT,
} from './helpers';
import { todayStr, today, toDateStr, fromDateStr, tryFromDateStr } from './now';
import { nextOccurrence, parseShortDate } from './recurrence';
import {
  hasPinSet, setPin, verifyPin, generateRecoveryKey, setRecoveryKeyHash, verifyRecoveryKeyMatch,
  getPinLockout, recordFailedPin, clearFailedPins,
} from '../security/pin';
import { isBiometricAvailable, authenticateWithBiometric } from '../security/biometric';
import { ensureNotificationPermission } from '../notifications';
import { pickReceiptImage, deleteReceiptFile } from '../backup/attachments';
import { pickContact } from '../contacts';

// `../backup` imports this store, so it's pulled in lazily to avoid a static
// import cycle (same reasoning as notifications/wire.ts).
function backupApi(): typeof import('../backup') {
  return require('../backup');
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong.';
}

async function runExport(fn: () => Promise<void>, okText: string) {
  if (useStore.getState().backupBusy) return;
  useStore.setState({ backupBusy: true, backupToastText: '' });
  try {
    await fn();
    useStore.setState({ backupToastText: okText });
  } catch (e) {
    useStore.setState({ backupToastText: errMsg(e) });
  } finally {
    useStore.setState({ backupBusy: false });
  }
}

/** "80%" -> 80, "Off" / anything unparseable -> undefined (alerts off). */
function parseAlertPct(v: string): number | undefined {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** The account a form should preselect: `preferred` if it's still active
 * (not archived), else the first active account. */
function pickAccount(state: AppState, preferred?: string | null): string | null {
  const accs = activeAccounts(state);
  return (preferred && accs.some((a) => a.id === preferred) ? preferred : accs[0]?.id) ?? null;
}

/** Default date for a new entry — always today, even while viewing another
 * month (PRD §8: avoid accidental backdating; the date is editable). */
function defaultTxDate(_state: AppState): string {
  return todayStr();
}

function newTxId(): string {
  return 'tx' + Date.now() + Math.random().toString(36).slice(2, 6);
}

const SHOPPING_CATEGORY_HINT = /grocer|bazar|bazaar|shopping|food/i;

function defaultProfileId(state: AppState): string | null {
  return state.profiles.find((p) => p.id === 'me')?.id ?? state.profiles[0]?.id ?? null;
}

/** Legacy free-text goal dates ("Dec 2026") -> `YYYY-MM-DD`, else ''. */
function goalDateToIso(text: string): string {
  if (!text) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const d = parseShortDate(/^\d/.test(text.trim()) ? text : `1 ${text}`, today());
  return d ? toDateStr(d) : '';
}

const ENTER_AMOUNT = 'Enter an amount greater than 0.';

function resetForm(state: AppState): FormState {
  const accs = activeAccounts(state);
  return {
    fAmount: '', fTitle: '', fTags: '', fQty: '', fPhone: '',
    fCatId: null, fAccId: accs[0]?.id ?? null, fProfileId: defaultProfileId(state),
    fDebtDirection: 'owe', fDebtPersonId: null,
    fTransferFrom: accs[0]?.id ?? null,
    fTransferTo: accs[1]?.id ?? accs[0]?.id ?? null,
    fShoppingListId: state.shoppingLists[0]?.id ?? null,
    fAccountType: 'Bank', fAccountIncludeTotal: true, fAccountCreditLimit: '',
    fCategoryType: 'expense', fRelationship: 'Friend', fRepeat: 'Monthly', fAlertPct: '80%',
    fBudgetCatId: null, fRecurringType: 'expense',
    fBillAmountVaries: false, fBillReminder: '3 days before', fDueDate: todayStr(),
    fDebtReminderDate: '', fReceiptUri: '', fApplyScope: 'going', formError: '',
    fTxDate: defaultTxDate(state), fNote: '', fDebtAccId: '', fOverdraftAck: '',
    fShopCreateExpense: true, fAdjNegative: false,
  };
}

/** Shared by `finishSplash` (tour already seen) and `tourFinish` (tour just
 * finished on a first run) — routes to PIN setup/unlock if App Lock is on,
 * else straight to the dashboard. */
async function proceedPastSplash(set: (partial: Partial<Store>) => void, get: () => Store): Promise<void> {
  const s = get();
  if (!s.pinLockOn) { set({ screen: 'dash' }); return; }
  const alreadySet = await hasPinSet();
  const lock = await getPinLockout();
  set({ screen: 'pin', pinRecoveryStep: alreadySet ? null : 'setup', pinEntry: '', pinError: '', pinLockedUntil: lock.lockedUntil });
}

interface Actions {
  // navigation
  goHome: () => void;
  goActivity: () => void;
  goPlans: () => void;
  goMore: () => void;
  goBudgets: () => void;
  goBills: () => void;
  goDebts: () => void;
  goShopping: () => void;
  goGoals: () => void;
  goSubscriptions: () => void;
  viewAllActivity: () => void;
  openSearch: () => void;
  closeSearch: () => void;
  backToMore: () => void;
  backToAccounts: () => void;
  backToPeople: () => void;
  backToDebts: () => void;
  backToLists: () => void;
  setDash: (d: DashKey) => void;
  openAccountDetail: (id: string) => void;
  openDebtDetail: (id: string) => void;
  openPersonDetail: (id: string) => void;
  openShoppingDetail: (id: string) => void;
  setPlansTab: (t: AppState['plansTab']) => void;
  setCatTab: (t: AppState['catTab']) => void;
  setDebtsTab: (t: AppState['debtsTab']) => void;

  monthPrev: () => void;
  monthNext: () => void;
  monthToday: () => void;
  openMonthPicker: () => void;
  pickMonth: (offset: number) => void;

  // pin / splash
  finishSplash: () => Promise<void>;
  tourNext: () => void;
  tourBack: () => void;
  tourFinish: () => Promise<void>;
  openWelcomeTour: () => void;
  checkBiometricAvailability: () => Promise<void>;
  pressKey: (k: string) => void;
  useFingerprint: () => Promise<void>;
  openForgotPin: () => void;
  cancelPinRecovery: () => void;
  selectBiometricOption: () => void;
  selectKeyOption: () => void;
  continueRecovery: () => Promise<void>;
  setRecoveryKeyInput: (v: string) => void;
  verifyRecoveryKey: () => Promise<void>;
  pressNewPinKey: (k: string) => void;
  acknowledgeRecoveryKey: () => void;

  // fab / modal
  toggleFab: () => void;
  closeFab: () => void;
  closeModal: () => void;
  openTxModal: (type: 'expense' | 'income', id: string | null) => void;
  openExpenseModal: () => void;
  openIncomeModal: () => void;
  openTransferModal: () => void;
  openDebtModal: () => void;
  openDebtModalFor: (personId: string) => void;
  deleteDebtPayment: (index: number) => void;
  openEditShoppingList: () => void;
  deleteShoppingList: () => void;
  editShoppingItem: (itemId: string) => void;
  deleteShoppingItem: () => void;
  confirmRegenerateRecoveryKey: () => Promise<void>;
  cancelDisablePinLock: () => void;
  openShoppingItemModalFromFab: () => void;
  openShoppingItemModal: () => void;
  addShoppingList: () => void;
  createShoppingList: () => void;
  setShoppingListRepeat: (listId: string, repeat: string) => void;
  openTemplatePicker: () => void;
  useShoppingTemplate: (tplId: string) => void;
  saveAsTemplate: () => void;
  askDelete: (title: string, message: string, reassignList: { id: string; label: string }[] | null, onConfirm: ((targetId: string | null) => void) | null) => void;
  confirmDeleteRun: () => void;
  openAddAccount: () => void;
  openEditAccount: () => void;
  deleteAccount: () => void;
  openAddCategory: () => void;
  editCategory: (catId: string) => void;
  deleteCategory: () => void;
  openAddProfile: () => void;
  editProfile: (profileId: string) => void;
  deleteProfile: () => void;
  openAddPerson: () => void;
  editPerson: (personId: string) => void;
  importFromContacts: () => Promise<void>;
  deletePerson: () => void;
  openAddBudget: () => void;
  editBudget: (budgetId: string) => void;
  deleteBudget: () => void;
  openAddGoal: () => void;
  editGoal: (goalId: string) => void;
  contributeGoal: (goalId: string) => void;
  withdrawGoal: (goalId: string) => void;
  askDeleteGoal: () => void;
  confirmGoalDelete: () => void;
  openAddBill: () => void;
  editBill: (billId: string) => void;
  deleteBill: () => void;
  payBill: (billId: string) => void;
  openAddSubscription: () => void;
  editSubscription: (subId: string) => void;
  cancelSubscription: () => void;
  openAddRecurring: () => void;
  editRecurring: (id: string) => void;
  deleteRecurringTx: () => void;
  skipRecurringTx: (id: string) => void;
  logRecurringTx: (id: string) => void;
  openDebtPaymentModal: () => void;
  openRecoveryKey: () => void;

  saveTransaction: () => void;
  deleteTransaction: () => void;
  openTxDetail: (id: string) => void;
  deleteLedgerTx: () => void;
  openEditDebt: () => void;
  deleteDebt: () => void;
  openAdjustBalance: () => void;
  lockApp: () => Promise<void>;
  undoDelete: () => void;
  dismissUndo: () => void;
  quickAddCategory: (name: string) => void;

  toggleWidget: (key: keyof AppState['widgets']) => void;
  togglePinLock: () => Promise<void>;
  toggleBiometric: () => Promise<void>;
  toggleNotif: () => Promise<void>;
  toggleWeeklyEmail: () => void;
  toggleHideBalances: () => void;
  toggleBackupEncrypt: () => void;
  toggleUseRecoveryKey: () => void;
  runBackup: () => Promise<void>;
  runRestore: () => Promise<void>;
  confirmRestore: () => Promise<void>;
  cancelRestore: () => void;
  setRestorePassword: (v: string) => void;
  exportCsv: () => Promise<void>;
  exportJson: () => Promise<void>;
  exportPdf: () => Promise<void>;
  setBackupPassword: (v: string) => void;
  setBackupPasswordConfirm: (v: string) => void;
  setAutoBackupOption: (v: AppState['autoBackupOption']) => void;
  pickReceipt: () => Promise<void>;
  clearReceipt: () => void;
  toggleModalIncludeTotal: () => void;
  toggleShoppingItem: (listId: string, itemId: string) => void;
  sameAsEstimated: () => void;
  confirmShoppingCheck: () => void;
  deleteNote: (id: string) => void;
  addNote: () => void;
  setNewNoteText: (v: string) => void;

  // simple field setters used across modals
  setField: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  setCurrency: (c: string) => void;
  setTxFilter: (f: AppState['txFilter']) => void;
  setTagFilter: (tag: string | null) => void;
  setTxSearch: (v: string) => void;
  setSearchQuery: (v: string) => void;
  setCalSelectedDate: (d: string) => void;
  setGoalDeleteChoice: (c: AppState['goalDeleteChoice']) => void;
  setGoalDeleteAccountId: (id: string) => void;
  setGoalDeleteCategoryId: (id: string) => void;
  setConfirmReassignTarget: (id: string) => void;
  setApplyScope: (s: AppState['fApplyScope']) => void;
}

export type Store = AppState & Actions;

const initialState: AppState = {
  screen: 'splash', pinEntry: '', dash: 'home', monthOffset: 0, fabOpen: false,
  modal: null, modalMode: 'add', editId: null,
  welcomeTourSeen: false, tourStep: 0, tourOrigin: 'firstRun',
  pinRecoveryStep: null, recoveryOption: 'biometric', recoveryKeyInput: '', newPinEntry: '', newPinFirst: '',
  pinError: '', biometricAvailable: false, newRecoveryKeyText: '', securityMessage: '',
  fAmount: '', fTitle: '', fTags: '', fQty: '', fPhone: '',
  fCatId: null, fAccId: null, fProfileId: null,
  fDebtDirection: 'owe', fDebtPersonId: null,
  fTransferFrom: null, fTransferTo: null,
  fShoppingListId: null, fAccountType: 'Bank', fAccountIncludeTotal: true, fAccountCreditLimit: '',
  fCategoryType: 'expense', fRelationship: 'Friend', fRepeat: 'Monthly', fAlertPct: '80%',
  fBudgetCatId: null, fRecurringType: 'expense',
  fBillAmountVaries: false, fBillReminder: '3 days before', fDueDate: '', fDebtReminderDate: '', fReceiptUri: '',
  fApplyScope: 'going', formError: '',
  fTxDate: '', fNote: '', fDebtAccId: '', fOverdraftAck: '', undoTx: null, undoExtra: [],
  fShopCreateExpense: true, fAdjNegative: false, pinLockedUntil: 0,
  txFilter: 'all', txSearch: '', searchQuery: '', tagFilter: null,
  plansTab: 'lists', activeListId: null, catTab: 'expense', debtsTab: 'debts',
  activeDebtId: null, activePersonId: null, activeAccountId: null, calSelectedDate: null,
  backupEncrypt: false, useRecoveryKey: false, backupPassword: '', backupPasswordConfirm: '', backupToastText: '',
  backupBusy: false, restorePending: null, restorePassword: '',
  confirmTitle: '', confirmMessage: '', confirmReassignRaw: null, confirmReassignTarget: null, confirmAction: null,
  goalDeleteChoice: 'return', goalDeleteAccountId: null, goalDeleteCategoryId: null,
  fShoppingCheckListId: null, fShoppingCheckItemId: null,
  budgetOverrides: {},
  budgetAlertsSent: {},
  shoppingTemplates: seedShoppingTemplates,
  autoBackupOption: 'Daily', lastExportAt: 0, lastAutoBackupAt: 0, ledgerBalancesMigrated: false, currency: '৳',
  pinLockOn: true, biometricOn: false, notifOn: true, notifMessage: '', weeklyEmailOn: false, hideBalances: false, lastWeeklySummaryAt: 0,
  widgets: seedWidgets,
  newNoteText: '',
  accounts: seedAccounts,
  categories: seedCategories,
  profiles: seedProfiles,
  people: seedPeople,
  debts: seedDebts,
  bills: buildSeedBills(),
  subscriptions: buildSeedSubscriptions(),
  recurringTransactions: buildSeedRecurring(),
  goals: seedGoals,
  budgets: seedBudgets,
  shoppingLists: seedShoppingLists,
  notesList: seedNotes,
  transactions: buildSeedTransactions(),
};

export const useStore = create<Store>((set, get) => ({
  ...initialState,

  // ---------- navigation ----------
  goHome: () => set({ dash: 'home', fabOpen: false }),
  goActivity: () => set({ dash: 'activity', fabOpen: false }),
  goPlans: () => set({ dash: 'plans', fabOpen: false }),
  goMore: () => set({ dash: 'more', fabOpen: false }),
  goBudgets: () => set({ dash: 'plans', plansTab: 'budgets' }),
  goBills: () => set({ dash: 'moreBills' }),
  goDebts: () => set({ dash: 'moreDebts', debtsTab: 'debts' }),
  goShopping: () => set({ dash: 'plans', plansTab: 'lists' }),
  goGoals: () => set({ dash: 'plans', plansTab: 'goals' }),
  goSubscriptions: () => set({ dash: 'moreSubscriptions' }),
  viewAllActivity: () => set({ dash: 'activity' }),
  openSearch: () => set({ dash: 'search' }),
  closeSearch: () => set({ dash: 'home', searchQuery: '' }),
  backToMore: () => set({ dash: 'more' }),
  backToAccounts: () => set({ dash: 'moreAccounts' }),
  backToPeople: () => set({ dash: 'moreDebts', debtsTab: 'people' }),
  backToDebts: () => set({ dash: 'moreDebts', debtsTab: 'debts' }),
  backToLists: () => set({ dash: 'plans', plansTab: 'lists' }),
  setDash: (d) => set({ dash: d }),
  openAccountDetail: (id) => set({ dash: 'moreAccountDetail', activeAccountId: id }),
  openDebtDetail: (id) => set({ dash: 'moreDebtDetail', activeDebtId: id }),
  openPersonDetail: (id) => set({ dash: 'morePersonDetail', activePersonId: id }),
  openShoppingDetail: (id) => set({ dash: 'plansShoppingDetail', activeListId: id }),
  setPlansTab: (t) => set({ plansTab: t }),
  setCatTab: (t) => set({ catTab: t }),
  setDebtsTab: (t) => set({ debtsTab: t }),

  monthPrev: () => set((s) => ({ monthOffset: s.monthOffset - 1, calSelectedDate: null })),
  monthNext: () => set((s) => ({ monthOffset: s.monthOffset + 1, calSelectedDate: null })),
  monthToday: () => set({ monthOffset: 0, calSelectedDate: null }),
  openMonthPicker: () => set({ modal: 'monthPicker' }),
  pickMonth: (offset) => set({ monthOffset: offset, modal: null, calSelectedDate: null }),

  // ---------- splash / pin ----------
  // `pinRecoveryStep` doubles as the PIN-screen sub-mode: null = normal
  // unlock, 'setup' = first PIN ever being created (pinLockOn is on but
  // SecureStore has no hash yet — happens on first launch, or right after
  // togglePinLock turns the lock on), 'showKey' = the freshly-generated
  // Recovery Key must be acknowledged before continuing, and
  // 'options'/'key'/'newpin' are the existing "Forgot PIN?" steps.
  finishSplash: async () => {
    const s = get();
    if (!s.welcomeTourSeen) { set({ screen: 'tour', tourStep: 0, tourOrigin: 'firstRun' }); return; }
    await proceedPastSplash(set, get);
  },
  tourNext: () => set((s) => ({ tourStep: s.tourStep + 1 })),
  tourBack: () => set((s) => ({ tourStep: Math.max(s.tourStep - 1, 0) })),
  tourFinish: async () => {
    set({ welcomeTourSeen: true });
    if (get().tourOrigin === 'replay') { set({ screen: 'dash' }); return; }
    await proceedPastSplash(set, get);
  },
  openWelcomeTour: () => set({ screen: 'tour', tourStep: 0, tourOrigin: 'replay' }),
  checkBiometricAvailability: async () => {
    const available = await isBiometricAvailable();
    set({ biometricAvailable: available });
  },
  pressKey: (k) => {
    if (k === '') return;
    if (k === '⌫') { set((s) => ({ pinEntry: s.pinEntry.slice(0, -1), pinError: '' })); return; }
    const s = get();
    if (s.pinLockedUntil > Date.now()) return;
    if (s.pinEntry.length >= 4) return;
    const next = s.pinEntry + k;
    set({ pinEntry: next, pinError: '' });
    if (next.length === 4) {
      setTimeout(async () => {
        const ok = await verifyPin(next);
        if (ok) {
          await clearFailedPins();
          if (get().pinRecoveryStep === 'disable') {
            set({ screen: 'dash', dash: 'moreSettings', pinRecoveryStep: null, pinLockOn: false, pinEntry: '', pinLockedUntil: 0 });
            return;
          }
          set({ screen: 'dash', pinEntry: '', pinLockedUntil: 0 });
        } else {
          const lock = await recordFailedPin();
          set({ pinEntry: '', pinError: 'Incorrect PIN', pinLockedUntil: lock.lockedUntil });
        }
      }, 200);
    }
  },
  useFingerprint: async () => {
    const ok = await authenticateWithBiometric();
    if (ok) { await clearFailedPins(); set({ screen: 'dash', pinError: '', pinLockedUntil: 0 }); }
  },
  openForgotPin: () => {
    const s = get();
    set({
      pinRecoveryStep: 'options',
      recoveryOption: s.biometricAvailable && s.biometricOn ? 'biometric' : 'key',
      pinError: '',
    });
  },
  cancelPinRecovery: () => set({ pinRecoveryStep: null, recoveryKeyInput: '', newPinEntry: '', newPinFirst: '', pinError: '' }),
  cancelDisablePinLock: () => set({ screen: 'dash', pinRecoveryStep: null, pinEntry: '', pinError: '' }),
  selectBiometricOption: () => set({ recoveryOption: 'biometric' }),
  selectKeyOption: () => set({ recoveryOption: 'key' }),
  continueRecovery: async () => {
    const s = get();
    if (s.recoveryOption === 'biometric') {
      const ok = await authenticateWithBiometric();
      if (ok) { await clearFailedPins(); set({ screen: 'dash', pinRecoveryStep: null, pinError: '', pinLockedUntil: 0 }); }
      else set({ pinError: 'Biometric authentication failed' });
      return;
    }
    set({ pinRecoveryStep: 'key', pinError: '' });
  },
  setRecoveryKeyInput: (v) => set({ recoveryKeyInput: v }),
  verifyRecoveryKey: async () => {
    const s = get();
    const ok = await verifyRecoveryKeyMatch(s.recoveryKeyInput);
    if (ok) set({ pinRecoveryStep: 'newpin', recoveryKeyInput: '', pinError: '', newPinEntry: '', newPinFirst: '' });
    else set({ pinError: "That recovery key doesn't match" });
  },
  pressNewPinKey: (k) => {
    if (k === '') return;
    if (k === '⌫') { set((s) => ({ newPinEntry: s.newPinEntry.slice(0, -1), pinError: '' })); return; }
    const s = get();
    if (s.newPinEntry.length >= 4) return;
    const next = s.newPinEntry + k;
    set({ newPinEntry: next, pinError: '' });
    if (next.length === 4) {
      setTimeout(async () => {
        // Ask for the PIN twice — a typo here would otherwise lock the user
        // out until they find their Recovery Key.
        const first = get().newPinFirst;
        if (!first) { set({ newPinFirst: next, newPinEntry: '' }); return; }
        if (first !== next) { set({ newPinFirst: '', newPinEntry: '', pinError: 'Those PINs didn’t match. Start again.' }); return; }
        set({ newPinFirst: '' });
        await setPin(next);
        const st = get();
        if (st.pinRecoveryStep === 'setup') {
          const key = await generateRecoveryKey();
          await setRecoveryKeyHash(key);
          set({ pinRecoveryStep: 'showKey', newRecoveryKeyText: key, newPinEntry: '' });
        } else {
          await clearFailedPins();
          set({ screen: 'dash', pinRecoveryStep: null, pinEntry: '', newPinEntry: '', pinLockedUntil: 0 });
        }
      }, 350);
    }
  },
  acknowledgeRecoveryKey: () => set({ screen: 'dash', pinRecoveryStep: null, newRecoveryKeyText: '' }),

  toggleFab: () => set((s) => ({ fabOpen: !s.fabOpen })),
  closeFab: () => set({ fabOpen: false }),

  // ---------- modal open/close ----------
  closeModal: () => set({ modal: null, editId: null }),
  openTxModal: (type, id) => {
    const s = get();
    if (id) {
      const t = s.transactions.find((x) => x.id === id)!;
      set({ ...resetForm(s), modal: type, modalMode: 'edit', editId: id, fAmount: String(t.amount), fTitle: t.title, fCatId: t.catId, fAccId: t.accountId, fTags: t.tags.join(', '), fProfileId: t.profileId || defaultProfileId(s), fReceiptUri: t.receiptUri ?? '', fTxDate: t.date, fNote: t.note ?? '' });
    } else {
      set({ ...resetForm(s), modal: type, modalMode: 'add', editId: null });
    }
  },
  openExpenseModal: () => { get().openTxModal('expense', null); set({ fabOpen: false }); },
  openIncomeModal: () => { get().openTxModal('income', null); set({ fabOpen: false }); },
  openTransferModal: () => set((s) => ({ ...resetForm(s), modal: 'transfer', modalMode: 'add', fabOpen: false })),
  openDebtModal: () => set((s) => ({ ...resetForm(s), modal: 'debt', modalMode: 'add', fabOpen: false })),
  openDebtModalFor: (personId) => set((s) => ({ ...resetForm(s), modal: 'debt', modalMode: 'add', fabOpen: false, fDebtPersonId: personId })),
  openShoppingItemModalFromFab: () => set((s) => ({ ...resetForm(s), modal: 'shoppingItem', modalMode: 'add', fabOpen: false })),
  openShoppingItemModal: () => set((s) => ({ ...resetForm(s), modal: 'shoppingItem', modalMode: 'add', fShoppingListId: s.activeListId })),
  addShoppingList: () => set((s) => ({ ...resetForm(s), modal: 'newShoppingList', modalMode: 'add', fTitle: '', fRepeat: 'One-time' })),
  createShoppingList: () => {
    const s = get();
    const id = 'list' + Date.now();
    const name = s.fTitle.trim() || `Untitled list ${s.shoppingLists.length + 1}`;
    const next = s.fRepeat !== 'One-time' ? nextOccurrence(today(), s.fRepeat) : null;
    set({
      shoppingLists: s.shoppingLists.concat([{ id, name, budget: 0, items: [], repeat: s.fRepeat, nextDate: next ? toDateStr(next) : undefined }]),
      activeListId: id, dash: 'plansShoppingDetail', modal: null,
    });
  },
  setShoppingListRepeat: (listId, repeat) => {
    const s = get();
    const next = repeat !== 'One-time' ? nextOccurrence(today(), repeat) : null;
    set({
      shoppingLists: s.shoppingLists.map((l) => (l.id === listId
        ? { ...l, repeat, nextDate: next ? toDateStr(next) : undefined }
        : l)),
    });
  },
  openTemplatePicker: () => set({ modal: 'templatePicker' }),
  useShoppingTemplate: (tplId) => {
    const s = get();
    const tpl = s.shoppingTemplates.find((t) => t.id === tplId);
    if (!tpl) return;
    const id = 'list' + Date.now();
    set({
      shoppingLists: s.shoppingLists.concat([{
        id, name: tpl.name.replace(' Template', ''), budget: 0, repeat: 'One-time',
        items: tpl.items.map((it, i) => ({ id: 'i' + Date.now() + i, name: it.name, qty: it.qty, price: 0, checked: false })),
      }]),
      activeListId: id, dash: 'plansShoppingDetail', modal: null,
    });
  },
  saveAsTemplate: () => {
    const s = get();
    const list = s.shoppingLists.find((l) => l.id === s.activeListId);
    if (!list) return;
    set({ shoppingTemplates: s.shoppingTemplates.concat([{ id: 'tpl' + Date.now(), name: list.name + ' Template', items: list.items.map((it) => ({ name: it.name, qty: it.qty })) }]) });
  },
  askDelete: (title, message, reassignList, onConfirm) => {
    set({ modal: 'confirmDelete', confirmTitle: title, confirmMessage: message, confirmReassignRaw: reassignList, confirmReassignTarget: reassignList && reassignList.length ? reassignList[0].id : null, confirmAction: onConfirm });
  },
  confirmDeleteRun: () => {
    const s = get();
    if (s.confirmAction) s.confirmAction(s.confirmReassignTarget);
  },
  openAddAccount: () => set((s) => ({ ...resetForm(s), modal: 'account', modalMode: 'add' })),
  openEditAccount: () => {
    const s = get();
    const a = accById(s, s.activeAccountId);
    set({ ...resetForm(s), modal: 'account', modalMode: 'edit', editId: a.id, fTitle: a.name, fAccountType: a.type, fAccountIncludeTotal: a.includeInTotal, fAccountCreditLimit: a.creditLimit ? String(a.creditLimit) : '' });
  },
  // Soft delete (principle 4): the account is archived, not removed, so old
  // history still resolves its name and Backup/Restore can bring it back.
  // Everything that would keep *using* it (transactions, bills,
  // subscriptions, recurring items, debts) moves to the chosen account.
  deleteAccount: () => {
    const s = get();
    const a = accById(s, s.editId);
    const count = s.transactions.filter((t) => t.accountId === a.id).length;
    const refs = s.bills.filter((b) => b.accountId === a.id).length
      + s.subscriptions.filter((x) => x.accountId === a.id).length
      + s.recurringTransactions.filter((r) => r.accountId === a.id).length;
    const others = activeAccounts(s).filter((x) => x.id !== a.id);
    const reassign = (count > 0 || refs > 0) && others.length > 0 ? others.map((o) => ({ id: o.id, label: o.name })) : null;
    const used = [count > 0 ? `${count} transaction${count === 1 ? '' : 's'}` : '', refs > 0 ? `${refs} bill/subscription/recurring item${refs === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
    const message = !used
      ? 'Nothing uses this account yet. It will be removed from your lists.'
      : reassign
        ? `${used} use this account. Choose an account to move them to.`
        : `${used} use this account. They'll stay in your history, but the account will be hidden and no longer counted in your total.`;
    get().askDelete(`Delete "${a.name}"?`, message, reassign, (targetId) => {
      const move = <T extends { accountId?: string }>(x: T): T => (targetId && x.accountId === a.id ? { ...x, accountId: targetId } : x);
      set((st) => ({
        transactions: targetId ? st.transactions.map(move) : st.transactions,
        bills: targetId ? st.bills.map(move) : st.bills,
        subscriptions: targetId ? st.subscriptions.map(move) : st.subscriptions,
        recurringTransactions: targetId ? st.recurringTransactions.map(move) : st.recurringTransactions,
        debts: targetId ? st.debts.map(move) : st.debts,
        accounts: st.accounts.map((x) => (x.id === a.id ? { ...x, archived: true } : x)),
        modal: null, dash: 'moreAccounts',
      }));
    });
  },
  openAddCategory: () => set((s) => ({ ...resetForm(s), modal: 'category', modalMode: 'add', fCategoryType: s.catTab })),
  editCategory: (catId) => {
    const s = get();
    const cat = catById(s, catId);
    set({ ...resetForm(s), modal: 'category', modalMode: 'edit', editId: cat.id, fTitle: cat.name, fCategoryType: cat.type });
  },
  deleteCategory: () => {
    const s = get();
    const c = catById(s, s.editId);
    const count = s.transactions.filter((t) => t.catId === c.id).length;
    const refs = s.bills.filter((b) => b.catId === c.id).length
      + s.subscriptions.filter((x) => x.catId === c.id).length
      + s.recurringTransactions.filter((r) => r.catId === c.id).length;
    const hasBudget = s.budgets.some((b) => b.catId === c.id);
    const others = activeCategories(s, c.type).filter((x) => x.id !== c.id);
    const reassign = (count > 0 || refs > 0 || hasBudget) && others.length > 0 ? others.map((o) => ({ id: o.id, label: o.name })) : null;
    const used = [count > 0 ? `${count} transaction${count === 1 ? '' : 's'}` : '', refs > 0 ? `${refs} bill/subscription/recurring item${refs === 1 ? '' : 's'}` : '', hasBudget ? 'a budget' : ''].filter(Boolean).join(', ');
    const message = !used
      ? 'Nothing uses this category yet. It will be removed from your lists.'
      : reassign
        ? `${used} use this category. Choose a category to move them to.`
        : `${used} use this category. Past entries keep their label; ${hasBudget ? 'its budget will be removed and ' : ''}the category will be hidden.`;
    get().askDelete(`Delete "${c.name}"?`, message, reassign, (targetId) => {
      const move = <T extends { catId?: string }>(x: T): T => (targetId && x.catId === c.id ? { ...x, catId: targetId } : x);
      set((st) => {
        // A budget follows its category to the target unless the target
        // already has one (one budget per category) — then it's dropped.
        const targetHasBudget = !!targetId && st.budgets.some((b) => b.catId === targetId);
        const budgets = st.budgets
          .filter((b) => b.catId !== c.id || (!!targetId && !targetHasBudget))
          .map(move);
        return {
          transactions: targetId ? st.transactions.map(move) : st.transactions,
          bills: targetId ? st.bills.map(move) : st.bills,
          subscriptions: targetId ? st.subscriptions.map(move) : st.subscriptions,
          recurringTransactions: targetId ? st.recurringTransactions.map(move) : st.recurringTransactions,
          budgets,
          categories: st.categories.map((x) => (x.id === c.id ? { ...x, archived: true } : x)),
          modal: null, dash: 'moreCategories',
        };
      });
    });
  },
  openAddProfile: () => set((s) => ({ ...resetForm(s), modal: 'profile', modalMode: 'add' })),
  editProfile: (profileId) => {
    const s = get();
    const p = s.profiles.find((x) => x.id === profileId)!;
    set({ ...resetForm(s), modal: 'profile', modalMode: 'edit', editId: p.id, fTitle: p.name, fRelationship: p.relationship });
  },
  deleteProfile: () => {
    const s = get();
    const p = s.profiles.find((x) => x.id === s.editId);
    if (!p || p.id === 'me') { set({ modal: null }); return; }
    get().askDelete(`Delete "${p.name}"?`, 'Transactions attributed to this profile will be reassigned to Me.', null, () => {
      set((st) => ({
        transactions: st.transactions.map((t) => (t.profileId === p.id ? { ...t, profileId: 'me' } : t)),
        profiles: st.profiles.filter((x) => x.id !== p.id), modal: null, dash: 'moreProfiles',
      }));
    });
  },
  openAddPerson: () => set((s) => ({ ...resetForm(s), modal: 'person', modalMode: 'add' })),
  editPerson: (personId) => {
    const s = get();
    const p = personById(s, personId);
    set({ ...resetForm(s), modal: 'person', modalMode: 'edit', editId: p.id, fTitle: p.name, fPhone: p.phone, fQty: p.note });
  },
  importFromContacts: async () => {
    try {
      const picked = await pickContact();
      if (picked) set({ fTitle: picked.name, fPhone: picked.phone, formError: '' });
    } catch {
      set({ formError: 'Couldn’t open contacts. You can still type the name manually.' });
    }
  },
  deletePerson: () => {
    const s = get();
    const p = personById(s, s.activePersonId);
    const theirs = s.debts.filter((d) => d.personId === p.id);
    const outstanding = theirs.reduce((sum, d) => sum + debtRemaining(d), 0);
    if (outstanding > 0.005) {
      get().askDelete(`Can't delete "${p.name}"`, `There's still ${s.currency}${fmtAbs(outstanding)} outstanding with ${p.name}. Settle their debts first.`, null, null);
      return;
    }
    // Archived, not removed (principle 4) — settled debts keep the name.
    get().askDelete(`Delete "${p.name}"?`, theirs.length ? 'They’ll be hidden from your People list. Their settled debts stay in your history.' : 'This removes them from your People list.', null, () => {
      set((st) => ({ people: st.people.map((x) => (x.id === p.id ? { ...x, archived: true } : x)), modal: null, dash: 'moreDebts', debtsTab: 'people' }));
    });
  },
  openAddBudget: () => set((s) => ({ ...resetForm(s), modal: 'budget', modalMode: 'add' })),
  editBudget: (budgetId) => {
    const s = get();
    const b = s.budgets.find((x) => x.id === budgetId)!;
    set({ ...resetForm(s), modal: 'budget', modalMode: 'edit', editId: b.id, fBudgetCatId: b.catId, fAmount: String(b.amount), fAlertPct: b.alertThreshold != null ? `${b.alertThreshold}%` : 'Off', fApplyScope: 'going' });
  },
  deleteBudget: () => {
    const s = get();
    const b = s.budgets.find((x) => x.id === s.editId);
    if (!b) return;
    const cat = catById(s, b.catId);
    get().askDelete(`Delete "${cat.name}" budget?`, `This removes the ${s.currency}${fmtAbs(b.amount)}/month cap going forward. Past months' history is kept.`, null, () => {
      set((st) => ({ budgets: st.budgets.filter((x) => x.id !== b.id), modal: null }));
    });
  },
  openAddGoal: () => set((s) => ({ ...resetForm(s), modal: 'goal', modalMode: 'add', fDueDate: '' })),
  editGoal: (goalId) => {
    const s = get();
    const g = s.goals.find((x) => x.id === goalId)!;
    set({ ...resetForm(s), modal: 'goal', modalMode: 'edit', editId: g.id, fTitle: g.name, fAmount: String(g.target), fDueDate: goalDateToIso(g.targetDate) });
  },
  contributeGoal: (goalId) => set((s) => ({ ...resetForm(s), modal: 'goalContribute', modalMode: 'add', editId: goalId })),
  withdrawGoal: (goalId) => set((s) => ({ ...resetForm(s), modal: 'goalWithdraw', modalMode: 'add', editId: goalId })),
  askDeleteGoal: () => {
    const s = get();
    const g = s.goals.find((x) => x.id === s.editId);
    if (!g) return;
    set({ modal: 'goalDelete', goalDeleteChoice: 'return', goalDeleteAccountId: pickAccount(s), goalDeleteCategoryId: activeCategories(s, 'expense')[0]?.id ?? null });
  },
  confirmGoalDelete: () => {
    const s = get();
    const g = s.goals.find((x) => x.id === s.editId);
    if (!g) { set({ modal: null }); return; }
    if (s.goalDeleteChoice === 'return') {
      const accId = s.goalDeleteAccountId!;
      set((st) => ({
        transactions: g.saved > 0 && accId
          ? st.transactions.concat([{ id: newTxId(), title: `${g.name} (goal returned)`, catId: '', accountId: accId, type: 'savings_withdrawal', amount: g.saved, date: todayStr(), tags: [], profileId: 'me', refId: g.id }])
          : st.transactions,
        goals: st.goals.filter((x) => x.id !== g.id), modal: null,
      }));
    } else {
      // The saved money already left its account when it was contributed,
      // so a write-off releases it back (savings_withdrawal) and spends it
      // (expense) on the same account: the account nets to zero and the
      // spend still counts in expense totals. A lone expense would take it
      // out of the account a second time.
      const accId = pickAccount(s, s.goalDeleteAccountId);
      const base = newTxId();
      set((st) => ({
        transactions: g.saved > 0 && accId
          ? st.transactions.concat([
              { id: base + '_rel', title: `${g.name} (goal released)`, catId: '', accountId: accId, type: 'savings_withdrawal', amount: g.saved, date: todayStr(), tags: [], profileId: 'me', refId: g.id },
              { id: base + '_exp', title: `${g.name} (goal write-off)`, catId: s.goalDeleteCategoryId ?? '', accountId: accId, type: 'expense', amount: g.saved, date: todayStr(), tags: [], profileId: 'me' },
            ])
          : st.transactions,
        goals: st.goals.filter((x) => x.id !== g.id), modal: null,
      }));
    }
  },
  openAddBill: () => set((s) => ({ ...resetForm(s), modal: 'bill', modalMode: 'add' })),
  editBill: (billId) => {
    const s = get();
    const b = s.bills.find((x) => x.id === billId)!;
    set({ ...resetForm(s), modal: 'bill', modalMode: 'edit', editId: b.id, fTitle: b.name, fAmount: String(b.amount), fDueDate: b.dueDate, fRepeat: b.repeat, fCatId: b.catId, fAccId: pickAccount(s, b.accountId), fBillAmountVaries: !!b.amountVaries, fBillReminder: b.reminder || '3 days before' });
  },
  deleteBill: () => {
    const s = get();
    const b = s.bills.find((x) => x.id === s.editId);
    if (!b) return;
    get().askDelete(`Delete "${b.name}"?`, 'Stops future reminders for this bill. Past payment history is kept.', null, () => {
      set((st) => ({ bills: st.bills.filter((x) => x.id !== b.id), modal: null }));
    });
  },
  payBill: (billId) => {
    const s = get();
    const b = s.bills.find((x) => x.id === billId);
    if (!b) return;
    // A paid one-time bill is done — tapping it opens it for editing rather
    // than paying (and recording the expense) a second time.
    if (b.paid) { get().editBill(b.id); return; }
    set({ ...resetForm(s), modal: 'billPay', modalMode: 'add', editId: b.id, fAmount: b.amountVaries ? '' : String(b.amount), fAccId: pickAccount(s, b.accountId) });
  },
  openAddSubscription: () => set((s) => ({ ...resetForm(s), modal: 'subscription', modalMode: 'add' })),
  editSubscription: (subId) => {
    const s = get();
    const sub = s.subscriptions.find((x) => x.id === subId)!;
    set({ ...resetForm(s), modal: 'subscription', modalMode: 'edit', editId: sub.id, fTitle: sub.name, fAmount: String(sub.amount), fRepeat: sub.cycle, fDueDate: sub.nextDate, fCatId: sub.catId ?? null, fAccId: pickAccount(s, sub.accountId) });
  },
  cancelSubscription: () => {
    const s = get();
    const sub = s.subscriptions.find((x) => x.id === s.editId);
    if (!sub) return;
    get().askDelete(`Cancel "${sub.name}"?`, 'No more charges will be logged for it. Charges already recorded stay in your history.', null, () => {
      set((st) => ({ subscriptions: st.subscriptions.filter((x) => x.id !== sub.id), modal: null }));
    });
  },
  openAddRecurring: () => set((s) => ({ ...resetForm(s), modal: 'recurring', modalMode: 'add', fDueDate: toDateStr(nextOccurrence(today(), 'Monthly') ?? today()) })),
  editRecurring: (id) => {
    const s = get();
    const r = s.recurringTransactions.find((x) => x.id === id);
    if (!r) return;
    set({ ...resetForm(s), modal: 'recurring', modalMode: 'edit', editId: r.id, fTitle: r.title, fAmount: String(r.amount), fRecurringType: r.type, fCatId: r.catId, fAccId: pickAccount(s, r.accountId), fRepeat: r.repeat, fDueDate: r.nextDate });
  },
  deleteRecurringTx: () => {
    const s = get();
    const r = s.recurringTransactions.find((x) => x.id === s.editId);
    if (!r) return;
    get().askDelete(`Delete "${r.title}"?`, 'You won’t be reminded about it any more. Entries already added stay in your history.', null, () => {
      set((st) => ({ recurringTransactions: st.recurringTransactions.filter((x) => x.id !== r.id), modal: null }));
    });
  },
  skipRecurringTx: (id) => {
    const s = get();
    const r = s.recurringTransactions.find((x) => x.id === id);
    if (!r) return;
    const advanced = nextOccurrence(fromDateStr(r.nextDate), r.repeat);
    if (advanced) set({ recurringTransactions: s.recurringTransactions.map((x) => (x.id === id ? { ...x, nextDate: toDateStr(advanced) } : x)) });
    else set({ recurringTransactions: s.recurringTransactions.filter((x) => x.id !== id) });
  },
  logRecurringTx: (id) => {
    const s = get();
    const r = s.recurringTransactions.find((x) => x.id === id);
    if (!r) return;
    const dueDate = fromDateStr(r.nextDate);
    const advanced = nextOccurrence(dueDate, r.repeat);
    set({
      transactions: s.transactions.concat([{ id: newTxId(), title: r.title, catId: r.catId, accountId: r.accountId, type: r.type, amount: r.amount, date: r.nextDate, tags: ['recurring'], profileId: 'me' }]),
      recurringTransactions: advanced
        ? s.recurringTransactions.map((x) => (x.id === id ? { ...x, nextDate: toDateStr(advanced) } : x))
        : s.recurringTransactions.filter((x) => x.id !== id),
    });
  },
  openDebtPaymentModal: () => set((s) => {
    const debt = s.debts.find((d) => d.id === s.activeDebtId) || s.debts[0];
    const accId = debt?.accountId && activeAccounts(s).some((a) => a.id === debt.accountId) ? debt.accountId : '';
    return { ...resetForm(s), modal: 'debtPayment', modalMode: 'add', editId: debt?.id ?? null, fDebtAccId: accId };
  }),
  // Regenerates the Recovery Key rather than "viewing" it — only the hash is
  // ever stored (per PRD §31, "we don't store this and can't recover it for
  // you"), so the original plaintext genuinely cannot be shown again.
  // Opens a confirm step first; the old key only stops working once the
  // user taps "Replace" (confirmRegenerateRecoveryKey).
  openRecoveryKey: () => set({ modal: 'recoveryKey', newRecoveryKeyText: '' }),
  confirmRegenerateRecoveryKey: async () => {
    const key = await generateRecoveryKey();
    await setRecoveryKeyHash(key);
    set({ newRecoveryKeyText: key });
  },

  // ---------- save/delete ----------
  saveTransaction: () => {
    const s = get();
    const amt = parseFloat(s.fAmount) || 0;
    const fail = (msg: string) => set({ formError: msg });
    const accs = activeAccounts(s);
    // Every one of these branches resolves an account id — with zero active
    // accounts that would write a transaction no balance ever counts.
    const needsAccount: ModalKind[] = ['expense', 'income', 'goalContribute', 'goalWithdraw', 'bill', 'subscription', 'recurring'];
    if (needsAccount.includes(s.modal) && accs.length === 0) return fail('Add an account first.');
    if (s.modal === 'transfer' && accs.length < 2) return fail('Add a second account to make a transfer.');
    if (s.modal === 'shoppingItem' && !s.shoppingLists.some((l) => l.id === s.fShoppingListId)) {
      return fail(s.shoppingLists.length ? 'Choose a list.' : 'Create a shopping list first (Plans → Lists).');
    }
    if (s.modal === 'adjustBalance' && !s.fAmount.trim()) return fail('Enter the balance the account actually has.');
    if (s.modal === 'budget' && s.modalMode === 'add' && activeCategories(s, 'expense').length === 0) return fail('Add an expense category first.');

    // Amount validation — every money-moving form needs a positive amount
    // (a bill whose amount varies each cycle is the one exception).
    const needsAmount: ModalKind[] = ['expense', 'income', 'transfer', 'debt', 'debtPayment', 'goalContribute', 'goalWithdraw', 'billPay', 'budget', 'goal', 'subscription', 'recurring'];
    if ((needsAmount.includes(s.modal) || (s.modal === 'bill' && !s.fBillAmountVaries)) && !(amt > 0)) return fail(ENTER_AMOUNT);
    if ((s.modal === 'bill' || s.modal === 'subscription' || s.modal === 'recurring') && s.fRepeat === 'Custom') return fail('Set how often it repeats.');

    /** Warn once before an entry takes a (non-credit-card) account below
     * zero; saving again with the same account+amount goes through. */
    const overdraft = (accId: string | null, outflow: number, excludeTxId?: string | null): boolean => {
      const acc = accById(s, accId);
      if (!acc.id || acc.type === 'Credit card' || outflow <= 0) return false;
      const ledger = excludeTxId ? { ...s, transactions: s.transactions.filter((t) => t.id !== excludeTxId) } : s;
      const after = (accountBalances(ledger)[acc.id] ?? 0) - outflow;
      if (after >= 0) return false;
      const sig = `${acc.id}:${outflow}:${s.modal}`;
      if (s.fOverdraftAck === sig) return false;
      set({ formError: `This takes ${acc.name} to −${s.currency}${fmtAbs(after)}. Tap again to save anyway.`, fOverdraftAck: sig });
      return true;
    };

    /** The form's chosen date, or today. */
    const formDate = /^\d{4}-\d{2}-\d{2}$/.test(s.fTxDate) ? s.fTxDate : todayStr();

    if (s.modal === 'expense' || s.modal === 'income') {
      // Editing an old entry may keep its (since deleted) account.
      const keepsOldAccount = s.modalMode === 'edit' && s.transactions.find((t) => t.id === s.editId)?.accountId === s.fAccId;
      if (!s.fAccId || (!accs.some((a) => a.id === s.fAccId) && !keepsOldAccount)) return fail('Choose an account.');
      if (s.modal === 'expense' && overdraft(s.fAccId, amt, s.modalMode === 'edit' ? s.editId : null)) return;
      const tags = Array.from(new Set(s.fTags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean)));
      const receiptUri = s.fReceiptUri || undefined;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(s.fTxDate) ? s.fTxDate : defaultTxDate(s);
      const note = s.fNote.trim() || undefined;
      const profileId = s.fProfileId || defaultProfileId(s) || 'me';
      if (s.modalMode === 'edit') {
        const prev = s.transactions.find((t) => t.id === s.editId);
        if (prev?.receiptUri && prev.receiptUri !== receiptUri) deleteReceiptFile(prev.receiptUri);
        set({ transactions: s.transactions.map((t) => (t.id === s.editId ? { ...t, amount: amt, title: s.fTitle.trim() || t.title, catId: s.fCatId ?? t.catId, accountId: s.fAccId!, tags, profileId, receiptUri, date, note } : t)), modal: null });
      } else {
        const id = newTxId();
        set({ transactions: s.transactions.concat([{ id, title: s.fTitle.trim() || (s.modal === 'income' ? 'Income' : 'Expense'), catId: s.fCatId || '', accountId: s.fAccId, type: s.modal, amount: amt, date, tags, profileId, receiptUri, note }]), modal: null });
      }
    } else if (s.modal === 'transfer') {
      const fromId = s.fTransferFrom;
      const toId = s.fTransferTo;
      if (!fromId || !toId) return fail('Choose both accounts.');
      if (fromId === toId) return fail('Choose two different accounts.');
      if (overdraft(fromId, amt)) return;
      const txDate = /^\d{4}-\d{2}-\d{2}$/.test(s.fTxDate) ? s.fTxDate : todayStr();
      const fromAcc = accById(s, fromId);
      const toAcc = accById(s, toId);
      const pairId = newTxId();
      set({
        transactions: s.transactions.concat([
          { id: pairId + '_out', title: `Transfer to ${toAcc.name}`, catId: '', accountId: fromId, type: 'transfer', transferDir: 'out', amount: amt, date: txDate, tags: [], profileId: 'me' },
          { id: pairId + '_in', title: `Transfer from ${fromAcc.name}`, catId: '', accountId: toId, type: 'transfer', transferDir: 'in', amount: amt, date: txDate, tags: [], profileId: 'me' },
        ]),
        modal: null,
      });
    } else if (s.modal === 'debt' && s.modalMode === 'edit') {
      const debt = s.debts.find((d) => d.id === s.editId);
      if (!debt) { set({ modal: null }); return; }
      const paid = debt.original - debtRemaining(debt);
      if (amt + 0.005 < paid) return fail(`${s.currency}${fmtAbs(paid)} has already been paid — the amount can't be less than that.`);
      set({
        debts: s.debts.map((d) => (d.id === debt.id ? { ...d, original: amt, reminderDate: s.fDebtReminderDate || undefined } : d)),
        // Keep the account entry that recorded the loan in step with it.
        transactions: s.transactions.map((t) => (t.refId === debt.id && (t.type === 'debt_lend' || t.type === 'debt_borrow') ? { ...t, amount: amt } : t)),
        modal: null,
      });
    } else if (s.modal === 'debt') {
      const newName = s.fTitle.trim();
      if (!s.fDebtPersonId && !newName) return fail('Choose a person or type a new name.');
      const accId = s.fDebtAccId || '';
      // Lending money to someone is an outflow from the chosen account.
      if (accId && s.fDebtDirection === 'owed' && overdraft(accId, amt)) return;
      const personId = s.fDebtPersonId || ('p' + Date.now());
      let people = s.people;
      if (!s.fDebtPersonId) people = people.concat([{ id: personId, name: newName, phone: '', note: '' }]);
      const who = people.find((p) => p.id === personId)?.name ?? newName;
      const debtId = 'd' + Date.now();
      set({
        people,
        debts: s.debts.concat([{ id: debtId, personId, direction: s.fDebtDirection, original: amt, payments: [], reminderDate: s.fDebtReminderDate || undefined, accountId: accId || undefined }]),
        transactions: accId
          ? s.transactions.concat([{
              id: newTxId(), title: s.fDebtDirection === 'owed' ? `Lent to ${who}` : `Borrowed from ${who}`, catId: '', accountId: accId,
              type: s.fDebtDirection === 'owed' ? 'debt_lend' : 'debt_borrow', amount: amt, date: formDate, tags: [], profileId: 'me', refId: debtId,
            }])
          : s.transactions,
        modal: null,
      });
    } else if (s.modal === 'shoppingItem' && s.modalMode === 'edit') {
      set({
        shoppingLists: s.shoppingLists.map((l) => (l.id !== s.fShoppingListId ? l : {
          ...l, items: l.items.map((it) => (it.id === s.editId ? { ...it, name: s.fTitle.trim() || it.name, qty: s.fQty, price: amt } : it)),
        })),
        modal: null,
      });
    } else if (s.modal === 'editShoppingList') {
      set({
        shoppingLists: s.shoppingLists.map((l) => (l.id === s.activeListId ? { ...l, name: s.fTitle.trim() || l.name, budget: amt } : l)),
        modal: null,
      });
    } else if (s.modal === 'shoppingItem') {
      set({ shoppingLists: s.shoppingLists.map((l) => (l.id === s.fShoppingListId ? { ...l, items: l.items.concat([{ id: 'i' + Date.now(), name: s.fTitle || 'Item', qty: s.fQty, price: amt, checked: false }]) } : l)), modal: null });
    } else if (s.modal === 'debtPayment') {
      const debt = s.debts.find((d) => d.id === s.editId);
      if (!debt) { set({ modal: null }); return; }
      const remaining = debtRemaining(debt);
      if (amt > remaining + 0.005) return fail(`That's more than the ${s.currency}${fmtAbs(remaining)} left on this debt.`);
      const accId = s.fDebtAccId || '';
      // Paying back what I owe is an outflow; being repaid is an inflow.
      if (accId && debt.direction === 'owe' && overdraft(accId, amt)) return;
      const who = personById(s, debt.personId).name;
      const txId = accId ? newTxId() : undefined;
      set({
        debts: s.debts.map((d) => (d.id === debt.id ? { ...d, payments: d.payments.concat([{ date: formDate, amount: amt, txId }]) } : d)),
        transactions: accId
          ? s.transactions.concat([{
              id: txId!, title: debt.direction === 'owe' ? `Paid ${who}` : `Repaid by ${who}`, catId: '', accountId: accId,
              type: 'debt_payment', transferDir: debt.direction === 'owe' ? 'out' : 'in', amount: amt, date: formDate, tags: [], profileId: 'me', refId: debt.id,
            }])
          : s.transactions,
        modal: null,
      });
    } else if (s.modal === 'account') {
      const name = s.fTitle.trim() || 'Account';
      const dupe = activeAccounts(s).some((a) => a.id !== s.editId && a.name.trim().toLowerCase() === name.toLowerCase());
      if (dupe) return fail(`An account named "${name}" already exists.`);
      const creditLimit = s.fAccountCreditLimit ? parseFloat(s.fAccountCreditLimit) || 0 : undefined;
      if (s.modalMode === 'edit') set({ accounts: s.accounts.map((a) => (a.id === s.editId ? { ...a, name, type: s.fAccountType, includeInTotal: s.fAccountIncludeTotal, creditLimit } : a)), modal: null });
      else {
        const newAccId = 'acc' + Date.now();
        set({
          accounts: s.accounts.concat([{ id: newAccId, name, type: s.fAccountType, includeInTotal: s.fAccountIncludeTotal, creditLimit }]),
          // Starting balance is a real opening_balance transaction, not a
          // raw field (principle 6) — see helpers.ts's accountBalances. A
          // zero starting balance needs no row.
          // A credit card's starting figure is what's owed on it, so it's
          // stored as a negative balance.
          transactions: amt !== 0
            ? s.transactions.concat([{ id: newTxId(), title: 'Opening balance', catId: '', accountId: newAccId, type: 'opening_balance', amount: s.fAccountType === 'Credit card' ? -Math.abs(amt) : amt, date: todayStr(), tags: [], profileId: 'me' }])
            : s.transactions,
          modal: null,
        });
      }
    } else if (s.modal === 'category') {
      const name = s.fTitle.trim() || 'Category';
      const type = s.modalMode === 'edit' ? catById(s, s.editId).type : s.fCategoryType;
      const dupe = activeCategories(s, type).some((c) => c.id !== s.editId && c.name.trim().toLowerCase() === name.toLowerCase());
      if (dupe) return fail(`A${type === 'expense' ? 'n expense' : 'n income'} category named "${name}" already exists.`);
      if (s.modalMode === 'edit') set({ categories: s.categories.map((c) => (c.id === s.editId ? { ...c, name } : c)), modal: null });
      else set({ categories: s.categories.concat([{ id: 'cat' + Date.now(), name, type, color: 'accent500' }]), modal: null });
    } else if (s.modal === 'profile') {
      if (s.modalMode === 'edit') set({ profiles: s.profiles.map((p) => (p.id === s.editId ? { ...p, name: s.fTitle || p.name, relationship: s.fRelationship } : p)), modal: null });
      else set({ profiles: s.profiles.concat([{ id: 'pr' + Date.now(), name: s.fTitle || 'Profile', relationship: s.fRelationship }]), modal: null });
    } else if (s.modal === 'person') {
      const name = s.fTitle.trim() || 'Person';
      if (s.modalMode === 'edit') {
        set({ people: s.people.map((p) => (p.id === s.editId ? { ...p, name, phone: s.fPhone, note: s.fQty } : p)), modal: null });
      } else {
        set({ people: s.people.concat([{ id: 'p' + Date.now(), name, phone: s.fPhone, note: s.fQty }]), modal: null });
      }
    } else if (s.modal === 'budget') {
      if (s.modalMode === 'edit') {
        if (s.fApplyScope === 'month') {
          const ov = { ...s.budgetOverrides };
          ov[budgetOverrideKey(s.editId!, s.monthOffset)] = amt;
          set({ budgetOverrides: ov, modal: null });
        } else {
          set({ budgets: s.budgets.map((b) => (b.id === s.editId ? { ...b, amount: amt, alertThreshold: parseAlertPct(s.fAlertPct) } : b)), modal: null });
        }
      } else {
        const catId = s.fBudgetCatId || activeCategories(s, 'expense')[0]?.id || '';
        if (s.budgets.some((b) => b.catId === catId)) return fail(`${catById(s, catId).name} already has a budget — edit that one instead.`);
        set({ budgets: s.budgets.concat([{ id: 'bu' + Date.now(), catId, amount: amt, alertThreshold: parseAlertPct(s.fAlertPct) }]), modal: null });
      }
    } else if (s.modal === 'goal') {
      if (s.modalMode === 'edit') set({ goals: s.goals.map((g) => (g.id === s.editId ? { ...g, name: s.fTitle || g.name, target: amt, targetDate: s.fDueDate } : g)), modal: null });
      else set({ goals: s.goals.concat([{ id: 'g' + Date.now(), name: s.fTitle || 'Goal', target: amt, saved: 0, targetDate: s.fDueDate }]), modal: null });
    } else if (s.modal === 'goalContribute') {
      const g = s.goals.find((x) => x.id === s.editId);
      const accId = pickAccount(s, s.fAccId)!;
      if (overdraft(accId, amt)) return;
      set({
        goals: s.goals.map((x) => (x.id === s.editId ? { ...x, saved: x.saved + amt } : x)),
        transactions: s.transactions.concat([{ id: newTxId(), title: `${g?.name ?? 'Goal'} (contribution)`, catId: '', accountId: accId, type: 'savings_contribution', amount: amt, date: formDate, tags: [], profileId: 'me', refId: s.editId ?? undefined }]),
        modal: null,
      });
    } else if (s.modal === 'goalWithdraw') {
      const g = s.goals.find((x) => x.id === s.editId);
      if (!g) { set({ modal: null }); return; }
      if (amt > g.saved + 0.005) return fail(`You can withdraw at most ${s.currency}${fmtAbs(g.saved)}.`);
      const accId = pickAccount(s, s.fAccId)!;
      set({
        goals: s.goals.map((x) => (x.id === g.id ? { ...x, saved: x.saved - amt } : x)),
        transactions: s.transactions.concat([{ id: newTxId(), title: `${g.name} (withdrawal)`, catId: '', accountId: accId, type: 'savings_withdrawal', amount: amt, date: formDate, tags: [], profileId: 'me', refId: g.id }]),
        modal: null,
      });
    } else if (s.modal === 'bill') {
      if (s.modalMode === 'edit') set({ bills: s.bills.map((b) => (b.id === s.editId ? { ...b, name: s.fTitle || b.name, amount: s.fBillAmountVaries ? b.amount : amt, dueDate: s.fDueDate, repeat: s.fRepeat, catId: s.fCatId || b.catId, accountId: s.fAccId!, amountVaries: s.fBillAmountVaries, reminder: s.fBillReminder } : b)), modal: null });
      else set({ bills: s.bills.concat([{ id: 'b' + Date.now(), name: s.fTitle || 'Bill', amount: amt, dueDate: s.fDueDate, repeat: s.fRepeat, catId: s.fCatId || '', accountId: s.fAccId!, paid: false, amountVaries: s.fBillAmountVaries, reminder: s.fBillReminder }]), modal: null });
    } else if (s.modal === 'billPay') {
      const b = s.bills.find((x) => x.id === s.editId);
      const accId = pickAccount(s, s.fAccId || b?.accountId)!;
      if (overdraft(accId, amt)) return;
      // Recurring bills roll straight to their next cycle on payment (PRD
      // §22a); a one-time bill just flips to Paid.
      const advanced = b && b.repeat !== 'One-time' ? nextOccurrence(tryFromDateStr(b.dueDate) ?? today(), b.repeat) : null;
      set({
        bills: s.bills.map((x) => (x.id === s.editId
          ? (advanced ? { ...x, dueDate: toDateStr(advanced), paid: false } : { ...x, paid: true })
          : x)),
        transactions: b
          ? s.transactions.concat([{ id: newTxId(), title: b.name, catId: b.catId, accountId: accId, type: 'expense', amount: amt, date: todayStr(), tags: [], profileId: 'me' }])
          : s.transactions,
        modal: null,
      });
    } else if (s.modal === 'subscription') {
      if (s.modalMode === 'edit') set({ subscriptions: s.subscriptions.map((sub) => (sub.id === s.editId ? { ...sub, name: s.fTitle || sub.name, amount: amt, cycle: s.fRepeat, nextDate: s.fDueDate, catId: s.fCatId || sub.catId, accountId: s.fAccId || sub.accountId } : sub)), modal: null });
      else set({ subscriptions: s.subscriptions.concat([{ id: 's' + Date.now(), name: s.fTitle || 'Subscription', amount: amt, cycle: s.fRepeat, nextDate: s.fDueDate, catId: s.fCatId || '', accountId: s.fAccId! }]), modal: null });
    } else if (s.modal === 'recurring') {
      const nextDateIso = /^\d{4}-\d{2}-\d{2}$/.test(s.fDueDate) ? s.fDueDate : todayStr();
      if (s.modalMode === 'edit') {
        set({
          recurringTransactions: s.recurringTransactions.map((r) => (r.id === s.editId ? {
            ...r, title: s.fTitle || r.title, amount: amt, type: s.fRecurringType,
            catId: s.fCatId || r.catId, accountId: s.fAccId || r.accountId, repeat: s.fRepeat, nextDate: nextDateIso,
          } : r)),
          modal: null,
        });
      } else {
        set({
          recurringTransactions: s.recurringTransactions.concat([{
            id: 'rt' + Date.now(), title: s.fTitle || 'Recurring', amount: amt, type: s.fRecurringType,
            catId: s.fCatId || '',
            accountId: s.fAccId!, repeat: s.fRepeat, nextDate: nextDateIso,
          }]),
          modal: null,
        });
      }
    } else if (s.modal === 'adjustBalance') {
      const acc = accById(s, s.activeAccountId);
      if (!acc.id) { set({ modal: null }); return; }
      const raw = Math.abs(parseFloat(s.fAmount) || 0);
      const target = s.fAdjNegative ? -raw : raw;
      const current = accountBalances(s)[acc.id] ?? 0;
      const diff = Math.round((target - current) * 100) / 100;
      if (Math.abs(diff) < 0.005) return fail('That already matches the current balance.');
      // A signed opening_balance-type row (the one type whose amount may be
      // negative) — keeps the ledger auditable instead of editing a balance.
      set({
        transactions: s.transactions.concat([{ id: newTxId(), title: BALANCE_ADJUSTMENT, catId: '', accountId: acc.id, type: 'opening_balance', amount: diff, date: todayStr(), tags: [], profileId: 'me' }]),
        modal: null,
      });
    } else {
      set({ modal: null });
    }
  },
  // Deleting asks first, then keeps the row around for an Undo snackbar
  // (see `UndoSnackbar` in Shell.tsx). The receipt file is only removed once
  // the undo window passes.
  deleteTransaction: () => {
    const s = get();
    if (s.modal !== 'expense' && s.modal !== 'income') { set({ modal: null }); return; }
    const tx = s.transactions.find((t) => t.id === s.editId);
    if (!tx) { set({ modal: null }); return; }
    // A goal write-off is two rows (release + expense); removing one alone
    // would leave the account off by the written-off amount.
    const partner = tx.id.endsWith('_exp') ? s.transactions.find((t) => t.id === tx.id.replace(/_exp$/, '_rel')) : undefined;
    get().askDelete(`Delete "${tx.title}"?`, `${s.currency}${fmtAbs(tx.amount)} on ${dayFmt(tx.date)} will be removed${partner ? ', along with its matching goal-release entry' : ''}. You can undo this for a few seconds.`, null, () => {
      const st = get();
      if (st.undoTx?.receiptUri) deleteReceiptFile(st.undoTx.receiptUri);
      set({ transactions: st.transactions.filter((t) => t.id !== tx.id && t.id !== partner?.id), undoTx: tx, undoExtra: partner ? [partner] : [], modal: null, editId: null });
    });
  },
  undoDelete: () => {
    const s = get();
    const tx = s.undoTx;
    if (!tx) return;
    // Put it back where it was in ledger order (Activity sorts by position
    // within a day), falling back to the end.
    const back = [tx, ...s.undoExtra].filter((x) => !s.transactions.some((t) => t.id === x.id));
    set({ transactions: back.length ? s.transactions.concat(back) : s.transactions, undoTx: null, undoExtra: [] });
  },
  dismissUndo: () => {
    const tx = get().undoTx;
    if (!tx) return;
    if (tx.receiptUri) deleteReceiptFile(tx.receiptUri);
    set({ undoTx: null, undoExtra: [] });
  },
  openTxDetail: (id) => {
    const s = get();
    const t = s.transactions.find((x) => x.id === id);
    if (!t) return;
    if (t.type === 'income' || t.type === 'expense') { get().openTxModal(t.type, id); return; }
    set({ ...resetForm(s), modal: 'txDetail', modalMode: 'edit', editId: id });
  },
  // Deletes a non-income/expense row and undoes its side effect: both legs
  // of a transfer go together, a savings move adjusts its goal, a debt
  // payment comes off its debt. Rows that predate `refId` links, and the row
  // that opened a debt, are refused with a pointer to the right place.
  deleteLedgerTx: () => {
    const s = get();
    const t = s.transactions.find((x) => x.id === s.editId);
    if (!t) { set({ modal: null }); return; }
    const isSavings = t.type === 'savings_contribution' || t.type === 'savings_withdrawal';
    if (t.type === 'debt_lend' || t.type === 'debt_borrow') {
      return set({ formError: 'This entry opened a debt — delete the debt itself (Debts → the debt → Edit) to remove it.' });
    }
    if ((isSavings || t.type === 'debt_payment') && !t.refId) {
      return set({ formError: isSavings
        ? 'This older entry isn’t linked to its goal. Use Withdraw/Add money on the goal to correct it instead.'
        : 'This older entry isn’t linked to its debt, so it can’t be removed here.' });
    }
    const pair = t.type === 'transfer' ? t.id.replace(/_(out|in)$/, '') : null;
    const ids = new Set(pair && pair !== t.id ? [pair + '_out', pair + '_in'] : [t.id]);
    const writeOff = t.id.endsWith('_rel') && s.transactions.some((x) => x.id === t.id.replace(/_rel$/, '_exp'));
    if (writeOff) ids.add(t.id.replace(/_rel$/, '_exp'));
    const what = t.type === 'transfer' ? 'Both sides of this transfer will be removed.'
      : writeOff ? 'Its matching write-off expense will be removed too.'
      : isSavings ? 'The goal’s saved amount will be adjusted to match.'
      : t.type === 'debt_payment' ? 'The payment will be removed from the debt too.'
      : 'The account balance will change to match.';
    get().askDelete(`Delete "${t.title}"?`, `${s.currency}${fmtAbs(t.amount)} on ${dayFmt(t.date)}. ${what}`, null, () => {
      set((st) => ({
        transactions: st.transactions.filter((x) => !ids.has(x.id)),
        goals: isSavings
          ? st.goals.map((g) => (g.id === t.refId ? { ...g, saved: Math.max(0, g.saved + (t.type === 'savings_contribution' ? -t.amount : t.amount)) } : g))
          : st.goals,
        debts: t.type === 'debt_payment'
          ? st.debts.map((d) => (d.id === t.refId ? { ...d, payments: d.payments.filter((p) => p.txId !== t.id) } : d))
          : st.debts,
        modal: null, editId: null,
      }));
    });
  },
  openEditDebt: () => {
    const s = get();
    const d = s.debts.find((x) => x.id === s.activeDebtId);
    if (!d) return;
    set({ ...resetForm(s), modal: 'debt', modalMode: 'edit', editId: d.id, fAmount: String(d.original), fDebtDirection: d.direction, fDebtPersonId: d.personId, fDebtReminderDate: /^\d{4}-\d{2}-\d{2}$/.test(d.reminderDate ?? '') ? d.reminderDate! : '' });
  },
  deleteDebt: () => {
    const s = get();
    const d = s.debts.find((x) => x.id === s.editId);
    if (!d) return;
    const linked = s.transactions.filter((t) => t.refId === d.id).length;
    const who = personById(s, d.personId).name;
    get().askDelete(`Delete debt with ${who}?`, linked
      ? `This removes the debt, its payment history and its ${linked} account entr${linked === 1 ? 'y' : 'ies'}, so account balances change back.`
      : 'This removes the debt and its payment history.', null, () => {
      set((st) => ({
        debts: st.debts.filter((x) => x.id !== d.id),
        transactions: st.transactions.filter((t) => t.refId !== d.id),
        modal: null, dash: 'moreDebts', debtsTab: 'debts', activeDebtId: null,
      }));
    });
  },
  openAdjustBalance: () => {
    const s = get();
    const acc = accById(s, s.activeAccountId);
    const bal = accountBalances(s)[acc.id] ?? 0;
    set({ ...resetForm(s), modal: 'adjustBalance', modalMode: 'add', fAmount: String(Math.abs(Math.round(bal * 100) / 100)), fAdjNegative: bal < 0 });
  },
  // Called when the app returns from the background (App.tsx) — sends a
  // locked-enabled app back to the PIN screen.
  lockApp: async () => {
    const s = get();
    if (!s.pinLockOn || s.screen !== 'dash' || !(await hasPinSet())) return;
    const lock = await getPinLockout();
    set({ screen: 'pin', pinRecoveryStep: null, pinEntry: '', pinError: '', fabOpen: false, pinLockedUntil: lock.lockedUntil });
  },
  quickAddCategory: (name) => {
    const s = get();
    const clean = name.trim();
    if (!clean) return;
    const type = s.modal === 'income' || (s.modal === 'recurring' && s.fRecurringType === 'income') ? 'income' : 'expense';
    const existing = activeCategories(s, type).find((c) => c.name.trim().toLowerCase() === clean.toLowerCase());
    if (existing) { set({ fCatId: existing.id, formError: '' }); return; }
    const id = 'cat' + Date.now();
    set({ categories: s.categories.concat([{ id, name: clean, type, color: type === 'income' ? 'income' : 'accent500' }]), fCatId: id, formError: '' });
  },

  // ---------- toggles ----------
  toggleWidget: (key) => set((s) => ({ widgets: { ...s.widgets, [key]: !s.widgets[key] } })),
  togglePinLock: async () => {
    const s = get();
    const turningOn = !s.pinLockOn;
    if (turningOn && !(await hasPinSet())) {
      // Can't enable a lock with nothing to check against — send the user
      // through PIN setup now rather than silently arming an empty lock.
      set({ pinLockOn: true, screen: 'pin', pinRecoveryStep: 'setup', pinEntry: '', newPinEntry: '', newPinFirst: '', pinError: '' });
      return;
    }
    if (!turningOn && (await hasPinSet())) {
      // Turning the lock off needs the PIN, so someone holding an unlocked
      // phone can't just switch it off.
      const lock = await getPinLockout();
      set({ screen: 'pin', pinRecoveryStep: 'disable', pinEntry: '', pinError: '', pinLockedUntil: lock.lockedUntil });
      return;
    }
    set({ pinLockOn: turningOn });
  },
  toggleBiometric: async () => {
    const s = get();
    if (!s.biometricOn) {
      const available = await isBiometricAvailable();
      if (!available) {
        set({ securityMessage: 'Biometric authentication isn’t available on this device.' });
        return;
      }
    }
    set((st) => ({ biometricOn: !st.biometricOn, securityMessage: '' }));
  },
  toggleNotif: async () => {
    const turningOn = !get().notifOn;
    set({ notifOn: turningOn, notifMessage: '' });
    if (turningOn) {
      const granted = await ensureNotificationPermission();
      if (!granted) set({ notifMessage: 'Turn on notifications for Nibash in your device Settings to get reminders.' });
    }
  },
  toggleWeeklyEmail: () => set((s) => ({ weeklyEmailOn: !s.weeklyEmailOn })),
  toggleHideBalances: () => set((s) => ({ hideBalances: !s.hideBalances })),
  toggleBackupEncrypt: () => set((s) => ({ backupEncrypt: !s.backupEncrypt, backupToastText: '' })),
  toggleUseRecoveryKey: () => set((s) => ({ useRecoveryKey: !s.useRecoveryKey })),
  runBackup: async () => {
    if (get().backupBusy) return;
    set({ backupBusy: true, backupToastText: '' });
    try {
      await backupApi().exportBackup();
      set({ backupToastText: 'Backup file ready — save it somewhere safe.' });
    } catch (e) {
      set({ backupToastText: errMsg(e) });
    } finally {
      set({ backupBusy: false });
    }
  },
  runRestore: async () => {
    if (get().backupBusy) return;
    set({ backupBusy: true, backupToastText: '' });
    try {
      const picked = await backupApi().pickBackupFile();
      if (picked) set({ restorePending: picked, restorePassword: '' });
    } catch (e) {
      set({ backupToastText: errMsg(e) });
    } finally {
      set({ backupBusy: false });
    }
  },
  confirmRestore: async () => {
    const s = get();
    if (!s.restorePending || s.backupBusy) return;
    set({ backupBusy: true, backupToastText: '' });
    try {
      await backupApi().restoreBackup(s.restorePending.raw, s.restorePassword || undefined);
      set({ restorePending: null, restorePassword: '', backupToastText: 'Backup restored.' });
    } catch (e) {
      set({ backupToastText: errMsg(e) });
    } finally {
      set({ backupBusy: false });
    }
  },
  cancelRestore: () => set({ restorePending: null, restorePassword: '', backupToastText: '' }),
  setRestorePassword: (v) => set({ restorePassword: v }),
  exportCsv: () => runExport(() => backupApi().exportCsv(), 'Transactions exported as CSV.'),
  exportJson: () => runExport(() => backupApi().exportJson(), 'Full data exported as JSON.'),
  exportPdf: () => runExport(() => backupApi().exportPdf(), 'Report exported as PDF.'),
  setBackupPassword: (v) => set({ backupPassword: v }),
  setBackupPasswordConfirm: (v) => set({ backupPasswordConfirm: v }),
  setAutoBackupOption: (v) => set({ autoBackupOption: v }),
  pickReceipt: async () => {
    const uri = await pickReceiptImage();
    if (uri) set({ fReceiptUri: uri });
  },
  clearReceipt: () => {
    const uri = get().fReceiptUri;
    // Only delete the file if it isn't the one already saved on the edited tx —
    // that gets cleaned up by deleteTransaction / a later save.
    const saved = get().transactions.find((t) => t.id === get().editId)?.receiptUri;
    if (uri && uri !== saved) deleteReceiptFile(uri);
    set({ fReceiptUri: '' });
  },
  toggleModalIncludeTotal: () => set((s) => ({ fAccountIncludeTotal: !s.fAccountIncludeTotal })),
  toggleShoppingItem: (listId, itemId) => {
    const s = get();
    const list = s.shoppingLists.find((l) => l.id === listId);
    const item = list && list.items.find((i) => i.id === itemId);
    if (!item) return;
    if (item.checked) {
      // Unticking undoes the tick: the expense it recorded goes too, so
      // ticking again can't record it twice.
      set({
        shoppingLists: s.shoppingLists.map((l) => (l.id !== listId ? l : { ...l, items: l.items.map((it) => (it.id === itemId ? { ...it, checked: false, actualPrice: undefined, txId: undefined } : it)) })),
        transactions: item.txId ? s.transactions.filter((t) => t.id !== item.txId) : s.transactions,
      });
      return;
    }
    const shopCat = activeCategories(s, 'expense').find((c) => SHOPPING_CATEGORY_HINT.test(c.name));
    set({ ...resetForm(s), modal: 'shoppingCheck', fShoppingCheckListId: listId, fShoppingCheckItemId: itemId, fAmount: '', fCatId: shopCat?.id ?? null });
  },
  sameAsEstimated: () => {
    const s = get();
    const list = s.shoppingLists.find((l) => l.id === s.fShoppingCheckListId);
    const item = list && list.items.find((i) => i.id === s.fShoppingCheckItemId);
    if (item) set({ fAmount: String(item.price) });
  },
  confirmShoppingCheck: () => {
    const s = get();
    const amt = parseFloat(s.fAmount) || 0;
    // Actual price is required (PRD §10) — it's what the expense records.
    if (!(amt > 0)) { set({ formError: 'Enter what you actually paid.' }); return; }
    const item = s.shoppingLists.find((l) => l.id === s.fShoppingCheckListId)?.items.find((it) => it.id === s.fShoppingCheckItemId);
    const accId = s.fShopCreateExpense ? pickAccount(s, s.fAccId) : null;
    if (s.fShopCreateExpense && !accId) { set({ formError: 'Add an account first, or turn off “Record as expense”.' }); return; }
    const txId = accId ? newTxId() : undefined;
    set({
      shoppingLists: s.shoppingLists.map((l) => (l.id !== s.fShoppingCheckListId ? l : { ...l, items: l.items.map((it) => (it.id === s.fShoppingCheckItemId ? { ...it, checked: true, actualPrice: amt, txId } : it)) })),
      transactions: accId
        ? s.transactions.concat([{ id: txId!, title: item?.name || 'Shopping', catId: s.fCatId || '', accountId: accId, type: 'expense', amount: amt, date: todayStr(), tags: ['shopping'], profileId: defaultProfileId(s) || 'me' }])
        : s.transactions,
      modal: null,
    });
  },
  deleteNote: (id) => {
    const n = get().notesList.find((x) => x.id === id);
    if (!n) return;
    get().askDelete('Delete this note?', n.text.length > 80 ? n.text.slice(0, 80) + '…' : n.text, null, () => {
      set((st) => ({ notesList: st.notesList.filter((x) => x.id !== id), modal: null }));
    });
  },
  addNote: () => {
    const s = get();
    if (!s.newNoteText.trim()) return;
    set({ notesList: s.notesList.concat([{ id: 'n' + Date.now(), text: s.newNoteText.trim() }]), newNoteText: '' });
  },
  setNewNoteText: (v) => set({ newNoteText: v }),

  deleteDebtPayment: (index) => {
    const s = get();
    const debt = s.debts.find((d) => d.id === s.activeDebtId);
    const p = debt?.payments[index];
    if (!debt || !p) return;
    const linked = p.txId && s.transactions.some((t) => t.id === p.txId);
    get().askDelete('Remove this payment?', `${s.currency}${fmtAbs(p.amount)}${/^\d{4}-\d{2}-\d{2}$/.test(p.date) ? ` on ${dayFmt(p.date)}` : ''} comes off the debt${linked ? ' and its account entry is removed' : ''}.`, null, () => {
      set((st) => ({
        debts: st.debts.map((d) => (d.id === debt.id ? { ...d, payments: d.payments.filter((_, i) => i !== index) } : d)),
        transactions: p.txId ? st.transactions.filter((t) => t.id !== p.txId) : st.transactions,
        modal: null,
      }));
    });
  },
  openEditShoppingList: () => {
    const s = get();
    const l = s.shoppingLists.find((x) => x.id === s.activeListId);
    if (!l) return;
    set({ ...resetForm(s), modal: 'editShoppingList', modalMode: 'edit', editId: l.id, fTitle: l.name, fAmount: l.budget ? String(l.budget) : '' });
  },
  deleteShoppingList: () => {
    const s = get();
    const l = s.shoppingLists.find((x) => x.id === s.activeListId);
    if (!l) return;
    get().askDelete(`Delete "${l.name}"?`, 'The list and its items are removed. Expenses already recorded from it stay in your history.', null, () => {
      set((st) => ({ shoppingLists: st.shoppingLists.filter((x) => x.id !== l.id), activeListId: null, modal: null, dash: 'plans', plansTab: 'lists' }));
    });
  },
  editShoppingItem: (itemId) => {
    const s = get();
    const it = s.shoppingLists.find((l) => l.id === s.activeListId)?.items.find((x) => x.id === itemId);
    if (!it) return;
    set({ ...resetForm(s), modal: 'shoppingItem', modalMode: 'edit', editId: it.id, fShoppingListId: s.activeListId, fTitle: it.name, fQty: it.qty, fAmount: it.price ? String(it.price) : '' });
  },
  deleteShoppingItem: () => {
    const s = get();
    const listId = s.fShoppingListId;
    const it = s.shoppingLists.find((l) => l.id === listId)?.items.find((x) => x.id === s.editId);
    if (!it) return;
    set({
      shoppingLists: s.shoppingLists.map((l) => (l.id !== listId ? l : { ...l, items: l.items.filter((x) => x.id !== it.id) })),
      modal: null,
    });
  },

  setField: (key, value) => set({ [key]: value, formError: '' } as any),
  setCurrency: (c) => set({ currency: c }),
  setTxFilter: (f) => set({ txFilter: f }),
  setTagFilter: (tag) => set({ tagFilter: tag }),
  setTxSearch: (v) => set({ txSearch: v }),
  setSearchQuery: (v) => set({ searchQuery: v }),
  setCalSelectedDate: (d) => set({ calSelectedDate: d }),
  setGoalDeleteChoice: (c) => set({ goalDeleteChoice: c }),
  setGoalDeleteAccountId: (id) => set({ goalDeleteAccountId: id }),
  setGoalDeleteCategoryId: (id) => set({ goalDeleteCategoryId: id }),
  setConfirmReassignTarget: (id) => set({ confirmReassignTarget: id }),
  setApplyScope: (v) => set({ fApplyScope: v }),
}));
