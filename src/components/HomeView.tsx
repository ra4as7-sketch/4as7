import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Flame,
  History,
  Landmark,
  Plus,
  ShoppingBasket,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AccountId,
  CashAccountId,
  CategoryGroupId,
  ExpenseCategory,
  ExpenseEntry,
  ExpenseTemplate,
  HisabData,
  IncomeEntry,
  LoanEntry,
  LoanRepayment,
  SavingsGoal,
  SavingsTransaction,
  TabId,
  TransferEntry,
} from '../types';
import {
  ACCOUNT_DOT_BG,
  CASH_ACCOUNTS,
  computeAccountBalances,
  computeLoanTotals,
  computeMonthBudgetProgress,
  computeNoSpendStats,
  computeUnsettledLoanDebtsTotal,
  daysBetween,
  formatBengaliDate,
  formatBengaliMonthYear,
  formatDigits,
  formatPercent,
  formatTaka,
  getAccountLabel,
  getBazarExtraDebtSummary,
  getCategoryLabel,
  getCurrentMonthKey,
  getDaysInMonth,
  getDebtTxRemaining,
  getMonthKeyFromDate,
  getNextMonthKey,
  getPrevMonthKey,
  getTodayISO,
  parseNumericInput,
} from '../utils/bengali';
import {
  getIncomeSourceLabel,
  INCOME_SOURCES,
  PRIMARY_BUDGET_CATEGORY_IDS,
} from '../utils/categories';
import { AccountSelector } from './AccountSelector';
import { AccountHistoryModal } from './AccountHistoryModal';
import { CategoryIcon } from './CategoryIcon';
import {
  ExpensesNavigationFilters,
  HomeDailyExpensesCard,
} from './HomeDailyExpensesCard';
import { LoansModal } from './LoansModal';
import { MonthEndSummaryModal } from './MonthEndSummaryModal';
import { SavingsGoalsSection } from './SavingsGoalsSection';

