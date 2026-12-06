import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Plus, Search, Settings, Sun } from 'lucide-react';
import {
  AccountId,
  BazarCatalogLevel1,
  BazarCatalogLevel2,
  BazarCatalogLevel3,
  BazarDebtResolution,
  BazarFinishedTrip,
  BazarLeftoverAction,
  BazarListItem,
  BazarPurchaseRecord,
  BazarSavedTemplate,
  BazarTripBudget,
  BazarUnit,
  CashAccountId,
  CategoryGroupId,
  CustomCategory,
  DebtTransaction,
  EstimatedExpenseItem,
  ExpenseCategory,
  ExpenseEntry,
  ExpenseTemplate,
  Friend,
  HisabData,
  IncomeEntry,
  Language,
  LoanEntry,
  LoanRepayment,
  ReminderSettings,
  SavingsGoal,
  SavingsTransaction,
  TabId,
  TransferEntry,
  UpcomingItem,
} from './types';
import {
  createEmptyData,
  createSampleData,
  loadFromIndexedDB,
  loadInitialDataSync,
  persistData,
} from './storage/db';
import { normalizeReportPageUrl } from './config/reportViewer';
import {
  computeAccountBalances,
  generateId,
  getBazarExtraDebtSummary,
  getCategoryLabel,
  getCurrentMonthKey,
  getDaysInMonth,
  getDebtTxExpensePortion,
  getMonthKeyFromDate,
  getNextMonthKey,
  getTodayISO,
  normalizeCategoryId,
} from './utils/bengali';
import {
  getBazarNodeName,
  makeBazarItemKey,
  mapBazarL1ToExpenseCategory,
  resolveBazarCatalog,
} from './utils/bazarCatalog';
import { syncAppNotifications } from './utils/notifications';
import { BottomNav } from './components/BottomNav';
import { MoreMenuSheet } from './components/MoreMenuSheet';
import { OfflineIndicator, PWAInstallButton } from './components/PWAComponents';
import { PinLockScreen } from './components/PinLockScreen';
import { QuickExpenseSheet } from './components/QuickExpenseSheet';
import { SettingsView } from './components/SettingsModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { ExpensesNavigationFilters } from './components/HomeDailyExpensesCard';
import { HomeView } from './components/HomeView';
import { ExpensesView } from './components/ExpensesView';
import { UpcomingView } from './components/UpcomingView';
import { BazarView } from './components/BazarView';
import { DebtsView } from './components/DebtsView';
import { ReportsView } from './components/ReportsView';
import { AccountsView } from './components/AccountsView';
import { SavingsView } from './components/SavingsView';
import { ReportKind, ReportImageModal } from './components/ReportImageModal';
import { ReportPdfModal } from './components/ReportPdfModal';

