import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Lock, Moon, Search, Settings, Sun } from 'lucide-react';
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
  ErrandCategory,
  ErrandLeftoverAction,
  EstimatedExpenseItem,
  ExpenseCategory,
  ExpenseEntry,
  ExpensePaymentSource,
  ExpenseTemplate,
  FamilyErrand,
  Friend,
  HisabData,
  IncomeEntry,
  Language,
  LoanEntry,
  LoanRepayment,
  PartyType,
  ReminderSettings,
  SavingsGoal,
  SavingsTransaction,
  TabId,
  TransferEntry,
  TrashEntry,
  UpcomingItem,
} from './types';
import {
  clearInitialAutoErrandMergeInfo,
  createEmptyData,
  createSampleData,
  getInitialAutoErrandMergeInfo,
  loadFromIndexedDB,
  loadInitialDataSync,
  persistData,
} from './storage/db';
import { normalizeReportPageUrl } from './config/reportViewer';
import {
  computeAccountBalances,
  daysBetween,
  formatTaka,
  generateId,
  getAccountLabel,
  getBazarExtraDebtSummary,
  getCategoryLabel,
  getCurrentMonthKey,
  getDaysInMonth,
  getDebtTxExpensePortion,
  getMonthKeyFromDate,
  getNextMonthKey,
  getPrevMonthKey,
  getTodayISO,
  normalizeCategoryId,
} from './utils/bengali';