interface HomeViewProps {
  data: HisabData;
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  onOpenQuickAdd: () => void;
  onEditExpense: (entry: ExpenseEntry) => void;
  onDeleteExpenseWithUndo: (entry: ExpenseEntry) => void;
  onToggleDailyCardExpanded: () => void;
  onUseTemplate: (tpl: ExpenseTemplate) => void;
  onSaveTemplate: (
    tpl: Omit<ExpenseTemplate, 'id' | 'createdAt'>,
    editId?: string
  ) => void;
  onDeleteTemplate: (id: string) => void;
  onCreateCustomCategory: (input: {
    nameBn: string;
    nameEn: string;
    groupId: CategoryGroupId;
  }) => string;
  onNavigateTab: (tab: TabId) => void;
  onNavigateExpensesWithFilter: (filters: ExpensesNavigationFilters) => void;
  onUpdateMonthBudget: (
    monthKey: string,
    budget: number,
    categoryBudgets: Record<ExpenseCategory, number>
  ) => void;
  onAddIncome: (entry: Omit<IncomeEntry, 'id' | 'createdAt'>) => void;
  onDeleteIncome: (id: string) => void;
  onSaveOpeningBalances: (balances: Record<CashAccountId, number>) => void;
  onAddTransfer: (transfer: Omit<TransferEntry, 'id' | 'createdAt'>) => void;
  onDeleteTransfer: (id: string) => void;
  onSaveLoan: (loan: Omit<LoanEntry, 'id' | 'createdAt'>, editId?: string) => void;
  onDeleteLoan: (loanId: string) => void;
  onSaveLoanRepayment: (
    repayment: Omit<LoanRepayment, 'id' | 'createdAt' | 'linkedExpenseId'>,
    editId?: string
  ) => void;
  onDeleteLoanRepayment: (repaymentId: string) => void;
  onSaveSavingsGoal: (goal: Omit<SavingsGoal, 'id' | 'createdAt'>, editId?: string) => void;
  onDeleteSavingsGoal: (goalId: string) => void;
  onAddSavingsTransaction: (tx: Omit<SavingsTransaction, 'id' | 'createdAt'>) => void;
  onDeleteSavingsTransaction: (txId: string) => void;
  onChooseSampleData: () => void;
  onDismissOnboarding: () => void;
  onNotify: (msg: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  data,
  selectedMonth,
  onChangeMonth,
  onOpenQuickAdd,
  onEditExpense,
  onDeleteExpenseWithUndo,
  onToggleDailyCardExpanded,
  onUseTemplate,
  onSaveTemplate,
  onDeleteTemplate,
  onCreateCustomCategory,
  onNavigateTab,
  onNavigateExpensesWithFilter,
  onUpdateMonthBudget,
  onAddIncome,
  onDeleteIncome,
  onSaveOpeningBalances,
  onAddTransfer,
  onDeleteTransfer,
  onSaveLoan,
  onDeleteLoan,
  onSaveLoanRepayment,
  onDeleteLoanRepayment,
  onSaveSavingsGoal,
  onDeleteSavingsGoal,
  onAddSavingsTransaction,
  onDeleteSavingsTransaction,
  onChooseSampleData,
  onDismissOnboarding,
  onNotify,
}) => {
  const lang = data.settings.language;
  const isEn = lang === 'en';
  const today = getTodayISO();
  const currentMonth = getCurrentMonthKey();
  const nextMonth = getNextMonthKey(currentMonth);
  const isCurrentMonth = selectedMonth === currentMonth;
  const countExpensesInBudget = Boolean(data.settings.countExpensesInBudget);

  const balances = useMemo(() => computeAccountBalances(data), [data]);
  const totalAccountBalance = balances.bkash + balances.bank + balances.cash;
  const loanStats = useMemo(() => computeLoanTotals(data), [data]);
  const unsettledLoanDebts = useMemo(() => computeUnsettledLoanDebtsTotal(data), [data]);
  const totalCombinedLoanOutstanding =
    Math.round((loanStats.totalOutstanding + unsettledLoanDebts) * 100) / 100;
  const noSpendStats = useMemo(() => computeNoSpendStats(data, today), [data, today]);

  const lowBalanceWarnings = useMemo(() => {
    const warnings: string[] = [];
    const minTotal = data.settings.lowBalanceTotal || 0;
    if (minTotal > 0 && totalAccountBalance < minTotal) {
      warnings.push(
        isEn
          ? `Total available balance (${formatTaka(totalAccountBalance, { lang })}) is below ${formatTaka(minTotal, { lang })}`
          : `মোট ব্যালেন্স (${formatTaka(totalAccountBalance, { lang })}) নির্ধারিত সীমা ${formatTaka(minTotal, { lang })}-এর নিচে`
      );
    }
    for (const acc of CASH_ACCOUNTS) {
      const minAcc = data.settings.lowBalanceByAccount?.[acc] || 0;
      if (minAcc > 0 && balances[acc] < minAcc) {
        warnings.push(
          isEn
            ? `${getAccountLabel(acc, lang)} (${formatTaka(balances[acc], { lang })}) is below ${formatTaka(minAcc, { lang })}`
            : `${getAccountLabel(acc, lang)} ব্যালেন্স (${formatTaka(balances[acc], { lang })}) সীমা ${formatTaka(minAcc, { lang })}-এর নিচে`
        );
      }
    }
    return warnings;
  }, [data.settings.lowBalanceTotal, data.settings.lowBalanceByAccount, totalAccountBalance, balances, isEn, lang]);

  const isMonthEndWindow = useMemo(() => {
    if (!isCurrentMonth) return true;
    const totalDays = getDaysInMonth(currentMonth);
    const curDay = Number(today.slice(8, 10));
    return curDay >= totalDays - 1;
  }, [isCurrentMonth, currentMonth, today]);

  const activeLoans = useMemo(
    () => loanStats.summaries.filter((s) => s.remaining > 0),
    [loanStats.summaries]
  );

  const nearestLoanDue = useMemo(() => {
    const withDue = activeLoans
      .filter((s) => Boolean(s.loan.dueDate))
      .sort((a, b) => (a.loan.dueDate || '').localeCompare(b.loan.dueDate || ''));
    if (withDue.length === 0) return null;
    const first = withDue[0];
    const dueDate = first.loan.dueDate!;
    const isOverdue = dueDate < today;
    const isDueToday = dueDate === today;
    const daysLeft = isOverdue ? daysBetween(dueDate, today) : daysBetween(today, dueDate);
    return { loan: first.loan, remaining: first.remaining, dueDate, isOverdue, isDueToday, daysLeft };
  }, [activeLoans, today]);

  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [showOpeningModal, setShowOpeningModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const [loansModalState, setLoansModalState] = useState<{
    open: boolean;
    mode: 'list' | 'add_loan' | 'repay';
  }>({ open: false, mode: 'list' });
  const [historyModalState, setHistoryModalState] = useState<{
    open: boolean;
    account: AccountId | 'all';
  }>({ open: false, account: 'all' });

  const budgetCatIds = useMemo(
    () => [...PRIMARY_BUDGET_CATEGORY_IDS, ...data.customCategories.map((c) => c.id)],
    [data.customCategories]
  );

  // Budget state
  const monthRecord = data.months[selectedMonth] || {
    budget: 0,
    categoryBudgets: {},
  };
  const [budgetInput, setBudgetInput] = useState('');
  const [catInputs, setCatInputs] = useState<Record<string, string>>({});
  const [budgetError, setBudgetError] = useState('');

  // Income state
  const [incomeAmount, setIncomeAmount] = useState('');
  const [incomeAccount, setIncomeAccount] = useState<CashAccountId>(
    data.settings.lastUsedAccount || 'cash'
  );
  const [incomeSource, setIncomeSource] = useState('pocket_money');
  const [customIncomeSource, setCustomIncomeSource] = useState('');
  const [incomeDate, setIncomeDate] = useState(today);
  const [incomeNote, setIncomeNote] = useState('');
  const [incomeError, setIncomeError] = useState('');

  // Opening balance state
  const [openingInputs, setOpeningInputs] = useState<Record<CashAccountId, string>>({
    bkash: '',
    bank: '',
    cash: '',
  });
  const [openingError, setOpeningError] = useState('');

  // Transfer state
  const [transferFrom, setTransferFrom] = useState<CashAccountId>('bkash');
  const [transferTo, setTransferTo] = useState<CashAccountId>('cash');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDate, setTransferDate] = useState(today);
  const [transferNote, setTransferNote] = useState('');
  const [transferError, setTransferError] = useState('');

  const monthIncomes = useMemo(
    () =>
      data.incomes
        .filter((inc) => inc.monthKey === selectedMonth || getMonthKeyFromDate(inc.date) === selectedMonth)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [data.incomes, selectedMonth]
  );

  const monthExpenses = useMemo(
    () =>
      data.expenses
        .filter((exp) => getMonthKeyFromDate(exp.date) === selectedMonth)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [data.expenses, selectedMonth]
  );

  const totalSpent = useMemo(
    () => monthExpenses.reduce((sum, e) => sum + e.amount, 0),
    [monthExpenses]
  );

  const budgetProgress = useMemo(
    () => computeMonthBudgetProgress(data, selectedMonth),
    [data, selectedMonth]
  );

  const pendingUpcomingTotal = useMemo(
    () =>
      data.upcoming
        .filter(
          (u) =>
            !u.completed &&
            (isCurrentMonth ? u.monthKey <= selectedMonth : u.monthKey === selectedMonth)
        )
        .reduce((sum, u) => sum + u.amount, 0),
    [data.upcoming, selectedMonth, isCurrentMonth]
  );

  const debtTotals = useMemo(() => {
    const netByFriend: Record<string, number> = {};
    const friendNameMap = new Map(data.friends.map((f) => [f.id, f.name]));
    for (const f of data.friends) {
      netByFriend[f.id] = 0;
    }
    let bazarExtraReceivable = 0;
    const bazarExtraNames = new Set<string>();
    for (const tx of data.debtTransactions) {
      if (!(tx.friendId in netByFriend)) netByFriend[tx.friendId] = 0;
      if (tx.isLoanExpense) {
        netByFriend[tx.friendId] -= getDebtTxRemaining(tx);
      } else if (tx.isBazarExtra) {
        const rem = getBazarExtraDebtSummary(tx).remaining;
        netByFriend[tx.friendId] += rem;
        if (rem > 0) {
          bazarExtraReceivable = Math.round((bazarExtraReceivable + rem) * 100) / 100;
          bazarExtraNames.add(friendNameMap.get(tx.friendId) || (isEn ? 'Home' : 'বাড়ি'));
        }
      } else if (tx.type === 'gave' || tx.type === 'repayment_paid') {
        netByFriend[tx.friendId] += tx.amount;
      } else {
        netByFriend[tx.friendId] -= tx.amount;
      }
    }
    let willReceive = 0;
    let willPay = 0;
    for (const net of Object.values(netByFriend)) {
      if (net > 0) willReceive += net;
      else if (net < 0) willPay += Math.abs(net);
    }
    return {
      willReceive,
      willPay,
      bazarExtraReceivable,
      bazarExtraLabel: Array.from(bazarExtraNames)[0] || (isEn ? 'Home' : 'বাড়ি'),
    };
  }, [data.friends, data.debtTransactions, isEn]);

  const isBrandEmpty =
    !data.settings.onboardingDismissed &&
    data.expenses.length === 0 &&
    data.incomes.length === 0 &&
    monthRecord.budget === 0 &&
    data.friends.length === 0 &&
    (data.loans?.length || 0) === 0 &&
    totalAccountBalance === 0;

  const loadBudgetEditorForMonth = (targetMonth: string) => {
    const rec = data.months[targetMonth] || { budget: 0, categoryBudgets: {} };
    setBudgetInput(rec.budget > 0 ? String(rec.budget) : '');
    const nextCats: Record<string, string> = {};
    for (const cat of budgetCatIds) {
      const v = rec.categoryBudgets[cat] || 0;
      nextCats[cat] = v > 0 ? String(v) : '';
    }
    setCatInputs(nextCats);
    setBudgetError('');
  };

  const openBudgetEditor = () => {
    loadBudgetEditorForMonth(selectedMonth);
    setShowBudgetModal(true);
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMain = budgetInput.trim() === '' ? 0 : parseNumericInput(budgetInput);
    if (!Number.isFinite(parsedMain) || parsedMain < 0) {
      setBudgetError(
        isEn
          ? 'Please enter a valid non-negative budget'
          : 'সঠিক বাজেট পরিমাণ লিখুন (ঋণাত্মক হতে পারবে না)'
      );
      return;
    }
    const nextCats: Record<string, number> = { ...monthRecord.categoryBudgets };
    for (const cat of budgetCatIds) {
      const raw = (catInputs[cat] || '').trim();
      if (raw === '') {
        nextCats[cat] = 0;
      } else {
        const val = parseNumericInput(raw);
        if (!Number.isFinite(val) || val < 0) {
          setBudgetError(
            isEn
              ? `Invalid budget for ${getCategoryLabel(cat, lang, data.customCategories)}`
              : `${getCategoryLabel(cat, lang, data.customCategories)} ক্যাটাগরির বাজেট সঠিক নয়`
          );
          return;
        }
        nextCats[cat] = Math.round(val);
      }
    }
    onUpdateMonthBudget(selectedMonth, Math.round(parsedMain), nextCats);
    setShowBudgetModal(false);
  };

  const openIncomeEditor = () => {
    setIncomeAmount('');
    setIncomeAccount(data.settings.lastUsedAccount || 'cash');
    setIncomeSource('pocket_money');
    setCustomIncomeSource('');
    setIncomeDate(isCurrentMonth ? today : `${selectedMonth}-01`);
    setIncomeNote('');
    setIncomeError('');
    setShowIncomeModal(true);
  };

  const handleSaveIncome = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseNumericInput(incomeAmount);
    if (!Number.isFinite(num) || num <= 0) {
      setIncomeError(isEn ? 'Please enter a positive amount' : 'সঠিক ধনাত্মক টাকার পরিমাণ লিখুন');
      return;
    }
    if (!incomeDate) {
      setIncomeError(isEn ? 'Please select a date' : 'তারিখ দিন');
      return;
    }
    const resolvedSource =
      incomeSource === '__custom__'
        ? customIncomeSource.trim() || 'others'
        : incomeSource;
    onAddIncome({
      amount: Math.round(num * 100) / 100,
      account: incomeAccount,
      date: incomeDate,
      source: resolvedSource,
      note:
        incomeNote.trim() ||
        getIncomeSourceLabel(resolvedSource, lang),
      monthKey: getMonthKeyFromDate(incomeDate),
    });
    setShowIncomeModal(false);
  };

  const openOpeningEditor = () => {
    setOpeningInputs({
      bkash: data.openingBalances.bkash > 0 ? String(data.openingBalances.bkash) : '',
      bank: data.openingBalances.bank > 0 ? String(data.openingBalances.bank) : '',
      cash: data.openingBalances.cash > 0 ? String(data.openingBalances.cash) : '',
    });
    setOpeningError('');
    setShowOpeningModal(true);
  };

  const handleSaveOpening = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<CashAccountId, number> = { bkash: 0, bank: 0, cash: 0 };
    for (const acc of CASH_ACCOUNTS) {
      const raw = openingInputs[acc].trim();
      if (raw === '') {
        next[acc] = 0;
      } else {
        const val = parseNumericInput(raw);
        if (!Number.isFinite(val) || val < 0) {
          setOpeningError(
            isEn
              ? `Invalid opening balance for ${getAccountLabel(acc, lang)}`
              : `${getAccountLabel(acc, lang)}-এর শুরুর ব্যালেন্স সঠিক নয়`
          );
          return;
        }
        next[acc] = Math.round(val * 100) / 100;
      }
    }
    onSaveOpeningBalances(next);
    setShowOpeningModal(false);
  };

  const openTransferModal = () => {
    setTransferFrom('bkash');
    setTransferTo('cash');
    setTransferAmount('');
    setTransferDate(today);
    setTransferNote('');
    setTransferError('');
    setShowTransferModal(true);
  };

  const parsedTransferAmount = parseNumericInput(transferAmount);
  const transferExceedsSource =
    Number.isFinite(parsedTransferAmount) &&
    parsedTransferAmount > 0 &&
    parsedTransferAmount > balances[transferFrom];

  const handleSaveTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (transferFrom === transferTo) {
      setTransferError(
        isEn
          ? 'Source and destination accounts must be different'
          : 'উৎস ও গন্তব্য অ্যাকাউন্ট ভিন্ন হতে হবে'
      );
      return;
    }
    if (!Number.isFinite(parsedTransferAmount) || parsedTransferAmount <= 0) {
      setTransferError(isEn ? 'Enter a valid positive amount' : 'সঠিক ধনাত্মক টাকার পরিমাণ লিখুন');
      return;
    }
    if (!transferDate) {
      setTransferError(isEn ? 'Select a date' : 'তারিখ নির্বাচন করুন');
      return;
    }
    onAddTransfer({
      fromAccount: transferFrom,
      toAccount: transferTo,
      amount: Math.round(parsedTransferAmount * 100) / 100,
      date: transferDate,
      note: transferNote.trim(),
    });
    setShowTransferModal(false);
  };

  const [isBalanceHidden, setIsBalanceHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem('hisab_hide_balance') === 'true';
    } catch {
      return false;
    }
  });

  const toggleBalanceHidden = () => {
    setIsBalanceHidden((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('hisab_hide_balance', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const currentHour = new Date().getHours();
  const greeting = isEn
    ? currentHour < 12
      ? 'Good morning'
      : currentHour < 17
        ? 'Good afternoon'
        : 'Good evening'
    : currentHour < 12
      ? 'শুভ সকাল'
      : currentHour < 17
        ? 'শুভ দুপুর'
        : currentHour < 20
          ? 'শুভ সন্ধ্যা'
          : 'শুভ রাত্রি';

  const recentTransactions = useMemo(() => {
    type TxItem = {
      id: string;
      type: 'expense' | 'income' | 'transfer';
      date: string;
      createdAt: number;
      amount: number;
      title: string;
      subtitle: string;
      category?: ExpenseCategory;
      expenseRef?: ExpenseEntry;
    };

    const list: TxItem[] = [];

    for (const exp of data.expenses) {
      list.push({
        id: exp.id,
        type: 'expense',
        date: exp.date,
        createdAt: exp.createdAt,
        amount: exp.amount,
        title: getCategoryLabel(exp.category, lang, data.customCategories),
        subtitle: [
          exp.note,
          getAccountLabel(exp.account || 'cash', lang),
          formatBengaliDate(exp.date, true, lang),
        ]
          .filter(Boolean)
          .join(' · '),
        category: exp.category,
        expenseRef: exp,
      });
    }

    for (const inc of data.incomes) {
      const srcLabel = inc.source ? getIncomeSourceLabel(inc.source, lang) : isEn ? 'Income' : 'আয়';
      list.push({
        id: inc.id,
        type: 'income',
        date: inc.date,
        createdAt: inc.createdAt,
        amount: inc.amount,
        title: srcLabel,
        subtitle: [
          inc.note,
          getAccountLabel(inc.account || 'cash', lang),
          formatBengaliDate(inc.date, true, lang),
        ]
          .filter(Boolean)
          .join(' · '),
      });
    }

    for (const tr of data.transfers) {
      list.push({
        id: tr.id,
        type: 'transfer',
        date: tr.date,
        createdAt: tr.createdAt,
        amount: tr.amount,
        title: isEn ? 'Transfer' : 'ট্রান্সফার',
        subtitle: [
          `${getAccountLabel(tr.fromAccount, lang)} → ${getAccountLabel(tr.toAccount, lang)}`,
          tr.note,
          formatBengaliDate(tr.date, true, lang),
        ]
          .filter(Boolean)
          .join(' · '),
      });
    }

    list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    return list.slice(0, 5);
  }, [data.expenses, data.incomes, data.transfers, lang, data.customCategories, isEn]);

  return (
    <div className="space-y-4 sm:space-y-5 pb-6">
      {/* 1. Pink Gradient Header with rounded bottom corners (radius 28px) */}
      <section className="-mx-3 sm:-mx-4 -mt-4 bg-gradient-to-br from-[#E2136E] to-[#FF4D94] text-white px-4 sm:px-6 pt-4 pb-16 rounded-b-[28px] shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-pink-100/90 tracking-wide">{greeting}</p>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
              {isEn ? 'Personal Wallet' : 'ব্যক্তিগত হিসাব'}
            </h1>
          </div>

          {/* Month Selector Pill */}
          <div className="flex items-center gap-1 bg-white/20 backdrop-blur-xs border border-white/25 rounded-full p-1 text-white shadow-xs">
            <button
              type="button"
              onClick={() => onChangeMonth(getPrevMonthKey(selectedMonth))}
              aria-label={isEn ? 'Previous month' : 'আগের মাস'}
              className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-white/20 active:bg-white/30 text-white transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs sm:text-sm font-bold whitespace-nowrap">
              {formatBengaliMonthYear(selectedMonth, lang)}
            </span>
            <button
              type="button"
              onClick={() => onChangeMonth(getNextMonthKey(selectedMonth))}
              aria-label={isEn ? 'Next month' : 'পরের মাস'}
              disabled={selectedMonth >= nextMonth}
              className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-white/20 active:bg-white/30 text-white transition-colors disabled:opacity-35 disabled:pointer-events-none"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!isCurrentMonth && (
          <div className="mt-2.5 flex justify-end">
            <button
              type="button"
              onClick={() => onChangeMonth(currentMonth)}
              className="text-[11px] font-bold bg-white/25 hover:bg-white/35 active:bg-white/45 px-3 py-1 rounded-full text-white backdrop-blur-xs transition-colors"
            >
              {isEn ? 'Back to Current Month' : 'চলতি মাসে ফিরুন'}
            </button>
          </div>
        )}
      </section>

      {/* 2. Overlapping Large White Balance Card */}
      <section className="relative z-10 -mt-12 rounded-[18px] bg-white dark:bg-[#1C1923] p-4 sm:p-5 border border-[#ECECF1] dark:border-[#2A2536] shadow-[0_4px_16px_rgba(226,19,110,0.08)] space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#7A8190] dark:text-[#9CA3AF]">
              {isEn ? 'Total Balance' : 'মোট ব্যালেন্স'}
            </span>
            <button
              type="button"
              onClick={toggleBalanceHidden}
              aria-label={
                isBalanceHidden
                  ? isEn
                    ? 'Show balance'
                    : 'ব্যালেন্স দেখুন'
                  : isEn
                    ? 'Hide balance'
                    : 'ব্যালেন্স লুকান'
              }
              className="p-1 rounded-full text-[#7A8190] dark:text-[#9CA3AF] hover:text-[#E2136E] dark:hover:text-[#FF4D94] transition-colors"
            >
              {isBalanceHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setHistoryModalState({ open: true, account: 'all' })}
              className="min-h-[32px] px-2.5 rounded-lg border border-[#ECECF1] dark:border-[#2A2536] bg-[#F6F6F8] dark:bg-[#121018] text-[11px] font-bold text-[#1F2430] dark:text-[#F1EEF5] hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5 text-[#E2136E] dark:text-[#FF4D94]" />
              <span>{isEn ? 'History' : 'ইতিহাস'}</span>
            </button>
            <button
              type="button"
              onClick={openOpeningEditor}
              className="min-h-[32px] px-2.5 rounded-lg border border-[#ECECF1] dark:border-[#2A2536] bg-[#F6F6F8] dark:bg-[#121018] text-[11px] font-bold text-[#1F2430] dark:text-[#F1EEF5] hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {isEn ? 'Opening' : 'শুরু'}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('accounts')}
          className="block text-left group focus:outline-none"
        >
          <div
            className={`text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums transition-colors ${
              totalAccountBalance < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-[#1F2430] dark:text-[#F1EEF5] group-hover:text-[#E2136E] dark:group-hover:text-[#FF4D94]'
            }`}
          >
            {isBalanceHidden ? '৳ ••••••' : formatTaka(totalAccountBalance, { lang })}
          </div>
        </button>

        {/* Three small account chips (bKash, Bank, হাতে নগদ) each in its own tinted color */}
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5 pt-1 border-t border-[#ECECF1] dark:border-[#2A2536]">
          {/* bKash */}
          <button
            type="button"
            onClick={() => onNavigateTab('accounts')}
            className="p-2 sm:p-2.5 rounded-xl bg-[#FDE7F1] dark:bg-[#E2136E]/18 border border-[#E2136E]/25 text-left transition-all hover:scale-[1.02] active:scale-[0.98] min-h-[64px] flex flex-col justify-between"
          >
            <div className="flex items-center gap-1 min-w-0">
              <Smartphone className="w-3.5 h-3.5 text-[#E2136E] dark:text-[#FF4D94] shrink-0" />
              <span className="text-[11px] sm:text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] truncate">
                {isEn ? 'bKash' : 'বিকাশ'}
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums truncate">
              {isBalanceHidden ? '••••' : formatTaka(balances.bkash, { lang })}
            </p>
          </button>

          {/* Bank */}
          <button
            type="button"
            onClick={() => onNavigateTab('accounts')}
            className="p-2 sm:p-2.5 rounded-xl bg-[#E0F2FE] dark:bg-[#0284C7]/18 border border-[#0284C7]/25 text-left transition-all hover:scale-[1.02] active:scale-[0.98] min-h-[64px] flex flex-col justify-between"
          >
            <div className="flex items-center gap-1 min-w-0">
              <Landmark className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
              <span className="text-[11px] sm:text-xs font-bold text-[#0284C7] dark:text-[#38BDF8] truncate">
                {isEn ? 'Bank' : 'ব্যাংক'}
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums truncate">
              {isBalanceHidden ? '••••' : formatTaka(balances.bank, { lang })}
            </p>
          </button>

          {/* Cash */}
          <button
            type="button"
            onClick={() => onNavigateTab('accounts')}
            className="p-2 sm:p-2.5 rounded-xl bg-[#E8F7F0] dark:bg-[#1FA971]/18 border border-[#1FA971]/25 text-left transition-all hover:scale-[1.02] active:scale-[0.98] min-h-[64px] flex flex-col justify-between"
          >
            <div className="flex items-center gap-1 min-w-0">
              <Wallet className="w-3.5 h-3.5 text-[#1FA971] dark:text-[#34D399] shrink-0" />
              <span className="text-[11px] sm:text-xs font-bold text-[#1FA971] dark:text-[#34D399] truncate">
                {isEn ? 'Cash' : 'হাতে নগদ'}
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums truncate">
              {isBalanceHidden ? '••••' : formatTaka(balances.cash, { lang })}
            </p>
          </button>
        </div>
      </section>

      {/* 3. Services Grid (4 columns, round tinted icon buttons with short Bengali labels) */}
      <section className="rounded-[18px] bg-white dark:bg-[#1C1923] p-4 border border-[#ECECF1] dark:border-[#2A2536] shadow-[0_4px_16px_rgba(226,19,110,0.06)]">
        <div className="grid grid-cols-4 gap-y-3.5 gap-x-2">
          {/* খরচ যোগ */}
          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="flex flex-col items-center justify-center gap-1.5 p-1 group active:scale-95 transition-transform"
          >
            <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center bg-[#FDE7F1] dark:bg-[#E2136E]/20 text-[#E2136E] dark:text-[#FF4D94] shadow-xs group-hover:scale-105 transition-transform">
              <Plus className="w-5 h-5" />
            </div>
            <span className="text-[11px] sm:text-xs font-bold text-center text-[#1F2430] dark:text-[#F1EEF5] leading-tight line-clamp-1">
              {isEn ? 'Add Expense' : 'খরচ যোগ'}
            </span>
          </button>

          {/* আয় যোগ */}
          <button
            type="button"
            onClick={openIncomeEditor}
            className="flex flex-col items-center justify-center gap-1.5 p-1 group active:scale-95 transition-transform"
          >
            <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center bg-[#E8F7F0] dark:bg-[#1FA971]/20 text-[#1FA971] dark:text-[#34D399] shadow-xs group-hover:scale-105 transition-transform">
              <ArrowDownLeft className="w-5 h-5" />
            </div>
            <span className="text-[11px] sm:text-xs font-bold text-center text-[#1F2430] dark:text-[#F1EEF5] leading-tight line-clamp-1">
              {isEn ? 'Add Income' : 'আয় যোগ'}
            </span>
          </button>

          {/* ট্রান্সফার */}
          <button
            type="button"
            onClick={openTransferModal}
            className="flex flex-col items-center justify-center gap-1.5 p-1 group active:scale-95 transition-transform"
          >
            <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center bg-[#E0F2FE] dark:bg-[#0284C7]/20 text-[#0284C7] dark:text-[#38BDF8] shadow-xs group-hover:scale-105 transition-transform">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <span className="text-[11px] sm:text-xs font-bold text-center text-[#1F2430] dark:text-[#F1EEF5] leading-tight line-clamp-1">
              {isEn ? 'Transfer' : 'ট্রান্সফার'}
            </span>
          </button>

          {/* বাজার */}
          <button
            type="button"
            onClick={() => onNavigateTab('bazar')}
            className="flex flex-col items-center justify-center gap-1.5 p-1 group active:scale-95 transition-transform"
          >
            <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center bg-[#FEF3C7] dark:bg-[#F5A524]/20 text-[#D97706] dark:text-[#FBBF24] shadow-xs group-hover:scale-105 transition-transform">
              <ShoppingBasket className="w-5 h-5" />
            </div>
            <span className="text-[11px] sm:text-xs font-bold text-center text-[#1F2430] dark:text-[#F1EEF5] leading-tight line-clamp-1">
              {isEn ? 'Bazar' : 'বাজার'}
            </span>
          </button>

          {/* আপকামিং */}
          <button
            type="button"
            onClick={() => onNavigateTab('upcoming')}
            className="flex flex-col items-center justify-center gap-1.5 p-1 group active:scale-95 transition-transform"
          >
            <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center bg-[#EDE9FE] dark:bg-[#7C5CFC]/20 text-[#7C5CFC] dark:text-[#A78BFA] shadow-xs group-hover:scale-105 transition-transform">
              <CalendarClock className="w-5 h-5" />
            </div>
            <span className="text-[11px] sm:text-xs font-bold text-center text-[#1F2430] dark:text-[#F1EEF5] leading-tight line-clamp-1">
              {isEn ? 'Upcoming' : 'আপকামিং'}
            </span>
          </button>

          {/* দেনা-পাওনা */}
          <button
            type="button"
            onClick={() => onNavigateTab('debts')}
            className="flex flex-col items-center justify-center gap-1.5 p-1 group active:scale-95 transition-transform"
          >
            <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center bg-[#FCE7F3] dark:bg-[#E2136E]/15 text-[#BE185D] dark:text-[#F472B6] shadow-xs group-hover:scale-105 transition-transform">
              <CreditCard className="w-5 h-5" />
            </div>
            <span className="text-[11px] sm:text-xs font-bold text-center text-[#1F2430] dark:text-[#F1EEF5] leading-tight line-clamp-1">
              {isEn ? 'Debts' : 'দেনা-পাওনা'}
            </span>
          </button>

          {/* রিপোর্ট */}
          <button
            type="button"
            onClick={() => onNavigateTab('reports')}
            className="flex flex-col items-center justify-center gap-1.5 p-1 group active:scale-95 transition-transform"
          >
            <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center bg-[#CFFAFE] dark:bg-[#0891B2]/20 text-[#0891B2] dark:text-[#22D3EE] shadow-xs group-hover:scale-105 transition-transform">
              <BarChart3 className="w-5 h-5" />
            </div>
            <span className="text-[11px] sm:text-xs font-bold text-center text-[#1F2430] dark:text-[#F1EEF5] leading-tight line-clamp-1">
              {isEn ? 'Reports' : 'রিপোর্ট'}
            </span>
          </button>

          {/* সঞ্চয় লক্ষ্য */}
          <button
            type="button"
            onClick={() => onNavigateTab('savings')}
            className="flex flex-col items-center justify-center gap-1.5 p-1 group active:scale-95 transition-transform"
          >
            <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center bg-[#FDE7F1] dark:bg-[#E2136E]/20 text-[#E2136E] dark:text-[#FF4D94] shadow-xs group-hover:scale-105 transition-transform">
              <Sparkles className="w-5 h-5" />
            </div>
            <span className="text-[11px] sm:text-xs font-bold text-center text-[#1F2430] dark:text-[#F1EEF5] leading-tight line-clamp-1">
              {isEn ? 'Savings' : 'সঞ্চয় লক্ষ্য'}
            </span>
          </button>
        </div>
      </section>

      {/* 4. "আমি পাব / আমি দেব" as two tinted cards (receivable #1FA971, payable #E8590C) */}
      <div className="grid grid-cols-2 gap-3">
        {/* Receivable */}
        <button
          type="button"
          onClick={() => onNavigateTab('debts')}
          className="p-3.5 sm:p-4 rounded-[18px] bg-[#E8F7F0] dark:bg-[#1FA971]/15 border border-[#1FA971]/30 text-left transition-all hover:scale-[1.01] active:scale-[0.99] shadow-xs"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#1FA971] dark:text-[#34D399]">
            <ArrowDownLeft className="w-4 h-4 shrink-0" />
            <span>{isEn ? 'I will receive' : 'আমি পাব'}</span>
          </div>
          <p className="mt-1 text-lg sm:text-xl font-extrabold text-[#1FA971] dark:text-[#34D399] tabular-nums">
            {formatTaka(debtTotals.willReceive, { lang })}
          </p>
          {debtTotals.bazarExtraReceivable > 0 && (
            <p className="mt-0.5 text-[11px] text-[#1FA971]/80 dark:text-[#34D399]/80 truncate tabular-nums">
              {isEn
                ? `incl. ${debtTotals.bazarExtraLabel} ${formatTaka(debtTotals.bazarExtraReceivable, { lang })}`
                : `(${debtTotals.bazarExtraLabel} ${formatTaka(debtTotals.bazarExtraReceivable, { lang })})`}
            </p>
          )}
        </button>

        {/* Payable */}
        <button
          type="button"
          onClick={() => onNavigateTab('debts')}
          className="p-3.5 sm:p-4 rounded-[18px] bg-[#FDF1EA] dark:bg-[#E8590C]/15 border border-[#E8590C]/30 text-left transition-all hover:scale-[1.01] active:scale-[0.99] shadow-xs"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#E8590C] dark:text-[#FB923C]">
            <ArrowUpRight className="w-4 h-4 shrink-0" />
            <span>{isEn ? 'I will pay' : 'আমি দেব'}</span>
          </div>
          <p className="mt-1 text-lg sm:text-xl font-extrabold text-[#E8590C] dark:text-[#FB923C] tabular-nums">
            {formatTaka(debtTotals.willPay, { lang })}
          </p>
        </button>
      </div>

      {/* Separate Loan Card (Liability) */}
      {(totalCombinedLoanOutstanding > 0 || (data.loans && data.loans.length > 0)) && (
        <section className="rounded-[18px] bg-[#FAF5FF] dark:bg-[#7C5CFC]/12 border border-[#7C5CFC]/25 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => setLoansModalState({ open: true, mode: 'list' })}
              className="text-left min-w-0 flex-1"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#7C5CFC] dark:text-[#A78BFA]">
                <CreditCard className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Total Loan' : 'মোট ঋণ'}</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#7C5CFC]/15 text-[#7C5CFC] dark:text-[#A78BFA]">
                  {isEn ? 'Liability' : 'দায়'}
                </span>
              </div>
              <p className="mt-1 text-2xl font-extrabold text-[#7C5CFC] dark:text-[#A78BFA] tabular-nums">
                {formatTaka(totalCombinedLoanOutstanding, { lang })}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setLoansModalState({ open: true, mode: 'list' })}
              className="min-h-[34px] px-2.5 rounded-lg text-xs font-bold text-[#7C5CFC] dark:text-[#A78BFA] hover:bg-[#7C5CFC]/10 whitespace-nowrap"
            >
              {isEn ? 'Manage' : 'বিস্তারিত'}
            </button>
          </div>

          {unsettledLoanDebts > 0 && (
            <div className="rounded-xl bg-white/80 dark:bg-[#1C1923]/80 px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <span className="text-[#7C5CFC] dark:text-[#A78BFA] font-medium truncate">
                {isEn ? 'Unsettled expense loans' : 'বাকি ঋণ (খরচের ধার)'}:{' '}
                <strong className="tabular-nums">{formatTaka(unsettledLoanDebts, { lang })}</strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('debts')}
                className="font-bold text-[#7C5CFC] dark:text-[#A78BFA] hover:underline whitespace-nowrap shrink-0"
              >
                {isEn ? 'Settle →' : 'সেটেল →'}
              </button>
            </div>
          )}

          {nearestLoanDue && (
            <div
              className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                nearestLoanDue.isOverdue
                  ? 'bg-red-600/15 text-red-800 dark:text-red-200'
                  : 'bg-white/70 dark:bg-[#1C1923]/70 text-[#7C5CFC] dark:text-[#A78BFA]'
              }`}
            >
              <span className="flex items-center gap-1.5 truncate font-medium">
                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {nearestLoanDue.loan.lenderName} ·{' '}
                  {nearestLoanDue.isOverdue
                    ? isEn
                      ? `Overdue (${formatDigits(nearestLoanDue.daysLeft, lang)}d)`
                      : `${formatDigits(nearestLoanDue.daysLeft, lang)} দিন পার`
                    : nearestLoanDue.isDueToday
                      ? isEn
                        ? 'Due today'
                        : 'আজ শেষ তারিখ'
                      : formatBengaliDate(nearestLoanDue.dueDate, false, lang)}
                </span>
              </span>
              <span className="font-bold tabular-nums shrink-0">
                {formatTaka(nearestLoanDue.remaining, { lang })}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-xs text-[#7C5CFC]/80 dark:text-[#A78BFA]/80 tabular-nums">
              {activeLoans.length > 0
                ? isEn
                  ? `${formatDigits(activeLoans.length, lang)} active loan(s)`
                  : `চলমান ঋণ: ${formatDigits(activeLoans.length, lang)}টি`
                : isEn
                  ? 'Not included in balance'
                  : 'মূল ব্যালেন্সে যুক্ত নয়'}
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              {loanStats.totalOutstanding > 0 && (
                <button
                  type="button"
                  onClick={() => setLoansModalState({ open: true, mode: 'repay' })}
                  className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-[#1C1923] border border-[#7C5CFC]/30 text-xs font-bold text-[#7C5CFC] dark:text-[#A78BFA] hover:bg-[#7C5CFC]/10 whitespace-nowrap"
                >
                  {isEn ? 'Repay' : 'পরিশোধ'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setLoansModalState({ open: true, mode: 'add_loan' })}
                className="min-h-[34px] px-2.5 rounded-lg bg-[#7C5CFC] hover:bg-[#6846EB] text-xs font-bold text-white whitespace-nowrap"
              >
                {isEn ? '+ Loan' : '+ ঋণ'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Low Balance Warning Banner */}
      {lowBalanceWarnings.length > 0 && (
        <div
          role="alert"
          className="rounded-[18px] bg-amber-500/12 dark:bg-amber-950/30 border border-amber-500/35 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold">{isEn ? 'Low Balance Alert' : 'কম ব্যালেন্স সতর্কতা'}</p>
            {lowBalanceWarnings.map((w, idx) => (
              <p key={idx}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {/* Optional First-Launch Prompt */}
      {isBrandEmpty && (
        <section className="rounded-[18px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] p-4 sm:p-5 space-y-3 shadow-xs">
          <h2 className="text-base font-bold text-[#1F2430] dark:text-[#F1EEF5]">
            {isEn ? 'Welcome to Hisab' : 'হিসাব-এ স্বাগতম'}
          </h2>
          <p className="text-sm text-[#7A8190] dark:text-[#9CA3AF]">
            {isEn
              ? 'Set your opening account balances to get started, or load sample data to explore all features.'
              : 'শুরু করতে আপনার অ্যাকাউন্টগুলোর বর্তমান ব্যালেন্স লিখুন, অথবা সব ফিচার দেখতে নমুনা ডাটা লোড করুন।'}
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={openOpeningEditor}
              className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-sm font-bold text-white transition-opacity hover:opacity-95"
            >
              {isEn ? 'Set Account Balances' : 'শুরুর ব্যালেন্স সেট করুন'}
            </button>
            <button
              type="button"
              onClick={onChooseSampleData}
              className="min-h-[44px] px-4 rounded-xl border border-[#ECECF1] dark:border-[#2A2536] text-sm font-medium text-[#1F2430] dark:text-[#F1EEF5] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {isEn ? 'Try Sample Data' : 'নমুনা ডাটা দিয়ে দেখুন'}
            </button>
            <button
              type="button"
              onClick={onDismissOnboarding}
              className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] hover:text-[#1F2430] dark:hover:text-[#F1EEF5]"
            >
              {isEn ? 'Start Empty' : 'খালি রাখুন'}
            </button>
          </div>
        </section>
      )}

      {/* Monthly Budget Card */}
      <section className="rounded-[18px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] p-4 sm:p-5 space-y-3 shadow-[0_4px_16px_rgba(226,19,110,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
              {isEn ? 'Monthly Budget' : 'মাসিক বাজেট'} · {formatBengaliMonthYear(selectedMonth, lang)}
            </h2>
            <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF] truncate">
              {countExpensesInBudget
                ? isEn
                  ? 'Counting all daily expenses in this month'
                  : 'সব দৈনিক খরচ বাজেটে ধরা হচ্ছে'
                : isEn
                  ? 'Counting ticked estimated expenses only'
                  : 'শুধু টিক দেওয়া সম্ভাব্য খরচ হিসাব হচ্ছে'}
            </p>
          </div>
          <button
            type="button"
            onClick={openBudgetEditor}
            className="min-h-[36px] px-2.5 rounded-lg border border-[#ECECF1] dark:border-[#2A2536] bg-[#F6F6F8] dark:bg-[#121018] flex items-center gap-1 text-xs font-bold text-[#1F2430] dark:text-[#F1EEF5] hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#E2136E] dark:text-[#FF4D94]" />
            <span>{budgetProgress.budget > 0 ? (isEn ? 'Edit' : 'পরিবর্তন') : isEn ? 'Set' : 'সেট'}</span>
          </button>
        </div>

        {budgetProgress.budget === 0 ? (
          <div className="space-y-2 py-1">
            <p className="text-xs text-[#7A8190] dark:text-[#9CA3AF]">
              {isEn
                ? 'Set a monthly budget to track estimated plans and actual spending.'
                : 'সম্ভাব্য ও আসল খরচের সাথে তুলনা করতে এই মাসের বাজেট সেট করুন।'}
            </p>
            {(budgetProgress.estimatedTotal > 0 || budgetProgress.actualSpent > 0) && (
              <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                <span className="text-[#7A8190] dark:text-[#9CA3AF]">
                  {isEn ? 'Estimated:' : 'সম্ভাব্য মোট:'}{' '}
                  <strong className="text-[#1F2430] dark:text-[#F1EEF5]">
                    {formatTaka(budgetProgress.estimatedTotal, { lang })}
                  </strong>
                </span>
                <span className="text-[#7A8190] dark:text-[#9CA3AF]">
                  {isEn ? 'Actual:' : 'আসল খরচ:'}{' '}
                  <strong className="text-[#E8590C] dark:text-[#FB923C]">
                    {formatTaka(budgetProgress.actualSpent, { lang })}
                  </strong>
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
              <div className="p-2.5 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
                <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF]">
                  {isEn ? 'Budget' : 'বাজেট'}
                </p>
                <p className="font-extrabold text-[#1F2430] dark:text-[#F1EEF5] mt-0.5">
                  {formatTaka(budgetProgress.budget, { lang })}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
                <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF]">
                  {isEn ? 'Estimated Total' : 'সম্ভাব্য মোট'}
                </p>
                <p
                  className={`font-extrabold mt-0.5 ${
                    budgetProgress.estimatedOverBudget > 0
                      ? 'text-[#F5A524]'
                      : 'text-[#1F2430] dark:text-[#F1EEF5]'
                  }`}
                >
                  {formatTaka(budgetProgress.estimatedTotal, { lang })}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
                <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF]">
                  {isEn ? 'Actual Spent' : 'আসল খরচ'}
                </p>
                <p
                  className={`font-extrabold mt-0.5 ${
                    budgetProgress.actualOverBudget > 0
                      ? 'text-[#E8590C] dark:text-[#FB923C]'
                      : 'text-[#E8590C]'
                  }`}
                >
                  {formatTaka(budgetProgress.actualSpent, { lang })}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
                <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF]">
                  {isEn ? 'Remaining Budget' : 'বাকি বাজেট'}
                </p>
                <p
                  className={`font-extrabold mt-0.5 ${
                    budgetProgress.remainingBudget < 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-[#1FA971] dark:text-[#34D399]'
                  }`}
                >
                  {formatTaka(budgetProgress.remainingBudget, { lang })}
                </p>
              </div>
            </div>

            {/* Progress Bar for Actual Spent with Vertical Marker for Estimated */}
            <div className="pt-1 pb-0.5">
              <div className="relative h-3 w-full">
                <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      budgetProgress.actualPercent > 100
                        ? 'bg-[#E8590C]'
                        : budgetProgress.actualPercent >= 80
                          ? 'bg-[#F5A524]'
                          : 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94]'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(0, budgetProgress.actualPercent))}%`,
                    }}
                  />
                </div>
                {budgetProgress.estimatedTotal > 0 && (
                  <div
                    title={
                      isEn
                        ? `Estimated: ${formatTaka(budgetProgress.estimatedTotal, { lang })}`
                        : `সম্ভাব্য মোট: ${formatTaka(budgetProgress.estimatedTotal, { lang })}`
                    }
                    style={{
                      left: `calc(${Math.min(99, Math.max(1, budgetProgress.estimatedPercent))}% - 1px)`,
                    }}
                    className="absolute -top-1 w-[2.5px] h-5 rounded-full bg-[#F5A524] ring-1 ring-white dark:ring-[#1C1923]"
                  />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7A8190] dark:text-[#9CA3AF] tabular-nums">
              <span>
                {isEn ? 'Actual:' : 'আসল:'} {formatPercent(budgetProgress.actualPercent, lang)}
              </span>
              {budgetProgress.estimatedTotal > 0 && (
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block w-0.5 h-3 bg-[#F5A524] rounded-full" />
                  {isEn ? 'Est. marker:' : 'সম্ভাব্য চিহ্ন:'}{' '}
                  {formatPercent(budgetProgress.estimatedPercent, lang)}
                </span>
              )}
            </div>

            {budgetProgress.estimatedOverBudget > 0 && (
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-500/12 border border-amber-500/25 rounded-xl px-3 py-1.5 flex items-center gap-1.5 tabular-nums">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  {isEn
                    ? `Estimated expenses exceed budget by ${formatTaka(budgetProgress.estimatedOverBudget, { lang })}`
                    : `সম্ভাব্য খরচ বাজেটের চেয়ে ${formatTaka(budgetProgress.estimatedOverBudget, { lang })} বেশি`}
                </span>
              </p>
            )}

            {budgetProgress.actualOverBudget > 0 && (
              <p className="text-xs font-semibold text-red-700 dark:text-red-300 bg-red-500/12 border border-red-500/25 rounded-xl px-3 py-1.5 flex items-center gap-1.5 tabular-nums">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                <span>
                  {isEn
                    ? `Budget exceeded by ${formatTaka(budgetProgress.actualOverBudget, { lang })}`
                    : `বাজেট ছাড়িয়ে গেছে ${formatTaka(budgetProgress.actualOverBudget, { lang })}`}
                </span>
              </p>
            )}
          </div>
        )}
      </section>

      {/* Daily Expenses Card (Collapsible, Placed Below Cash Balance Cards) */}
      <HomeDailyExpensesCard
        data={data}
        expanded={Boolean(data.settings.dailyCardExpanded)}
        onToggleExpand={onToggleDailyCardExpanded}
        onEditExpense={onEditExpense}
        onDeleteExpenseWithUndo={onDeleteExpenseWithUndo}
        onOpenQuickAdd={onOpenQuickAdd}
        onUseTemplate={onUseTemplate}
        onSaveTemplate={onSaveTemplate}
        onDeleteTemplate={onDeleteTemplate}
        onCreateCustomCategory={onCreateCustomCategory}
        onViewAllWithFilters={onNavigateExpensesWithFilter}
        onOpenLoanExpensesSection={() =>
          onNavigateExpensesWithFilter({ section: 'loan' })
        }
      />

      {/* No-Spend Streak & Month-End Summary Prompt Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <section className="wallet-card px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#1FA971]/12 text-[#1FA971] dark:text-[#34D399] flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isEn ? 'No-Spend Streak' : 'খরচ ছাড়া দিন'}
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums truncate">
                {isEn
                  ? `${formatDigits(noSpendStats.currentStreak, lang)} day(s) · Best ${formatDigits(noSpendStats.bestStreak, lang)}d`
                  : `টানা ${formatDigits(noSpendStats.currentStreak, lang)} দিন · সর্বোচ্চ ${formatDigits(noSpendStats.bestStreak, lang)} দিন`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('reports')}
            className="min-h-[36px] px-2.5 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] hover:underline whitespace-nowrap shrink-0"
          >
            {isEn ? 'Calendar' : 'ক্যালেন্ডার'}
          </button>
        </section>

        {isMonthEndWindow && (
          <section className="rounded-[18px] bg-[#FDE7F1] dark:bg-[#E2136E]/15 border border-[#E2136E]/25 px-4 py-3.5 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#E2136E] to-[#FF4D94] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#B80F5A] dark:text-[#FF4D94] truncate">
                  {isEn ? 'Month-End Summary Ready' : 'মাস শেষের সারসংক্ষেপ তৈরি'}
                </p>
                <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF] truncate">
                  {formatBengaliMonthYear(selectedMonth, lang)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSummaryModalOpen(true)}
              className="min-h-[38px] px-3.5 rounded-[12px] bg-gradient-to-r from-[#E2136E] to-[#FF4D94] hover:brightness-105 text-xs font-bold text-white whitespace-nowrap shrink-0 shadow-xs"
            >
              {isEn ? 'View' : 'দেখুন'}
            </button>
          </section>
        )}
      </div>

      {/* Category Budgets (if limits configured) */}
      {budgetProgress.categoryProgressList.length > 0 && (
        <section className="rounded-[18px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] p-4 space-y-3 shadow-[0_4px_16px_rgba(226,19,110,0.06)]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
              {isEn ? 'Category Budgets' : 'ক্যাটাগরি বাজেট সীমা'}
            </h2>
            <button
              type="button"
              onClick={openBudgetEditor}
              className="min-h-[36px] px-2 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] hover:underline"
            >
              {isEn ? 'Edit Limits' : 'সীমা পরিবর্তন'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {budgetProgress.categoryProgressList.map(
              ({ categoryId, limit, estimated, actual, percent, estimatedPercent }) => {
                const isOver = percent > 100;
                const isWarn = !isOver && percent >= 80;
                const estOver = estimated > limit;
                return (
                  <div
                    key={categoryId}
                    className="space-y-1.5 p-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <CategoryIcon
                          categoryId={categoryId}
                          customCategories={data.customCategories}
                          className="w-3.5 h-3.5 shrink-0"
                        />
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {getCategoryLabel(categoryId, lang, data.customCategories)}
                        </span>
                        {isOver && (
                          <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold whitespace-nowrap">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {isEn ? 'Exceeded' : 'অতিক্রম'}
                          </span>
                        )}
                        {isWarn && (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold whitespace-nowrap">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {formatPercent(percent, lang)}
                          </span>
                        )}
                      </div>
                      <span className="text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {formatTaka(actual, { lang })} / {formatTaka(limit, { lang })}
                      </span>
                    </div>

                    <div className="relative h-2 w-full">
                      <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isOver
                              ? 'bg-[#E8590C] dark:bg-[#FB923C]'
                              : isWarn
                                ? 'bg-[#F5A524]'
                                : 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94]'
                          }`}
                          style={{ width: `${Math.min(100, percent)}%` }}
                        />
                      </div>
                      {estimated > 0 && (
                        <div
                          style={{
                            left: `calc(${Math.min(99, Math.max(1, estimatedPercent))}% - 1px)`,
                          }}
                          className="absolute -top-0.5 w-[2px] h-3 rounded-full bg-amber-600 dark:bg-amber-400"
                        />
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      <span>
                        {isEn ? 'Est:' : 'সম্ভাব্য:'}{' '}
                        <strong
                          className={
                            estOver
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }
                        >
                          {formatTaka(estimated, { lang })}
                        </strong>
                      </span>
                      <span>
                        {isEn ? 'Actual:' : 'আসল:'}{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {formatTaka(actual, { lang })}
                        </strong>
                      </span>
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </section>
      )}

      {/* "সাম্প্রতিক লেনদেন" (last 5 transactions) */}
      <section className="rounded-[18px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] p-4 sm:p-5 shadow-[0_4px_16px_rgba(226,19,110,0.06)] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
            {isEn ? 'Recent Transactions' : 'সাম্প্রতিক লেনদেন'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('expenses')}
            className="min-h-[36px] px-2 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] hover:underline"
          >
            {isEn ? 'View All →' : 'সব দেখুন →'}
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <p className="text-xs text-[#7A8190] dark:text-[#9CA3AF] py-3 text-center">
            {isEn ? 'No recent transactions found.' : 'কোনো সাম্প্রতিক লেনদেন নেই।'}
          </p>
        ) : (
          <div className="divide-y divide-[#ECECF1] dark:divide-[#2A2536]">
            {recentTransactions.map((tx) => {
              const isExp = tx.type === 'expense';
              const isInc = tx.type === 'income';
              return (
                <div
                  key={tx.id}
                  onClick={() => {
                    if (tx.expenseRef) {
                      onEditExpense(tx.expenseRef);
                    }
                  }}
                  className={`py-2.5 flex items-center justify-between gap-3 ${
                    tx.expenseRef ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-xl px-1' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                        isExp
                          ? 'bg-[#FDF1EA] dark:bg-[#E8590C]/18 text-[#E8590C]'
                          : isInc
                            ? 'bg-[#E8F7F0] dark:bg-[#1FA971]/18 text-[#1FA971]'
                            : 'bg-[#E0F2FE] dark:bg-[#0284C7]/18 text-[#0284C7]'
                      }`}
                    >
                      {isExp && tx.category ? (
                        <CategoryIcon
                          categoryId={tx.category}
                          customCategories={data.customCategories}
                          className="w-4 h-4 text-[#E8590C]"
                        />
                      ) : isInc ? (
                        <ArrowDownLeft className="w-4 h-4 text-[#1FA971]" />
                      ) : (
                        <ArrowLeftRight className="w-4 h-4 text-[#0284C7]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                        {tx.title}
                      </p>
                      <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF] truncate">
                        {tx.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs sm:text-sm font-extrabold tabular-nums ${
                        isExp
                          ? 'text-[#E8590C] dark:text-[#FB923C]'
                          : isInc
                            ? 'text-[#1FA971] dark:text-[#34D399]'
                            : 'text-[#0284C7] dark:text-[#38BDF8]'
                      }`}
                    >
                      {isExp ? '-' : isInc ? '+' : '⇄ '}
                      {formatTaka(tx.amount, { lang })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom 2-column Feed: Compact Savings Goals + Pocket Money & Income */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <SavingsGoalsSection
          data={data}
          variant="compact"
          onSaveGoal={onSaveSavingsGoal}
          onDeleteGoal={onDeleteSavingsGoal}
          onAddSavingsTransaction={onAddSavingsTransaction}
          onDeleteSavingsTransaction={onDeleteSavingsTransaction}
        />

        <section className="rounded-[18px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
              {isEn ? 'Pocket Money & Income' : 'হাতখরচ ও অতিরিক্ত আয়'}
            </h2>
            <button
              type="button"
              onClick={openIncomeEditor}
              className="min-h-[36px] px-2 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] hover:underline"
            >
              {isEn ? '+ Add' : '+ যোগ করুন'}
            </button>
          </div>

          {monthIncomes.length === 0 ? (
            <p className="text-sm text-[#7A8190] dark:text-[#9CA3AF] py-4 text-center">
              {isEn
                ? 'No pocket money or extra income added this month.'
                : 'এই মাসে কোনো অতিরিক্ত আয় বা হাতখরচ যোগ করা হয়নি।'}
            </p>
          ) : (
            <div className="divide-y divide-[#ECECF1] dark:divide-[#2A2536]">
              {monthIncomes.map((inc) => {
                const isDebtLinked = Boolean(
                  inc.linkedDebtTxId ||
                    inc.source === 'debt_return' ||
                    inc.source === 'দেনা ফেরত'
                );
                const sourceLabel = inc.source ? getIncomeSourceLabel(inc.source, lang) : null;
                return (
                  <div key={inc.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                          {inc.note}
                        </p>
                        {isDebtLinked && (
                          <span className="text-[11px] font-semibold text-[#7C5CFC] dark:text-[#A78BFA] shrink-0">
                            · {isEn ? 'Debt' : 'দেনা'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#7A8190] dark:text-[#9CA3AF]">
                        {sourceLabel ? `${sourceLabel} · ` : ''}
                        {getAccountLabel(inc.account || 'cash', lang)} ·{' '}
                        {formatBengaliDate(inc.date, true, lang)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-sm font-extrabold text-[#1FA971] dark:text-[#34D399] tabular-nums">
                        +{formatTaka(inc.amount, { lang })}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteIncome(inc.id)}
                        aria-label={isEn ? 'Delete income' : 'আয় মুছুন'}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Budget Modal */}
      {showBudgetModal && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Set Monthly Budget' : 'মাসিক বাজেট সেট করুন'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
                {formatBengaliMonthYear(selectedMonth, lang)} — {isEn ? 'Budget' : 'বাজেট'}
              </h3>
              <button
                type="button"
                onClick={() => setShowBudgetModal(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBudget} className="space-y-4">
              {/* Quick switch between Current Month & Next Month inside Budget Modal */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
                <button
                  type="button"
                  onClick={() => {
                    onChangeMonth(currentMonth);
                    loadBudgetEditorForMonth(currentMonth);
                  }}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                    selectedMonth === currentMonth
                      ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white shadow-xs'
                      : 'text-[#7A8190] dark:text-[#9CA3AF]'
                  }`}
                >
                  {isEn ? 'This Month' : 'চলতি মাস'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeMonth(nextMonth);
                    loadBudgetEditorForMonth(nextMonth);
                  }}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                    selectedMonth === nextMonth
                      ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white shadow-xs'
                      : 'text-[#7A8190] dark:text-[#9CA3AF]'
                  }`}
                >
                  {isEn ? 'Next Month' : 'আগামী মাস'}
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1.5">
                  {isEn ? 'Monthly Total Budget (৳)' : 'মাসিক মোট বাজেট (৳)'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  placeholder={isEn ? 'e.g. 15000' : 'যেমন: ১৫০০০'}
                  value={budgetInput}
                  onChange={(e) => {
                    setBudgetInput(e.target.value);
                    setBudgetError('');
                  }}
                  className="w-full min-h-[52px] px-3.5 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-xl font-extrabold text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E] tabular-nums"
                />
                {budgetProgress.estimatedTotal > 0 && (
                  <p className="mt-1 text-[11px] text-[#7A8190] dark:text-[#9CA3AF] tabular-nums">
                    {isEn
                      ? `Planned estimated total: ${formatTaka(budgetProgress.estimatedTotal, { lang })}`
                      : `সম্ভাব্য খরচের মোট পরিকল্পনা: ${formatTaka(budgetProgress.estimatedTotal, { lang })}`}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-[#ECECF1] dark:border-[#2A2536] space-y-2.5">
                <p className="text-xs font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                  {isEn ? 'Category Limits (optional)' : 'ক্যাটাগরি অনুযায়ী সীমা (ঐচ্ছিক)'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {budgetCatIds.map((cat) => {
                    const catStats = budgetProgress.byCategory[cat];
                    return (
                      <div key={cat}>
                        <label className="block text-xs text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                          {getCategoryLabel(cat, lang, data.customCategories)} (৳)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder={isEn ? 'No limit' : 'সীমা নেই'}
                          value={catInputs[cat] || ''}
                          onChange={(e) => {
                            setCatInputs((prev) => ({ ...prev, [cat]: e.target.value }));
                            setBudgetError('');
                          }}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E] tabular-nums"
                        />
                        {catStats && (catStats.estimated > 0 || catStats.actual > 0) && (
                          <p className="mt-0.5 text-[10px] text-[#7A8190] dark:text-[#9CA3AF] tabular-nums">
                            {isEn ? 'Est' : 'সম্ভাব্য'} {formatTaka(catStats.estimated, { lang })} ·{' '}
                            {isEn ? 'Act' : 'আসল'} {formatTaka(catStats.actual, { lang })}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {budgetError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">{budgetError}</p>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBudgetModal(false)}
                  className="flex-1 wallet-btn-secondary text-sm"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] wallet-btn-primary text-sm"
                >
                  {isEn ? 'Save' : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Income Modal */}
      {showIncomeModal && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Add Pocket Money / Income' : 'হাতখরচ বা আয় যোগ করুন'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Add Pocket Money / Income' : 'হাতখরচ / অতিরিক্ত আয় যোগ'}
              </h3>
              <button
                type="button"
                onClick={() => setShowIncomeModal(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveIncome} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                  {isEn ? 'Amount (৳)' : 'টাকার পরিমাণ (৳)'}
                </label>
                <div className="rounded-[16px] bg-[#E8F7F0]/70 dark:bg-[#1FA971]/10 border border-[#1FA971]/25 px-4 py-3 text-center">
                  <div className="inline-flex items-baseline justify-center gap-1.5 max-w-full">
                    <span className="text-2xl font-extrabold text-[#1FA971]">৳</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoFocus
                      placeholder={isEn ? '0' : '০'}
                      value={incomeAmount}
                      onChange={(e) => {
                        setIncomeAmount(e.target.value);
                        setIncomeError('');
                      }}
                      className="w-40 bg-transparent text-3xl sm:text-4xl font-extrabold text-[#1F2430] dark:text-[#F1EEF5] text-center focus:outline-none tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <AccountSelector
                value={incomeAccount}
                onChange={(acc) => {
                  if (acc !== 'loan') setIncomeAccount(acc);
                }}
                balances={balances}
                lang={lang}
                includeLoan={false}
                label={isEn ? 'Add To Account' : 'কোন অ্যাকাউন্টে যোগ হবে'}
              />

              <div>
                <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1.5">
                  {isEn ? 'Income Source' : 'আয়ের উৎস'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {INCOME_SOURCES.filter((s) => s.id !== 'debt_return').map((src) => {
                    const selected = incomeSource === src.id;
                    return (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => setIncomeSource(src.id)}
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                          selected
                            ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-[#E2136E] shadow-xs'
                            : 'bg-[#F6F6F8] dark:bg-[#121018] text-[#1F2430] dark:text-[#F1EEF5] border-[#ECECF1] dark:border-[#2A2536]'
                        }`}
                      >
                        {isEn ? src.nameEn : src.nameBn}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setIncomeSource('__custom__')}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                      incomeSource === '__custom__'
                        ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-[#E2136E] shadow-xs'
                        : 'bg-[#F6F6F8] dark:bg-[#121018] text-[#1F2430] dark:text-[#F1EEF5] border-[#ECECF1] dark:border-[#2A2536]'
                    }`}
                  >
                    {isEn ? 'Custom' : 'নিজস্ব'}
                  </button>
                </div>
                {incomeSource === '__custom__' && (
                  <input
                    type="text"
                    placeholder={isEn ? 'Enter custom source name' : 'উৎসের নাম লিখুন'}
                    value={customIncomeSource}
                    onChange={(e) => setCustomIncomeSource(e.target.value)}
                    className="mt-2 w-full min-h-[40px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                    {isEn ? 'Date' : 'তারিখ'}
                  </label>
                  <input
                    type="date"
                    value={incomeDate}
                    onChange={(e) => setIncomeDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                    {isEn ? 'Note' : 'বিবরণ / নোট'}
                  </label>
                  <input
                    type="text"
                    placeholder={isEn ? 'e.g. Tuition / Bonus' : 'যেমন: টিউশনি / বোনাস'}
                    value={incomeNote}
                    onChange={(e) => setIncomeNote(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
                  />
                </div>
              </div>

              {incomeError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">{incomeError}</p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowIncomeModal(false)}
                  className="flex-1 wallet-btn-secondary text-sm"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[52px] rounded-[14px] bg-[#1FA971] hover:brightness-105 text-sm font-bold text-white shadow-md transition-all"
                >
                  {isEn ? 'Add to Account' : 'অ্যাকাউন্টে যোগ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Opening Balances Modal */}
      {showOpeningModal && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Set Opening Balances' : 'শুরুর ব্যালেন্স সেট করুন'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Account Opening Balances' : 'প্রতিটি অ্যাকাউন্টের শুরুর ব্যালেন্স'}
              </h3>
              <button
                type="button"
                onClick={() => setShowOpeningModal(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOpening} className="space-y-3.5">
              {CASH_ACCOUNTS.map((acc) => (
                <div key={acc}>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#1F2430] dark:text-[#F1EEF5] mb-1">
                    <span className={`w-2 h-2 rounded-full ${ACCOUNT_DOT_BG[acc]}`} />
                    <span>{getAccountLabel(acc, lang)} (৳)</span>
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={formatDigits('0', lang)}
                    value={openingInputs[acc]}
                    onChange={(e) => {
                      setOpeningInputs((prev) => ({ ...prev, [acc]: e.target.value }));
                      setOpeningError('');
                    }}
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                  />
                </div>
              ))}

              {openingError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">{openingError}</p>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOpeningModal(false)}
                  className="flex-1 wallet-btn-secondary text-sm"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] wallet-btn-primary text-sm"
                >
                  {isEn ? 'Save Balances' : 'ব্যালেন্স সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Between Accounts Modal (Cash Accounts Only) */}
      {showTransferModal && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Transfer Between Accounts' : 'অ্যাকাউন্ট ট্রান্সফার'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Transfer Between Accounts' : 'অ্যাকাউন্টে টাকা ট্রান্সফার'}
              </h3>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTransfer} className="space-y-3.5">
              <AccountSelector
                value={transferFrom}
                onChange={(acc) => {
                  if (acc === 'loan') return;
                  setTransferFrom(acc);
                  if (acc === transferTo) {
                    const other = CASH_ACCOUNTS.find((a) => a !== acc) || 'cash';
                    setTransferTo(other);
                  }
                  setTransferError('');
                }}
                balances={balances}
                lang={lang}
                includeLoan={false}
                label={isEn ? 'From Account' : 'কোন অ্যাকাউন্ট থেকে'}
              />

              <AccountSelector
                value={transferTo}
                onChange={(acc) => {
                  if (acc === 'loan') return;
                  setTransferTo(acc);
                  setTransferError('');
                }}
                balances={balances}
                lang={lang}
                includeLoan={false}
                label={isEn ? 'To Account' : 'কোন অ্যাকাউন্টে'}
              />

              <div>
                <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                  {isEn ? 'Transfer Amount (৳)' : 'ট্রান্সফারের পরিমাণ (৳)'}
                </label>
                <div className="rounded-[16px] bg-[#FDE7F1]/55 dark:bg-[#E2136E]/10 border border-[#E2136E]/25 px-4 py-3 text-center">
                  <div className="inline-flex items-baseline justify-center gap-1.5 max-w-full">
                    <span className="text-2xl font-extrabold text-[#E2136E] dark:text-[#FF4D94]">৳</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoFocus
                      placeholder={isEn ? '0' : '০'}
                      value={transferAmount}
                      onChange={(e) => {
                        setTransferAmount(e.target.value);
                        setTransferError('');
                      }}
                      className="w-40 bg-transparent text-3xl sm:text-4xl font-extrabold text-[#1F2430] dark:text-[#F1EEF5] text-center focus:outline-none tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {transferExceedsSource && (
                <div className="rounded-xl bg-amber-500/12 border border-amber-600/30 px-3 py-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    {isEn
                      ? `Warning: ${getAccountLabel(transferFrom, lang)} only has ${formatTaka(balances[transferFrom], { lang })}.`
                      : `সতর্কতা: ${getAccountLabel(transferFrom, lang)} অ্যাকাউন্টে আছে ${formatTaka(balances[transferFrom], { lang })}।`}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                    {isEn ? 'Date' : 'তারিখ'}
                  </label>
                  <input
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                    {isEn ? 'Note (optional)' : 'নোট (ঐচ্ছিক)'}
                  </label>
                  <input
                    type="text"
                    placeholder={isEn ? 'e.g. Cash out' : 'যেমন: ক্যাশ আউট'}
                    value={transferNote}
                    onChange={(e) => setTransferNote(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
                  />
                </div>
              </div>

              {transferError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">{transferError}</p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="flex-1 wallet-btn-secondary text-sm"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] wallet-btn-primary text-sm"
                >
                  {isEn ? 'Transfer' : 'ট্রান্সফার করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Loans Modal */}
      <LoansModal
        isOpen={loansModalState.open}
        initialMode={loansModalState.mode}
        data={data}
        balances={balances}
        onClose={() => setLoansModalState((prev) => ({ ...prev, open: false }))}
        onSaveLoan={onSaveLoan}
        onDeleteLoan={onDeleteLoan}
        onSaveLoanRepayment={onSaveLoanRepayment}
        onDeleteLoanRepayment={onDeleteLoanRepayment}
      />

      {/* Account History Modal */}
      <AccountHistoryModal
        isOpen={historyModalState.open}
        initialAccount={historyModalState.account}
        data={data}
        balances={balances}
        onClose={() => setHistoryModalState((prev) => ({ ...prev, open: false }))}
        onDeleteTransfer={onDeleteTransfer}
      />

      {/* Month-End Summary Modal */}
      <MonthEndSummaryModal
        isOpen={summaryModalOpen}
        monthKey={selectedMonth}
        data={data}
        onClose={() => setSummaryModalOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
};