export default function App() {
  const [{ data: initialData, isBrandNew }] = useState(() => loadInitialDataSync());
  const [data, setData] = useState<HisabData>(initialData);
  const [isLocked, setIsLocked] = useState<boolean>(
    () => Boolean(initialData.settings.pinEnabled && initialData.settings.pinHash)
  );
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());

  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [expenseQuickMode, setExpenseQuickMode] = useState(true);
  const [editingExpense, setEditingExpense] = useState<ExpenseEntry | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [expensesNavFilter, setExpensesNavFilter] =
    useState<ExpensesNavigationFilters | null>(null);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [hasOpenModal, setHasOpenModal] = useState(false);
  const [reportImageState, setReportImageState] = useState<{
    open: boolean;
    kind: ReportKind;
    monthKey?: string;
  }>({ open: false, kind: 'monthly' });
  const [reportPdfState, setReportPdfState] = useState<{
    open: boolean;
    kind: ReportKind;
    monthKey?: string;
  }>({ open: false, kind: 'monthly' });

  const [toast, setToast] = useState<{ msg: string; onUndo?: () => void } | null>(null);

  const mainScrollRef = useRef<HTMLElement | null>(null);
  const savedScrollTopRef = useRef<number>(0);
  const wasBackgroundLockedRef = useRef<boolean>(false);
  const tabHistoryRef = useRef<TabId[]>(['home']);
  const activeTabRef = useRef<TabId>('home');
  const overlaysRef = useRef({
    moreMenuOpen: false,
    expenseSheetOpen: false,
    searchOpen: false,
    reportImageOpen: false,
    reportPdfOpen: false,
  });

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    overlaysRef.current = {
      moreMenuOpen,
      expenseSheetOpen,
      searchOpen,
      reportImageOpen: reportImageState.open,
      reportPdfOpen: reportPdfState.open,
    };
  }, [moreMenuOpen, expenseSheetOpen, searchOpen, reportImageState.open, reportPdfState.open]);

  const lang = data.settings.language;
  const isEn = lang === 'en';
  const accountBalances = useMemo(() => computeAccountBalances(data), [data]);

  const notify = useCallback((msg: string, onUndo?: () => void) => {
    setToast({ msg, onUndo });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.onUndo ? 4500 : 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Recover from IndexedDB if localStorage was empty
  useEffect(() => {
    if (!isBrandNew) return;
    let active = true;
    void loadFromIndexedDB().then((idbData) => {
      if (!active || !idbData) return;
      const hasRecords =
        idbData.expenses.length > 0 ||
        idbData.incomes.length > 0 ||
        idbData.friends.length > 0 ||
        idbData.upcoming.length > 0 ||
        (idbData.bazarList && idbData.bazarList.length > 0) ||
        (idbData.bazarHistory && idbData.bazarHistory.length > 0) ||
        (idbData.transfers && idbData.transfers.length > 0) ||
        (idbData.loans && idbData.loans.length > 0) ||
        (idbData.savingsGoals && idbData.savingsGoals.length > 0) ||
        Object.values(idbData.openingBalances || {}).some((v) => v > 0) ||
        Object.values(idbData.months).some((m) => m.budget > 0);
      if (hasRecords) {
        setData(idbData);
        if (idbData.settings.pinEnabled && idbData.settings.pinHash) {
          setIsLocked(true);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [isBrandNew]);

  // Persist data & sync theme/language/notifications
  useEffect(() => {
    persistData(data);
    const isDark = data.settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.lang = data.settings.language;
    document.title =
      data.settings.language === 'en'
        ? 'Hisab — Personal Budget & Expenses'
        : 'হিসাব — ব্যক্তিগত বাজেট ও খরচ';
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#121018' : '#E2136E');
    }
    void syncAppNotifications(data);
  }, [data]);

  const updateData = useCallback((updater: (prev: HisabData) => HisabData) => {
    setData((prev) => updater(prev));
  }, []);

  const handleToggleTheme = () => {
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: prev.settings.theme === 'dark' ? 'light' : 'dark',
      },
    }));
  };

  const handleChangeLanguage = (nextLang: Language) => {
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        language: nextLang,
      },
    }));
  };

  const handleUpdatePin = (enabled: boolean, pinHash: string) => {
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        pinEnabled: enabled,
        pinHash,
      },
    }));
  };

  const handleToggleCountExpensesInBudget = () => {
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        countExpensesInBudget: !prev.settings.countExpensesInBudget,
      },
    }));
  };

  const handleToggleDailyCardExpanded = () => {
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        dailyCardExpanded: !prev.settings.dailyCardExpanded,
      },
    }));
  };

  const handleUpdateLowBalanceSettings = (
    total: number,
    byAccount: Partial<Record<CashAccountId, number>>
  ) => {
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        lowBalanceTotal: total,
        lowBalanceByAccount: byAccount,
      },
    }));
  };

  const handleUpdateReminderSettings = (reminders: ReminderSettings) => {
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        reminders,
      },
    }));
  };

  const handleUpdateReportPageUrl = (url: string) => {
    const cleaned = normalizeReportPageUrl(url);
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        reportPageUrl: cleaned,
      },
    }));
  };

  const handleCreateCustomCategory = (input: {
    nameBn: string;
    nameEn: string;
    groupId: CategoryGroupId;
  }): string => {
    const id = `custom_${generateId()}`;
    const newCat: CustomCategory = {
      id,
      groupId: input.groupId,
      nameBn: input.nameBn.trim(),
      nameEn: input.nameEn.trim() || input.nameBn.trim(),
      color: '#0F766E',
      createdAt: Date.now(),
    };
    updateData((prev) => ({
      ...prev,
      customCategories: [...(prev.customCategories || []), newCat],
    }));
    return id;
  };

  const handleDeleteCustomCategory = (id: string) => {
    updateData((prev) => ({
      ...prev,
      customCategories: (prev.customCategories || []).filter((c) => c.id !== id),
    }));
    notify(isEn ? 'Custom category removed' : 'কাস্টম ক্যাটাগরি মুছে ফেলা হয়েছে');
  };

  const handleSaveTemplate = (
    tpl: Omit<ExpenseTemplate, 'id' | 'createdAt'>,
    editId?: string
  ) => {
    updateData((prev) => {
      const existing = editId
        ? (prev.expenseTemplates || []).find((t) => t.id === editId)
        : undefined;
      const saved: ExpenseTemplate = {
        ...tpl,
        id: editId || generateId(),
        createdAt: existing ? existing.createdAt : Date.now(),
      };
      return {
        ...prev,
        expenseTemplates: editId
          ? (prev.expenseTemplates || []).map((t) => (t.id === editId ? saved : t))
          : [...(prev.expenseTemplates || []), saved],
      };
    });
    notify(isEn ? 'Quick template saved' : 'দ্রুত বাটন সেভ হয়েছে');
  };

  const handleDeleteTemplate = (id: string) => {
    updateData((prev) => ({
      ...prev,
      expenseTemplates: (prev.expenseTemplates || []).filter((t) => t.id !== id),
    }));
    notify(isEn ? 'Template deleted' : 'টেমপ্লেট মুছে ফেলা হয়েছে');
  };

  const handleQuickUseTemplate = (tpl: ExpenseTemplate) => {
    const expId = generateId();
    const newExp: ExpenseEntry = {
      id: expId,
      amount: tpl.amount,
      category: normalizeCategoryId(tpl.category),
      account: tpl.account,
      date: getTodayISO(),
      note: tpl.name,
      createdAt: Date.now(),
    };
    updateData((prev) => ({
      ...prev,
      expenses: [...prev.expenses, newExp],
      settings: {
        ...prev.settings,
        lastUsedAccount: tpl.account,
        onboardingDismissed: true,
      },
    }));
    notify(
      isEn ? `Added ${tpl.name}` : `${tpl.name} যোগ হয়েছে`,
      () => {
        updateData((prev) => ({
          ...prev,
          expenses: prev.expenses.filter((e) => e.id !== expId),
        }));
        notify(isEn ? 'Undone' : 'পূর্বাবস্থায় ফেরানো হয়েছে');
      }
    );
  };

  const handleSaveSavingsGoal = (
    goal: Omit<SavingsGoal, 'id' | 'createdAt'>,
    editId?: string
  ) => {
    updateData((prev) => {
      const existing = editId
        ? (prev.savingsGoals || []).find((g) => g.id === editId)
        : undefined;
      const saved: SavingsGoal = {
        ...goal,
        id: editId || generateId(),
        createdAt: existing ? existing.createdAt : Date.now(),
      };
      return {
        ...prev,
        savingsGoals: editId
          ? (prev.savingsGoals || []).map((g) => (g.id === editId ? saved : g))
          : [...(prev.savingsGoals || []), saved],
        settings: { ...prev.settings, onboardingDismissed: true },
      };
    });
    notify(isEn ? 'Savings goal saved' : 'সঞ্চয় লক্ষ্য সেভ হয়েছে');
  };

  const handleDeleteSavingsGoal = (goalId: string) => {
    updateData((prev) => ({
      ...prev,
      savingsGoals: (prev.savingsGoals || []).filter((g) => g.id !== goalId),
      savingsTransactions: (prev.savingsTransactions || []).filter((t) => t.goalId !== goalId),
    }));
    notify(isEn ? 'Savings goal deleted' : 'সঞ্চয় লক্ষ্য মুছে ফেলা হয়েছে');
  };

  const handleAddSavingsTransaction = (
    tx: Omit<SavingsTransaction, 'id' | 'createdAt'>
  ) => {
    updateData((prev) => ({
      ...prev,
      savingsTransactions: [
        ...(prev.savingsTransactions || []),
        { ...tx, id: generateId(), createdAt: Date.now() },
      ],
      settings: {
        ...prev.settings,
        lastUsedAccount: tx.account,
        onboardingDismissed: true,
      },
    }));
    notify(
      tx.type === 'deposit'
        ? isEn
          ? 'Saved to goal'
          : 'সঞ্চয় লক্ষ্যে জমা হয়েছে'
        : isEn
          ? 'Withdrawn to account'
          : 'অ্যাকাউন্টে ফেরত নেওয়া হয়েছে'
    );
  };

  const handleDeleteSavingsTransaction = (txId: string) => {
    updateData((prev) => ({
      ...prev,
      savingsTransactions: (prev.savingsTransactions || []).filter((t) => t.id !== txId),
    }));
    notify(isEn ? 'Savings transaction deleted' : 'সঞ্চয় লেনদেন মুছে ফেলা হয়েছে');
  };

  const handleSaveOpeningBalances = (balances: Record<CashAccountId, number>) => {
    updateData((prev) => ({
      ...prev,
      openingBalances: balances,
      settings: { ...prev.settings, onboardingDismissed: true },
    }));
    notify(isEn ? 'Opening balances saved' : 'শুরুর ব্যালেন্স সংরক্ষিত হয়েছে');
  };

  const handleAddTransfer = (transfer: Omit<TransferEntry, 'id' | 'createdAt'>) => {
    updateData((prev) => ({
      ...prev,
      transfers: [
        ...prev.transfers,
        { ...transfer, id: generateId(), createdAt: Date.now() },
      ],
      settings: { ...prev.settings, onboardingDismissed: true },
    }));
    notify(isEn ? 'Transfer completed' : 'ট্রান্সফার সম্পন্ন হয়েছে');
  };

  const handleDeleteTransfer = (id: string) => {
    updateData((prev) => ({
      ...prev,
      transfers: prev.transfers.filter((t) => t.id !== id),
    }));
    notify(isEn ? 'Transfer deleted' : 'ট্রান্সফার মুছে ফেলা হয়েছে');
  };

  const handleUpdateMonthBudget = (
    monthKey: string,
    budget: number,
    categoryBudgets: Record<ExpenseCategory, number>
  ) => {
    updateData((prev) => ({
      ...prev,
      months: {
        ...prev.months,
        [monthKey]: { budget, categoryBudgets },
      },
      settings: { ...prev.settings, onboardingDismissed: true },
    }));
    notify(isEn ? 'Budget saved' : 'বাজেট সংরক্ষিত হয়েছে');
  };

  const handleAddIncome = (entry: Omit<IncomeEntry, 'id' | 'createdAt'>) => {
    updateData((prev) => ({
      ...prev,
      incomes: [
        ...prev.incomes,
        { ...entry, id: generateId(), createdAt: Date.now() },
      ],
      settings: {
        ...prev.settings,
        lastUsedAccount: entry.account,
        onboardingDismissed: true,
      },
    }));
    notify(isEn ? 'Income added to account' : 'আয় অ্যাকাউন্টে যোগ হয়েছে');
  };

  const handleDeleteIncome = (id: string) => {
    updateData((prev) => {
      const targetIncome = prev.incomes.find((i) => i.id === id);
      const linkedTxId = targetIncome?.linkedDebtTxId;
      return {
        ...prev,
        incomes: prev.incomes.filter((i) => i.id !== id),
        debtTransactions: prev.debtTransactions.filter(
          (t) => t.id !== linkedTxId && t.linkedIncomeId !== id
        ),
      };
    });
    notify(isEn ? 'Income entry deleted' : 'আয়ের তথ্য মুছে ফেলা হয়েছে');
  };

  const resolveOrCreateFriend = (
    friends: Friend[],
    options?: { loanFriendId?: string; loanFriendName?: string; friendId?: string; friendName?: string }
  ): { friendId: string; nextFriends: Friend[] } => {
    const idCandidate = options?.loanFriendId || options?.friendId;
    if (idCandidate && friends.some((f) => f.id === idCandidate)) {
      return { friendId: idCandidate, nextFriends: friends };
    }
    const rawName = (options?.loanFriendName || options?.friendName || '').trim();
    const fallbackName = rawName || (isEn ? 'Friend' : 'বন্ধু');
    const existing = friends.find(
      (f) => f.name.trim().toLowerCase() === fallbackName.toLowerCase()
    );
    if (existing) {
      return { friendId: existing.id, nextFriends: friends };
    }
    const created: Friend = {
      id: generateId(),
      name: fallbackName,
      createdAt: Date.now(),
    };
    return { friendId: created.id, nextFriends: [...friends, created] };
  };

  const buildLoanSettlementExpenseNote = (
    friendName: string,
    category: ExpenseCategory,
    origNote: string
  ): string => {
    const cleanNote = origNote.trim();
    if (cleanNote) {
      return isEn
        ? `${cleanNote}, borrowed from ${friendName}`
        : `${cleanNote}, ${friendName}-এর কাছ থেকে ধার`;
    }
    const catText = getCategoryLabel(category, lang, data.customCategories);
    return isEn
      ? `${catText}, borrowed from ${friendName}`
      : `${catText}, ${friendName}-এর কাছ থেকে ধার`;
  };

  /**
   * Re-allocates settlements chronologically for a loan-funded debt transaction:
   * - Expense portion is expensed FIRST (creating/updating linked ExpenseEntry items)
   * - Extra cash returned beyond the expense portion does NOT create an ExpenseEntry
   * - Any orphaned linked ExpenseEntry items are removed
   */
  const reconcileLoanExpenseTxAndSettlements = (
    rawTx: DebtTransaction,
    friends: Friend[],
    expenses: ExpenseEntry[]
  ): { updatedTx: DebtTransaction; nextExpenses: ExpenseEntry[] } => {
    const friendName =
      friends.find((f) => f.id === rawTx.friendId)?.name || (isEn ? 'Friend' : 'বন্ধু');
    const savedCategory = normalizeCategoryId(rawTx.expenseCategory || 'others');
    const totalLoan = Math.max(0, Math.round(rawTx.amount * 100) / 100);
    const expensePortion = getDebtTxExpensePortion({ ...rawTx, amount: totalLoan });
    const extraCashAmount = Math.max(0, Math.round((totalLoan - expensePortion) * 100) / 100);
    const settleExpNote = buildLoanSettlementExpenseNote(friendName, savedCategory, rawTx.note);

    const sortedSettlements = [...(rawTx.settlements || [])].sort(
      (a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt
    );

    // Clamp settlements if total loan amount was edited smaller
    let remainingLoanAllowance = totalLoan;
    const keptSettlements: typeof sortedSettlements = [];
    for (const st of sortedSettlements) {
      if (remainingLoanAllowance <= 0) break;
      const amt = Math.min(remainingLoanAllowance, Math.round(st.amount * 100) / 100);
      if (amt <= 0) continue;
      keptSettlements.push({ ...st, amount: amt });
      remainingLoanAllowance = Math.max(
        0,
        Math.round((remainingLoanAllowance - amt) * 100) / 100
      );
    }

    let remainingExpensePortion = expensePortion;
    const nextExpenses = [...expenses];
    const activeLinkedExpenseIds = new Set<string>();
    const reconciledSettlements: typeof keptSettlements = [];

    for (const st of keptSettlements) {
      const expPaid = Math.min(st.amount, remainingExpensePortion);
      const roundedExpPaid = Math.round(expPaid * 100) / 100;
      const extraPaid = Math.max(0, Math.round((st.amount - roundedExpPaid) * 100) / 100);
      remainingExpensePortion = Math.max(
        0,
        Math.round((remainingExpensePortion - roundedExpPaid) * 100) / 100
      );

      const existingIdx = nextExpenses.findIndex(
        (e) =>
          (st.linkedExpenseId && e.id === st.linkedExpenseId) ||
          e.linkedDebtSettlementId === st.id
      );

      if (roundedExpPaid > 0) {
        let linkedExpenseId: string;
        if (existingIdx >= 0) {
          linkedExpenseId = nextExpenses[existingIdx].id;
          nextExpenses[existingIdx] = {
            ...nextExpenses[existingIdx],
            amount: roundedExpPaid,
            category: savedCategory,
            account: st.account,
            date: st.date,
            note: settleExpNote,
            linkedDebtTxId: rawTx.id,
            linkedDebtSettlementId: st.id,
          };
        } else {
          linkedExpenseId = generateId();
          nextExpenses.push({
            id: linkedExpenseId,
            amount: roundedExpPaid,
            category: savedCategory,
            account: st.account,
            date: st.date,
            note: settleExpNote,
            createdAt: st.createdAt,
            linkedDebtTxId: rawTx.id,
            linkedDebtSettlementId: st.id,
          });
        }
        activeLinkedExpenseIds.add(linkedExpenseId);
        reconciledSettlements.push({
          ...st,
          linkedExpenseId,
          expensePortionPaid: roundedExpPaid,
          extraCashPortionPaid: extraPaid,
        });
      } else {
        reconciledSettlements.push({
          ...st,
          linkedExpenseId: undefined,
          expensePortionPaid: 0,
          extraCashPortionPaid: extraPaid,
        });
      }
    }

    // Remove any orphaned settlement expenses for this debtTx
    const cleanedExpenses = nextExpenses.filter((e) => {
      if (e.linkedDebtTxId !== rawTx.id) return true;
      return activeLinkedExpenseIds.has(e.id);
    });

    const settledTotal =
      Math.round(reconciledSettlements.reduce((s, st) => s + st.amount, 0) * 100) / 100;
    const remTotal = Math.max(0, Math.round((totalLoan - settledTotal) * 100) / 100);
    const latestDate =
      reconciledSettlements.length > 0
        ? reconciledSettlements[reconciledSettlements.length - 1].date
        : undefined;

    const updatedTx: DebtTransaction = {
      ...rawTx,
      type: 'took',
      amount: totalLoan,
      isLoanExpense: true,
      expensePortion,
      extraCashAmount,
      extraCashAccount:
        extraCashAmount > 0 ? rawTx.extraCashAccount || 'cash' : undefined,
      expenseCategory: savedCategory,
      settlements: reconciledSettlements,
      settledDate:
        remTotal === 0 && reconciledSettlements.length > 0 ? latestDate : undefined,
    };

    return { updatedTx, nextExpenses: cleanedExpenses };
  };

  const handleSaveExpense = (
    entry: Omit<ExpenseEntry, 'id' | 'createdAt'>,
    editId?: string,
    options?: {
      loanFriendId?: string;
      loanFriendName?: string;
      loanAmount?: number;
      extraCashAccount?: CashAccountId;
      saveAsTemplate?: boolean;
    }
  ) => {
    // Loan-funded expense: does NOT create a normal ExpenseEntry.
    // Creates an 'I took' DebtTransaction tagged 'খরচের জন্য ধার' with expensePortion & extraCashAmount.
    if (entry.account === 'loan') {
      const roundedExpense = Math.round(entry.amount * 100) / 100;
      const roundedLoan = Math.max(
        roundedExpense,
        Math.round((options?.loanAmount ?? roundedExpense) * 100) / 100
      );
      const extraCash = Math.max(0, Math.round((roundedLoan - roundedExpense) * 100) / 100);

      updateData((prev) => {
        const now = Date.now();
        const { friendId, nextFriends } = resolveOrCreateFriend(prev.friends, options);
        const extraAcc: CashAccountId | undefined =
          extraCash > 0
            ? options?.extraCashAccount || prev.settings.lastUsedAccount || 'cash'
            : undefined;

        const newDebtTx: DebtTransaction = {
          id: generateId(),
          friendId,
          type: 'took',
          amount: roundedLoan,
          expensePortion: roundedExpense,
          extraCashAmount: extraCash,
          extraCashAccount: extraAcc,
          account: extraAcc || prev.settings.lastUsedAccount || 'cash',
          date: entry.date,
          note: entry.note.trim(),
          createdAt: now,
          isLoanExpense: true,
          expenseCategory: entry.category,
          settlements: [],
        };

        // If user edited an existing expense and switched its payment source to Loan, remove the old expense entry and any old auto-loan link
        const nextExpenses = editId
          ? prev.expenses.filter((e) => e.id !== editId)
          : prev.expenses;
        const nextLoans = editId
          ? (prev.loans || []).filter((l) => l.linkedExpenseId !== editId)
          : prev.loans || [];
        const nextUpcoming = editId
          ? prev.upcoming.map((u) =>
              u.convertedExpenseId === editId
                ? { ...u, convertedExpenseId: undefined, convertedDebtTxId: newDebtTx.id }
                : u
            )
          : prev.upcoming;
        const nextEstimated = editId
          ? (prev.estimatedExpenses || []).map((est) =>
              est.linkedExpenseId === editId
                ? {
                    ...est,
                    completed: false,
                    actualAmount: undefined,
                    paidDate: undefined,
                    paidAccount: undefined,
                    linkedExpenseId: undefined,
                  }
                : est
            )
          : prev.estimatedExpenses || [];

        return {
          ...prev,
          friends: nextFriends,
          debtTransactions: [...prev.debtTransactions, newDebtTx],
          expenses: nextExpenses,
          loans: nextLoans,
          upcoming: nextUpcoming,
          estimatedExpenses: nextEstimated,
          settings: {
            ...prev.settings,
            onboardingDismissed: true,
          },
        };
      });
      notify(
        extraCash > 0
          ? isEn
            ? 'Saved as loan expense & extra cash added to account'
            : 'ঋণে করা খরচ সংরক্ষিত এবং অতিরিক্ত নগদ অ্যাকাউন্টে যোগ হয়েছে'
          : isEn
            ? 'Saved as borrowed expense'
            : '“ঋণে করা খরচ” হিসেবে সংরক্ষিত হয়েছে'
      );
      return;
    }

    updateData((prev) => {
      const now = Date.now();
      const expId = editId || generateId();
      const existingExp = editId ? prev.expenses.find((e) => e.id === editId) : undefined;
      let nextLoans = [...(prev.loans || [])];
      let nextRepayments = [...(prev.loanRepayments || [])];
      let nextDebtTxs = [...prev.debtTransactions];
      let nextUpcoming = [...prev.upcoming];
      let nextEstimated = [...(prev.estimatedExpenses || [])];
      let nextExpenses = editId
        ? prev.expenses.map((e) =>
            e.id === editId
              ? {
                  ...entry,
                  id: expId,
                  createdAt: existingExp ? existingExp.createdAt : now,
                  linkedDebtTxId: existingExp?.linkedDebtTxId,
                  linkedDebtSettlementId: existingExp?.linkedDebtSettlementId,
                  linkedLoanRepaymentId: existingExp?.linkedLoanRepaymentId,
                  linkedLoanId: existingExp?.linkedLoanRepaymentId
                    ? existingExp.linkedLoanId
                    : undefined,
                  linkedUpcomingId: existingExp?.linkedUpcomingId,
                  linkedEstimatedId: existingExp?.linkedEstimatedId,
                  linkedBazarTripId: existingExp?.linkedBazarTripId,
                  isBazarWriteoff: existingExp?.isBazarWriteoff,
                }
              : e
          )
        : [
            ...prev.expenses,
            {
              ...entry,
              id: expId,
              createdAt: now,
            },
          ];
      if (editId && existingExp?.linkedUpcomingId) {
        nextUpcoming = nextUpcoming.map((u) =>
          u.id === existingExp.linkedUpcomingId
            ? {
                ...u,
                paidAmount: entry.amount,
                paidDate: entry.date,
                paidAccount: entry.account,
                category: entry.category,
              }
            : u
        );
      }
      if (editId && existingExp?.linkedEstimatedId) {
        nextEstimated = nextEstimated.map((est) =>
          est.id === existingExp.linkedEstimatedId || est.linkedExpenseId === editId
            ? {
                ...est,
                actualAmount: entry.amount,
                paidDate: entry.date,
                paidAccount:
                  entry.account !== 'loan' ? entry.account : est.paidAccount,
                category: entry.category,
              }
            : est
        );
      }
      let linkedLoanId = existingExp?.linkedLoanId;

      if (editId) {
        const autoCreatedLoan = nextLoans.find((l) => l.linkedExpenseId === editId);
        if (autoCreatedLoan) {
          nextLoans = nextLoans.filter((l) => l.id !== autoCreatedLoan.id);
          nextRepayments = nextRepayments.filter((r) => r.loanId !== autoCreatedLoan.id);
        }
        if (!existingExp?.linkedLoanRepaymentId) {
          linkedLoanId = undefined;
        }
      }

      // Sync if editing a linked loan repayment expense
      if (editId && existingExp?.linkedLoanRepaymentId) {
        nextRepayments = nextRepayments.map((r) =>
          r.id === existingExp.linkedLoanRepaymentId
            ? {
                ...r,
                amount: entry.amount,
                fromAccount: entry.account as CashAccountId,
                date: entry.date,
              }
            : r
        );
      }

      // Sync if editing a linked debt settlement expense
      if (editId && existingExp?.linkedDebtSettlementId && existingExp.linkedDebtTxId) {
        const settleId = existingExp.linkedDebtSettlementId;
        const targetTx = nextDebtTxs.find((t) => t.id === existingExp.linkedDebtTxId);
        if (targetTx) {
          const oldSt = (targetTx.settlements || []).find((st) => st.id === settleId);
          const deltaExp = Math.round((entry.amount - existingExp.amount) * 100) / 100;
          const updatedSettlements = (targetTx.settlements || []).map((st) => {
            if (st.id !== settleId) return st;
            const nextStAmount = Math.max(
              0.01,
              Math.min(targetTx.amount, Math.round((st.amount + deltaExp) * 100) / 100)
            );
            return {
              ...st,
              amount: nextStAmount,
              account: entry.account as CashAccountId,
              date: entry.date,
            };
          });
          const nextExpPortion =
            oldSt && (oldSt.extraCashPortionPaid || 0) > 0 && deltaExp !== 0
              ? Math.max(
                  0,
                  Math.min(
                    targetTx.amount,
                    Math.round((getDebtTxExpensePortion(targetTx) + deltaExp) * 100) / 100
                  )
                )
              : targetTx.expensePortion;
          const { updatedTx, nextExpenses: reconciledExp } =
            reconcileLoanExpenseTxAndSettlements(
              {
                ...targetTx,
                expensePortion: nextExpPortion,
                settlements: updatedSettlements,
              },
              prev.friends,
              nextExpenses
            );
          nextDebtTxs = nextDebtTxs.map((t) => (t.id === targetTx.id ? updatedTx : t));
          nextExpenses = reconciledExp;
        }
      } else if (editId && existingExp?.linkedDebtTxId) {
        nextDebtTxs = nextDebtTxs.map((t) =>
          t.id === existingExp.linkedDebtTxId
            ? {
                ...t,
                amount: entry.amount,
                account: entry.account as CashAccountId,
                date: entry.date,
              }
            : t
        );
      }

      if (editId && linkedLoanId && existingExp?.linkedLoanRepaymentId) {
        nextExpenses = nextExpenses.map((e) =>
          e.id === expId ? { ...e, linkedLoanId } : e
        );
      }

      let nextTemplates = prev.expenseTemplates || [];
      if (!editId && options?.saveAsTemplate && entry.account !== 'loan') {
        const tplName =
          entry.note.trim() ||
          getCategoryLabel(entry.category, lang, prev.customCategories);
        nextTemplates = [
          ...nextTemplates,
          {
            id: generateId(),
            name: tplName,
            amount: entry.amount,
            category: normalizeCategoryId(entry.category),
            account: entry.account as CashAccountId,
            createdAt: now,
          },
        ];
      }

      return {
        ...prev,
        loans: nextLoans,
        loanRepayments: nextRepayments,
        expenses: nextExpenses,
        debtTransactions: nextDebtTxs,
        upcoming: nextUpcoming,
        estimatedExpenses: nextEstimated,
        expenseTemplates: nextTemplates,
        settings: {
          ...prev.settings,
          lastUsedAccount: entry.account as CashAccountId,
          onboardingDismissed: true,
        },
      };
    });
    notify(
      editId
        ? isEn
          ? 'Expense updated'
          : 'খরচ আপডেট হয়েছে'
        : isEn
          ? 'Expense added'
          : 'খরচ যোগ হয়েছে'
    );
  };

  const handleDeleteExpense = (id: string) => {
    const deletedExp = data.expenses.find((e) => e.id === id);
    const canOfferUndo = Boolean(
      deletedExp &&
        !deletedExp.linkedDebtTxId &&
        !deletedExp.linkedDebtSettlementId &&
        !deletedExp.linkedLoanId &&
        !deletedExp.linkedLoanRepaymentId &&
        !deletedExp.linkedUpcomingId &&
        !deletedExp.linkedEstimatedId &&
        !deletedExp.linkedBazarTripId &&
        !deletedExp.isBazarWriteoff
    );

    updateData((prev) => {
      const targetExp = prev.expenses.find((e) => e.id === id);
      const linkedTxId = targetExp?.linkedDebtTxId;
      const linkedSettlementId = targetExp?.linkedDebtSettlementId;
      const linkedRepayId = targetExp?.linkedLoanRepaymentId;
      const linkedUpcomingId = targetExp?.linkedUpcomingId;
      const linkedEstimatedId = targetExp?.linkedEstimatedId;
      const autoLoanIds = new Set(
        (prev.loans || []).filter((l) => l.linkedExpenseId === id).map((l) => l.id)
      );

      let nextExpenses = prev.expenses.filter((e) => e.id !== id);
      let nextDebtTxs = prev.debtTransactions;

      if (linkedSettlementId && linkedTxId) {
        const targetTx = prev.debtTransactions.find((tx) => tx.id === linkedTxId);
        if (targetTx) {
          const remainingSettlements = (targetTx.settlements || []).filter(
            (st) => st.id !== linkedSettlementId && st.linkedExpenseId !== id
          );
          const { updatedTx, nextExpenses: reconciledExp } =
            reconcileLoanExpenseTxAndSettlements(
              { ...targetTx, settlements: remainingSettlements },
              prev.friends,
              nextExpenses
            );
          nextDebtTxs = prev.debtTransactions.map((tx) =>
            tx.id === linkedTxId ? updatedTx : tx
          );
          nextExpenses = reconciledExp;
        }
      } else if (targetExp?.isBazarWriteoff && linkedTxId) {
        const targetTx = prev.debtTransactions.find((tx) => tx.id === linkedTxId);
        if (targetTx) {
          const nextResolutions = (targetTx.bazarResolutions || []).filter(
            (r) => !(r.kind === 'writeoff' && r.linkedExpenseId === id)
          );
          nextDebtTxs = prev.debtTransactions.map((tx) =>
            tx.id === linkedTxId ? { ...tx, bazarResolutions: nextResolutions } : tx
          );
        }
      } else {
        nextDebtTxs = prev.debtTransactions.filter(
          (t) => t.id !== linkedTxId && t.linkedExpenseId !== id
        );
      }

      const nextUpcoming = prev.upcoming.map((u) =>
        u.id === linkedUpcomingId || u.convertedExpenseId === id
          ? {
              ...u,
              completed: false,
              convertedExpenseId: undefined,
              paidDate: undefined,
              paidAmount: undefined,
              paidAccount: undefined,
            }
          : u
      );

      const nextEstimated = (prev.estimatedExpenses || []).map((est) =>
        est.id === linkedEstimatedId || est.linkedExpenseId === id
          ? {
              ...est,
              completed: false,
              actualAmount: undefined,
              paidDate: undefined,
              paidAccount: undefined,
              linkedExpenseId: undefined,
            }
          : est
      );

      return {
        ...prev,
        expenses: nextExpenses,
        debtTransactions: nextDebtTxs,
        upcoming: nextUpcoming,
        estimatedExpenses: nextEstimated,
        loans: (prev.loans || []).filter((l) => l.linkedExpenseId !== id),
        loanRepayments: (prev.loanRepayments || []).filter(
          (r) =>
            r.id !== linkedRepayId &&
            r.linkedExpenseId !== id &&
            !autoLoanIds.has(r.loanId)
        ),
      };
    });

    if (canOfferUndo && deletedExp) {
      notify(isEn ? 'Expense deleted' : 'খরচ মুছে ফেলা হয়েছে', () => {
        updateData((prev) => ({
          ...prev,
          expenses: prev.expenses.some((e) => e.id === deletedExp.id)
            ? prev.expenses
            : [...prev.expenses, deletedExp],
        }));
        notify(isEn ? 'Expense restored' : 'খরচ ফিরিয়ে আনা হয়েছে');
      });
    } else {
      notify(isEn ? 'Expense deleted' : 'খরচ মুছে ফেলা হয়েছে');
    }
  };

  const handleSaveUpcoming = (
    item: Omit<UpcomingItem, 'id' | 'createdAt' | 'completed'>,
    editId?: string,
    paidUpdates?: {
      paidAmount?: number;
      paidDate?: string;
      paidAccount?: CashAccountId;
    }
  ) => {
    updateData((prev) => {
      const now = Date.now();
      const existing = editId ? prev.upcoming.find((u) => u.id === editId) : undefined;
      const nextTemplates = [...prev.recurringTemplates];
      if (item.isMonthlyRecurring) {
        const exists = nextTemplates.some(
          (t) => t.name.trim().toLowerCase() === item.name.trim().toLowerCase()
        );
        if (!exists) {
          nextTemplates.push({
            id: generateId(),
            name: item.name,
            amount: item.amount,
            dayOfMonth: Number(item.expectedDate.slice(8, 10)) || 1,
            category: item.category,
          });
        }
      }

      if (editId && existing) {
        const updatedPaidAmt =
          existing.completed && paidUpdates?.paidAmount !== undefined
            ? Math.round(paidUpdates.paidAmount * 100) / 100
            : existing.paidAmount;
        const updatedPaidDate =
          existing.completed && paidUpdates?.paidDate
            ? paidUpdates.paidDate
            : existing.paidDate;
        const updatedPaidAcc =
          existing.completed && paidUpdates?.paidAccount
            ? paidUpdates.paidAccount
            : existing.paidAccount;

        const updatedItem: UpcomingItem = {
          ...existing,
          ...item,
          id: editId,
          completed: existing.completed,
          createdAt: existing.createdAt,
          paidAmount: updatedPaidAmt,
          paidDate: updatedPaidDate,
          paidAccount: updatedPaidAcc,
        };

        const noteText = updatedItem.note?.trim()
          ? `${updatedItem.name} (${updatedItem.note.trim()})`
          : updatedItem.name;

        const nextExpenses = existing.completed
          ? prev.expenses.map((e) =>
              e.id === existing.convertedExpenseId || e.linkedUpcomingId === editId
                ? {
                    ...e,
                    amount: updatedPaidAmt ?? updatedItem.amount,
                    category: updatedItem.category,
                    account: updatedPaidAcc || e.account,
                    date: updatedPaidDate || e.date,
                    note: noteText,
                  }
                : e
            )
          : prev.expenses;

        return {
          ...prev,
          upcoming: prev.upcoming.map((u) => (u.id === editId ? updatedItem : u)),
          expenses: nextExpenses,
          recurringTemplates: nextTemplates,
        };
      }

      const newItem: UpcomingItem = {
        ...item,
        id: generateId(),
        completed: false,
        createdAt: now,
      };
      return {
        ...prev,
        upcoming: [...prev.upcoming, newItem],
        recurringTemplates: nextTemplates,
        settings: { ...prev.settings, onboardingDismissed: true },
      };
    });
    notify(
      editId
        ? isEn
          ? 'Upcoming expense updated'
          : 'আপকামিং খরচ আপডেট হয়েছে'
        : isEn
          ? 'Upcoming expense added'
          : 'আপকামিং খরচ যোগ হয়েছে'
    );
  };

  const handleToggleUpcomingComplete = (
    id: string,
    params?: {
      account?: CashAccountId;
      amount?: number;
      date?: string;
    }
  ) => {
    const today = getTodayISO();
    let msg = '';
    updateData((prev) => {
      const target = prev.upcoming.find((u) => u.id === id);
      if (!target) return prev;

      if (!target.completed) {
        const usedAcc: CashAccountId =
          params?.account || prev.settings.lastUsedAccount || 'cash';
        const paidAmt = Math.round((params?.amount ?? target.amount) * 100) / 100;
        const paidDate = params?.date || today;
        const now = Date.now();
        const expenseId = generateId();
        const expenseNote = target.note?.trim()
          ? `${target.name} (${target.note.trim()})`
          : target.name;

        const newExpense: ExpenseEntry = {
          id: expenseId,
          amount: paidAmt,
          category: target.category,
          account: usedAcc,
          date: paidDate,
          note: expenseNote,
          createdAt: now,
          linkedUpcomingId: target.id,
        };

        let nextRecurringId = target.nextRecurringItemId;
        let nextMonthNewItem: UpcomingItem | null = null;
        if (target.isMonthlyRecurring) {
          const nextMonth = getNextMonthKey(target.monthKey);
          const alreadyExists = prev.upcoming.some(
            (u) =>
              u.id === target.nextRecurringItemId ||
              (u.monthKey === nextMonth &&
                u.name.trim().toLowerCase() === target.name.trim().toLowerCase())
          );
          if (!alreadyExists) {
            const rawDay = Number(target.expectedDate.slice(8, 10)) || 1;
            const maxDay = getDaysInMonth(nextMonth);
            const clampedDay = String(Math.min(maxDay, Math.max(1, rawDay))).padStart(2, '0');
            nextRecurringId = generateId();
            nextMonthNewItem = {
              id: nextRecurringId,
              name: target.name,
              amount: target.amount,
              expectedDate: `${nextMonth}-${clampedDay}`,
              category: target.category,
              note: target.note || '',
              isMonthlyRecurring: true,
              monthKey: nextMonth,
              completed: false,
              createdAt: now + 1,
            };
          }
        }

        msg = nextMonthNewItem
          ? isEn
            ? `${target.name} marked paid & added for next month`
            : `${target.name} দৈনিক খরচে যুক্ত হয়েছে এবং পরের মাসের আইটেম তৈরি হয়েছে`
          : isEn
            ? `${target.name} added to daily expenses`
            : `${target.name} দৈনিক খরচে যুক্ত হয়েছে`;

        const updatedUpcoming = prev.upcoming.map((u) =>
          u.id === id
            ? {
                ...u,
                completed: true,
                paidDate,
                paidAmount: paidAmt,
                paidAccount: usedAcc,
                convertedExpenseId: expenseId,
                nextRecurringItemId: nextRecurringId,
              }
            : u
        );
        if (nextMonthNewItem) {
          updatedUpcoming.push(nextMonthNewItem);
        }

        return {
          ...prev,
          expenses: [...prev.expenses, newExpense],
          upcoming: updatedUpcoming,
          settings: {
            ...prev.settings,
            lastUsedAccount: usedAcc,
          },
        };
      } else {
        msg = isEn
          ? 'Marked as unpaid and balance restored'
          : 'অপরিশোধিত অবস্থায় ফেরানো হয়েছে এবং ব্যালেন্স পুনরুদ্ধার হয়েছে';
        const convId = target.convertedExpenseId;
        const convDebtId = target.convertedDebtTxId;
        const autoNextId = target.nextRecurringItemId;
        return {
          ...prev,
          loans: convId
            ? (prev.loans || []).filter((l) => l.linkedExpenseId !== convId)
            : prev.loans || [],
          expenses: prev.expenses.filter(
            (e) =>
              e.linkedUpcomingId !== id &&
              (!convId || e.id !== convId) &&
              (!convDebtId || e.linkedDebtTxId !== convDebtId)
          ),
          debtTransactions: convDebtId
            ? prev.debtTransactions.filter((t) => t.id !== convDebtId)
            : prev.debtTransactions,
          upcoming: prev.upcoming
            .filter((u) => !(autoNextId && u.id === autoNextId && !u.completed))
            .map((u) =>
              u.id === id
                ? {
                    ...u,
                    completed: false,
                    paidDate: undefined,
                    paidAmount: undefined,
                    paidAccount: undefined,
                    nextRecurringItemId: undefined,
                    convertedExpenseId: undefined,
                    convertedDebtTxId: undefined,
                  }
                : u
            ),
        };
      }
    });
    if (msg) notify(msg);
  };

  const handleSaveLoan = (
    loanData: Omit<LoanEntry, 'id' | 'createdAt'>,
    editId?: string
  ) => {
    updateData((prev) => {
      const now = Date.now();
      const loanId = editId || generateId();
      const existingLoan = editId ? (prev.loans || []).find((l) => l.id === editId) : undefined;
      const savedLoan: LoanEntry = {
        ...loanData,
        id: loanId,
        createdAt: existingLoan ? existingLoan.createdAt : now,
      };
      const nextLoans = editId
        ? (prev.loans || []).map((l) => (l.id === editId ? savedLoan : l))
        : [...(prev.loans || []), savedLoan];

      const nextExpenses = existingLoan?.linkedExpenseId
        ? prev.expenses.map((e) =>
            e.id === existingLoan.linkedExpenseId
              ? {
                  ...e,
                  amount: savedLoan.amount,
                  date: savedLoan.date,
                  note: savedLoan.note || savedLoan.lenderName,
                }
              : e
          )
        : prev.expenses;

      return {
        ...prev,
        loans: nextLoans,
        expenses: nextExpenses,
        settings: {
          ...prev.settings,
          lastUsedAccount: loanData.receivedAccount || prev.settings.lastUsedAccount,
          onboardingDismissed: true,
        },
      };
    });
    notify(
      editId
        ? isEn
          ? 'Loan updated'
          : 'ঋণের তথ্য আপডেট হয়েছে'
        : isEn
          ? 'Loan recorded'
          : 'ঋণ সংরক্ষিত হয়েছে'
    );
  };

  const handleDeleteLoan = (loanId: string) => {
    updateData((prev) => {
      const targetLoan = (prev.loans || []).find((l) => l.id === loanId);
      const repIds = new Set(
        (prev.loanRepayments || []).filter((r) => r.loanId === loanId).map((r) => r.id)
      );
      return {
        ...prev,
        loans: (prev.loans || []).filter((l) => l.id !== loanId),
        loanRepayments: (prev.loanRepayments || []).filter((r) => r.loanId !== loanId),
        expenses: prev.expenses.filter(
          (e) =>
            e.id !== targetLoan?.linkedExpenseId &&
            e.linkedLoanId !== loanId &&
            !(e.linkedLoanRepaymentId && repIds.has(e.linkedLoanRepaymentId))
        ),
      };
    });
    notify(isEn ? 'Loan deleted' : 'ঋণের হিসাব মুছে ফেলা হয়েছে');
  };

  const handleSaveLoanRepayment = (
    repaymentData: Omit<LoanRepayment, 'id' | 'createdAt' | 'linkedExpenseId'>,
    editId?: string
  ) => {
    updateData((prev) => {
      const now = Date.now();
      const repId = editId || generateId();
      const oldRep = editId
        ? (prev.loanRepayments || []).find((r) => r.id === editId)
        : undefined;
      const loan = (prev.loans || []).find((l) => l.id === repaymentData.loanId);
      const lender = loan?.lenderName || (isEn ? 'Loan' : 'ঋণ');
      const expenseNote = repaymentData.note.trim()
        ? `${lender} (${repaymentData.note.trim()})`
        : lender;

      let nextExpenses = [...prev.expenses];
      let linkedExpenseId = oldRep?.linkedExpenseId;

      if (linkedExpenseId && nextExpenses.some((e) => e.id === linkedExpenseId)) {
        nextExpenses = nextExpenses.map((e) =>
          e.id === linkedExpenseId
            ? {
                ...e,
                amount: repaymentData.amount,
                category: 'loan_repayment',
                account: repaymentData.fromAccount,
                date: repaymentData.date,
                note: expenseNote,
                linkedLoanId: repaymentData.loanId,
                linkedLoanRepaymentId: repId,
              }
            : e
        );
      } else {
        linkedExpenseId = generateId();
        nextExpenses.push({
          id: linkedExpenseId,
          amount: repaymentData.amount,
          category: 'loan_repayment',
          account: repaymentData.fromAccount,
          date: repaymentData.date,
          note: expenseNote,
          createdAt: now,
          linkedLoanId: repaymentData.loanId,
          linkedLoanRepaymentId: repId,
        });
      }

      const savedRep: LoanRepayment = {
        ...repaymentData,
        id: repId,
        linkedExpenseId,
        createdAt: oldRep ? oldRep.createdAt : now,
      };

      const nextReps = editId
        ? (prev.loanRepayments || []).map((r) => (r.id === editId ? savedRep : r))
        : [...(prev.loanRepayments || []), savedRep];

      return {
        ...prev,
        loanRepayments: nextReps,
        expenses: nextExpenses,
        settings: {
          ...prev.settings,
          lastUsedAccount: repaymentData.fromAccount,
        },
      };
    });
    notify(
      editId
        ? isEn
          ? 'Repayment updated'
          : 'ঋণ পরিশোধ আপডেট হয়েছে'
        : isEn
          ? 'Loan repayment recorded'
          : 'ঋণ পরিশোধ সংরক্ষিত হয়েছে'
    );
  };

  const handleDeleteLoanRepayment = (repaymentId: string) => {
    updateData((prev) => {
      const targetRep = (prev.loanRepayments || []).find((r) => r.id === repaymentId);
      return {
        ...prev,
        loanRepayments: (prev.loanRepayments || []).filter((r) => r.id !== repaymentId),
        expenses: prev.expenses.filter(
          (e) =>
            e.id !== targetRep?.linkedExpenseId && e.linkedLoanRepaymentId !== repaymentId
        ),
      };
    });
    notify(isEn ? 'Repayment deleted' : 'পরিশোধ মুছে ফেলা হয়েছে');
  };

  const handleDeleteUpcoming = (id: string) => {
    let wasCompleted = false;
    updateData((prev) => {
      const target = prev.upcoming.find((u) => u.id === id);
      wasCompleted = Boolean(target?.completed);
      const convId = target?.convertedExpenseId;
      const convDebtId = target?.convertedDebtTxId;
      return {
        ...prev,
        upcoming: prev.upcoming.filter((u) => u.id !== id),
        expenses: target?.completed
          ? prev.expenses.filter(
              (e) =>
                e.linkedUpcomingId !== id &&
                (!convId || e.id !== convId) &&
                (!convDebtId || e.linkedDebtTxId !== convDebtId)
            )
          : prev.expenses,
        debtTransactions:
          target?.completed && convDebtId
            ? prev.debtTransactions.filter((t) => t.id !== convDebtId)
            : prev.debtTransactions,
        loans:
          target?.completed && convId
            ? (prev.loans || []).filter((l) => l.linkedExpenseId !== convId)
            : prev.loans || [],
      };
    });
    notify(
      wasCompleted
        ? isEn
          ? 'Paid upcoming item and linked expense deleted'
          : 'পরিশোধিত আপকামিং ও যুক্ত খরচ মুছে ফেলা হয়েছে'
        : isEn
          ? 'Removed from upcoming list'
          : 'আপকামিং তালিকা থেকে মুছে ফেলা হয়েছে'
    );
  };

  const handleDeleteRecurringTemplate = (id: string) => {
    updateData((prev) => ({
      ...prev,
      recurringTemplates: prev.recurringTemplates.filter((t) => t.id !== id),
    }));
    notify(isEn ? 'Monthly recurring stopped' : 'মাসিক পুনরাবৃত্তি বন্ধ হয়েছে');
  };

  // =========================================================================
  // ESTIMATED UPCOMING EXPENSES ("সম্ভাব্য খরচ") HANDLERS
  // =========================================================================
  const handleSaveEstimatedExpense = (
    item: Omit<EstimatedExpenseItem, 'id' | 'createdAt' | 'completed'>,
    editId?: string,
    paidUpdates?: {
      actualAmount?: number;
      paidDate?: string;
      paidAccount?: CashAccountId;
    }
  ) => {
    updateData((prev) => {
      const now = Date.now();
      const list = prev.estimatedExpenses || [];
      const existing = editId ? list.find((e) => e.id === editId) : undefined;

      if (editId && existing) {
        const updatedActualAmt =
          existing.completed && paidUpdates?.actualAmount !== undefined
            ? Math.round(paidUpdates.actualAmount * 100) / 100
            : existing.actualAmount;
        const updatedPaidDate =
          existing.completed && paidUpdates?.paidDate
            ? paidUpdates.paidDate
            : existing.paidDate;
        const updatedPaidAcc =
          existing.completed && paidUpdates?.paidAccount
            ? paidUpdates.paidAccount
            : existing.paidAccount;

        const updatedItem: EstimatedExpenseItem = {
          ...existing,
          ...item,
          id: editId,
          completed: existing.completed,
          createdAt: existing.createdAt,
          actualAmount: updatedActualAmt,
          paidDate: updatedPaidDate,
          paidAccount: updatedPaidAcc,
        };

        const noteText = updatedItem.note?.trim()
          ? `${updatedItem.name} (${updatedItem.note.trim()})`
          : updatedItem.name;

        const nextExpenses = existing.completed
          ? prev.expenses.map((e) =>
              e.id === existing.linkedExpenseId || e.linkedEstimatedId === editId
                ? {
                    ...e,
                    amount: updatedActualAmt ?? updatedItem.estimatedAmount,
                    category: updatedItem.category,
                    account: updatedPaidAcc || e.account,
                    date: updatedPaidDate || e.date,
                    note: noteText,
                  }
                : e
            )
          : prev.expenses;

        return {
          ...prev,
          estimatedExpenses: list.map((e) => (e.id === editId ? updatedItem : e)),
          expenses: nextExpenses,
        };
      }

      const newItem: EstimatedExpenseItem = {
        ...item,
        id: generateId(),
        completed: false,
        createdAt: now,
      };
      return {
        ...prev,
        estimatedExpenses: [...list, newItem],
        settings: { ...prev.settings, onboardingDismissed: true },
      };
    });
    notify(
      editId
        ? isEn
          ? 'Estimated expense updated'
          : 'সম্ভাব্য খরচ আপডেট হয়েছে'
        : isEn
          ? 'Estimated expense added'
          : 'সম্ভাব্য খরচ যোগ হয়েছে'
    );
  };

  const handleToggleEstimatedComplete = (
    id: string,
    params?: {
      account?: CashAccountId;
      actualAmount?: number;
      date?: string;
    }
  ) => {
    const today = getTodayISO();
    let msg = '';
    updateData((prev) => {
      const list = prev.estimatedExpenses || [];
      const target = list.find((e) => e.id === id);
      if (!target) return prev;

      if (!target.completed) {
        const usedAcc: CashAccountId =
          params?.account || prev.settings.lastUsedAccount || 'cash';
        const actualAmt =
          Math.round((params?.actualAmount ?? target.estimatedAmount) * 100) / 100;
        const paidDate = params?.date || today;
        const now = Date.now();
        const expenseId = generateId();
        const expenseNote = target.note?.trim()
          ? `${target.name} (${target.note.trim()})`
          : target.name;

        const newExpense: ExpenseEntry = {
          id: expenseId,
          amount: actualAmt,
          category: target.category,
          account: usedAcc,
          date: paidDate,
          note: expenseNote,
          createdAt: now,
          linkedEstimatedId: target.id,
        };

        msg = isEn
          ? `${target.name} saved to daily expenses`
          : `${target.name} দৈনিক খরচে যুক্ত হয়েছে`;

        return {
          ...prev,
          expenses: [...prev.expenses, newExpense],
          estimatedExpenses: list.map((e) =>
            e.id === id
              ? {
                  ...e,
                  completed: true,
                  actualAmount: actualAmt,
                  paidDate,
                  paidAccount: usedAcc,
                  linkedExpenseId: expenseId,
                }
              : e
          ),
          settings: {
            ...prev.settings,
            lastUsedAccount: usedAcc,
          },
        };
      } else {
        msg = isEn
          ? 'Marked as unspent and balance restored'
          : 'অপরিশোধিত অবস্থায় ফেরানো হয়েছে এবং ব্যালেন্স পুনরুদ্ধার হয়েছে';
        const convId = target.linkedExpenseId;
        return {
          ...prev,
          expenses: prev.expenses.filter(
            (e) => e.linkedEstimatedId !== id && (!convId || e.id !== convId)
          ),
          estimatedExpenses: list.map((e) =>
            e.id === id
              ? {
                  ...e,
                  completed: false,
                  actualAmount: undefined,
                  paidDate: undefined,
                  paidAccount: undefined,
                  linkedExpenseId: undefined,
                }
              : e
          ),
        };
      }
    });
    if (msg) notify(msg);
  };

  const handleDeleteEstimatedExpense = (id: string) => {
    let wasCompleted = false;
    updateData((prev) => {
      const list = prev.estimatedExpenses || [];
      const target = list.find((e) => e.id === id);
      wasCompleted = Boolean(target?.completed);
      const convId = target?.linkedExpenseId;
      return {
        ...prev,
        estimatedExpenses: list.filter((e) => e.id !== id),
        expenses: target?.completed
          ? prev.expenses.filter(
              (e) => e.linkedEstimatedId !== id && (!convId || e.id !== convId)
            )
          : prev.expenses,
      };
    });
    notify(
      wasCompleted
        ? isEn
          ? 'Estimated item and linked expense deleted'
          : 'সম্ভাব্য খরচ ও যুক্ত দৈনিক খরচ মুছে ফেলা হয়েছে'
        : isEn
          ? 'Estimated item deleted'
          : 'সম্ভাব্য খরচ মুছে ফেলা হয়েছে'
    );
  };

  const handleMoveEstimatedToNextMonth = (ids: string[], targetMonthKey: string) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    updateData((prev) => ({
      ...prev,
      estimatedExpenses: (prev.estimatedExpenses || []).map((e) =>
        idSet.has(e.id) && !e.completed ? { ...e, monthKey: targetMonthKey } : e
      ),
    }));
    notify(
      isEn
        ? `Moved ${ids.length} item(s) to ${targetMonthKey}`
        : `${ids.length}টি খরচ পরের মাসে নেওয়া হয়েছে`
    );
  };

  const handleCopyEstimatedFromMonth = (sourceMonthKey: string, targetMonthKey: string) => {
    let addedCount = 0;
    updateData((prev) => {
      const list = prev.estimatedExpenses || [];
      const sourceItems = list.filter((e) => e.monthKey === sourceMonthKey);
      if (sourceItems.length === 0) return prev;
      const existingSig = new Set(
        list
          .filter((e) => e.monthKey === targetMonthKey)
          .map(
            (e) =>
              `${e.name.trim().toLowerCase()}::${normalizeCategoryId(e.category)}`
          )
      );
      const now = Date.now();
      const newItems: EstimatedExpenseItem[] = [];
      sourceItems.forEach((src, idx) => {
        const sig = `${src.name.trim().toLowerCase()}::${normalizeCategoryId(src.category)}`;
        if (existingSig.has(sig)) return;
        existingSig.add(sig);
        newItems.push({
          id: generateId(),
          name: src.name,
          category: src.category,
          estimatedAmount: src.estimatedAmount,
          note: src.note || '',
          monthKey: targetMonthKey,
          completed: false,
          createdAt: now + idx,
        });
      });
      addedCount = newItems.length;
      if (addedCount === 0) return prev;
      return {
        ...prev,
        estimatedExpenses: [...list, ...newItems],
      };
    });
    if (addedCount > 0) {
      notify(
        isEn
          ? `Copied ${addedCount} estimated item(s)`
          : `আগের মাস থেকে ${addedCount}টি সম্ভাব্য খরচ কপি হয়েছে`
      );
    } else {
      notify(
        isEn
          ? 'No new items to copy from previous month'
          : 'আগের মাসের নতুন কোনো আইটেম কপি করার নেই'
      );
    }
  };

  const handleAddBazarItem = (
    item: Omit<BazarListItem, 'id' | 'order' | 'bought' | 'createdAt'>
  ) => {
    const newId = generateId();
    updateData((prev) => {
      const maxOrder = (prev.bazarList || []).reduce(
        (m, i) => Math.max(m, i.order),
        0
      );
      const created: BazarListItem = {
        ...item,
        id: newId,
        order: maxOrder + 1,
        bought: false,
        createdAt: Date.now(),
      };
      return {
        ...prev,
        bazarList: [...(prev.bazarList || []), created],
        settings: { ...prev.settings, onboardingDismissed: true },
      };
    });
    notify(
      isEn ? `Added ${item.name} to list` : `${item.name} বাজারের লিস্টে যোগ হয়েছে`
    );
  };

  const handleUpdateBazarItem = (
    id: string,
    updates: Omit<BazarListItem, 'id' | 'order' | 'bought' | 'createdAt'>
  ) => {
    updateData((prev) => ({
      ...prev,
      bazarList: (prev.bazarList || []).map((it) =>
        it.id === id ? { ...it, ...updates } : it
      ),
    }));
    notify(isEn ? 'Item updated' : 'আইটেম আপডেট হয়েছে');
  };

  const handleMoveBazarItemShop = (id: string, targetShopName?: string) => {
    const cleanShop = targetShopName?.trim() || undefined;
    updateData((prev) => {
      const target = (prev.bazarList || []).find((i) => i.id === id);
      if (!target) return prev;
      const itemKey = makeBazarItemKey(target);
      const prevMeta = prev.bazarItemMeta?.[itemKey] || {};
      return {
        ...prev,
        bazarList: (prev.bazarList || []).map((it) =>
          it.id === id ? { ...it, shopName: cleanShop } : it
        ),
        bazarItemMeta: cleanShop
          ? {
              ...prev.bazarItemMeta,
              [itemKey]: {
                ...prevMeta,
                lastShop: cleanShop,
              },
            }
          : prev.bazarItemMeta,
      };
    });
    notify(
      cleanShop
        ? isEn
          ? `Moved to ${cleanShop}`
          : `${cleanShop}-এ সরানো হয়েছে`
        : isEn
          ? 'Moved to Other Shops'
          : 'অন্যান্য দোকানে সরানো হয়েছে'
    );
  };

  const handleGroupPayBazarShop = (payload: {
    shopName?: string;
    totalPaid: number;
    account?: CashAccountId;
    entries: {
      itemId: string;
      actualQty: number;
      actualUnit: BazarUnit;
      actualTotalPrice: number;
      pricePerUnit: number;
    }[];
  }) => {
    const today = getTodayISO();
    const now = Date.now();
    const cleanShop = payload.shopName?.trim() || undefined;
    updateData((prev) => {
      const entryMap = new Map(payload.entries.map((e) => [e.itemId, e]));
      const nextList = (prev.bazarList || []).map((it) => {
        const entry = entryMap.get(it.id);
        if (!entry) return it;
        return {
          ...it,
          bought: true,
          actualQty: entry.actualQty,
          actualUnit: entry.actualUnit,
          actualTotalPrice: entry.actualTotalPrice,
          pricePerUnit: entry.pricePerUnit,
          shopName: cleanShop !== undefined ? cleanShop : it.shopName,
          isGroupPayment: true,
          boughtAt: it.boughtAt || now,
        };
      });

      const nextLog = [...(prev.bazarPurchaseLog || [])];
      const nextMeta = { ...(prev.bazarItemMeta || {}) };

      for (const entry of payload.entries) {
        const target = (prev.bazarList || []).find((i) => i.id === entry.itemId);
        if (!target) continue;
        const wasAlreadyBought = target.bought;
        const itemKey = makeBazarItemKey(target);
        const itemShop = cleanShop !== undefined ? cleanShop : target.shopName;

        const existingLogIdx = nextLog.findIndex(
          (r) => r.tripId === 'active' && r.listItemId === target.id
        );
        const newRecord: BazarPurchaseRecord = {
          id: existingLogIdx >= 0 ? nextLog[existingLogIdx].id : generateId(),
          itemKey,
          catalogId: target.catalogId,
          l1Id: target.l1Id,
          l2Id: target.l2Id,
          name: target.name,
          nameBn: target.nameBn,
          nameEn: target.nameEn,
          varietyNote: target.varietyNote,
          date: today,
          quantity: entry.actualQty,
          unit: entry.actualUnit,
          totalPrice: entry.actualTotalPrice,
          pricePerUnit: entry.pricePerUnit,
          shopName: itemShop,
          isGroupPayment: true,
          tripId: 'active',
          listItemId: target.id,
          createdAt: existingLogIdx >= 0 ? nextLog[existingLogIdx].createdAt : now,
        };
        if (existingLogIdx >= 0) {
          nextLog[existingLogIdx] = newRecord;
        } else {
          nextLog.push(newRecord);
        }

        const prevItemMeta = nextMeta[itemKey] || {};
        nextMeta[itemKey] = {
          ...prevItemMeta,
          lastQty: entry.actualQty,
          lastUnit: entry.actualUnit,
          lastPrice: entry.actualTotalPrice,
          lastPricePerUnit: entry.pricePerUnit,
          lastShop: itemShop || prevItemMeta.lastShop,
          lastBoughtAt: now,
          buyCount: wasAlreadyBought
            ? prevItemMeta.buyCount || 1
            : (prevItemMeta.buyCount || 0) + 1,
        };
      }

      return {
        ...prev,
        bazarList: nextList,
        bazarPurchaseLog: nextLog,
        bazarItemMeta: nextMeta,
        settings: payload.account
          ? { ...prev.settings, lastUsedAccount: payload.account }
          : prev.settings,
      };
    });
    notify(
      isEn
        ? `Group paid ${payload.entries.length} items`
        : `${cleanShop ? `${cleanShop}: ` : ''}গ্রুপ পেমেন্ট সম্পন্ন হয়েছে`
    );
  };

  const handleDeleteBazarItem = (id: string) => {
    const deleted = (data.bazarList || []).find((i) => i.id === id);
    updateData((prev) => ({
      ...prev,
      bazarList: (prev.bazarList || []).filter((i) => i.id !== id),
      bazarPurchaseLog: (prev.bazarPurchaseLog || []).filter(
        (r) => !(r.tripId === 'active' && r.listItemId === id)
      ),
    }));
    if (deleted) {
      notify(
        isEn ? `Removed ${deleted.name}` : `${deleted.name} মুছে ফেলা হয়েছে`,
        () => {
          updateData((prev) => ({
            ...prev,
            bazarList: prev.bazarList.some((i) => i.id === deleted.id)
              ? prev.bazarList
              : [...prev.bazarList, deleted],
          }));
          notify(isEn ? 'Restored to list' : 'ফিরিয়ে আনা হয়েছে');
        }
      );
    }
  };

  const handleMarkBazarItemBought = (payload: {
    itemId: string;
    actualQty: number;
    actualUnit: BazarUnit;
    actualTotalPrice: number;
    pricePerUnit: number;
    shopName?: string;
  }) => {
    const today = getTodayISO();
    const now = Date.now();
    updateData((prev) => {
      const target = (prev.bazarList || []).find((i) => i.id === payload.itemId);
      if (!target) return prev;
      const wasAlreadyBought = target.bought;
      const itemKey = makeBazarItemKey(target);

      const updatedList = (prev.bazarList || []).map((it) =>
        it.id === target.id
          ? {
              ...it,
              bought: true,
              actualQty: payload.actualQty,
              actualUnit: payload.actualUnit,
              actualTotalPrice: payload.actualTotalPrice,
              pricePerUnit: payload.pricePerUnit,
              shopName: payload.shopName,
              isGroupPayment: false,
              boughtAt: it.boughtAt || now,
            }
          : it
      );

      const existingLogIdx = (prev.bazarPurchaseLog || []).findIndex(
        (r) => r.tripId === 'active' && r.listItemId === target.id
      );
      const newRecord: BazarPurchaseRecord = {
        id:
          existingLogIdx >= 0
            ? prev.bazarPurchaseLog[existingLogIdx].id
            : generateId(),
        itemKey,
        catalogId: target.catalogId,
        l1Id: target.l1Id,
        l2Id: target.l2Id,
        name: target.name,
        nameBn: target.nameBn,
        nameEn: target.nameEn,
        varietyNote: target.varietyNote,
        date: today,
        quantity: payload.actualQty,
        unit: payload.actualUnit,
        totalPrice: payload.actualTotalPrice,
        pricePerUnit: payload.pricePerUnit,
        shopName: payload.shopName,
        isGroupPayment: false,
        tripId: 'active',
        listItemId: target.id,
        createdAt:
          existingLogIdx >= 0 ? prev.bazarPurchaseLog[existingLogIdx].createdAt : now,
      };

      const nextLog =
        existingLogIdx >= 0
          ? prev.bazarPurchaseLog.map((r, idx) =>
              idx === existingLogIdx ? newRecord : r
            )
          : [...(prev.bazarPurchaseLog || []), newRecord];

      const prevMeta = prev.bazarItemMeta?.[itemKey] || {};
      const nextMeta = {
        ...prev.bazarItemMeta,
        [itemKey]: {
          ...prevMeta,
          lastQty: payload.actualQty,
          lastUnit: payload.actualUnit,
          lastPrice: payload.actualTotalPrice,
          lastPricePerUnit: payload.pricePerUnit,
          lastShop: payload.shopName || prevMeta.lastShop,
          lastBoughtAt: now,
          buyCount: wasAlreadyBought
            ? prevMeta.buyCount || 1
            : (prevMeta.buyCount || 0) + 1,
        },
      };

      return {
        ...prev,
        bazarList: updatedList,
        bazarPurchaseLog: nextLog,
        bazarItemMeta: nextMeta,
      };
    });
  };

  const handleUnmarkBazarItemBought = (itemId: string) => {
    updateData((prev) => ({
      ...prev,
      bazarList: (prev.bazarList || []).map((it) =>
        it.id === itemId
          ? {
              ...it,
              bought: false,
              actualQty: undefined,
              actualUnit: undefined,
              actualTotalPrice: undefined,
              pricePerUnit: undefined,
              isGroupPayment: undefined,
              boughtAt: undefined,
            }
          : it
      ),
      bazarPurchaseLog: (prev.bazarPurchaseLog || []).filter(
        (r) => !(r.tripId === 'active' && r.listItemId === itemId)
      ),
    }));
  };

  const handleToggleBazarFavorite = (itemKey: string) => {
    updateData((prev) => {
      const existing = prev.bazarItemMeta?.[itemKey] || {};
      return {
        ...prev,
        bazarItemMeta: {
          ...prev.bazarItemMeta,
          [itemKey]: {
            ...existing,
            favorite: !existing.favorite,
          },
        },
      };
    });
  };

  const handleSaveBazarBudget = (
    tripBudget: BazarTripBudget,
    monthKey: string,
    monthlyBudget: number
  ) => {
    updateData((prev) => ({
      ...prev,
      bazarBudget: tripBudget,
      bazarMonthlyBudgets: {
        ...(prev.bazarMonthlyBudgets || {}),
        [monthKey]: monthlyBudget,
      },
    }));
    notify(isEn ? 'Bazar budget saved' : 'বাজারের বাজেট সেভ হয়েছে');
  };

  const handleFinishBazarTrip = (params: {
    account: CashAccountId;
    date: string;
    recordMode: 'single' | 'per_category';
    leftoverAction?: BazarLeftoverAction;
    leftoverReturnedAmount?: number;
    leftoverKeptAmount?: number;
    returnAccount?: CashAccountId;
    extraPaidAccount?: CashAccountId;
  }) => {
    type FinishKind = 'own' | 'home_exact' | 'home_leftover' | 'home_extra';
    let finishKind: FinishKind = 'own';
    updateData((prev) => {
      const bought = (prev.bazarList || []).filter((i) => i.bought);
      if (bought.length === 0) return prev;
      const remaining = (prev.bazarList || []).filter((i) => !i.bought);
      const catalog = resolveBazarCatalog(prev.bazarCustomNodes, true);
      const now = Date.now();
      const tripId = generateId();
      const totalSpent =
        Math.round(
          bought.reduce((s, i) => s + (i.actualTotalPrice || 0), 0) * 100
        ) / 100;

      const budgetObj = prev.bazarBudget || {
        tripBudget: 0,
        sourceType: 'home_budget' as const,
        fromWhom: isEn ? 'Home' : 'বাড়ি',
        account: params.account,
        note: '',
        categoryBudgets: {},
      };
      const sourceType =
        budgetObj.sourceType === 'own_money' ? 'own_money' : 'home_budget';
      const fromWhom = budgetObj.fromWhom?.trim() || (isEn ? 'Home' : 'বাড়ি');
      const tripBudget = budgetObj.tripBudget || 0;

      const topNames = bought
        .slice(0, 3)
        .map((b) => (isEn ? b.nameEn || b.name : b.nameBn || b.name))
        .join(', ');
      const moreText =
        bought.length > 3
          ? isEn
            ? ` +${bought.length - 3}`
            : ` +${bought.length - 3}টি`
          : '';

      const createdExpenses: ExpenseEntry[] = [];
      let createdIncome: IncomeEntry | null = null;
      let createdDebtTx: DebtTransaction | null = null;
      let nextFriends = [...prev.friends];

      let leftoverAction: BazarLeftoverAction | undefined;
      let leftoverReturnedAmount: number | undefined;
      let leftoverKeptAmount: number | undefined;
      let returnAccount: CashAccountId | undefined;
      let extraAmount: number | undefined;
      let extraPaidAccount: CashAccountId | undefined;

      if (sourceType === 'home_budget' && tripBudget > 0) {
        const diff = Math.round((tripBudget - totalSpent) * 100) / 100;
        if (diff > 0) {
          finishKind = 'home_leftover';
          const action: BazarLeftoverAction = params.leftoverAction || 'returned_home';
          leftoverAction = action;
          let retAmt = 0;
          let keptAmt = 0;
          if (action === 'added_to_balance') {
            keptAmt = diff;
          } else if (action === 'split') {
            retAmt = Math.min(
              diff,
              Math.max(0, Math.round((params.leftoverReturnedAmount || 0) * 100) / 100)
            );
            keptAmt = Math.max(0, Math.round((diff - retAmt) * 100) / 100);
          } else {
            retAmt = diff;
          }
          leftoverReturnedAmount = retAmt;
          leftoverKeptAmount = keptAmt;
          if (keptAmt > 0) {
            const targetAcc = params.returnAccount || params.account;
            returnAccount = targetAcc;
            createdIncome = {
              id: generateId(),
              amount: keptAmt,
              account: targetAcc,
              date: params.date,
              note: isEn
                ? `${fromWhom} — Bazar leftover`
                : `${fromWhom} থেকে (বাজারের বেঁচে যাওয়া)`,
              source: 'bazar_leftover',
              monthKey: getMonthKeyFromDate(params.date),
              createdAt: now + 10,
              linkedBazarTripId: tripId,
            };
          }
        } else if (diff < 0) {
          finishKind = 'home_extra';
          const extra = Math.abs(diff);
          extraAmount = extra;
          extraPaidAccount = params.extraPaidAccount || params.account;

          let targetFriend = nextFriends.find(
            (f) => f.name.trim().toLowerCase() === fromWhom.toLowerCase()
          );
          if (!targetFriend) {
            targetFriend = {
              id: generateId(),
              name: fromWhom,
              createdAt: now,
            };
            nextFriends = [...nextFriends, targetFriend];
          }

          createdDebtTx = {
            id: generateId(),
            friendId: targetFriend.id,
            type: 'gave',
            amount: extra,
            account: extraPaidAccount,
            date: params.date,
            note: `${isEn ? 'Extra Bazar spending' : 'বাজারের বাড়তি খরচ'} (${topNames}${moreText})`,
            createdAt: now + 15,
            isBazarExtra: true,
            linkedBazarTripId: tripId,
            bazarResolutions: [],
          };
        } else {
          finishKind = 'home_exact';
        }
      } else {
        finishKind = 'own';
        if (params.recordMode === 'single') {
          if (totalSpent > 0) {
            createdExpenses.push({
              id: generateId(),
              amount: totalSpent,
              category: 'groceries',
              account: params.account,
              date: params.date,
              note: budgetObj.note?.trim()
                ? `${budgetObj.note.trim()} (${topNames}${moreText})`
                : `${isEn ? 'Bazar' : 'বাজার'} (${topNames}${moreText})`,
              createdAt: now,
              linkedBazarTripId: tripId,
            });
          }
        } else {
          const byL1 = new Map<string, BazarListItem[]>();
          for (const it of bought) {
            const arr = byL1.get(it.l1Id) || [];
            arr.push(it);
            byL1.set(it.l1Id, arr);
          }
          let idx = 0;
          for (const [l1Id, items] of byL1.entries()) {
            const catSum =
              Math.round(
                items.reduce((s, i) => s + (i.actualTotalPrice || 0), 0) * 100
              ) / 100;
            if (catSum <= 0) continue;
            const l1Name = getBazarNodeName(catalog.l1Map.get(l1Id), lang, l1Id);
            const namesPreview = items
              .slice(0, 3)
              .map((b) => (isEn ? b.nameEn || b.name : b.nameBn || b.name))
              .join(', ');
            createdExpenses.push({
              id: generateId(),
              amount: catSum,
              category: mapBazarL1ToExpenseCategory(l1Id),
              account: params.account,
              date: params.date,
              note: `${l1Name} (${namesPreview}${items.length > 3 ? '…' : ''})`,
              createdAt: now + idx,
              linkedBazarTripId: tripId,
            });
            idx++;
          }
        }
      }

      const boughtItemIds = new Set(bought.map((b) => b.id));
      const nextLogs = (prev.bazarPurchaseLog || []).map((rec) =>
        rec.tripId === 'active' && rec.listItemId && boughtItemIds.has(rec.listItemId)
          ? { ...rec, tripId, date: params.date }
          : rec
      );

      const newTrip: BazarFinishedTrip = {
        id: tripId,
        date: params.date,
        account:
          sourceType === 'own_money' || tripBudget <= 0
            ? params.account
            : extraPaidAccount || returnAccount || params.account,
        recordMode: params.recordMode,
        totalSpent,
        budget: tripBudget,
        note: budgetObj.note?.trim() || undefined,
        sourceType,
        fromWhom,
        leftoverAction,
        leftoverReturnedAmount,
        leftoverKeptAmount,
        returnAccount,
        extraAmount,
        extraPaidAccount,
        items: bought,
        linkedExpenseIds: createdExpenses.map((e) => e.id),
        linkedIncomeId: createdIncome?.id,
        linkedDebtTxId: createdDebtTx?.id,
        createdAt: now,
      };

      const usedAcc =
        sourceType === 'own_money' || tripBudget <= 0
          ? params.account
          : extraPaidAccount || returnAccount || prev.settings.lastUsedAccount;

      return {
        ...prev,
        friends: nextFriends,
        bazarList: remaining,
        bazarBudget: {
          ...budgetObj,
          tripBudget: 0,
          note: '',
        },
        bazarHistory: [...(prev.bazarHistory || []), newTrip],
        bazarPurchaseLog: nextLogs,
        expenses: [...prev.expenses, ...createdExpenses],
        incomes: createdIncome ? [...prev.incomes, createdIncome] : prev.incomes,
        debtTransactions: createdDebtTx
          ? [...prev.debtTransactions, createdDebtTx]
          : prev.debtTransactions,
        settings: {
          ...prev.settings,
          lastUsedAccount: usedAcc,
          onboardingDismissed: true,
        },
      };
    });

    const resolvedKind = finishKind as FinishKind;
    if (resolvedKind === 'home_extra') {
      notify(
        isEn
          ? 'Bazar finished & extra paid recorded as receivable'
          : 'বাজার শেষ! বাড়তি খরচ পাওনা হিসেবে যুক্ত হয়েছে'
      );
    } else if (resolvedKind === 'home_leftover') {
      notify(
        isEn
          ? 'Bazar finished & leftover settled'
          : 'বাজার শেষ! বেঁচে যাওয়া টাকার হিসাব সেভ হয়েছে'
      );
    } else if (resolvedKind === 'home_exact') {
      notify(isEn ? 'Bazar trip closed cleanly' : 'বাজার শেষ! হিসাব সমান সমান মিলেছে');
    } else {
      notify(
        isEn
          ? 'Bazar trip saved to Daily Expenses'
          : 'বাজার শেষ! খরচ দৈনিক খরচে সেভ হয়েছে'
      );
    }
  };

  const handleDeleteFinishedBazarTrip = (tripId: string) => {
    updateData((prev) => {
      const target = (prev.bazarHistory || []).find((t) => t.id === tripId);
      if (!target) return prev;
      const linkedExpSet = new Set(target.linkedExpenseIds || []);
      const linkedDebt = target.linkedDebtTxId
        ? prev.debtTransactions.find((d) => d.id === target.linkedDebtTxId)
        : undefined;
      for (const res of linkedDebt?.bazarResolutions || []) {
        if (res.linkedExpenseId) linkedExpSet.add(res.linkedExpenseId);
      }
      return {
        ...prev,
        bazarHistory: (prev.bazarHistory || []).filter((t) => t.id !== tripId),
        expenses: prev.expenses.filter(
          (e) =>
            e.linkedBazarTripId !== tripId &&
            !linkedExpSet.has(e.id) &&
            (!target.linkedDebtTxId || e.linkedDebtTxId !== target.linkedDebtTxId)
        ),
        incomes: prev.incomes.filter(
          (i) => i.id !== target.linkedIncomeId && i.linkedBazarTripId !== tripId
        ),
        debtTransactions: prev.debtTransactions.filter(
          (d) => d.id !== target.linkedDebtTxId && d.linkedBazarTripId !== tripId
        ),
        transfers: target.linkedTransferId
          ? prev.transfers.filter((tr) => tr.id !== target.linkedTransferId)
          : prev.transfers,
        bazarPurchaseLog: (prev.bazarPurchaseLog || []).filter(
          (r) => r.tripId !== tripId
        ),
      };
    });
    notify(
      isEn
        ? 'Bazar trip & linked records removed'
        : 'বাজারের হিসাব ও যুক্ত লেনদেন মুছে ফেলা হয়েছে'
    );
  };

  const handleSaveBazarTemplate = (name: string) => {
    updateData((prev) => {
      const items = (prev.bazarList || []).map((i) => ({
        catalogId: i.catalogId,
        l1Id: i.l1Id,
        l2Id: i.l2Id,
        name: i.name,
        nameBn: i.nameBn,
        nameEn: i.nameEn,
        varietyNote: i.varietyNote,
        plannedQty: i.plannedQty,
        unit: i.unit,
        estimatedPrice: i.estimatedPrice,
        shopName: i.shopName,
        note: i.note,
      }));
      const tpl: BazarSavedTemplate = {
        id: generateId(),
        name,
        budget:
          prev.bazarBudget?.tripBudget > 0 ? prev.bazarBudget.tripBudget : undefined,
        items,
        createdAt: Date.now(),
      };
      return {
        ...prev,
        bazarTemplates: [...(prev.bazarTemplates || []), tpl],
      };
    });
    notify(isEn ? 'Bazar template saved' : 'বাজার টেমপ্লেট সেভ হয়েছে');
  };

  const handleLoadBazarTemplate = (tpl: BazarSavedTemplate) => {
    updateData((prev) => {
      const existingMax = (prev.bazarList || []).reduce(
        (m, i) => Math.max(m, i.order),
        0
      );
      const existingKeys = new Set(
        (prev.bazarList || []).map((i) => makeBazarItemKey(i))
      );
      const toAdd: BazarListItem[] = [];
      tpl.items.forEach((it, idx) => {
        const key = makeBazarItemKey(it);
        if (!existingKeys.has(key)) {
          toAdd.push({
            ...it,
            id: generateId(),
            order: existingMax + idx + 1,
            bought: false,
            createdAt: Date.now() + idx,
          });
        }
      });
      return {
        ...prev,
        bazarList: [...(prev.bazarList || []), ...toAdd],
        bazarBudget:
          tpl.budget && tpl.budget > 0 && prev.bazarBudget.tripBudget === 0
            ? { ...prev.bazarBudget, tripBudget: tpl.budget }
            : prev.bazarBudget,
      };
    });
    notify(isEn ? `Loaded "${tpl.name}"` : `"${tpl.name}" লিস্টে যোগ হয়েছে`);
  };

  const handleDeleteBazarTemplate = (id: string) => {
    updateData((prev) => ({
      ...prev,
      bazarTemplates: (prev.bazarTemplates || []).filter((t) => t.id !== id),
    }));
    notify(isEn ? 'Template deleted' : 'টেমপ্লেট মুছে ফেলা হয়েছে');
  };

  const handleSaveBazarCustomNode = (input: {
    level: 1 | 2 | 3;
    l1Id?: string;
    l2Id?: string;
    nameBn: string;
    nameEn: string;
    defaultUnit?: BazarUnit;
    isService?: boolean;
  }): { id: string; l1Id?: string; l2Id?: string } => {
    const id = `bazar_c_${generateId()}`;
    updateData((prev) => {
      const nodes = prev.bazarCustomNodes || {
        customL1: [],
        customL2: [],
        customL3: [],
        renamedNodes: {},
        hiddenNodeIds: [],
      };
      if (input.level === 1) {
        const nextL1: BazarCatalogLevel1 = {
          id,
          nameBn: input.nameBn,
          nameEn: input.nameEn,
          order: 50 + nodes.customL1.length,
        };
        return {
          ...prev,
          bazarCustomNodes: {
            ...nodes,
            customL1: [...nodes.customL1, nextL1],
          },
        };
      }
      if (input.level === 2) {
        const nextL2: BazarCatalogLevel2 = {
          id,
          l1Id: input.l1Id || 'others',
          nameBn: input.nameBn,
          nameEn: input.nameEn,
        };
        return {
          ...prev,
          bazarCustomNodes: {
            ...nodes,
            customL2: [...nodes.customL2, nextL2],
          },
        };
      }
      const nextL3: BazarCatalogLevel3 = {
        id,
        l1Id: input.l1Id || 'others',
        l2Id: input.l2Id || 'other_general',
        nameBn: input.nameBn,
        nameEn: input.nameEn,
        defaultUnit: input.defaultUnit || 'pcs',
        isService: input.isService,
      };
      return {
        ...prev,
        bazarCustomNodes: {
          ...nodes,
          customL3: [...nodes.customL3, nextL3],
        },
      };
    });
    return { id, l1Id: input.l1Id, l2Id: input.l2Id };
  };

  const handleRenameBazarNode = (nodeId: string, nameBn: string, nameEn: string) => {
    updateData((prev) => {
      const nodes = prev.bazarCustomNodes || {
        customL1: [],
        customL2: [],
        customL3: [],
        renamedNodes: {},
        hiddenNodeIds: [],
      };
      return {
        ...prev,
        bazarCustomNodes: {
          ...nodes,
          renamedNodes: {
            ...(nodes.renamedNodes || {}),
            [nodeId]: { nameBn, nameEn },
          },
        },
      };
    });
  };

  const handleToggleHideBazarNode = (nodeId: string) => {
    updateData((prev) => {
      const nodes = prev.bazarCustomNodes || {
        customL1: [],
        customL2: [],
        customL3: [],
        renamedNodes: {},
        hiddenNodeIds: [],
      };
      const hidden = nodes.hiddenNodeIds || [];
      const exists = hidden.includes(nodeId);
      return {
        ...prev,
        bazarCustomNodes: {
          ...nodes,
          hiddenNodeIds: exists
            ? hidden.filter((x) => x !== nodeId)
            : [...hidden, nodeId],
        },
      };
    });
  };

  const handleAddFriend = (name: string): Friend => {
    const newFriend: Friend = {
      id: generateId(),
      name,
      createdAt: Date.now(),
    };
    updateData((prev) => ({
      ...prev,
      friends: [...prev.friends, newFriend],
      settings: { ...prev.settings, onboardingDismissed: true },
    }));
    return newFriend;
  };

  const handleDeleteFriend = (friendId: string) => {
    updateData((prev) => {
      const friendTxs = prev.debtTransactions.filter((t) => t.friendId === friendId);
      const removedTxIds = new Set(friendTxs.map((t) => t.id));
      const removedExpIds = new Set(
        friendTxs.map((t) => t.linkedExpenseId).filter((v): v is string => Boolean(v))
      );
      const removedIncIds = new Set(
        friendTxs.map((t) => t.linkedIncomeId).filter((v): v is string => Boolean(v))
      );
      return {
        ...prev,
        friends: prev.friends.filter((f) => f.id !== friendId),
        debtTransactions: prev.debtTransactions.filter((t) => t.friendId !== friendId),
        expenses: prev.expenses.filter(
          (e) => !removedExpIds.has(e.id) && !(e.linkedDebtTxId && removedTxIds.has(e.linkedDebtTxId))
        ),
        incomes: prev.incomes.filter(
          (i) => !removedIncIds.has(i.id) && !(i.linkedDebtTxId && removedTxIds.has(i.linkedDebtTxId))
        ),
      };
    });
    notify(isEn ? 'Friend and transactions deleted' : 'বন্ধু ও লেনদেন মুছে ফেলা হয়েছে');
  };

  const handleSaveDebtTransaction = (
    tx: Omit<DebtTransaction, 'id' | 'createdAt' | 'linkedExpenseId' | 'linkedIncomeId'>,
    editId?: string
  ) => {
    updateData((prev) => {
      const friendName =
        prev.friends.find((f) => f.id === tx.friendId)?.name || (isEn ? 'Friend' : 'বন্ধু');
      const linkedNote = tx.note.trim() ? `${friendName} (${tx.note.trim()})` : friendName;
      const now = Date.now();
      const txId = editId || generateId();
      const oldTx = editId ? prev.debtTransactions.find((t) => t.id === editId) : undefined;

      // Special sync when editing a loan-funded expense debt
      if (oldTx?.isLoanExpense) {
        const mergedTx: DebtTransaction = {
          ...oldTx,
          ...tx,
          id: txId,
          type: 'took',
          isLoanExpense: true,
          settlements: oldTx.settlements || [],
        };
        const { updatedTx, nextExpenses } = reconcileLoanExpenseTxAndSettlements(
          mergedTx,
          prev.friends,
          prev.expenses
        );

        return {
          ...prev,
          debtTransactions: prev.debtTransactions.map((t) => (t.id === editId ? updatedTx : t)),
          expenses: nextExpenses,
        };
      }

      let nextExpenses = [...prev.expenses];
      let nextIncomes = [...prev.incomes];
      let linkedExpenseId: string | undefined;
      let linkedIncomeId: string | undefined;

      // Sync linked expense for repayment_paid
      if (tx.type === 'repayment_paid') {
        const existingExpId = oldTx?.linkedExpenseId;
        const hasExistingExp =
          existingExpId && nextExpenses.some((e) => e.id === existingExpId);
        if (hasExistingExp && existingExpId) {
          linkedExpenseId = existingExpId;
          nextExpenses = nextExpenses.map((e) =>
            e.id === existingExpId
              ? {
                  ...e,
                  amount: tx.amount,
                  category: 'debt_repayment',
                  account: tx.account,
                  date: tx.date,
                  note: linkedNote,
                  linkedDebtTxId: txId,
                }
              : e
          );
        } else {
          linkedExpenseId = generateId();
          nextExpenses.push({
            id: linkedExpenseId,
            amount: tx.amount,
            category: 'debt_repayment',
            account: tx.account,
            date: tx.date,
            note: linkedNote,
            createdAt: now,
            linkedDebtTxId: txId,
          });
        }
      } else {
        nextExpenses = nextExpenses.filter(
          (e) => e.id !== oldTx?.linkedExpenseId && e.linkedDebtTxId !== txId
        );
      }

      // Sync linked income for repayment_received
      if (tx.type === 'repayment_received') {
        const existingIncId = oldTx?.linkedIncomeId;
        const hasExistingInc =
          existingIncId && nextIncomes.some((i) => i.id === existingIncId);
        if (hasExistingInc && existingIncId) {
          linkedIncomeId = existingIncId;
          nextIncomes = nextIncomes.map((i) =>
            i.id === existingIncId
              ? {
                  ...i,
                  amount: tx.amount,
                  account: tx.account,
                  date: tx.date,
                  note: linkedNote,
                  source: 'debt_return',
                  monthKey: getMonthKeyFromDate(tx.date),
                  linkedDebtTxId: txId,
                }
              : i
          );
        } else {
          linkedIncomeId = generateId();
          nextIncomes.push({
            id: linkedIncomeId,
            amount: tx.amount,
            account: tx.account,
            date: tx.date,
            note: linkedNote,
            source: 'debt_return',
            monthKey: getMonthKeyFromDate(tx.date),
            createdAt: now,
            linkedDebtTxId: txId,
          });
        }
      } else {
        nextIncomes = nextIncomes.filter(
          (i) => i.id !== oldTx?.linkedIncomeId && i.linkedDebtTxId !== txId
        );
      }

      const savedTx: DebtTransaction = {
        ...tx,
        id: txId,
        createdAt: oldTx ? oldTx.createdAt : now,
        linkedExpenseId,
        linkedIncomeId,
      };

      const nextDebtTxs = editId
        ? prev.debtTransactions.map((t) => (t.id === editId ? savedTx : t))
        : [...prev.debtTransactions, savedTx];

      return {
        ...prev,
        debtTransactions: nextDebtTxs,
        expenses: nextExpenses,
        incomes: nextIncomes,
        settings: {
          ...prev.settings,
          lastUsedAccount: tx.account,
          onboardingDismissed: true,
        },
      };
    });
    notify(
      editId
        ? isEn
          ? 'Transaction updated'
          : 'লেনদেন আপডেট হয়েছে'
        : isEn
          ? 'Transaction saved'
          : 'লেনদেন সংরক্ষিত হয়েছে'
    );
  };

  const handleDeleteDebtTransaction = (txId: string) => {
    updateData((prev) => {
      const target = prev.debtTransactions.find((t) => t.id === txId);
      const linkedSettlementExpIds = new Set(
        (target?.settlements || [])
          .map((s) => s.linkedExpenseId)
          .filter((v): v is string => Boolean(v))
      );
      for (const res of target?.bazarResolutions || []) {
        if (res.linkedExpenseId) linkedSettlementExpIds.add(res.linkedExpenseId);
      }
      return {
        ...prev,
        debtTransactions: prev.debtTransactions.filter((t) => t.id !== txId),
        expenses: prev.expenses.filter(
          (e) =>
            e.id !== target?.linkedExpenseId &&
            e.linkedDebtTxId !== txId &&
            !linkedSettlementExpIds.has(e.id)
        ),
        incomes: prev.incomes.filter(
          (i) => i.id !== target?.linkedIncomeId && i.linkedDebtTxId !== txId
        ),
        upcoming: prev.upcoming.map((u) =>
          u.convertedDebtTxId === txId
            ? { ...u, completed: false, convertedDebtTxId: undefined }
            : u
        ),
      };
    });
    notify(isEn ? 'Transaction deleted' : 'লেনদেন মুছে ফেলা হয়েছে');
  };

  const handleReceiveBazarExtraDebt = (
    debtTxId: string,
    params: { amount: number; account: CashAccountId; date: string; note?: string }
  ) => {
    let fullySettled = false;
    updateData((prev) => {
      const tx = prev.debtTransactions.find((t) => t.id === debtTxId);
      if (!tx || !tx.isBazarExtra) return prev;
      const summary = getBazarExtraDebtSummary(tx);
      const amt = Math.min(summary.remaining, Math.round(params.amount * 100) / 100);
      if (amt <= 0) return prev;

      const res: BazarDebtResolution = {
        id: generateId(),
        kind: 'receive',
        amount: amt,
        account: params.account,
        date: params.date,
        note: params.note?.trim() || undefined,
        createdAt: Date.now(),
      };
      const nextResolutions = [...(tx.bazarResolutions || []), res];
      const nextRem = Math.max(0, Math.round((summary.remaining - amt) * 100) / 100);
      fullySettled = nextRem === 0;

      return {
        ...prev,
        debtTransactions: prev.debtTransactions.map((t) =>
          t.id === debtTxId ? { ...t, bazarResolutions: nextResolutions } : t
        ),
        settings: {
          ...prev.settings,
          lastUsedAccount: params.account,
        },
      };
    });
    notify(
      fullySettled
        ? isEn
          ? 'Bazar extra received & settled'
          : 'পাওনা টাকা অ্যাকাউন্টে যোগ হয়েছে ও সেটেল হয়েছে'
        : isEn
          ? 'Partial Bazar extra received'
          : 'আংশিক পাওনা অ্যাকাউন্টে যোগ হয়েছে'
    );
  };

  const handleWriteOffBazarExtraDebt = (
    debtTxId: string,
    params: { amount: number; date: string; note?: string }
  ) => {
    let fullySettled = false;
    updateData((prev) => {
      const tx = prev.debtTransactions.find((t) => t.id === debtTxId);
      if (!tx || !tx.isBazarExtra) return prev;
      const summary = getBazarExtraDebtSummary(tx);
      const amt = Math.min(summary.remaining, Math.round(params.amount * 100) / 100);
      if (amt <= 0) return prev;

      const friendName =
        prev.friends.find((f) => f.id === tx.friendId)?.name ||
        (isEn ? 'Home' : 'বাড়ি');
      const now = Date.now();
      const expId = generateId();
      const writeoffExp: ExpenseEntry = {
        id: expId,
        amount: amt,
        category: 'groceries',
        account: tx.account || 'cash',
        date: params.date,
        note:
          params.note?.trim() ||
          `${friendName} — ${isEn ? 'Bazar extra (Written off)' : 'বাজারের বাড়তি খরচ (ছেড়ে দেওয়া)'}`,
        createdAt: now,
        linkedDebtTxId: debtTxId,
        linkedBazarTripId: tx.linkedBazarTripId,
        isBazarWriteoff: true,
      };
      const res: BazarDebtResolution = {
        id: generateId(),
        kind: 'writeoff',
        amount: amt,
        date: params.date,
        note: params.note?.trim() || undefined,
        linkedExpenseId: expId,
        createdAt: now,
      };
      const nextResolutions = [...(tx.bazarResolutions || []), res];
      const nextRem = Math.max(0, Math.round((summary.remaining - amt) * 100) / 100);
      fullySettled = nextRem === 0;

      return {
        ...prev,
        expenses: [...prev.expenses, writeoffExp],
        debtTransactions: prev.debtTransactions.map((t) =>
          t.id === debtTxId ? { ...t, bazarResolutions: nextResolutions } : t
        ),
      };
    });
    notify(
      fullySettled
        ? isEn
          ? 'Written off & moved to groceries expenses'
          : 'ছেড়ে দেওয়া হয়েছে এবং বাজার খরচে যুক্ত হয়েছে'
        : isEn
          ? 'Partial write-off added to expenses'
          : 'আংশিক ছেড়ে দেওয়া খরচ হিসেবে যুক্ত হয়েছে'
    );
  };

  const handleUndoBazarDebtResolution = (debtTxId: string, resolutionId: string) => {
    updateData((prev) => {
      const tx = prev.debtTransactions.find((t) => t.id === debtTxId);
      const targetRes = tx?.bazarResolutions?.find((r) => r.id === resolutionId);
      if (!tx || !targetRes) return prev;

      const remainingRes = (tx.bazarResolutions || []).filter(
        (r) => r.id !== resolutionId
      );
      const nextExpenses = targetRes.linkedExpenseId
        ? prev.expenses.filter((e) => e.id !== targetRes.linkedExpenseId)
        : prev.expenses;

      return {
        ...prev,
        debtTransactions: prev.debtTransactions.map((t) =>
          t.id === debtTxId ? { ...t, bazarResolutions: remainingRes } : t
        ),
        expenses: nextExpenses,
      };
    });
    notify(
      isEn
        ? 'Action undone & receivable restored'
        : 'পূর্বাবস্থায় ফেরানো হয়েছে'
    );
  };

  const handleSettleLoanDebt = (
    debtTxId: string,
    params: { amount: number; account: CashAccountId; date: string }
  ) => {
    let settledCompletely = false;
    let expenseCreatedAmount = 0;
    updateData((prev) => {
      const tx = prev.debtTransactions.find((t) => t.id === debtTxId);
      if (!tx) return prev;
      const alreadySettled = (tx.settlements || []).reduce((s, st) => s + st.amount, 0);
      const remaining = Math.max(0, Math.round((tx.amount - alreadySettled) * 100) / 100);
      const payAmount = Math.min(remaining, Math.round(params.amount * 100) / 100);
      if (payAmount <= 0) return prev;

      const now = Date.now();
      const settlementId = generateId();
      const nextSettlements = [
        ...(tx.settlements || []),
        {
          id: settlementId,
          amount: payAmount,
          account: params.account,
          date: params.date,
          createdAt: now,
        },
      ];

      const { updatedTx, nextExpenses } = reconcileLoanExpenseTxAndSettlements(
        { ...tx, settlements: nextSettlements },
        prev.friends,
        prev.expenses
      );

      const newSettlement = updatedTx.settlements?.find((s) => s.id === settlementId);
      expenseCreatedAmount = newSettlement?.expensePortionPaid || 0;
      settledCompletely = Boolean(updatedTx.settledDate);

      return {
        ...prev,
        debtTransactions: prev.debtTransactions.map((t) =>
          t.id === debtTxId ? updatedTx : t
        ),
        expenses: nextExpenses,
        settings: {
          ...prev.settings,
          lastUsedAccount: params.account,
        },
      };
    });
    notify(
      settledCompletely
        ? expenseCreatedAmount > 0
          ? isEn
            ? 'Settled & expense portion added'
            : 'সেটেল হয়েছে এবং খরচের অংশ দৈনিক খরচে যুক্ত হয়েছে'
          : isEn
            ? 'Settled & extra cash returned'
            : 'সেটেল হয়েছে ও অতিরিক্ত নগদ পরিশোধিত হয়েছে'
        : expenseCreatedAmount > 0
          ? isEn
            ? 'Partial settle saved & added to expenses'
            : 'আংশিক সেটেল সংরক্ষিত হয়েছে এবং খরচে যুক্ত হয়েছে'
          : isEn
            ? 'Partial extra cash return saved'
            : 'আংশিক নগদ পরিশোধ সংরক্ষিত হয়েছে'
    );
  };

  const handleUndoDebtSettlement = (debtTxId: string, settlementId: string) => {
    updateData((prev) => {
      const tx = prev.debtTransactions.find((t) => t.id === debtTxId);
      const targetSettlement = tx?.settlements?.find((s) => s.id === settlementId);
      if (!tx || !targetSettlement) return prev;

      const remainingSettlements = (tx.settlements || []).filter(
        (s) => s.id !== settlementId
      );
      const filteredExpenses = prev.expenses.filter(
        (e) =>
          e.id !== targetSettlement.linkedExpenseId &&
          e.linkedDebtSettlementId !== settlementId
      );

      const { updatedTx, nextExpenses } = reconcileLoanExpenseTxAndSettlements(
        { ...tx, settlements: remainingSettlements, settledDate: undefined },
        prev.friends,
        filteredExpenses
      );

      return {
        ...prev,
        debtTransactions: prev.debtTransactions.map((t) =>
          t.id === debtTxId ? updatedTx : t
        ),
        expenses: nextExpenses,
      };
    });
    notify(isEn ? 'Settlement undone & balance restored' : 'সেটেল পূর্বাবস্থায় ফেরানো হয়েছে');
  };

  const handleSplitExpense = ({
    totalAmount,
    totalPeople,
    friendIds,
    account,
    date,
    note,
    alsoAddMyExpense,
    category,
  }: {
    totalAmount: number;
    totalPeople: number;
    friendIds: string[];
    account: CashAccountId;
    date: string;
    note: string;
    alsoAddMyExpense: boolean;
    category: ExpenseCategory;
  }) => {
    const perShare = Math.round((totalAmount / totalPeople) * 100) / 100;
    const newTxs: DebtTransaction[] = friendIds.map((friendId, idx) => ({
      id: generateId(),
      friendId,
      type: 'gave',
      amount: perShare,
      account,
      date,
      note: isEn ? `${note} (split ${totalPeople})` : `${note} (${totalPeople} জনে ভাগ)`,
      createdAt: Date.now() + idx,
    }));

    updateData((prev) => {
      const nextExpenses = alsoAddMyExpense
        ? [
            ...prev.expenses,
            {
              id: generateId(),
              amount: perShare,
              category,
              account,
              date,
              note: isEn ? `${note} (my share)` : `${note} (আমার অংশ)`,
              createdAt: Date.now(),
            },
          ]
        : prev.expenses;

      return {
        ...prev,
        debtTransactions: [...prev.debtTransactions, ...newTxs],
        expenses: nextExpenses,
        settings: {
          ...prev.settings,
          lastUsedAccount: account,
        },
      };
    });
  };

  const navigateToTab = useCallback(
    (nextTab: TabId) => {
      setMoreMenuOpen(false);
      setExpenseSheetOpen(false);
      setEditingExpense(null);
      setSearchOpen(false);
      setReportImageState((prev) => (prev.open ? { ...prev, open: false } : prev));

      if (nextTab === activeTabRef.current) {
        mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const nextHistory = [...tabHistoryRef.current, nextTab];
      if (nextHistory.length > 20) nextHistory.shift();
      tabHistoryRef.current = nextHistory;
      savedScrollTopRef.current = 0;
      wasBackgroundLockedRef.current = false;
      setActiveTab(nextTab);
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = 0;
      }
      requestAnimationFrame(() => {
        if (mainScrollRef.current) {
          mainScrollRef.current.scrollTop = 0;
        }
      });
      try {
        window.history.pushState({ hisabTab: nextTab }, '');
      } catch {
        // ignore in restricted environments
      }
    },
    []
  );

  // Attempt native/PWA portrait lock and prevent root window scrolling
  useEffect(() => {
    try {
      const orientation = screen.orientation as
        | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
        | undefined;
      if (orientation && typeof orientation.lock === 'function') {
        void orientation.lock('portrait').catch(() => {});
      }
    } catch {
      // ignore if unsupported in browser
    }

    const resetWindowScroll = () => {
      if (window.scrollX !== 0 || window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
    };
    window.addEventListener('scroll', resetWindowScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', resetWindowScroll);
    };
  }, []);

  // Lock background scroll in <main> whenever any modal or bottom sheet is open and restore on close
  useEffect(() => {
    const syncDialogLock = () => {
      const anyDialog = document.querySelectorAll('[role="dialog"]').length > 0;
      setHasOpenModal(anyDialog);
    };

    syncDialogLock();
    const observer = new MutationObserver(syncDialogLock);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  const isBackgroundLocked =
    hasOpenModal ||
    moreMenuOpen ||
    expenseSheetOpen ||
    searchOpen ||
    reportImageState.open ||
    reportPdfState.open;

  useEffect(() => {
    const mainEl = mainScrollRef.current;
    if (!mainEl) return;
    if (isBackgroundLocked && !wasBackgroundLockedRef.current) {
      savedScrollTopRef.current = mainEl.scrollTop;
      wasBackgroundLockedRef.current = true;
    } else if (!isBackgroundLocked && wasBackgroundLockedRef.current) {
      wasBackgroundLockedRef.current = false;
      requestAnimationFrame(() => {
        if (mainScrollRef.current) {
          mainScrollRef.current.scrollTop = savedScrollTopRef.current;
        }
      });
    }
  }, [isBackgroundLocked]);

  // Mobile soft-keyboard visibility detection (hides BottomNav ONLY while typing with soft keyboard)
  useEffect(() => {
    const baselineHeights: Record<'portrait' | 'landscape', number> = {
      portrait: window.innerHeight,
      landscape: window.innerHeight,
    };
    let blurTimer: ReturnType<typeof setTimeout> | null = null;
    let scrollFocusTimer: ReturnType<typeof setTimeout> | null = null;

    const isEditableTarget = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.tagName === 'TEXTAREA') return true;
      if (el.tagName !== 'INPUT') return false;
      const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
      return !['checkbox', 'radio', 'file', 'range', 'button', 'submit', 'reset', 'date', 'time'].includes(
        type
      );
    };

    const evaluateKeyboard = () => {
      const orientKey = window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
      const vvHeight = window.visualViewport?.height ?? window.innerHeight;
      const focusedEditable = isEditableTarget(document.activeElement);

      if (!focusedEditable) {
        baselineHeights[orientKey] = Math.max(
          baselineHeights[orientKey],
          window.innerHeight,
          vvHeight
        );
        setIsKeyboardOpen(false);
        return;
      }

      const isCoarsePointer =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      const baseline = Math.max(baselineHeights[orientKey], window.innerHeight);
      const shrunk = baseline - vvHeight > 140;

      setIsKeyboardOpen(Boolean(focusedEditable && (shrunk || (isCoarsePointer && window.innerHeight - vvHeight > 100))));
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (blurTimer) {
        clearTimeout(blurTimer);
        blurTimer = null;
      }
      if (scrollFocusTimer) {
        clearTimeout(scrollFocusTimer);
        scrollFocusTimer = null;
      }
      if (isEditableTarget(e.target)) {
        const targetEl = e.target as HTMLElement;
        setTimeout(evaluateKeyboard, 120);
        scrollFocusTimer = setTimeout(() => {
          try {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
          } catch {
            // ignore
          }
          if (window.scrollX !== 0 || window.scrollY !== 0) {
            window.scrollTo(0, 0);
          }
        }, 220);
      }
    };

    const handleFocusOut = () => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(evaluateKeyboard, 80);
    };

    const vv = window.visualViewport;
    vv?.addEventListener('resize', evaluateKeyboard);
    window.addEventListener('resize', evaluateKeyboard);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);

    return () => {
      if (blurTimer) clearTimeout(blurTimer);
      if (scrollFocusTimer) clearTimeout(scrollFocusTimer);
      vv?.removeEventListener('resize', evaluateKeyboard);
      window.removeEventListener('resize', evaluateKeyboard);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  // Android / browser hardware back button handler (never removes BottomNav)
  useEffect(() => {
    try {
      window.history.replaceState({ hisabTab: 'home' }, '');
    } catch {
      // ignore
    }

    const stepBack = (): boolean => {
      const overlays = overlaysRef.current;
      if (overlays.reportPdfOpen) {
        setReportPdfState((prev) => ({ ...prev, open: false }));
        return true;
      }
      if (overlays.reportImageOpen) {
        setReportImageState((prev) => ({ ...prev, open: false }));
        return true;
      }
      if (overlays.searchOpen) {
        setSearchOpen(false);
        return true;
      }
      if (overlays.expenseSheetOpen) {
        setExpenseSheetOpen(false);
        setEditingExpense(null);
        return true;
      }
      if (overlays.moreMenuOpen) {
        setMoreMenuOpen(false);
        return true;
      }
      if (tabHistoryRef.current.length > 1) {
        const nextStack = tabHistoryRef.current.slice(0, -1);
        const prevTab = nextStack[nextStack.length - 1] || 'home';
        tabHistoryRef.current = nextStack;
        savedScrollTopRef.current = 0;
        wasBackgroundLockedRef.current = false;
        setActiveTab(prevTab);
        if (mainScrollRef.current) {
          mainScrollRef.current.scrollTop = 0;
        }
        return true;
      }
      if (activeTabRef.current !== 'home') {
        tabHistoryRef.current = ['home'];
        savedScrollTopRef.current = 0;
        wasBackgroundLockedRef.current = false;
        setActiveTab('home');
        if (mainScrollRef.current) {
          mainScrollRef.current.scrollTop = 0;
        }
        return true;
      }
      return false;
    };

    const handlePopState = () => {
      const overlays = overlaysRef.current;
      const hadOverlay =
        overlays.reportPdfOpen ||
        overlays.reportImageOpen ||
        overlays.searchOpen ||
        overlays.expenseSheetOpen ||
        overlays.moreMenuOpen;
      const handled = stepBack();
      if (hadOverlay && handled) {
        try {
          window.history.pushState({ hisabTab: activeTabRef.current }, '');
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('popstate', handlePopState);

    let capBackHandle: { remove?: () => Promise<void> | void } | null = null;
    const capApp = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            App?: {
              addListener?: (
                event: string,
                cb: () => void
              ) => Promise<{ remove: () => void }> | { remove: () => void };
            };
          };
        };
      }
    ).Capacitor?.Plugins?.App;

    if (capApp?.addListener) {
      Promise.resolve(
        capApp.addListener('backButton', () => {
          stepBack();
        })
      )
        .then((handle) => {
          capBackHandle = handle;
        })
        .catch(() => {
          // ignore if unavailable
        });
    }

    return () => {
      window.removeEventListener('popstate', handlePopState);
      try {
        capBackHandle?.remove?.();
      } catch {
        // ignore
      }
    };
  }, []);

  // Push a history guard when opening top-level sheets so Android back closes them cleanly
  useEffect(() => {
    if (
      moreMenuOpen ||
      expenseSheetOpen ||
      searchOpen ||
      reportImageState.open ||
      reportPdfState.open
    ) {
      try {
        window.history.pushState({ hisabOverlay: true, hisabTab: activeTabRef.current }, '');
      } catch {
        // ignore
      }
    }
  }, [moreMenuOpen, expenseSheetOpen, searchOpen, reportImageState.open, reportPdfState.open]);

  if (isLocked) {
    return (
      <PinLockScreen
        expectedHash={data.settings.pinHash}
        lang={lang}
        onUnlock={() => setIsLocked(false)}
      />
    );
  }

  const showQuickAddFab =
    (activeTab === 'home' || activeTab === 'expenses' || activeTab === 'accounts') &&
    !moreMenuOpen &&
    !expenseSheetOpen &&
    !searchOpen &&
    !reportImageState.open &&
    !reportPdfState.open &&
    !isKeyboardOpen;

  return (
    <div
      id="app"
      className="app-shell bg-[#F6F6F8] dark:bg-[#121018] text-[#1F2430] dark:text-[#F1EEF5]"
      style={
        {
          '--bottom-nav-offset': isKeyboardOpen
            ? '0px'
            : 'calc(4rem + env(safe-area-inset-bottom, 0px))',
        } as React.CSSProperties
      }
    >
      <header
        className={`shrink-0 z-30 pt-safe transition-colors duration-200 ${
          activeTab === 'home'
            ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-b border-pink-500/20 shadow-xs'
            : 'bg-white/95 dark:bg-[#1C1923]/95 backdrop-blur-md border-b border-[#ECECF1] dark:border-[#2A2536]'
        }`}
      >
        <div className="max-w-5xl mx-auto px-3 sm:px-4 h-12 md:h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateToTab('home')}
            style={{ whiteSpace: 'nowrap', lineHeight: 1.4, letterSpacing: 0 }}
            className={`text-lg md:text-xl font-black tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 rounded-lg px-1 transition-colors ${
              activeTab === 'home'
                ? 'text-white'
                : 'text-[#E2136E] dark:text-[#FF4D94]'
            }`}
          >
            {isEn ? 'Hisab' : 'হিসাব'}
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <PWAInstallButton variant="compact" lang={lang} />
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={isEn ? 'Global Search' : 'সার্চ করুন'}
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors ${
                activeTab === 'home'
                  ? 'text-white hover:bg-white/20'
                  : 'text-[#7A8190] dark:text-[#9CA3AF] hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Search className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => handleChangeLanguage(isEn ? 'bn' : 'en')}
              aria-label={isEn ? 'Switch to Bengali' : 'Switch to English'}
              className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-bold whitespace-nowrap transition-colors ${
                activeTab === 'home'
                  ? 'border-white/30 text-white hover:bg-white/20'
                  : 'border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5] hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {isEn ? 'বাং' : 'EN'}
            </button>
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={
                data.settings.theme === 'dark'
                  ? isEn
                    ? 'Switch to light mode'
                    : 'লাইট মোড চালু করুন'
                  : isEn
                    ? 'Switch to dark mode'
                    : 'ডার্ক মোড চালু করুন'
              }
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors ${
                activeTab === 'home'
                  ? 'text-white hover:bg-white/20'
                  : 'text-[#7A8190] dark:text-[#9CA3AF] hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {data.settings.theme === 'dark' ? (
                <Sun className="w-[18px] h-[18px]" />
              ) : (
                <Moon className="w-[18px] h-[18px]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('settings')}
              aria-label={isEn ? 'Open settings' : 'সেটিংস খুলুন'}
              className={`min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                activeTab === 'settings'
                  ? 'bg-[#FDE7F1] dark:bg-[#E2136E]/20 text-[#E2136E] dark:text-[#FF4D94]'
                  : activeTab === 'home'
                    ? 'text-white hover:bg-white/20'
                    : 'text-[#1F2430] dark:text-[#F1EEF5] hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Settings className="w-[18px] h-[18px] shrink-0" />
              <span className="hidden sm:inline">{isEn ? 'Settings' : 'সেটিংস'}</span>
            </button>
          </div>
        </div>
      </header>

      <div className="shrink-0">
        <OfflineIndicator lang={lang} />
      </div>

      <main
        ref={mainScrollRef}
        className={`app-main bottom-nav-clearance ${
          isBackgroundLocked ? '!overflow-y-hidden' : ''
        }`}
      >
        <div className="max-w-5xl mx-auto px-3 sm:px-4 pt-4">
          {activeTab === 'home' && (
            <HomeView
              data={data}
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              onOpenQuickAdd={() => {
                setEditingExpense(null);
                setExpenseQuickMode(true);
                setExpenseSheetOpen(true);
              }}
              onEditExpense={(entry) => {
                setEditingExpense(entry);
                setExpenseQuickMode(false);
                setExpenseSheetOpen(true);
              }}
              onDeleteExpenseWithUndo={(entry) => handleDeleteExpense(entry.id)}
              onToggleDailyCardExpanded={handleToggleDailyCardExpanded}
              onUseTemplate={handleQuickUseTemplate}
              onSaveTemplate={handleSaveTemplate}
              onDeleteTemplate={handleDeleteTemplate}
              onCreateCustomCategory={handleCreateCustomCategory}
              onNavigateTab={navigateToTab}
              onNavigateExpensesWithFilter={(filters) => {
                if (filters.specificDate) {
                  setSelectedMonth(getMonthKeyFromDate(filters.specificDate));
                }
                setExpensesNavFilter(filters);
                navigateToTab('expenses');
              }}
              onUpdateMonthBudget={handleUpdateMonthBudget}
              onAddIncome={handleAddIncome}
              onDeleteIncome={handleDeleteIncome}
              onSaveOpeningBalances={handleSaveOpeningBalances}
              onAddTransfer={handleAddTransfer}
              onDeleteTransfer={handleDeleteTransfer}
              onSaveLoan={handleSaveLoan}
              onDeleteLoan={handleDeleteLoan}
              onSaveLoanRepayment={handleSaveLoanRepayment}
              onDeleteLoanRepayment={handleDeleteLoanRepayment}
              onSaveSavingsGoal={handleSaveSavingsGoal}
              onDeleteSavingsGoal={handleDeleteSavingsGoal}
              onAddSavingsTransaction={handleAddSavingsTransaction}
              onDeleteSavingsTransaction={handleDeleteSavingsTransaction}
              onChooseSampleData={() => {
                setData((prev) => createSampleData(prev.settings));
                setSelectedMonth(getCurrentMonthKey());
                notify(isEn ? 'Sample data loaded' : 'নমুনা ডাটা লোড হয়েছে');
              }}
              onDismissOnboarding={() => {
                updateData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, onboardingDismissed: true },
                }));
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'expenses' && (
            <ExpensesView
              data={data}
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              onAddNew={() => {
                setEditingExpense(null);
                setExpenseQuickMode(false);
                setExpenseSheetOpen(true);
              }}
              onEdit={(entry) => {
                setEditingExpense(entry);
                setExpenseQuickMode(false);
                setExpenseSheetOpen(true);
              }}
              onDelete={handleDeleteExpense}
              onSettleLoanDebt={handleSettleLoanDebt}
              onUndoDebtSettlement={handleUndoDebtSettlement}
              onSaveDebtTransaction={handleSaveDebtTransaction}
              onDeleteDebtTransaction={handleDeleteDebtTransaction}
              onCreateCustomCategory={handleCreateCustomCategory}
              navigationFilter={expensesNavFilter}
              onClearNavigationFilter={() => setExpensesNavFilter(null)}
              onOpenReportImage={() =>
                setReportImageState({ open: true, kind: 'daily' })
              }
              onOpenReportPdf={() =>
                setReportPdfState({ open: true, kind: 'daily' })
              }
            />
          )}

          {activeTab === 'upcoming' && (
            <UpcomingView
              data={data}
              onSaveUpcoming={handleSaveUpcoming}
              onToggleComplete={handleToggleUpcomingComplete}
              onDeleteUpcoming={handleDeleteUpcoming}
              onDeleteRecurringTemplate={handleDeleteRecurringTemplate}
              onSaveEstimated={handleSaveEstimatedExpense}
              onToggleEstimatedComplete={handleToggleEstimatedComplete}
              onDeleteEstimated={handleDeleteEstimatedExpense}
              onMoveEstimatedToNextMonth={handleMoveEstimatedToNextMonth}
              onCopyEstimatedFromMonth={handleCopyEstimatedFromMonth}
              onCreateCustomCategory={handleCreateCustomCategory}
              onOpenReportImage={(mk) =>
                setReportImageState({ open: true, kind: 'estimated', monthKey: mk })
              }
              onOpenReportPdf={(mk) =>
                setReportPdfState({ open: true, kind: 'estimated', monthKey: mk })
              }
            />
          )}

          {activeTab === 'bazar' && (
            <BazarView
              data={data}
              onAddItem={handleAddBazarItem}
              onUpdateItem={handleUpdateBazarItem}
              onMoveItemShop={handleMoveBazarItemShop}
              onDeleteItem={handleDeleteBazarItem}
              onMarkItemBought={handleMarkBazarItemBought}
              onGroupPayShop={handleGroupPayBazarShop}
              onUnmarkItemBought={handleUnmarkBazarItemBought}
              onToggleFavorite={handleToggleBazarFavorite}
              onSaveBudget={handleSaveBazarBudget}
              onFinishTrip={handleFinishBazarTrip}
              onDeleteFinishedTrip={handleDeleteFinishedBazarTrip}
              onSaveTemplate={handleSaveBazarTemplate}
              onLoadTemplate={handleLoadBazarTemplate}
              onDeleteTemplate={handleDeleteBazarTemplate}
              onSaveCustomNode={handleSaveBazarCustomNode}
              onRenameNode={handleRenameBazarNode}
              onToggleHideNode={handleToggleHideBazarNode}
              onOpenReportImage={() =>
                setReportImageState({ open: true, kind: 'bazar' })
              }
              onOpenReportPdf={() =>
                setReportPdfState({ open: true, kind: 'bazar' })
              }
              onNotify={notify}
            />
          )}

          {activeTab === 'accounts' && (
            <AccountsView
              data={data}
              onNavigateTab={navigateToTab}
              onSaveOpeningBalances={handleSaveOpeningBalances}
              onAddTransfer={handleAddTransfer}
              onDeleteTransfer={handleDeleteTransfer}
              onAddIncome={handleAddIncome}
              onDeleteIncome={handleDeleteIncome}
              onSaveLoan={handleSaveLoan}
              onDeleteLoan={handleDeleteLoan}
              onSaveLoanRepayment={handleSaveLoanRepayment}
              onDeleteLoanRepayment={handleDeleteLoanRepayment}
            />
          )}

          {activeTab === 'debts' && (
            <DebtsView
              data={data}
              onAddFriend={handleAddFriend}
              onDeleteFriend={handleDeleteFriend}
              onSaveDebtTransaction={handleSaveDebtTransaction}
              onDeleteDebtTransaction={handleDeleteDebtTransaction}
              onSettleLoanDebt={handleSettleLoanDebt}
              onUndoDebtSettlement={handleUndoDebtSettlement}
              onReceiveBazarExtraDebt={handleReceiveBazarExtraDebt}
              onWriteOffBazarExtraDebt={handleWriteOffBazarExtraDebt}
              onUndoBazarDebtResolution={handleUndoBazarDebtResolution}
              onSplitExpense={handleSplitExpense}
              onCreateCustomCategory={handleCreateCustomCategory}
              onNotify={notify}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              data={data}
              expenses={data.expenses}
              lang={lang}
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              onOpenReportImage={() =>
                setReportImageState({ open: true, kind: 'monthly' })
              }
              onOpenReportPdf={() =>
                setReportPdfState({ open: true, kind: 'monthly' })
              }
              onNotify={notify}
            />
          )}

          {activeTab === 'savings' && (
            <SavingsView
              data={data}
              onSaveGoal={handleSaveSavingsGoal}
              onDeleteGoal={handleDeleteSavingsGoal}
              onAddSavingsTransaction={handleAddSavingsTransaction}
              onDeleteSavingsTransaction={handleDeleteSavingsTransaction}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              data={data}
              onToggleTheme={handleToggleTheme}
              onToggleCountExpensesInBudget={handleToggleCountExpensesInBudget}
              onChangeLanguage={handleChangeLanguage}
              onUpdatePin={handleUpdatePin}
              onUpdateLowBalanceSettings={handleUpdateLowBalanceSettings}
              onUpdateReminderSettings={handleUpdateReminderSettings}
              onUpdateReportPageUrl={handleUpdateReportPageUrl}
              onCreateCustomCategory={handleCreateCustomCategory}
              onDeleteCustomCategory={handleDeleteCustomCategory}
              onRestoreData={(restored) => {
                setData(restored);
                setSelectedMonth(getCurrentMonthKey());
              }}
              onLoadSampleData={() => {
                setData((prev) => createSampleData(prev.settings));
                setSelectedMonth(getCurrentMonthKey());
                notify(isEn ? 'Sample data loaded' : 'নমুনা ডাটা লোড হয়েছে');
              }}
              onResetAllData={() => {
                const fresh = createEmptyData();
                fresh.settings.theme = data.settings.theme;
                fresh.settings.language = data.settings.language;
                fresh.settings.onboardingDismissed = true;
                setData(fresh);
                setSelectedMonth(getCurrentMonthKey());
                notify(isEn ? 'All data cleared' : 'সব ডাটা মুছে ফেলা হয়েছে');
              }}
              onNotify={notify}
            />
          )}
        </div>
      </main>

      {/* Single Persistent Floating Quick-Add "+" Button above BottomNav */}
      {showQuickAddFab && (
        <button
          type="button"
          onClick={() => {
            setEditingExpense(null);
            setExpenseQuickMode(true);
            setExpenseSheetOpen(true);
          }}
          aria-label={isEn ? 'Quick add expense' : 'দ্রুত খরচ যোগ করুন'}
          style={{ bottom: 'calc(4.85rem + env(safe-area-inset-bottom, 0px))' }}
          className="fixed right-4 md:right-6 z-[75] w-14 h-14 rounded-full bg-gradient-to-tr from-[#E2136E] to-[#FF4D94] hover:brightness-105 active:scale-95 text-white shadow-[0_6px_22px_rgba(226,19,110,0.42)] border-2 border-white dark:border-[#1C1923] flex items-center justify-center transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#E2136E]"
        >
          <Plus className="w-7 h-7 stroke-[2.5]" />
        </button>
      )}

      <QuickExpenseSheet
        isOpen={expenseSheetOpen}
        lang={lang}
        defaultAccount={data.settings.lastUsedAccount || 'cash'}
        balances={accountBalances}
        friends={data.friends}
        customCategories={data.customCategories}
        onCreateCustomCategory={handleCreateCustomCategory}
        onClose={() => {
          setExpenseSheetOpen(false);
          setEditingExpense(null);
        }}
        onSave={handleSaveExpense}
        initialEntry={editingExpense}
        quickMode={expenseQuickMode}
      />

      <GlobalSearchModal
        isOpen={searchOpen}
        data={data}
        onClose={() => setSearchOpen(false)}
      />

      <ReportImageModal
        isOpen={reportImageState.open}
        initialKind={reportImageState.kind}
        initialMonth={reportImageState.monthKey || selectedMonth}
        data={data}
        onClose={() =>
          setReportImageState((prev) => ({ ...prev, open: false, monthKey: undefined }))
        }
        onNotify={notify}
      />

      <ReportPdfModal
        isOpen={reportPdfState.open}
        initialKind={reportPdfState.kind}
        initialMonth={reportPdfState.monthKey || selectedMonth}
        data={data}
        onClose={() =>
          setReportPdfState((prev) => ({ ...prev, open: false, monthKey: undefined }))
        }
        onNotify={notify}
      />

      <MoreMenuSheet
        isOpen={moreMenuOpen}
        activeTab={activeTab}
        lang={lang}
        onSelectPage={(page) => navigateToTab(page)}
        onClose={() => setMoreMenuOpen(false)}
      />

      {/* Persistent 5-Tab Bottom Bar outside screen content */}
      <BottomNav
        activeTab={activeTab}
        moreOpen={moreMenuOpen}
        isKeyboardOpen={isKeyboardOpen}
        lang={lang}
        onSelectTab={(tab) => navigateToTab(tab)}
        onToggleMore={() => {
          setExpenseSheetOpen(false);
          setSearchOpen(false);
          setMoreMenuOpen((prev) => !prev);
        }}
      />

      {toast && (
        <div
          role="status"
          style={{
            bottom: isKeyboardOpen
              ? '1rem'
              : 'calc(4.75rem + env(safe-area-inset-bottom, 0px))',
          }}
          className="fixed left-1/2 -translate-x-1/2 z-[75] max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shadow-lg flex flex-wrap items-center justify-center gap-2 text-center"
        >
          <span>{toast.msg}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                const undoFn = toast.onUndo;
                setToast(null);
                undoFn?.();
              }}
              className="text-[#FF4D94] dark:text-[#E2136E] font-bold underline"
            >
              {isEn ? 'Undo' : 'ফিরিয়ে আনুন'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