import {
  getCreditKind,
  getCreditRemaining,
  roundMoney,
  SettlementReceiptItem,
  SettlementReceiptSummary,
} from './utils/creditRecords';
import { hasDialogOnBackStack, tryPopDialogBackHandler } from './utils/dialogBackStack';
import { DataRepairResult, repairDuplicateData } from './utils/dataRepair';
import {
  getBazarNodeName,
  makeBazarItemKey,
  mapBazarL1ToExpenseCategory,
  resolveBazarCatalog,
} from './utils/bazarCatalog';
import {
  buildInitialErrandCategories,
  hasErrandCategoryConflict,
  importMissingDailyToErrandCategories,
  mergeErrandCategoryDuplicates,
  STARTER_ERRAND_TEMPLATES,
} from './utils/errandCategories';
import { syncAppNotifications } from './utils/notifications';
import { settleControllerReducer, INITIAL_SETTLE_STATE } from './utils/settleController';
import { UnifiedSettleModal } from './components/UnifiedSettleModal';
import { BottomNav } from './components/BottomNav';
import { MoreMenuSheet } from './components/MoreMenuSheet';
import { OfflineIndicator } from './components/PWAComponents';
import { PinLockScreen } from './components/PinLockScreen';
import { QuickExpenseSheet } from './components/QuickExpenseSheet';
import { SettingsView } from './components/SettingsModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { ExpensesNavigationFilters } from './components/HomeDailyExpensesCard';
import { HomeView } from './components/HomeView';
import { ExpensesView } from './components/ExpensesView';
import { UpcomingView } from './components/UpcomingView';
import { FamilyExpenseView } from './components/FamilyExpenseView';
import { DebtsView } from './components/DebtsView';
import { ReportsView } from './components/ReportsView';
import { AccountsView } from './components/AccountsView';
import { SavingsView } from './components/SavingsView';
import { SupportModal } from './components/SupportModal';
import { MyRealCostModal } from './components/MyRealCostModal';
import { TrashModal } from './components/TrashModal';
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
  const [supportOpen, setSupportOpen] = useState(false);
  const [myRealCostOpen, setMyRealCostOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);

  const [toast, setToast] = useState<{ msg: string; onUndo?: () => void } | null>(null);
  const [settleState, settleDispatch] = useReducer(settleControllerReducer, INITIAL_SETTLE_STATE);
  const [preRepairBackup, setPreRepairBackup] = useState<HisabData | null>(null);
  const [lastRepairResult, setLastRepairResult] = useState<DataRepairResult | null>(null);
  const [preErrandMergeBackupJson, setPreErrandMergeBackupJson] = useState<string | null>(
    () => getInitialAutoErrandMergeInfo()?.backupJson ?? null
  );
  const [lastErrandMergeResult, setLastErrandMergeResult] = useState<{
    summaryBn: string;
    summaryEn: string;
    mergedCount: number;
  } | null>(() => {
    const info = getInitialAutoErrandMergeInfo();
    return info
      ? {
          summaryBn: info.summaryBn,
          summaryEn: info.summaryEn,
          mergedCount: Object.keys(info.remappedIds).length,
        }
      : null;
  });

  const mainScrollRef = useRef<HTMLElement | null>(null);
  const savedScrollTopRef = useRef<number>(0);
  const wasBackgroundLockedRef = useRef<boolean>(false);
  const tabHistoryRef = useRef<TabId[]>(['home']);
  const activeTabRef = useRef<TabId>('home');
  const dataRef = useRef<HisabData>(data);
  dataRef.current = data;
  const overlaysRef = useRef({
    moreMenuOpen: false,
    expenseSheetOpen: false,
    searchOpen: false,
    reportImageOpen: false,
    reportPdfOpen: false,
    supportOpen: false,
    myRealCostOpen: false,
    trashOpen: false,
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
      supportOpen,
      myRealCostOpen,
      trashOpen,
    };
  }, [
    moreMenuOpen,
    expenseSheetOpen,
    searchOpen,
    reportImageState.open,
    reportPdfState.open,
    supportOpen,
    myRealCostOpen,
    trashOpen,
  ]);

  const lang = data.settings.language;
  const isEn = lang === 'en';
  const accountBalances = useMemo(() => computeAccountBalances(data), [data]);

  const validTrash = useMemo(() => {
    const now = Date.now();
    return (data.trash || []).filter((t) => t.expiresAt > now);
  }, [data.trash]);

  const hasDueDot = useMemo(() => {
    const today = getTodayISO();
    if (data.upcoming.some((u) => !u.completed && u.expectedDate < today)) {
      return true;
    }
    if (
      data.debtTransactions.some(
        (t) =>
          t.isLoanExpense &&
          getCreditRemaining(t) > 0 &&
          Boolean(t.dueDate && t.dueDate <= today)
      )
    ) {
      return true;
    }
    if (
      (data.errands || []).some(
        (e) => e.status === 'active' && daysBetween(e.date, today) >= 3
      )
    ) {
      return true;
    }
    return false;
  }, [data.upcoming, data.debtTransactions, data.errands]);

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
        (idbData.errands && idbData.errands.length > 0) ||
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

  // Seed errand categories/templates if missing and purge expired trash items
  useEffect(() => {
    const now = Date.now();
    const needsErrandCats = !data.errandCategories || data.errandCategories.length === 0;
    const needsErrandTpls = !data.errandTemplates || data.errandTemplates.length === 0;
    const hasExpiredTrash = (data.trash || []).some((t) => t.expiresAt <= now);
    if (!needsErrandCats && !needsErrandTpls && !hasExpiredTrash) return;
    setData((prev) => ({
      ...prev,
      errandCategories:
        prev.errandCategories && prev.errandCategories.length > 0
          ? prev.errandCategories
          : buildInitialErrandCategories(prev.customCategories),
      errandTemplates:
        prev.errandTemplates && prev.errandTemplates.length > 0
          ? prev.errandTemplates
          : STARTER_ERRAND_TEMPLATES,
      trash: (prev.trash || []).filter((t) => t.expiresAt > now),
    }));
  }, [data.errandCategories, data.errandTemplates, data.trash]);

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
      themeMeta.setAttribute('content', isDark ? '#150B14' : '#E2136E');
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

  const handleToggleBudgetCarryForward = () => {
    const nextVal = !data.settings.budgetCarryForward;
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        budgetCarryForward: nextVal,
      },
    }));
    notify(
      nextVal
        ? isEn
          ? 'Unspent budget carry-forward enabled'
          : 'বাকি বাজেট পরবর্তী মাসে যোগ করার সুবিধা চালু হয়েছে'
        : isEn
          ? 'Unspent budget carry-forward disabled'
          : 'বাকি বাজেট পরবর্তী মাসে যোগ করার সুবিধা বন্ধ করা হয়েছে'
    );
  };

  const handleToggleCloseMonth = (monthKey: string) => {
    const isCurrentlyClosed = Boolean(data.closedMonths?.[monthKey]);
    updateData((prev) => {
      const nextClosed = { ...(prev.closedMonths || {}) };
      if (isCurrentlyClosed) {
        delete nextClosed[monthKey];
      } else {
        nextClosed[monthKey] = true;
      }
      return {
        ...prev,
        closedMonths: nextClosed,
      };
    });
    notify(
      isCurrentlyClosed
        ? isEn
          ? `Month ${monthKey} reopened`
          : `${monthKey} মাস পুনরায় খোলা হয়েছে`
        : isEn
          ? `Month ${monthKey} closed & frozen`
          : `${monthKey} মাস সফলভাবে বন্ধ করা হয়েছে`
    );
  };

  const handleCopyPreviousMonthBudget = (targetMonthKey: string) => {
    const prevM = getPrevMonthKey(targetMonthKey);
    const prevRec = data.months[prevM];
    if (!prevRec || prevRec.budget <= 0) {
      notify(isEn ? 'No budget found in previous month' : 'গত মাসে কোনো বাজেট নির্ধারণ করা ছিল না');
      return;
    }
    updateData((prev) => ({
      ...prev,
      months: {
        ...prev.months,
        [targetMonthKey]: {
          budget: prevRec.budget,
          categoryBudgets: { ...prevRec.categoryBudgets },
        },
      },
    }));
    notify(
      isEn
        ? `Budget copied from ${prevM}`
        : `গত মাসের (${prevM}) বাজেট সফলভাবে কপি হয়েছে`
    );
  };

  const [closedMonthPrompt, setClosedMonthPrompt] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const checkClosedMonthWarning = (
    dateISO: string,
    actionDesc: string,
    onProceed: () => void
  ): boolean => {
    const mKey = getMonthKeyFromDate(dateISO);
    if (data.closedMonths?.[mKey]) {
      setClosedMonthPrompt({
        isOpen: true,
        title: isEn ? 'This Month is Closed' : 'এই মাস বন্ধ করা আছে',
        message: isEn
          ? `The month ${mKey} is marked as closed. Modifying or deleting this record will update this month's balance and subsequent carry-forwards. Do you still want to ${actionDesc}?`
          : `এই মাস (${mKey}) বন্ধ/ফ্রিজ করা আছে। এটি পরিবর্তন বা মুছে ফেললে মাসের হিসাব ও পরবর্তী মাসের ক্যারি-ফরওয়ার্ড বদলে যাবে। তবুও কি ${actionDesc} করতে চান?`,
        onConfirm: () => {
          setClosedMonthPrompt(null);
          onProceed();
        },
      });
      return true;
    }
    onProceed();
    return false;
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

  const handleUpdateUserName = (userName: string) => {
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        userName: userName.trim(),
      },
    }));
    notify(isEn ? 'Name updated' : 'নাম সেভ হয়েছে');
  };

  const handleToggleHideBalances = (hidden: boolean) => {
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        hideBalances: hidden,
      },
    }));
  };

  const handleCreateCustomCategory = (input: {
    nameBn: string;
    nameEn: string;
    groupId: CategoryGroupId;
    emoji?: string;
  }): string => {
    const id = `custom_${generateId()}`;
    const newCat: CustomCategory = {
      id,
      groupId: input.groupId,
      nameBn: input.nameBn.trim(),
      nameEn: input.nameEn.trim() || input.nameBn.trim(),
      color: '#0F766E',
      emoji: input.emoji,
      createdAt: Date.now(),
    };
    updateData((prev) => ({
      ...prev,
      customCategories: [...(prev.customCategories || []), newCat],
    }));
    return id;
  };

  const handleCreateErrandCategory = (input: {
    nameBn: string;
    nameEn: string;
    groupId: CategoryGroupId;
    emoji?: string;
  }): string => {
    const cleanBn = input.nameBn.trim();
    const cleanEn = input.nameEn.trim() || cleanBn;
    const currentList =
      dataRef.current.errandCategories && dataRef.current.errandCategories.length > 0
        ? dataRef.current.errandCategories
        : buildInitialErrandCategories(dataRef.current.customCategories);
    const existingConflict = hasErrandCategoryConflict(currentList, {
      nameBn: cleanBn,
      nameEn: cleanEn,
    });
    if (existingConflict) {
      notify(
        isEn
          ? `Category already exists: ${existingConflict.nameEn || existingConflict.nameBn}`
          : `এই ক্যাটাগরি আগে থেকেই আছে: ${existingConflict.nameBn || existingConflict.nameEn}`
      );
      return existingConflict.id;
    }

    const id = `err_c_${generateId()}`;
    const newErrCat: ErrandCategory = {
      id,
      nameBn: cleanBn,
      nameEn: cleanEn,
      emoji: input.emoji || '📦',
      color: '#0F766E',
      groupId: input.groupId === 'system' ? 'others' : input.groupId || 'others',
      isBuiltinErrandOnly: false,
      createdAt: Date.now(),
    };
    updateData((prev) => {
      const base =
        prev.errandCategories && prev.errandCategories.length > 0
          ? prev.errandCategories
          : buildInitialErrandCategories(prev.customCategories);
      const dup = hasErrandCategoryConflict(base, newErrCat);
      if (dup) return prev;
      return {
        ...prev,
        errandCategories: [...base, newErrCat],
      };
    });
    return id;
  };

  const handleDeleteCustomCategory = (id: string) => {
    updateData((prev) => ({
      ...prev,
      customCategories: (prev.customCategories || []).filter((c) => c.id !== id),
    }));
    notify(isEn ? 'Custom category removed' : 'কাস্টম ক্যাটাগরি মুছে ফেলা হয়েছে');
  };

  const handleDeleteErrandCategory = (id: string) => {
    updateData((prev) => {
      const base =
        prev.errandCategories && prev.errandCategories.length > 0
          ? prev.errandCategories
          : buildInitialErrandCategories(prev.customCategories);
      return {
        ...prev,
        errandCategories: base.filter((c) => c.id !== id),
      };
    });
    notify(isEn ? 'Errand category removed' : 'কাজের ক্যাটাগরি মুছে ফেলা হয়েছে');
  };

  const handleImportDailyToErrandCategories = () => {
    let added = 0;
    updateData((prev) => {
      const base =
        prev.errandCategories && prev.errandCategories.length > 0
          ? prev.errandCategories
          : buildInitialErrandCategories(prev.customCategories);
      const res = importMissingDailyToErrandCategories(base, prev.customCategories);
      added = res.addedCount;
      if (res.addedCount === 0) return prev;
      return {
        ...prev,
        errandCategories: res.next,
      };
    });
    if (added > 0) {
      notify(
        isEn
          ? `Imported ${added} new daily categories`
          : `${added}টি নতুন ডেইলি ক্যাটাগরি যোগ হয়েছে`
      );
    } else {
      notify(isEn ? 'Nothing new to add' : 'নতুন কিছু নেই');
    }
  };

  const handleFixErrandCategoryDuplicates = (selectedPairKeys?: Set<string>) => {
    const backupJson = JSON.stringify(dataRef.current);
    const parsedSnapshot: HisabData = JSON.parse(backupJson);
    const res = mergeErrandCategoryDuplicates(parsedSnapshot, {
      includeSemanticAliases: Boolean(selectedPairKeys),
      selectedPairKeys,
    });
    if (res.mergedCount > 0 || res.data !== parsedSnapshot) {
      setPreErrandMergeBackupJson(backupJson);
      setData(res.data);
      setLastErrandMergeResult({
        summaryBn: res.summaryBn,
        summaryEn: res.summaryEn,
        mergedCount: res.mergedCount,
      });
      clearInitialAutoErrandMergeInfo();
      notify(isEn ? res.summaryEn : res.summaryBn);
    } else {
      setLastErrandMergeResult({
        summaryBn: 'কোনো ডুপ্লিকেট ক্যাটাগরি পাওয়া যায়নি',
        summaryEn: 'No duplicate errand categories found',
        mergedCount: 0,
      });
      notify(
        isEn ? 'No duplicate errand categories found' : 'কোনো ডুপ্লিকেট ক্যাটাগরি পাওয়া যায়নি'
      );
    }
  };

  const handleUndoErrandCategoryMerge = () => {
    if (!preErrandMergeBackupJson) return;
    try {
      const restored = JSON.parse(preErrandMergeBackupJson) as HisabData;
      setData(restored);
      setPreErrandMergeBackupJson(null);
      setLastErrandMergeResult(null);
      clearInitialAutoErrandMergeInfo();
      notify(
        isEn
          ? 'Restored categories to previous state'
          : 'আগের অবস্থায় ফিরিয়ে আনা হয়েছে'
      );
    } catch {
      notify(isEn ? 'Could not restore backup' : 'আগের অবস্থায় ফেরানো যায়নি');
    }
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
    const targetTransfer = data.transfers.find((t) => t.id === id);
    const doDelete = () => {
      updateData((prev) => ({
        ...prev,
        transfers: prev.transfers.filter((t) => t.id !== id),
      }));
      notify(isEn ? 'Transfer deleted' : 'ট্রান্সফার মুছে ফেলা হয়েছে');
    };
    if (targetTransfer) {
      const intercepted = checkClosedMonthWarning(
        targetTransfer.date,
        isEn ? 'delete this transfer' : 'ট্রান্সফারটি মুছে ফেলতে',
        doDelete
      );
      if (intercepted) return;
    }
    doDelete();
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
    const targetIncome = data.incomes.find((i) => i.id === id);
    const doDelete = () => {
      updateData((prev) => {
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
    if (targetIncome) {
      const intercepted = checkClosedMonthWarning(
        targetIncome.date,
        isEn ? 'delete this income' : 'আয় মুছে ফেলতে',
        doDelete
      );
      if (intercepted) return;
    }
    doDelete();
  };


  const resolveOrCreateFriend = (
    friends: Friend[],
    options?: {
      loanFriendId?: string;
      loanFriendName?: string;
      friendId?: string;
      friendName?: string;
      partyType?: PartyType;
    }
  ): { friendId: string; nextFriends: Friend[] } => {
    const idCandidate = options?.loanFriendId || options?.friendId;
    if (idCandidate) {
      const foundById = friends.find((f) => f.id === idCandidate);
      if (foundById) {
        if (options?.partyType === 'store' && foundById.partyType !== 'store') {
          return {
            friendId: foundById.id,
            nextFriends: friends.map((f) =>
              f.id === foundById.id ? { ...f, partyType: 'store' as const } : f
            ),
          };
        }
        return { friendId: idCandidate, nextFriends: friends };
      }
    }
    const rawName = (options?.loanFriendName || options?.friendName || '').trim();
    const fallbackName =
      rawName ||
      (options?.partyType === 'store'
        ? isEn
          ? 'Store'
          : 'দোকান'
        : isEn
          ? 'Friend'
          : 'বন্ধু');
    const existing = friends.find(
      (f) => f.name.trim().toLowerCase() === fallbackName.toLowerCase()
    );
    if (existing) {
      if (options?.partyType === 'store' && existing.partyType !== 'store') {
        return {
          friendId: existing.id,
          nextFriends: friends.map((f) =>
            f.id === existing.id ? { ...f, partyType: 'store' as const } : f
          ),
        };
      }
      return { friendId: existing.id, nextFriends: friends };
    }
    const created: Friend = {
      id: generateId(),
      name: fallbackName,
      partyType: options?.partyType,
      createdAt: Date.now(),
    };
    return { friendId: created.id, nextFriends: [...friends, created] };
  };

  const buildLoanSettlementExpenseNote = (
    friendName: string,
    category: ExpenseCategory,
    origNote: string,
    isStoreCredit = false
  ): string => {
    const cleanNote = origNote.trim();
    if (isStoreCredit) {
      if (cleanNote) return cleanNote;
      const catText = getCategoryLabel(category, lang, data.customCategories);
      return `${friendName} (${catText})`;
    }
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
   * Re-allocates settlements chronologically for a credit record (person loan or store credit):
   * - Expense portion is expensed FIRST (creating/updating linked ExpenseEntry items)
   * - Store credit keeps original category & original note and sets isStoreCreditPayment: true
   * - Extra cash returned beyond the expense portion does NOT create an ExpenseEntry
   * - Any orphaned linked ExpenseEntry items are removed
   */
  const reconcileLoanExpenseTxAndSettlements = (
    rawTx: DebtTransaction,
    friends: Friend[],
    expenses: ExpenseEntry[]
  ): { updatedTx: DebtTransaction; nextExpenses: ExpenseEntry[] } => {
    const friendMap = new Map<string, Friend>(friends.map((f) => [f.id, f]));
    const creditKind = getCreditKind(rawTx, friendMap);
    const isStoreCredit = creditKind === 'store_credit';
    const friendName =
      friendMap.get(rawTx.friendId)?.name ||
      (isStoreCredit ? (isEn ? 'Store' : 'দোকান') : isEn ? 'Friend' : 'বন্ধু');
    const savedCategory = normalizeCategoryId(rawTx.expenseCategory || 'others');
    const totalLoan = Math.max(0, Math.round(rawTx.amount * 100) / 100);
    const expensePortion = getDebtTxExpensePortion({ ...rawTx, amount: totalLoan });
    const extraCashAmount = Math.max(0, Math.round((totalLoan - expensePortion) * 100) / 100);
    const settleExpNote = buildLoanSettlementExpenseNote(
      friendName,
      savedCategory,
      rawTx.note,
      isStoreCredit
    );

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
            linkedBatchId: st.batchId,
            isStoreCreditPayment: isStoreCredit,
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
            linkedBatchId: st.batchId,
            isStoreCreditPayment: isStoreCredit,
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
      creditKind,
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
    entry: Omit<ExpenseEntry, 'id' | 'createdAt' | 'account'> & {
      account: ExpensePaymentSource;
    },
    editId?: string,
    options?: {
      loanFriendId?: string;
      loanFriendName?: string;
      loanAmount?: number;
      extraCashAccount?: CashAccountId;
      saveAsTemplate?: boolean;
      storeId?: string;
      storeName?: string;
      dueDate?: string;
      creditPaymentAccount?: CashAccountId;
      creditImmediatePaidAmount?: number;
    }
  ) => {
    // Store credit purchase ("বাকিতে ক্রয়"): creates ONE DebtTransaction under that store.
    // Supports full credit (no immediate payment) or immediate/partial payment from an account.
    if (entry.account === 'credit') {
      const roundedAmount = Math.round(entry.amount * 100) / 100;
      const cleanDue = options?.dueDate?.trim() || undefined;
      const immediateAcc = options?.creditPaymentAccount;
      const rawImmediate = options?.creditImmediatePaidAmount ?? 0;
      const immediatePaid =
        immediateAcc && Number.isFinite(rawImmediate) && rawImmediate > 0
          ? Math.min(roundedAmount, Math.round(rawImmediate * 100) / 100)
          : 0;

      updateData((prev) => {
        const now = Date.now();
        const { friendId, nextFriends } = resolveOrCreateFriend(prev.friends, {
          friendId: options?.storeId,
          friendName: options?.storeName,
          partyType: 'store',
        });

        const baseStoreTx: DebtTransaction = {
          id: generateId(),
          friendId,
          type: 'took',
          creditKind: 'store_credit',
          amount: roundedAmount,
          expensePortion: roundedAmount,
          extraCashAmount: 0,
          account: immediateAcc || prev.settings.lastUsedAccount || 'cash',
          date: entry.date,
          dueDate: cleanDue,
          note: entry.note.trim(),
          createdAt: now,
          isLoanExpense: true,
          expenseCategory: entry.category,
          settlements:
            immediateAcc && immediatePaid > 0
              ? [
                  {
                    id: generateId(),
                    amount: immediatePaid,
                    account: immediateAcc,
                    date: entry.date,
                    createdAt: now,
                  },
                ]
              : [],
        };

        const cleanedExpenses = editId
          ? prev.expenses.filter((e) => e.id !== editId)
          : prev.expenses;

        const { updatedTx: finalStoreTx, nextExpenses } =
          immediateAcc && immediatePaid > 0
            ? reconcileLoanExpenseTxAndSettlements(
                baseStoreTx,
                nextFriends,
                cleanedExpenses
              )
            : { updatedTx: baseStoreTx, nextExpenses: cleanedExpenses };

        const nextLoans = editId
          ? (prev.loans || []).filter((l) => l.linkedExpenseId !== editId)
          : prev.loans || [];
        const nextUpcoming = editId
          ? prev.upcoming.map((u) =>
              u.convertedExpenseId === editId
                ? { ...u, convertedExpenseId: undefined, convertedDebtTxId: finalStoreTx.id }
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
          debtTransactions: [...prev.debtTransactions, finalStoreTx],
          expenses: nextExpenses,
          loans: nextLoans,
          upcoming: nextUpcoming,
          estimatedExpenses: nextEstimated,
          settings: {
            ...prev.settings,
            lastUsedAccount: immediateAcc || prev.settings.lastUsedAccount,
            onboardingDismissed: true,
          },
        };
      });
      notify(
        immediatePaid > 0
          ? immediatePaid < roundedAmount
            ? isEn
              ? 'Immediate payment recorded & remainder saved as store credit'
              : 'আংশিক পরিশোধ হয়েছে এবং বাকিটা “বাকিতে ক্রয়” হিসেবে সংরক্ষিত হয়েছে'
            : isEn
              ? 'Full purchase paid & recorded'
              : 'সম্পূর্ণ টাকা পরিশোধসহ ক্রয় সংরক্ষিত হয়েছে'
          : isEn
            ? 'Saved as store credit under Debts'
            : '“বাকিতে ক্রয়” দেনা-পাওনায় সংরক্ষিত হয়েছে'
      );
      return;
    }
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
          creditKind: 'person_loan',
          amount: roundedLoan,
          expensePortion: roundedExpense,
          extraCashAmount: extraCash,
          extraCashAccount: extraAcc,
          account: extraAcc || prev.settings.lastUsedAccount || 'cash',
          date: entry.date,
          dueDate: options?.dueDate?.trim() || undefined,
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
      const cashAccount = entry.account as CashAccountId;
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
                  account: cashAccount,
                  id: expId,
                  createdAt: existingExp ? existingExp.createdAt : now,
                  linkedDebtTxId: existingExp?.linkedDebtTxId,
                  linkedDebtSettlementId: existingExp?.linkedDebtSettlementId,
                  linkedBatchId: existingExp?.linkedBatchId,
                  isStoreCreditPayment: existingExp?.isStoreCreditPayment,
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
              account: cashAccount,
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
                paidAccount: cashAccount,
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
                paidAccount: cashAccount,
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
      if (
        !editId &&
        options?.saveAsTemplate &&
        entry.account !== 'loan' &&
        entry.account !== 'credit'
      ) {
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
    const performDelete = () => {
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

  if (deletedExp) {
    const intercepted = checkClosedMonthWarning(
      deletedExp.date,
      isEn ? 'delete this expense' : 'খরচটি মুছে ফেলতে',
      performDelete
    );
    if (intercepted) return;
  }
  performDelete();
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
  ): boolean => {
    const currentTarget = dataRef.current.upcoming.find((u) => u.id === id);
    if (!currentTarget) return false;
    const today = getTodayISO();
    const wasCompleted = currentTarget.completed;

    if (!wasCompleted) {
      const checkAmt = roundMoney(params?.amount ?? currentTarget.amount);
      const checkDate = params?.date || today;
      if (!Number.isFinite(checkAmt) || checkAmt <= 0 || !checkDate) return false;
    }

    let msg = '';
    let changed = false;
    updateData((prev) => {
      const target = prev.upcoming.find((u) => u.id === id);
      if (!target) return prev;
      changed = true;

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
    if (!changed) return false;
    if (!msg) {
      msg = !wasCompleted
        ? isEn
          ? `${currentTarget.name} added to daily expenses`
          : `${currentTarget.name} দৈনিক খরচে যুক্ত হয়েছে`
        : isEn
          ? 'Marked as unpaid and balance restored'
          : 'অপরিশোধিত অবস্থায় ফেরানো হয়েছে এবং ব্যালেন্স পুনরুদ্ধার হয়েছে';
    }
    notify(msg, !wasCompleted ? () => handleToggleUpcomingComplete(id) : undefined);
    return true;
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
  ): boolean => {
    const currentTarget = (dataRef.current.estimatedExpenses || []).find((e) => e.id === id);
    if (!currentTarget) return false;
    const today = getTodayISO();
    const wasCompleted = currentTarget.completed;

    if (!wasCompleted) {
      const checkAmt = roundMoney(params?.actualAmount ?? currentTarget.estimatedAmount);
      const checkDate = params?.date || today;
      if (!Number.isFinite(checkAmt) || checkAmt <= 0 || !checkDate) return false;
    }

    let msg = '';
    let changed = false;
    updateData((prev) => {
      const list = prev.estimatedExpenses || [];
      const target = list.find((e) => e.id === id);
      if (!target) return prev;
      changed = true;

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
    if (!changed) return false;
    if (!msg) {
      msg = !wasCompleted
        ? isEn
          ? `${currentTarget.name} saved to daily expenses`
          : `${currentTarget.name} দৈনিক খরচে যুক্ত হয়েছে`
        : isEn
          ? 'Marked as unspent and balance restored'
          : 'অপরিশোধিত অবস্থায় ফেরানো হয়েছে এবং ব্যালেন্স পুনরুদ্ধার হয়েছে';
    }
    notify(msg, !wasCompleted ? () => handleToggleEstimatedComplete(id) : undefined);
    return true;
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
      cylinderSize?: string;
      deliveryCharge?: number;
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
          cylinderSize: entry.cylinderSize !== undefined ? entry.cylinderSize : it.cylinderSize,
          deliveryCharge: entry.deliveryCharge !== undefined ? entry.deliveryCharge : it.deliveryCharge,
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
          cylinderSize: entry.cylinderSize !== undefined ? entry.cylinderSize : target.cylinderSize,
          deliveryCharge: entry.deliveryCharge !== undefined ? entry.deliveryCharge : target.deliveryCharge,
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
    cylinderSize?: string;
    deliveryCharge?: number;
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
              cylinderSize:
                payload.cylinderSize !== undefined ? payload.cylinderSize : it.cylinderSize,
              deliveryCharge:
                payload.deliveryCharge !== undefined ? payload.deliveryCharge : it.deliveryCharge,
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
        cylinderSize:
          payload.cylinderSize !== undefined ? payload.cylinderSize : target.cylinderSize,
        deliveryCharge:
          payload.deliveryCharge !== undefined ? payload.deliveryCharge : target.deliveryCharge,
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
          const byGroup = new Map<string, { l1Id: string; l2Id?: string; items: BazarListItem[] }>();
          for (const it of bought) {
            const groupKey = it.l2Id === 'svc_gas_fuel' ? 'svc_gas_fuel' : it.l1Id;
            const existing = byGroup.get(groupKey);
            if (existing) {
              existing.items.push(it);
            } else {
              byGroup.set(groupKey, {
                l1Id: it.l1Id,
                l2Id: it.l2Id === 'svc_gas_fuel' ? 'svc_gas_fuel' : undefined,
                items: [it],
              });
            }
          }
          let idx = 0;
          for (const grp of byGroup.values()) {
            const catSum =
              Math.round(
                grp.items.reduce((s, i) => s + (i.actualTotalPrice || 0), 0) * 100
              ) / 100;
            if (catSum <= 0) continue;
            const groupLabel =
              grp.l2Id === 'svc_gas_fuel'
                ? getBazarNodeName(catalog.l2Map.get('svc_gas_fuel'), lang, isEn ? 'Gas & Fuel' : 'গ্যাস ও জ্বালানি')
                : getBazarNodeName(catalog.l1Map.get(grp.l1Id), lang, grp.l1Id);
            const namesPreview = grp.items
              .slice(0, 3)
              .map((b) => (isEn ? b.nameEn || b.name : b.nameBn || b.name))
              .join(', ');
            createdExpenses.push({
              id: generateId(),
              amount: catSum,
              category: mapBazarL1ToExpenseCategory(grp.l1Id, grp.l2Id),
              account: params.account,
              date: params.date,
              note: `${groupLabel} (${namesPreview}${grp.items.length > 3 ? '…' : ''})`,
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
        cylinderSize: i.cylinderSize,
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

  // =========================================================================
  // FAMILY ERRANDS (কাজ) & TRASH HANDLERS
  // =========================================================================
  const handleCreateErrand = (payload: {
    title: string;
    categoryId: string;
    fromWhom: string;
    budgetReceived: number;
    date: string;
    note?: string;
    saveAsTemplate?: boolean;
  }) => {
    const now = Date.now();
    const newErrand: FamilyErrand = {
      id: generateId(),
      title: payload.title.trim(),
      categoryId: payload.categoryId,
      fromWhom: payload.fromWhom.trim() || (isEn ? 'Home' : 'বাড়ি'),
      date: payload.date,
      budgetReceived: roundMoney(payload.budgetReceived),
      extraCashHistory: [],
      lines: [],
      status: 'active',
      note: payload.note?.trim() || undefined,
      createdAt: now,
    };

    updateData((prev) => {
      let nextTemplates = prev.errandTemplates || STARTER_ERRAND_TEMPLATES;
      if (payload.saveAsTemplate) {
        const errCat = (prev.errandCategories || []).find(
          (c) => c.id === payload.categoryId
        );
        nextTemplates = [
          ...nextTemplates,
          {
            id: generateId(),
            titleBn: payload.title.trim(),
            titleEn: payload.title.trim(),
            categoryId: payload.categoryId,
            emoji: errCat?.emoji || '📋',
            defaultBudget: roundMoney(payload.budgetReceived),
            defaultFromWhom: payload.fromWhom.trim() || undefined,
            createdAt: now,
          },
        ];
      }
      return {
        ...prev,
        errands: [...(prev.errands || []), newErrand],
        errandTemplates: nextTemplates,
        settings: { ...prev.settings, onboardingDismissed: true },
      };
    });
    notify(isEn ? `Created "${newErrand.title}"` : `"${newErrand.title}" কাজ শুরু হয়েছে`);
  };

  const handleUpdateErrand = (
    errandId: string,
    payload: {
      title: string;
      categoryId: string;
      fromWhom: string;
      budgetReceived: number;
      date: string;
      note?: string;
    }
  ) => {
    updateData((prev) => ({
      ...prev,
      errands: (prev.errands || []).map((e) =>
        e.id === errandId
          ? {
              ...e,
              title: payload.title.trim(),
              categoryId: payload.categoryId,
              fromWhom: payload.fromWhom.trim() || e.fromWhom,
              budgetReceived: roundMoney(payload.budgetReceived),
              date: payload.date,
              note: payload.note?.trim() || undefined,
            }
          : e
      ),
    }));
    notify(isEn ? 'Errand updated' : 'কাজের তথ্য আপডেট হয়েছে');
  };

  const handleDeleteErrand = (errandId: string) => {
    const targetNow = (dataRef.current.errands || []).find((e) => e.id === errandId);
    if (!targetNow) return;
    const trashId = generateId();

    updateData((prev) => {
      const target = (prev.errands || []).find((e) => e.id === errandId);
      if (!target) return prev;
      const now = Date.now();
      const linkedExpenses = prev.expenses.filter(
        (exp) =>
          exp.linkedErrandId === errandId ||
          exp.id === target.linkedWriteoffExpenseId ||
          target.lines.some((l) => l.linkedExpenseId === exp.id)
      );
      const linkedIncomes = prev.incomes.filter(
        (inc) => inc.linkedErrandId === errandId || inc.id === target.linkedIncomeId
      );
      const linkedDebts = prev.debtTransactions.filter(
        (tx) => tx.linkedErrandId === errandId || tx.id === target.linkedDebtTxId
      );
      const trashEntry: TrashEntry = {
        id: trashId,
        deletedAt: now,
        expiresAt: now + 30 * 24 * 60 * 60 * 1000,
        kind: 'errand',
        labelBn: `কাজ: ${target.title}`,
        labelEn: `Errand: ${target.title}`,
        friends: [],
        debtTransactions: linkedDebts,
        expenses: linkedExpenses,
        incomes: linkedIncomes,
        errands: [target],
      };

      const expIds = new Set(linkedExpenses.map((e) => e.id));
      const incIds = new Set(linkedIncomes.map((i) => i.id));
      const debtIds = new Set(linkedDebts.map((d) => d.id));

      return {
        ...prev,
        errands: (prev.errands || []).filter((e) => e.id !== errandId),
        expenses: prev.expenses.filter((e) => !expIds.has(e.id)),
        incomes: prev.incomes.filter((i) => !incIds.has(i.id)),
        debtTransactions: prev.debtTransactions.filter((d) => !debtIds.has(d.id)),
        trash: [...(prev.trash || []).filter((t) => t.expiresAt > now), trashEntry],
      };
    });

    notify(
      isEn ? `Moved "${targetNow.title}" to Trash` : `"${targetNow.title}" ট্র্যাশে পাঠানো হয়েছে`,
      () => handleRestoreTrash(trashId)
    );
  };

  const handleAddErrandExtraCash = (
    errandId: string,
    amount: number,
    date: string,
    note?: string
  ) => {
    const cleanAmt = roundMoney(amount);
    if (cleanAmt <= 0) return;
    updateData((prev) => ({
      ...prev,
      errands: (prev.errands || []).map((e) =>
        e.id === errandId
          ? {
              ...e,
              extraCashHistory: [
                ...(e.extraCashHistory || []),
                {
                  id: generateId(),
                  amount: cleanAmt,
                  date,
                  note: note?.trim() || undefined,
                  createdAt: Date.now(),
                },
              ],
            }
          : e
      ),
    }));
    notify(isEn ? 'Extra home cash added' : 'বাড়তি পাওয়া টাকা যোগ হয়েছে');
  };

  const handleSaveErrandSpendingLine = (
    errandId: string,
    line: {
      title: string;
      amount: number;
      categoryId: string;
      date: string;
      paidFrom: 'home_budget' | 'own_money';
      ownAccount?: CashAccountId;
      receiptPhotoDataUrl?: string;
      note?: string;
    },
    editLineId?: string
  ) => {
    updateData((prev) => {
      const errand = (prev.errands || []).find((e) => e.id === errandId);
      if (!errand) return prev;
      const now = Date.now();
      const lineId = editLineId || generateId();
      const oldLine = editLineId ? errand.lines.find((l) => l.id === editLineId) : undefined;
      const errCat = (prev.errandCategories || []).find((c) => c.id === line.categoryId);
      const dailyCategory = normalizeCategoryId(errCat?.sourceCategoryId || 'others');

      let nextExpenses = [...prev.expenses];
      let linkedExpenseId: string | undefined;

      if (line.paidFrom === 'own_money') {
        const usedAccount = line.ownAccount || prev.settings.lastUsedAccount || 'cash';
        const existingExpId = oldLine?.linkedExpenseId;
        const expNote = `${errand.title} — ${line.title.trim()}`;
        if (existingExpId && nextExpenses.some((e) => e.id === existingExpId)) {
          linkedExpenseId = existingExpId;
          nextExpenses = nextExpenses.map((e) =>
            e.id === existingExpId
              ? {
                  ...e,
                  amount: roundMoney(line.amount),
                  category: dailyCategory,
                  account: usedAccount,
                  date: line.date,
                  note: expNote,
                  linkedErrandId: errandId,
                  linkedErrandLineId: lineId,
                  noteMeta: {
                    kind: 'errand_own_expense',
                    errandTitle: errand.title,
                    itemTitle: line.title.trim(),
                  },
                }
              : e
          );
        } else {
          linkedExpenseId = generateId();
          nextExpenses.push({
            id: linkedExpenseId,
            amount: roundMoney(line.amount),
            category: dailyCategory,
            account: usedAccount,
            date: line.date,
            note: expNote,
            createdAt: now,
            linkedErrandId: errandId,
            linkedErrandLineId: lineId,
            noteMeta: {
              kind: 'errand_own_expense',
              errandTitle: errand.title,
              itemTitle: line.title.trim(),
            },
          });
        }
      } else if (oldLine?.linkedExpenseId) {
        nextExpenses = nextExpenses.filter(
          (e) => e.id !== oldLine.linkedExpenseId && e.linkedErrandLineId !== lineId
        );
      }

      const savedLine = {
        id: lineId,
        title: line.title.trim(),
        amount: roundMoney(line.amount),
        categoryId: line.categoryId,
        date: line.date,
        paidFrom: line.paidFrom,
        ownAccount: line.paidFrom === 'own_money' ? line.ownAccount || 'cash' : undefined,
        linkedExpenseId,
        receiptPhotoDataUrl: line.receiptPhotoDataUrl,
        note: line.note?.trim() || undefined,
        createdAt: oldLine ? oldLine.createdAt : now,
      };

      const nextLines = editLineId
        ? errand.lines.map((l) => (l.id === editLineId ? savedLine : l))
        : [...errand.lines, savedLine];

      return {
        ...prev,
        errands: (prev.errands || []).map((e) =>
          e.id === errandId ? { ...e, lines: nextLines } : e
        ),
        expenses: nextExpenses,
        settings:
          line.paidFrom === 'own_money' && line.ownAccount
            ? { ...prev.settings, lastUsedAccount: line.ownAccount }
            : prev.settings,
      };
    });
    notify(
      editLineId
        ? isEn
          ? 'Spending item updated'
          : 'খরচের আইটেম আপডেট হয়েছে'
        : isEn
          ? 'Spending item added'
          : 'খরচের আইটেম যোগ হয়েছে'
    );
  };

  const handleDeleteErrandSpendingLine = (errandId: string, lineId: string) => {
    updateData((prev) => {
      const errand = (prev.errands || []).find((e) => e.id === errandId);
      if (!errand) return prev;
      const targetLine = errand.lines.find((l) => l.id === lineId);
      return {
        ...prev,
        errands: (prev.errands || []).map((e) =>
          e.id === errandId
            ? { ...e, lines: e.lines.filter((l) => l.id !== lineId) }
            : e
        ),
        expenses: prev.expenses.filter(
          (e) => e.id !== targetLine?.linkedExpenseId && e.linkedErrandLineId !== lineId
        ),
      };
    });
    notify(isEn ? 'Spending item removed' : 'খরচের আইটেম মুছে ফেলা হয়েছে');
  };

  const handleFinishErrand = (
    errandId: string,
    params: {
      date: string;
      leftoverAction?: ErrandLeftoverAction;
      leftoverReturnedAmount?: number;
      leftoverKeptAmount?: number;
      returnAccount?: CashAccountId;
      extraResolution?: 'receivable' | 'writeoff';
      extraPaidAccount?: CashAccountId;
    }
  ) => {
    updateData((prev) => {
      const errand = (prev.errands || []).find((e) => e.id === errandId);
      if (!errand || errand.status === 'completed') return prev;
      const now = Date.now();
      const totalHomeCash = roundMoney(
        (errand.budgetReceived || 0) +
          (errand.extraCashHistory || []).reduce((s, x) => s + x.amount, 0)
      );
      const homeSpent = roundMoney(
        (errand.lines || [])
          .filter((l) => l.paidFrom === 'home_budget')
          .reduce((s, l) => s + l.amount, 0)
      );
      const diff = roundMoney(totalHomeCash - homeSpent);
      const fromWhom = errand.fromWhom?.trim() || (isEn ? 'Home' : 'বাড়ি');
      const errCat = (prev.errandCategories || []).find((c) => c.id === errand.categoryId);
      const dailyCategory = normalizeCategoryId(errCat?.sourceCategoryId || 'others');

      let leftoverAction: ErrandLeftoverAction | undefined;
      let leftoverReturnedAmount: number | undefined;
      let leftoverKeptAmount: number | undefined;
      let returnAccount: CashAccountId | undefined;
      let linkedIncomeId: string | undefined;
      let extraPaidByOwn: number | undefined;
      let extraPaidAccount: CashAccountId | undefined;
      let extraResolution: 'receivable' | 'writeoff' | undefined;
      let linkedDebtTxId: string | undefined;
      let linkedWriteoffExpenseId: string | undefined;

      let nextFriends = [...prev.friends];
      const nextExpenses = [...prev.expenses];
      const nextIncomes = [...prev.incomes];
      const nextDebtTxs = [...prev.debtTransactions];

      if (diff > 0) {
        const action: ErrandLeftoverAction = params.leftoverAction || 'returned_home';
        leftoverAction = action;
        let retAmt = 0;
        let keptAmt = 0;
        if (action === 'kept_own_balance') {
          keptAmt = diff;
        } else if (action === 'split') {
          retAmt = Math.min(diff, Math.max(0, roundMoney(params.leftoverReturnedAmount || 0)));
          keptAmt = Math.max(0, roundMoney(diff - retAmt));
        } else {
          retAmt = diff;
        }
        leftoverReturnedAmount = retAmt;
        leftoverKeptAmount = keptAmt;
        if (keptAmt > 0) {
          const targetAcc = params.returnAccount || prev.settings.lastUsedAccount || 'cash';
          returnAccount = targetAcc;
          linkedIncomeId = generateId();
          nextIncomes.push({
            id: linkedIncomeId,
            amount: keptAmt,
            account: targetAcc,
            date: params.date,
            note: isEn
              ? `${fromWhom} — ${errand.title} leftover`
              : `${fromWhom} থেকে (${errand.title} বেঁচে যাওয়া)`,
            source: 'errand_leftover',
            monthKey: getMonthKeyFromDate(params.date),
            createdAt: now,
            linkedErrandId: errand.id,
            noteMeta: {
              kind: 'errand_leftover_income',
              fromWhom,
              errandTitle: errand.title,
            },
          });
        }
      } else if (diff < 0) {
        const extra = Math.abs(diff);
        extraPaidByOwn = extra;
        extraPaidAccount = params.extraPaidAccount || prev.settings.lastUsedAccount || 'cash';
        extraResolution = params.extraResolution || 'receivable';

        if (extraResolution === 'writeoff') {
          linkedWriteoffExpenseId = generateId();
          nextExpenses.push({
            id: linkedWriteoffExpenseId,
            amount: extra,
            category: dailyCategory,
            account: extraPaidAccount,
            date: params.date,
            note: `${fromWhom} — ${errand.title}`,
            createdAt: now,
            linkedErrandId: errand.id,
            isErrandWriteoff: false,
            noteMeta: {
              kind: 'errand_writeoff',
              partyName: fromWhom,
              errandTitle: errand.title,
            },
          });
        } else {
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
          linkedDebtTxId = generateId();
          nextDebtTxs.push({
            id: linkedDebtTxId,
            friendId: targetFriend.id,
            type: 'gave',
            amount: extra,
            account: extraPaidAccount,
            date: params.date,
            note: `${isEn ? 'Extra Family Errand' : 'ফ্যামিলি কাজের বাড়তি খরচ'}: ${errand.title}`,
            createdAt: now,
            isBazarExtra: true,
            isErrandExtra: true,
            linkedErrandId: errand.id,
            bazarResolutions: [],
            noteMeta: {
              kind: 'errand_extra',
              partyName: fromWhom,
              errandTitle: errand.title,
            },
          });
        }
      }

      const updatedErrand: FamilyErrand = {
        ...errand,
        status: 'completed',
        completedAt: now,
        completedDate: params.date,
        leftoverAction,
        leftoverReturnedAmount,
        leftoverKeptAmount,
        returnAccount,
        linkedIncomeId,
        extraPaidByOwn,
        extraPaidAccount,
        extraResolution,
        linkedDebtTxId,
        linkedWriteoffExpenseId,
      };

      return {
        ...prev,
        friends: nextFriends,
        errands: (prev.errands || []).map((e) => (e.id === errandId ? updatedErrand : e)),
        expenses: nextExpenses,
        incomes: nextIncomes,
        debtTransactions: nextDebtTxs,
        settings: extraPaidAccount || returnAccount
          ? { ...prev.settings, lastUsedAccount: extraPaidAccount || returnAccount! }
          : prev.settings,
      };
    });
    notify(isEn ? 'Errand finished & settled' : 'কাজ সম্পন্ন হয়েছে এবং হিসাব সেভ হয়েছে');
  };

  const handleReopenErrand = (errandId: string) => {
    updateData((prev) => {
      const errand = (prev.errands || []).find((e) => e.id === errandId);
      if (!errand) return prev;
      const linkedDebt = errand.linkedDebtTxId
        ? prev.debtTransactions.find((t) => t.id === errand.linkedDebtTxId)
        : undefined;
      const resolutionExpIds = new Set(
        (linkedDebt?.bazarResolutions || [])
          .map((r) => r.linkedExpenseId)
          .filter((v): v is string => Boolean(v))
      );

      return {
        ...prev,
        errands: (prev.errands || []).map((e) =>
          e.id === errandId
            ? {
                ...e,
                status: 'active',
                completedAt: undefined,
                completedDate: undefined,
                leftoverAction: undefined,
                leftoverReturnedAmount: undefined,
                leftoverKeptAmount: undefined,
                returnAccount: undefined,
                linkedIncomeId: undefined,
                extraPaidByOwn: undefined,
                extraPaidAccount: undefined,
                extraResolution: undefined,
                linkedDebtTxId: undefined,
                linkedWriteoffExpenseId: undefined,
              }
            : e
        ),
        incomes: errand.linkedIncomeId
          ? prev.incomes.filter((i) => i.id !== errand.linkedIncomeId)
          : prev.incomes,
        debtTransactions: errand.linkedDebtTxId
          ? prev.debtTransactions.filter((t) => t.id !== errand.linkedDebtTxId)
          : prev.debtTransactions,
        expenses: prev.expenses.filter(
          (exp) =>
            exp.id !== errand.linkedWriteoffExpenseId &&
            !resolutionExpIds.has(exp.id) &&
            (!errand.linkedDebtTxId || exp.linkedDebtTxId !== errand.linkedDebtTxId)
        ),
      };
    });
    notify(isEn ? 'Errand reopened' : 'কাজ পুনরায় চালু হয়েছে');
  };

  const handleDeleteErrandTemplate = (templateId: string) => {
    updateData((prev) => ({
      ...prev,
      errandTemplates: (prev.errandTemplates || []).filter((t) => t.id !== templateId),
    }));
    notify(isEn ? 'Template deleted' : 'টেমপ্লেট মুছে ফেলা হয়েছে');
  };

  const handleRestoreTrash = (trashId: string) => {
    updateData((prev) => {
      const entry = (prev.trash || []).find((t) => t.id === trashId);
      if (!entry) return prev;
      const existingFriendIds = new Set(prev.friends.map((f) => f.id));
      const existingExpIds = new Set(prev.expenses.map((e) => e.id));
      const existingIncIds = new Set(prev.incomes.map((i) => i.id));
      const existingDebtIds = new Set(prev.debtTransactions.map((d) => d.id));
      const existingErrandIds = new Set((prev.errands || []).map((e) => e.id));

      return {
        ...prev,
        friends: [
          ...prev.friends,
          ...entry.friends.filter((f) => !existingFriendIds.has(f.id)),
        ],
        expenses: [
          ...prev.expenses,
          ...entry.expenses.filter((e) => !existingExpIds.has(e.id)),
        ],
        incomes: [
          ...prev.incomes,
          ...entry.incomes.filter((i) => !existingIncIds.has(i.id)),
        ],
        debtTransactions: [
          ...prev.debtTransactions,
          ...entry.debtTransactions.filter((d) => !existingDebtIds.has(d.id)),
        ],
        errands: [
          ...(prev.errands || []),
          ...(entry.errands || []).filter((e) => !existingErrandIds.has(e.id)),
        ],
        trash: (prev.trash || []).filter((t) => t.id !== trashId),
      };
    });
    notify(isEn ? 'Restored from Trash' : 'ট্র্যাশ থেকে ফিরিয়ে আনা হয়েছে');
  };

  const handleDeleteTrashPermanent = (trashId: string) => {
    updateData((prev) => ({
      ...prev,
      trash: (prev.trash || []).filter((t) => t.id !== trashId),
    }));
    notify(isEn ? 'Deleted permanently' : 'স্থায়ীভাবে মুছে ফেলা হয়েছে');
  };

  const handleEmptyTrash = () => {
    updateData((prev) => ({
      ...prev,
      trash: [],
    }));
    notify(isEn ? 'Trash emptied' : 'ট্র্যাশ খালি করা হয়েছে');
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
  ): boolean => {
    const targetNow = dataRef.current.debtTransactions.find((t) => t.id === debtTxId);
    if (!targetNow || !targetNow.isBazarExtra) return false;
    const summaryNow = getBazarExtraDebtSummary(targetNow);
    const amtNow = Math.min(summaryNow.remaining, roundMoney(params.amount));
    if (!Number.isFinite(amtNow) || amtNow <= 0 || !params.date) return false;

    const resId = generateId();
    const fullySettled = Math.max(0, roundMoney(summaryNow.remaining - amtNow)) === 0;
    const partyName =
      dataRef.current.friends.find((f) => f.id === targetNow.friendId)?.name ||
      (isEn ? 'Home' : 'বাড়ি');

    updateData((prev) => {
      const tx = prev.debtTransactions.find((t) => t.id === debtTxId);
      if (!tx || !tx.isBazarExtra) return prev;
      const summary = getBazarExtraDebtSummary(tx);
      const amt = Math.min(summary.remaining, Math.round(params.amount * 100) / 100);
      if (amt <= 0) return prev;

      const res: BazarDebtResolution = {
        id: resId,
        kind: 'receive',
        amount: amt,
        account: params.account,
        date: params.date,
        note: params.note?.trim() || undefined,
        createdAt: Date.now(),
      };
      const nextResolutions = [...(tx.bazarResolutions || []), res];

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
          ? `Received ${formatTaka(amtNow, { lang })} · ${partyName} (${getAccountLabel(params.account, lang)})`
          : `পাওনা আদায় ${formatTaka(amtNow, { lang })} · ${partyName} (${getAccountLabel(params.account, lang)})`
        : isEn
          ? `Partial received ${formatTaka(amtNow, { lang })} · ${partyName} (${getAccountLabel(params.account, lang)})`
          : `আংশিক আদায় ${formatTaka(amtNow, { lang })} · ${partyName} (${getAccountLabel(params.account, lang)})`,
      () => handleUndoBazarDebtResolution(debtTxId, resId)
    );
    return true;
  };

  const handleWriteOffBazarExtraDebt = (
    debtTxId: string,
    params: { amount: number; date: string; note?: string }
  ): boolean => {
    const targetNow = dataRef.current.debtTransactions.find((t) => t.id === debtTxId);
    if (!targetNow || !targetNow.isBazarExtra) return false;
    const summaryNow = getBazarExtraDebtSummary(targetNow);
    const amtNow = Math.min(summaryNow.remaining, roundMoney(params.amount));
    if (!Number.isFinite(amtNow) || amtNow <= 0 || !params.date) return false;

    const resId = generateId();
    const expId = generateId();
    const fullySettled = Math.max(0, roundMoney(summaryNow.remaining - amtNow)) === 0;
    const partyName =
      dataRef.current.friends.find((f) => f.id === targetNow.friendId)?.name ||
      (isEn ? 'Home' : 'বাড়ি');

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
      const isErrand = Boolean(tx.isErrandExtra);
      const linkedErrand =
        isErrand && tx.linkedErrandId
          ? (prev.errands || []).find((e) => e.id === tx.linkedErrandId)
          : undefined;
      const errCat =
        isErrand && linkedErrand
          ? (prev.errandCategories || []).find((c) => c.id === linkedErrand.categoryId)
          : undefined;
      const resolvedCat = isErrand
        ? normalizeCategoryId(errCat?.sourceCategoryId || 'others')
        : 'groceries';

      const defaultNote = isErrand
        ? `${friendName} — ${
            linkedErrand
              ? `${linkedErrand.title} (${isEn ? 'Written off' : 'ছেড়ে দেওয়া'})`
              : isEn
                ? 'Family errand extra (Written off)'
                : 'ফ্যামিলি কাজের বাড়তি খরচ (ছেড়ে দেওয়া)'
          }`
        : `${friendName} — ${isEn ? 'Bazar extra (Written off)' : 'বাজারের বাড়তি খরচ (ছেড়ে দেওয়া)'}`;

      const writeoffExp: ExpenseEntry = {
        id: expId,
        amount: amt,
        category: resolvedCat,
        account: tx.account || 'cash',
        date: params.date,
        note: params.note?.trim() || defaultNote,
        createdAt: now,
        linkedDebtTxId: debtTxId,
        ...(isErrand
          ? {
              linkedErrandId: tx.linkedErrandId,
              isErrandWriteoff: true,
              noteMeta: {
                kind: 'errand_writeoff' as const,
                partyName: friendName,
                errandTitle: linkedErrand?.title || tx.note,
              },
            }
          : {
              linkedBazarTripId: tx.linkedBazarTripId,
              isBazarWriteoff: true,
              noteMeta: {
                kind: 'bazar_writeoff' as const,
                partyName: friendName,
                origNote: tx.note,
              },
            }),
      };
      const res: BazarDebtResolution = {
        id: resId,
        kind: 'writeoff',
        amount: amt,
        date: params.date,
        note: params.note?.trim() || undefined,
        linkedExpenseId: expId,
        createdAt: now,
      };
      const nextResolutions = [...(tx.bazarResolutions || []), res];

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
          ? `Written off ${formatTaka(amtNow, { lang })} · ${partyName}`
          : `ছেড়ে দেওয়া হয়েছে ${formatTaka(amtNow, { lang })} · ${partyName}`
        : isEn
          ? `Partial write-off ${formatTaka(amtNow, { lang })} · ${partyName}`
          : `আংশিক ছেড়ে দেওয়া হয়েছে ${formatTaka(amtNow, { lang })} · ${partyName}`,
      () => handleUndoBazarDebtResolution(debtTxId, resId)
    );
    return true;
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
  ): SettlementReceiptSummary | null => {
    const currentData = dataRef.current;
    const targetNow = currentData.debtTransactions.find((t) => t.id === debtTxId);
    if (!targetNow) return null;

    const prevRemaining = getCreditRemaining(targetNow);
    const payAmt = Math.min(prevRemaining, roundMoney(params.amount));
    if (!Number.isFinite(payAmt) || payAmt <= 0 || !params.date) return null;

    const friendMapNow = new Map<string, Friend>(currentData.friends.map((f) => [f.id, f]));
    const newRem = Math.max(0, roundMoney(prevRemaining - payAmt));
    const kind = getCreditKind(targetNow, friendMapNow);
    const partyName =
      friendMapNow.get(targetNow.friendId)?.name ||
      (kind === 'store_credit' ? (isEn ? 'Store' : 'দোকান') : isEn ? 'Friend' : 'বন্ধু');
    const settlementId = generateId();
    const receipt: SettlementReceiptSummary = {
      partyName,
      isStore: kind === 'store_credit',
      totalPaid: payAmt,
      account: params.account,
      date: params.date,
      items: [
        {
          debtTxId: targetNow.id,
          date: targetNow.date,
          category: targetNow.expenseCategory || 'others',
          note: targetNow.note || '',
          prevRemaining,
          paidAmount: payAmt,
          newRemaining: newRem,
          settledFull: newRem === 0,
        },
      ],
    };

    updateData((prev) => {
      const tx = prev.debtTransactions.find((t) => t.id === debtTxId);
      if (!tx) return prev;
      const alreadySettled = (tx.settlements || []).reduce((s, st) => s + st.amount, 0);
      const remaining = Math.max(0, Math.round((tx.amount - alreadySettled) * 100) / 100);
      const payAmount = Math.min(remaining, Math.round(params.amount * 100) / 100);
      if (payAmount <= 0) return prev;

      const now = Date.now();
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

    const accLabel = getAccountLabel(params.account, lang);
    notify(
      isEn
        ? `Settled ${formatTaka(payAmt, { lang })} · ${partyName} (${accLabel})`
        : `সেটেল হয়েছে ${formatTaka(payAmt, { lang })} · ${partyName} (${accLabel})`,
      () => handleUndoDebtSettlement(debtTxId, settlementId)
    );
    return receipt;
  };

  const handleSmartSettleBatch = (params: {
    allocations: { debtTxId: string; amount: number }[];
    account: CashAccountId;
    date: string;
  }): SettlementReceiptSummary | null => {
    if (!params.date) return null;
    const validAllocations = params.allocations
      .map((a) => ({ debtTxId: a.debtTxId, amount: roundMoney(a.amount) }))
      .filter((a) => Number.isFinite(a.amount) && a.amount > 0);
    if (validAllocations.length === 0) return null;

    const currentData = dataRef.current;
    const friendMapNow = new Map<string, Friend>(currentData.friends.map((f) => [f.id, f]));
    const receiptItems: SettlementReceiptItem[] = [];
    let partyName = '';
    let isStore = false;

    for (const alloc of validAllocations) {
      const tx = currentData.debtTransactions.find((t) => t.id === alloc.debtTxId);
      if (!tx) continue;
      const prevRem = getCreditRemaining(tx);
      const payAmt = Math.min(prevRem, alloc.amount);
      if (payAmt <= 0) continue;
      const newRem = Math.max(0, roundMoney(prevRem - payAmt));
      if (!partyName) {
        const kind = getCreditKind(tx, friendMapNow);
        isStore = kind === 'store_credit';
        partyName =
          friendMapNow.get(tx.friendId)?.name ||
          (isStore ? (isEn ? 'Store' : 'দোকান') : isEn ? 'Friend' : 'বন্ধু');
      }
      receiptItems.push({
        debtTxId: tx.id,
        date: tx.date,
        category: tx.expenseCategory || 'others',
        note: tx.note || '',
        prevRemaining: prevRem,
        paidAmount: payAmt,
        newRemaining: newRem,
        settledFull: newRem === 0,
      });
    }

    const totalPaid = roundMoney(receiptItems.reduce((s, r) => s + r.paidAmount, 0));
    if (receiptItems.length === 0 || totalPaid <= 0) return null;

    const isMulti = receiptItems.length >= 2;
    const batchId = isMulti ? generateId() : undefined;
    const singleSettlementId = !isMulti ? generateId() : undefined;
    const singleTxId = receiptItems[0].debtTxId;

    updateData((prev) => {
      const allocMap = new Map(validAllocations.map((a) => [a.debtTxId, a.amount]));
      let nextExpenses = [...prev.expenses];
      const now = Date.now();
      let idx = 0;

      const nextDebtTxs = prev.debtTransactions.map((tx) => {
        const reqAmt = allocMap.get(tx.id);
        if (!reqAmt || reqAmt <= 0) return tx;
        const rem = getCreditRemaining(tx);
        const payAmt = Math.min(rem, reqAmt);
        if (payAmt <= 0) return tx;

        const nextSettlements = [
          ...(tx.settlements || []),
          {
            id: singleSettlementId && tx.id === singleTxId ? singleSettlementId : generateId(),
            amount: payAmt,
            account: params.account,
            date: params.date,
            batchId,
            createdAt: now + idx++,
          },
        ];

        const { updatedTx, nextExpenses: reconciled } = reconcileLoanExpenseTxAndSettlements(
          { ...tx, settlements: nextSettlements },
          prev.friends,
          nextExpenses
        );
        nextExpenses = reconciled;
        return updatedTx;
      });

      return {
        ...prev,
        debtTransactions: nextDebtTxs,
        expenses: nextExpenses,
        settings: {
          ...prev.settings,
          lastUsedAccount: params.account,
        },
      };
    });

    const accLabel = getAccountLabel(params.account, lang);
    notify(
      isEn
        ? `Settled ${formatTaka(totalPaid, { lang })} · ${partyName} (${accLabel})`
        : `সেটেল হয়েছে ${formatTaka(totalPaid, { lang })} · ${partyName} (${accLabel})`,
      batchId
        ? () => handleUndoSettlementBatch(batchId)
        : singleSettlementId
          ? () => handleUndoDebtSettlement(singleTxId, singleSettlementId)
          : undefined
    );

    return {
      partyName,
      isStore,
      totalPaid,
      account: params.account,
      date: params.date,
      batchId,
      items: receiptItems,
    };
  };

  const handleUndoSettlementBatch = (batchId: string) => {
    updateData((prev) => {
      let nextExpenses = prev.expenses.filter((e) => e.linkedBatchId !== batchId);
      const nextDebtTxs = prev.debtTransactions.map((tx) => {
        const hasBatch = (tx.settlements || []).some((s) => s.batchId === batchId);
        if (!hasBatch) return tx;
        const removedExpIds = new Set(
          (tx.settlements || [])
            .filter((s) => s.batchId === batchId && s.linkedExpenseId)
            .map((s) => s.linkedExpenseId!)
        );
        nextExpenses = nextExpenses.filter((e) => !removedExpIds.has(e.id));
        const remainingSettlements = (tx.settlements || []).filter(
          (s) => s.batchId !== batchId
        );
        const { updatedTx, nextExpenses: reconciled } =
          reconcileLoanExpenseTxAndSettlements(
            { ...tx, settlements: remainingSettlements },
            prev.friends,
            nextExpenses
          );
        nextExpenses = reconciled;
        return updatedTx;
      });

      return {
        ...prev,
        debtTransactions: nextDebtTxs,
        expenses: nextExpenses,
      };
    });
    notify(
      isEn
        ? 'Batch settlement undone & balance restored'
        : 'গ্রুপ সেটেলমেন্ট বাতিল ও ব্যালেন্স ফেরানো হয়েছে'
    );
  };

  const handleUpdateSingleSettlement = (
    debtTxId: string,
    settlementId: string,
    updates: { amount: number; account: CashAccountId; date: string }
  ) => {
    const cleanAmt = roundMoney(updates.amount);
    if (cleanAmt <= 0) return;

    updateData((prev) => {
      const tx = prev.debtTransactions.find((t) => t.id === debtTxId);
      if (!tx) return prev;
      const otherPaid = (tx.settlements || [])
        .filter((s) => s.id !== settlementId)
        .reduce((sum, s) => sum + s.amount, 0);
      const maxAllowed = Math.max(0.01, roundMoney(tx.amount - otherPaid));
      const clampedAmt = Math.min(maxAllowed, cleanAmt);

      const nextSettlements = (tx.settlements || []).map((s) =>
        s.id === settlementId
          ? {
              ...s,
              amount: clampedAmt,
              account: updates.account,
              date: updates.date,
            }
          : s
      );

      const { updatedTx, nextExpenses } = reconcileLoanExpenseTxAndSettlements(
        { ...tx, settlements: nextSettlements },
        prev.friends,
        prev.expenses
      );

      return {
        ...prev,
        debtTransactions: prev.debtTransactions.map((t) =>
          t.id === debtTxId ? updatedTx : t
        ),
        expenses: nextExpenses,
      };
    });
    notify(isEn ? 'Settlement updated' : 'পরিশোধ আপডেট হয়েছে');
  };

  const handleRepairDataManual = (): DataRepairResult => {
    const snapshot: HisabData = JSON.parse(JSON.stringify(data));
    const res = repairDuplicateData(snapshot);
    if (res.totalFixes > 0) {
      setPreRepairBackup(snapshot);
      setData(res.data);
    }
    setLastRepairResult(res);
    notify(isEn ? res.summaryEn : res.summaryBn);
    return res;
  };

  const handleUndoDataRepair = () => {
    if (!preRepairBackup) return;
    setData(preRepairBackup);
    setPreRepairBackup(null);
    setLastRepairResult(null);
    notify(
      isEn
        ? 'Restored data to pre-repair state'
        : 'ঠিক করার আগের অবস্থায় ফিরিয়ে আনা হয়েছে'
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
    reportPdfState.open ||
    supportOpen ||
    myRealCostOpen ||
    trashOpen;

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
      if (tryPopDialogBackHandler()) {
        return true;
      }
      const overlays = overlaysRef.current;
      if (overlays.trashOpen) {
        setTrashOpen(false);
        return true;
      }
      if (overlays.myRealCostOpen) {
        setMyRealCostOpen(false);
        return true;
      }
      if (overlays.supportOpen) {
        setSupportOpen(false);
        return true;
      }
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
      const hadNestedDialog = hasDialogOnBackStack();
      const overlays = overlaysRef.current;
      const hadOverlay =
        overlays.reportPdfOpen ||
        overlays.reportImageOpen ||
        overlays.searchOpen ||
        overlays.expenseSheetOpen ||
        overlays.moreMenuOpen ||
        overlays.supportOpen ||
        overlays.myRealCostOpen ||
        overlays.trashOpen;
      const handled = stepBack();
      if ((hadOverlay || hadNestedDialog) && handled && hasDialogOnBackStack()) {
        try {
          window.history.pushState({ hisabDialog: true, hisabTab: activeTabRef.current }, '');
        } catch {
          // ignore
        }
      } else if (hadOverlay && handled) {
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
      reportPdfState.open ||
      supportOpen ||
      myRealCostOpen ||
      trashOpen
    ) {
      try {
        window.history.pushState({ hisabOverlay: true, hisabTab: activeTabRef.current }, '');
      } catch {
        // ignore
      }
    }
  }, [
    moreMenuOpen,
    expenseSheetOpen,
    searchOpen,
    reportImageState.open,
    reportPdfState.open,
    supportOpen,
    myRealCostOpen,
    trashOpen,
  ]);

  if (isLocked) {
    return (
      <PinLockScreen
        expectedHash={data.settings.pinHash}
        lang={lang}
        onUnlock={() => setIsLocked(false)}
      />
    );
  }

  return (
    <div
      id="app"
      className="app-shell bg-gradient-to-b from-[#FFF4F9] to-white dark:bg-[#150B14] dark:bg-none text-[#1F2430] dark:text-[#F5EFF4]"
      style={
        {
          '--bottom-nav-offset': isKeyboardOpen
            ? '0px'
            : 'calc(5rem + env(safe-area-inset-bottom, 0px))',
        } as React.CSSProperties
      }
    >
      <header className="shrink-0 z-30 pt-safe transition-colors duration-200 backdrop-blur-md bg-[#FFF4F9]/90 dark:bg-[#150B14]/90 border-b border-[rgba(226,19,110,0.08)] dark:border-white/10">
        <div className="max-w-[480px] w-full mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateToTab('home')}
            style={{ whiteSpace: 'nowrap', lineHeight: 1.4, letterSpacing: 0 }}
            className="text-xl font-black tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 rounded-lg px-1 transition-colors text-[#E2136E] dark:text-[#FF4D94] inline-flex items-center"
          >
            <span>{isEn ? 'Hisab' : 'হিসাব'}</span>
            {hasDueDot && (
              <span
                aria-label={isEn ? 'Due items' : 'বাকি বা মেয়াদোত্তীর্ণ কাজ'}
                className="w-2 h-2 rounded-full bg-[#E2136E] dark:bg-[#FF4D94] ml-1 -translate-y-2 shrink-0"
              />
            )}
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={isEn ? 'Global Search' : 'সার্চ করুন'}
              className="w-10 h-10 rounded-full flex items-center justify-center bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.12)] dark:border-white/10 text-[#1F2430] dark:text-[#F5EFF4] shadow-xs hover:border-[#E2136E]/40 transition-colors"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => handleChangeLanguage(isEn ? 'bn' : 'en')}
              aria-label={isEn ? 'Switch to Bengali' : 'Switch to English'}
              className="w-10 h-10 rounded-full flex items-center justify-center bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.12)] dark:border-white/10 text-[#1F2430] dark:text-[#F5EFF4] text-xs font-extrabold shadow-xs hover:border-[#E2136E]/40 transition-colors"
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
              className="w-10 h-10 rounded-full flex items-center justify-center bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.12)] dark:border-white/10 text-[#1F2430] dark:text-[#F5EFF4] shadow-xs hover:border-[#E2136E]/40 transition-colors"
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
              className={`w-10 h-10 rounded-full flex items-center justify-center border shadow-xs transition-colors ${
                activeTab === 'settings'
                  ? 'bg-[#FCE7F1] dark:bg-[#E2136E]/25 border-[#E2136E]/40 text-[#E2136E] dark:text-[#FF4D94]'
                  : 'bg-white dark:bg-[#211421] border-[rgba(226,19,110,0.12)] dark:border-white/10 text-[#1F2430] dark:text-[#F5EFF4] hover:border-[#E2136E]/40'
              }`}
            >
              <Settings className="w-[18px] h-[18px]" />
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
        <div className="max-w-[480px] w-full mx-auto px-4 pt-3">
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
              onSettleLoanDebt={handleSettleLoanDebt}
              onSmartSettleBatch={handleSmartSettleBatch}
              onUndoSettlementBatch={handleUndoSettlementBatch}
              onUndoDebtSettlement={handleUndoDebtSettlement}
              onUpdateSingleSettlement={handleUpdateSingleSettlement}
              onCopyPreviousMonthBudget={handleCopyPreviousMonthBudget}
              onUpdateUserName={handleUpdateUserName}
              onToggleHideBalances={handleToggleHideBalances}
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
              onSmartSettleBatch={handleSmartSettleBatch}
              onUndoDebtSettlement={handleUndoDebtSettlement}
              onUndoSettlementBatch={handleUndoSettlementBatch}
              onUpdateSingleSettlement={handleUpdateSingleSettlement}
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
            <FamilyExpenseView
              data={data}
              onNavigateTab={navigateToTab}
              onAddBazarItem={handleAddBazarItem}
              onUpdateBazarItem={handleUpdateBazarItem}
              onMoveBazarItemShop={handleMoveBazarItemShop}
              onDeleteBazarItem={handleDeleteBazarItem}
              onMarkBazarItemBought={handleMarkBazarItemBought}
              onGroupPayBazarShop={handleGroupPayBazarShop}
              onUnmarkBazarItemBought={handleUnmarkBazarItemBought}
              onToggleBazarFavorite={handleToggleBazarFavorite}
              onSaveBazarBudget={handleSaveBazarBudget}
              onFinishBazarTrip={handleFinishBazarTrip}
              onDeleteFinishedBazarTrip={handleDeleteFinishedBazarTrip}
              onSaveBazarTemplate={handleSaveBazarTemplate}
              onLoadBazarTemplate={handleLoadBazarTemplate}
              onDeleteBazarTemplate={handleDeleteBazarTemplate}
              onSaveBazarCustomNode={handleSaveBazarCustomNode}
              onRenameBazarNode={handleRenameBazarNode}
              onToggleHideBazarNode={handleToggleHideBazarNode}
              onCreateErrand={handleCreateErrand}
              onUpdateErrand={handleUpdateErrand}
              onDeleteErrand={handleDeleteErrand}
              onAddErrandExtraCash={handleAddErrandExtraCash}
              onSaveErrandSpendingLine={handleSaveErrandSpendingLine}
              onDeleteErrandSpendingLine={handleDeleteErrandSpendingLine}
              onFinishErrand={handleFinishErrand}
              onReopenErrand={handleReopenErrand}
              onDeleteErrandTemplate={handleDeleteErrandTemplate}
              onCreateErrandCategory={handleCreateErrandCategory}
              onOpenReportImage={() =>
                setReportImageState({ open: true, kind: 'family' })
              }
              onOpenReportPdf={() =>
                setReportPdfState({ open: true, kind: 'family' })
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
              onSmartSettleBatch={handleSmartSettleBatch}
              onUndoDebtSettlement={handleUndoDebtSettlement}
              onUndoSettlementBatch={handleUndoSettlementBatch}
              onUpdateSingleSettlement={handleUpdateSingleSettlement}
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
              onToggleCloseMonth={handleToggleCloseMonth}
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
              onToggleBudgetCarryForward={handleToggleBudgetCarryForward}
              onChangeLanguage={handleChangeLanguage}
              onUpdatePin={handleUpdatePin}
              onUpdateLowBalanceSettings={handleUpdateLowBalanceSettings}
              onUpdateReminderSettings={handleUpdateReminderSettings}
              onUpdateReportPageUrl={handleUpdateReportPageUrl}
              onUpdateUserName={handleUpdateUserName}
              onSaveTemplate={handleSaveTemplate}
              onDeleteTemplate={handleDeleteTemplate}
              onCreateCustomCategory={handleCreateCustomCategory}
              onDeleteCustomCategory={handleDeleteCustomCategory}
              onCreateErrandCategory={handleCreateErrandCategory}
              onDeleteErrandCategory={handleDeleteErrandCategory}
              onImportDailyToErrandCategories={handleImportDailyToErrandCategories}
              onFixErrandCategoryDuplicates={handleFixErrandCategoryDuplicates}
              onUndoErrandCategoryMerge={handleUndoErrandCategoryMerge}
              hasErrandMergeBackup={Boolean(preErrandMergeBackupJson)}
              lastErrandMergeResult={lastErrandMergeResult}
              onRepairData={handleRepairDataManual}
              onUndoDataRepair={handleUndoDataRepair}
              hasRepairBackup={Boolean(preRepairBackup)}
              lastRepairResult={lastRepairResult}
              onRestoreData={(restored) => {
                setData({
                  ...restored,
                  settings: {
                    ...restored.settings,
                    lastBackupDate: getTodayISO(),
                  },
                });
                setSelectedMonth(getCurrentMonthKey());
              }}
              onBackupExported={() => {
                updateData((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    lastBackupDate: getTodayISO(),
                  },
                }));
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

      <QuickExpenseSheet
        isOpen={expenseSheetOpen}
        lang={lang}
        defaultAccount={data.settings.lastUsedAccount || 'cash'}
        balances={accountBalances}
        friends={data.friends}
        bazarShopNames={Array.from(
          new Set(
            [
              ...(data.bazarList || []).map((b) => b.shopName?.trim() || ''),
              ...(data.bazarPurchaseLog || []).map((r) => r.shopName?.trim() || ''),
            ].filter(Boolean)
          )
        )}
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
        trashCount={validTrash.length}
        onSelectPage={(page) => navigateToTab(page)}
        onOpenMyRealCost={() => {
          setMoreMenuOpen(false);
          setMyRealCostOpen(true);
        }}
        onOpenTrash={() => {
          setMoreMenuOpen(false);
          setTrashOpen(true);
        }}
        onOpenSupport={() => {
          setMoreMenuOpen(false);
          setSupportOpen(true);
        }}
        onClose={() => setMoreMenuOpen(false)}
      />

      <SupportModal
        isOpen={supportOpen}
        lang={lang}
        onClose={() => setSupportOpen(false)}
      />

      <MyRealCostModal
        isOpen={myRealCostOpen}
        data={data}
        lang={lang}
        initialMonthKey={selectedMonth}
        onClose={() => setMyRealCostOpen(false)}
      />

      <TrashModal
        isOpen={trashOpen}
        trash={validTrash}
        lang={lang}
        onRestore={handleRestoreTrash}
        onDeletePermanent={handleDeleteTrashPermanent}
        onEmptyTrash={handleEmptyTrash}
        onClose={() => setTrashOpen(false)}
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
              : 'calc(5.25rem + env(safe-area-inset-bottom, 0px))',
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

      <UnifiedSettleModal
        state={settleState}
        dispatch={settleDispatch}
        debtTransactions={data.debtTransactions}
        friends={data.friends}
        customCategories={data.customCategories}
        balances={accountBalances}
        defaultAccount={data.settings.lastUsedAccount}
        lang={lang}
        onConfirmSingle={handleSettleLoanDebt}
        onConfirmBatch={handleSmartSettleBatch}
      />

      {closedMonthPrompt?.isOpen && (
        <div
          className="fixed modal-above-nav z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-[20px] bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.12)] p-5 shadow-2xl space-y-3.5 animate-wallet-in">
            <div className="flex items-center gap-2.5 text-[#E8590C] dark:text-[#FB923C]">
              <div className="w-9 h-9 rounded-full bg-[#E8590C]/15 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-[#1F2430] dark:text-[#F5EFF4]">
                {closedMonthPrompt.title}
              </h3>
            </div>
            <p className="text-xs text-[#7A8190] dark:text-slate-300 leading-relaxed">
              {closedMonthPrompt.message}
            </p>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setClosedMonthPrompt(null)}
                className="flex-1 min-h-[44px] wallet-btn-secondary text-xs"
              >
                {isEn ? 'Cancel' : 'বাতিল'}
              </button>
              <button
                type="button"
                onClick={closedMonthPrompt.onConfirm}
                className="flex-1 min-h-[44px] rounded-[14px] bg-[#E8590C] hover:bg-[#D94E04] text-xs font-bold text-white shadow-xs transition-colors"
              >
                {isEn ? 'Yes, Proceed' : 'হ্যাঁ, বদলান'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

}
