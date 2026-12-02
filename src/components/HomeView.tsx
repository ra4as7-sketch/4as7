import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  History,
  Landmark,
  Plus,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AccountId,
  CashAccountId,
  ExpenseCategory,
  HisabData,
  IncomeEntry,
  LoanEntry,
  LoanRepayment,
  TabId,
  TransferEntry,
} from '../types';
import {
  ACCOUNT_DOT_BG,
  CASH_ACCOUNTS,
  CATEGORIES,
  CATEGORY_DOT_BG,
  computeAccountBalances,
  computeLoanTotals,
  computeUnsettledLoanDebtsTotal,
  daysBetween,
  formatBengaliDate,
  formatBengaliMonthYear,
  formatDigits,
  formatPercent,
  formatTaka,
  getAccountLabel,
  getCategoryLabel,
  getCurrentMonthKey,
  getDebtTxRemaining,
  getMonthKeyFromDate,
  getNextMonthKey,
  getPrevMonthKey,
  getRemainingDaysInMonth,
  getTodayISO,
  parseNumericInput,
} from '../utils/bengali';
import { AccountSelector } from './AccountSelector';
import { AccountHistoryModal } from './AccountHistoryModal';
import { LoansModal } from './LoansModal';

interface HomeViewProps {
  data: HisabData;
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  onOpenQuickAdd: () => void;
  onNavigateTab: (tab: TabId) => void;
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
  onChooseSampleData: () => void;
  onDismissOnboarding: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  data,
  selectedMonth,
  onChangeMonth,
  onOpenQuickAdd,
  onNavigateTab,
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
  onChooseSampleData,
  onDismissOnboarding,
}) => {
  const lang = data.settings.language;
  const isEn = lang === 'en';
  const today = getTodayISO();
  const currentMonth = getCurrentMonthKey();
  const isCurrentMonth = selectedMonth === currentMonth;
  const countExpensesInBudget = Boolean(data.settings.countExpensesInBudget);

  const balances = useMemo(() => computeAccountBalances(data), [data]);
  const totalAccountBalance = balances.bkash + balances.bank + balances.cash;
  const loanStats = useMemo(() => computeLoanTotals(data), [data]);
  const unsettledLoanDebts = useMemo(() => computeUnsettledLoanDebtsTotal(data), [data]);
  const totalCombinedLoanOutstanding =
    Math.round((loanStats.totalOutstanding + unsettledLoanDebts) * 100) / 100;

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
  const [loansModalState, setLoansModalState] = useState<{
    open: boolean;
    mode: 'list' | 'add_loan' | 'repay';
  }>({ open: false, mode: 'list' });
  const [historyModalState, setHistoryModalState] = useState<{
    open: boolean;
    account: AccountId | 'all';
  }>({ open: false, account: 'all' });

  // Budget state
  const monthRecord = data.months[selectedMonth] || {
    budget: 0,
    categoryBudgets: {
      খাবার: 0,
      যাতায়াত: 0,
      বিল: 0,
      কেনাকাটা: 0,
      অন্যান্য: 0,
      'দেনা পরিশোধ': 0,
      'ঋণ পরিশোধ': 0,
    },
  };
  const [budgetInput, setBudgetInput] = useState('');
  const [catInputs, setCatInputs] = useState<Record<ExpenseCategory, string>>({
    খাবার: '',
    যাতায়াত: '',
    বিল: '',
    কেনাকাটা: '',
    অন্যান্য: '',
    'দেনা পরিশোধ': '',
    'ঋণ পরিশোধ': '',
  });
  const [budgetError, setBudgetError] = useState('');

  // Income state
  const [incomeAmount, setIncomeAmount] = useState('');
  const [incomeAccount, setIncomeAccount] = useState<CashAccountId>(
    data.settings.lastUsedAccount || 'cash'
  );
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

  const totalExtraIncome = useMemo(
    () => monthIncomes.reduce((sum, i) => sum + i.amount, 0),
    [monthIncomes]
  );

  const totalBudget = countExpensesInBudget
    ? monthRecord.budget + totalExtraIncome
    : monthRecord.budget;
  const totalSpent = useMemo(
    () => monthExpenses.reduce((sum, e) => sum + e.amount, 0),
    [monthExpenses]
  );
  const budgetRemaining = totalBudget - totalSpent;
  const spentPercent = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : totalSpent > 0 ? 100 : 0;

  // Daily spending guidance is calculated from Total Available Balance (excluding Loan) ÷ remaining days of the month
  const remainingDays = getRemainingDaysInMonth(selectedMonth, today);
  const dailyMaxAllowed =
    isCurrentMonth && totalAccountBalance > 0
      ? Math.floor(totalAccountBalance / Math.max(1, remainingDays))
      : 0;

  const pendingUpcomingTotal = useMemo(
    () =>
      data.upcoming
        .filter((u) => u.monthKey === selectedMonth && !u.completed)
        .reduce((sum, u) => sum + u.amount, 0),
    [data.upcoming, selectedMonth]
  );

  const spentByCategory = useMemo(() => {
    const map: Record<ExpenseCategory, number> = {
      খাবার: 0,
      যাতায়াত: 0,
      বিল: 0,
      কেনাকাটা: 0,
      অন্যান্য: 0,
      'দেনা পরিশোধ': 0,
      'ঋণ পরিশোধ': 0,
    };
    for (const exp of monthExpenses) {
      map[exp.category] = (map[exp.category] || 0) + exp.amount;
    }
    return map;
  }, [monthExpenses]);

  const categoryAlerts = useMemo(() => {
    return CATEGORIES.map((cat) => {
      const limit = monthRecord.categoryBudgets[cat] || 0;
      const spent = spentByCategory[cat] || 0;
      const pct = limit > 0 ? (spent / limit) * 100 : 0;
      return { cat, limit, spent, pct };
    }).filter((item) => item.limit > 0);
  }, [monthRecord.categoryBudgets, spentByCategory]);

  const debtTotals = useMemo(() => {
    const netByFriend: Record<string, number> = {};
    for (const f of data.friends) {
      netByFriend[f.id] = 0;
    }
    for (const tx of data.debtTransactions) {
      if (!(tx.friendId in netByFriend)) netByFriend[tx.friendId] = 0;
      if (tx.isLoanExpense) {
        netByFriend[tx.friendId] -= getDebtTxRemaining(tx);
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
    return { willReceive, willPay };
  }, [data.friends, data.debtTransactions]);

  const isBrandEmpty =
    !data.settings.onboardingDismissed &&
    data.expenses.length === 0 &&
    data.incomes.length === 0 &&
    monthRecord.budget === 0 &&
    data.friends.length === 0 &&
    (data.loans?.length || 0) === 0 &&
    totalAccountBalance === 0;

  const openBudgetEditor = () => {
    setBudgetInput(monthRecord.budget > 0 ? String(monthRecord.budget) : '');
    const nextCats: Record<ExpenseCategory, string> = {
      খাবার: '',
      যাতায়াত: '',
      বিল: '',
      কেনাকাটা: '',
      অন্যান্য: '',
      'দেনা পরিশোধ': '',
      'ঋণ পরিশোধ': '',
    };
    for (const cat of CATEGORIES) {
      const v = monthRecord.categoryBudgets[cat] || 0;
      nextCats[cat] = v > 0 ? String(v) : '';
    }
    setCatInputs(nextCats);
    setBudgetError('');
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
    const nextCats: Record<ExpenseCategory, number> = {
      খাবার: 0,
      যাতায়াত: 0,
      বিল: 0,
      কেনাকাটা: 0,
      অন্যান্য: 0,
      'দেনা পরিশোধ': 0,
      'ঋণ পরিশোধ': 0,
    };
    for (const cat of CATEGORIES) {
      const raw = catInputs[cat].trim();
      if (raw === '') {
        nextCats[cat] = 0;
      } else {
        const val = parseNumericInput(raw);
        if (!Number.isFinite(val) || val < 0) {
          setBudgetError(
            isEn
              ? `Invalid budget for ${getCategoryLabel(cat, lang)}`
              : `${cat} ক্যাটাগরির বাজেট সঠিক নয়`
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
    onAddIncome({
      amount: Math.round(num * 100) / 100,
      account: incomeAccount,
      date: incomeDate,
      note: incomeNote.trim() || (isEn ? 'Pocket money / Extra income' : 'হাতখরচ / অতিরিক্ত আয়'),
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

  const todayExpenses = useMemo(
    () => monthExpenses.filter((e) => e.date === today),
    [monthExpenses, today]
  );

  const accountIcon = (acc: CashAccountId) => {
    switch (acc) {
      case 'bkash':
        return <Smartphone className="w-4 h-4 text-pink-600 dark:text-pink-400 shrink-0" />;
      case 'bank':
        return <Landmark className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />;
      case 'cash':
        return <Wallet className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />;
    }
  };

  return (
    <div className="space-y-5 pb-24 md:pb-10">
      {/* Month Selector Row */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 rounded-xl p-1">
          <button
            type="button"
            onClick={() => onChangeMonth(getPrevMonthKey(selectedMonth))}
            aria-label={isEn ? 'Previous month' : 'আগের মাস'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2 text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {formatBengaliMonthYear(selectedMonth, lang)}
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(getNextMonthKey(selectedMonth))}
            aria-label={isEn ? 'Next month' : 'পরের মাস'}
            disabled={selectedMonth >= currentMonth}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {!isCurrentMonth && (
          <button
            type="button"
            onClick={() => onChangeMonth(currentMonth)}
            className="min-h-[40px] px-3 rounded-xl bg-teal-700/10 dark:bg-teal-500/15 text-xs font-semibold text-teal-800 dark:text-teal-300 whitespace-nowrap"
          >
            {isEn ? 'Back to current month' : 'চলতি মাসে ফিরুন'}
          </button>
        )}
      </div>

      {/* Optional First-Launch Prompt */}
      {isBrandEmpty && (
        <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isEn ? 'Welcome to Hisab' : 'হিসাব-এ স্বাগতম'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {isEn
              ? 'Set your opening account balances to get started, or load sample data to explore all features.'
              : 'শুরু করতে আপনার অ্যাকাউন্টগুলোর বর্তমান ব্যালেন্স লিখুন, অথবা সব ফিচার দেখতে নমুনা ডাটা লোড করুন।'}
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={openOpeningEditor}
              className="min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white transition-colors"
            >
              {isEn ? 'Set Account Balances' : 'শুরুর ব্যালেন্স সেট করুন'}
            </button>
            <button
              type="button"
              onClick={onChooseSampleData}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {isEn ? 'Try Sample Data' : 'নমুনা ডাটা দিয়ে দেখুন'}
            </button>
            <button
              type="button"
              onClick={onDismissOnboarding}
              className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            >
              {isEn ? 'Start Empty' : 'খালি রাখুন'}
            </button>
          </div>
        </section>
      )}

      {/* Main Hero Grid: Primary Balance & Cash Accounts + Separate Loan Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <section className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Total Available Balance (Excl. Loan)'
                  : 'মোট ব্যালেন্স (বিকাশ, ব্যাংক ও নগদ)'}
              </p>
              <p
                className={`mt-1 text-3xl sm:text-4xl font-bold tabular-nums ${
                  totalAccountBalance < 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatTaka(totalAccountBalance, { lang })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={openTransferModal}
                className="min-h-[40px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? 'Transfer' : 'ট্রান্সফার'}</span>
              </button>
              <button
                type="button"
                onClick={openOpeningEditor}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {isEn ? 'Opening Balance' : 'শুরুর ব্যালেন্স'}
              </button>
              <button
                type="button"
                onClick={() => setHistoryModalState({ open: true, account: 'all' })}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? 'History' : 'ইতিহাস'}</span>
              </button>
            </div>
          </div>

          {/* Three Cash Account Cards */}
          <div className="grid grid-cols-3 gap-2.5">
            {CASH_ACCOUNTS.map((acc) => {
              const bal = balances[acc];
              return (
                <button
                  key={acc}
                  type="button"
                  onClick={() => setHistoryModalState({ open: true, account: acc })}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 text-left hover:border-teal-600/50 dark:hover:border-teal-500/50 transition-colors min-h-[78px] flex flex-col justify-between"
                >
                  <div className="flex items-center gap-1.5">
                    {accountIcon(acc)}
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                      {getAccountLabel(acc, lang)}
                    </span>
                  </div>
                  <p
                    className={`mt-1.5 text-sm sm:text-base font-bold tabular-nums truncate ${
                      bal < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatTaka(bal, { lang })}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Daily Limit based on Total Available Balance (Excl. Loan) */}
          {isCurrentMonth && (
            <div className="rounded-xl bg-teal-700/8 dark:bg-teal-500/12 border border-teal-700/15 dark:border-teal-500/20 px-4 py-3 flex items-center justify-between gap-2">
              {totalAccountBalance <= 0 ? (
                <p className="text-sm font-semibold text-red-700 dark:text-red-300 tabular-nums">
                  {isEn
                    ? `You can spend up to ${formatTaka(0, { lang })} today (no available balance)`
                    : `আজ সর্বোচ্চ ${formatTaka(0, { lang })} খরচ করতে পারবেন (ব্যালেন্স শেষ)`}
                </p>
              ) : (
                <p className="text-sm font-semibold text-teal-900 dark:text-teal-200 tabular-nums">
                  {isEn
                    ? `You can spend up to ${formatTaka(dailyMaxAllowed, { lang })} today`
                    : `আজ সর্বোচ্চ ${formatTaka(dailyMaxAllowed, { lang })} খরচ করতে পারবেন`}
                </p>
              )}
              <span className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap tabular-nums">
                {isEn
                  ? `${formatDigits(remainingDays, lang)} days left`
                  : `বাকি ${formatDigits(remainingDays, lang)} দিন`}
              </span>
            </div>
          )}

          {/* Monthly Spent, Upcoming & Unsettled Loan Debts Summary */}
          <div className="grid grid-cols-3 gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn ? 'Spent This Month' : 'এই মাসে খরচ'}
              </p>
              <p className="mt-0.5 text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatTaka(totalSpent, { lang })}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn ? 'Upcoming Due' : 'আপকামিং বাকি'}
              </p>
              <p className="mt-0.5 text-base font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                {formatTaka(pendingUpcomingTotal, { lang })}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('debts')}
              className="text-left group"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400 group-hover:underline">
                {isEn ? 'Unsettled Loans' : 'বাকি ঋণ'}
              </p>
              <p className="mt-0.5 text-base font-bold text-red-600 dark:text-red-400 tabular-nums">
                {formatTaka(unsettledLoanDebts, { lang })}
              </p>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={openIncomeEditor}
              className="min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F14] flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Wallet className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>{isEn ? 'Add Income' : 'হাতখরচ / আয় যোগ'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="min-h-[46px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{isEn ? 'Quick Expense' : 'দ্রুত খরচ লিখুন'}</span>
            </button>
          </div>
        </section>

        {/* Right Column: Red Loan Card (Separate Liability) + Budget vs Spent + Friends' Debts */}
        <div className="space-y-4">
          {/* Separate Red Loan Card */}
          <section className="rounded-2xl bg-red-500/8 dark:bg-red-950/30 border border-red-500/25 dark:border-red-500/30 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => setLoansModalState({ open: true, mode: 'list' })}
                className="text-left min-w-0 flex-1"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-300">
                  <CreditCard className="w-4 h-4 shrink-0" />
                  <span>{isEn ? 'Total Loan' : 'মোট ঋণ'}</span>
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-red-500/15 text-red-700 dark:text-red-300">
                    {isEn ? 'Liability' : 'দায়'}
                  </span>
                </div>
                <p className="mt-1 text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                  {formatTaka(totalCombinedLoanOutstanding, { lang })}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setLoansModalState({ open: true, mode: 'list' })}
                className="min-h-[34px] px-2.5 rounded-lg text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-500/10 whitespace-nowrap"
              >
                {isEn ? 'Manage' : 'বিস্তারিত'}
              </button>
            </div>

            {unsettledLoanDebts > 0 && (
              <div className="rounded-xl bg-white/75 dark:bg-[#0B0F14]/75 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <span className="text-red-800 dark:text-red-200 font-medium truncate">
                  {isEn ? 'Unsettled expense loans' : 'বাকি ঋণ (খরচের ধার)'}:{' '}
                  <strong className="tabular-nums">{formatTaka(unsettledLoanDebts, { lang })}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab('debts')}
                  className="font-bold text-red-700 dark:text-red-300 hover:underline whitespace-nowrap shrink-0"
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
                    : 'bg-white/70 dark:bg-[#0B0F14]/70 text-red-800 dark:text-red-200'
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
              <span className="text-xs text-red-700/80 dark:text-red-300/80 tabular-nums">
                {activeLoans.length > 0
                  ? isEn
                    ? `${formatDigits(activeLoans.length, lang)} active loan(s)`
                    : `চলমান ঋণ: ${formatDigits(activeLoans.length, lang)}টি`
                  : loanStats.unlinkedLoanExpenses.length > 0
                    ? isEn
                      ? `${formatDigits(loanStats.unlinkedLoanExpenses.length, lang)} loan expense(s)`
                      : `ঋণ খরচ: ${formatDigits(loanStats.unlinkedLoanExpenses.length, lang)}টি`
                    : isEn
                      ? 'Not included in balance'
                      : 'মূল ব্যালেন্সে যুক্ত নয়'}
              </span>

              <div className="flex items-center gap-1.5 shrink-0">
                {loanStats.totalOutstanding > 0 && (
                  <button
                    type="button"
                    onClick={() => setLoansModalState({ open: true, mode: 'repay' })}
                    className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-[#0B0F14] border border-red-500/30 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 whitespace-nowrap"
                  >
                    {isEn ? 'Repay' : 'পরিশোধ'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLoansModalState({ open: true, mode: 'add_loan' })}
                  className="min-h-[34px] px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white whitespace-nowrap"
                >
                  {isEn ? '+ Loan' : '+ ঋণ'}
                </button>
              </div>
            </div>
          </section>

          {/* Optional Budget vs Spent Card */}
          <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isEn ? 'Budget vs Spent' : 'বাজেট বনাম খরচ'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {countExpensesInBudget
                    ? isEn
                      ? 'Tracking expenses against budget'
                      : 'বাজেট থেকে খরচ হিসাব হচ্ছে'
                    : isEn
                      ? 'Planning target (expenses deduct from balance)'
                      : 'পরিকল্পিত লক্ষ্য (খরচ ব্যালেন্স থেকে কাটা হয়)'}
                </p>
              </div>
              <button
                type="button"
                onClick={openBudgetEditor}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{isEn ? 'Set' : 'সেট'}</span>
              </button>
            </div>

            {totalBudget === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
                {isEn
                  ? 'Set a monthly target budget to compare your spending progress.'
                  : 'খরচের সাথে তুলনা করতে মাসের একটি লক্ষ্য বাজেট সেট করুন।'}
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between text-xs tabular-nums">
                  <span className="text-slate-600 dark:text-slate-400">
                    {isEn ? 'Spent: ' : 'খরচ: '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {formatTaka(totalSpent, { lang })}
                    </strong>
                  </span>
                  <span className="text-slate-600 dark:text-slate-400">
                    {isEn ? 'Target: ' : 'লক্ষ্য: '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {formatTaka(totalBudget, { lang })}
                    </strong>
                  </span>
                </div>

                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      spentPercent > 100
                        ? 'bg-red-600 dark:bg-red-500'
                        : spentPercent >= 80
                          ? 'bg-amber-500'
                          : 'bg-teal-700 dark:bg-teal-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, spentPercent))}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400">
                    {formatPercent(spentPercent, lang)} {isEn ? 'of target' : 'খরচ হয়েছে'}
                  </span>
                  {countExpensesInBudget && (
                    <span
                      className={`font-semibold ${
                        budgetRemaining < 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-teal-700 dark:text-teal-400'
                      }`}
                    >
                      {isEn ? 'Remaining: ' : 'বাকি: '}
                      {formatTaka(budgetRemaining, { lang })}
                    </span>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Friends' Debts */}
          <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isEn ? "Friends' Debts" : 'বন্ধুদের দেনা-পাওনা'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('debts')}
                className="min-h-[36px] px-2 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
              >
                {isEn ? 'View Details' : 'বিস্তারিত দেখুন'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab('debts')}
                className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 text-left hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
              >
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <ArrowDownLeft className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>{isEn ? 'I will receive' : 'আমি পাব'}</span>
                </div>
                <p className="mt-1 text-lg font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                  {formatTaka(debtTotals.willReceive, { lang })}
                </p>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('debts')}
                className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 text-left hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
              >
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <ArrowUpRight className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                  <span>{isEn ? 'I will pay' : 'আমি দেব'}</span>
                </div>
                <p className="mt-1 text-lg font-bold text-red-600 dark:text-red-400 tabular-nums">
                  {formatTaka(debtTotals.willPay, { lang })}
                </p>
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Category Budgets (if limits configured) */}
      {categoryAlerts.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEn ? 'Category Limits' : 'ক্যাটাগরি বাজেট সীমা'}
            </h2>
            <button
              type="button"
              onClick={openBudgetEditor}
              className="min-h-[36px] px-2 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              {isEn ? 'Edit Limits' : 'সীমা পরিবর্তন'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {categoryAlerts.map(({ cat, limit, spent, pct }) => {
              const isOver = pct > 100;
              const isWarn = !isOver && pct >= 80;
              return (
                <div key={cat} className="space-y-1.5 p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${CATEGORY_DOT_BG[cat]}`} />
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {getCategoryLabel(cat, lang)}
                      </span>
                      {isOver && (
                        <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold whitespace-nowrap">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {isEn ? 'Over' : 'অতিক্রম'}
                        </span>
                      )}
                      {isWarn && (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold whitespace-nowrap">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {formatPercent(pct, lang)}
                        </span>
                      )}
                    </div>
                    <span className="text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatTaka(spent, { lang })} / {formatTaka(limit, { lang })}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isOver
                          ? 'bg-red-600 dark:bg-red-500'
                          : isWarn
                            ? 'bg-amber-500'
                            : 'bg-teal-700 dark:bg-teal-500'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Bottom 2-column Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isCurrentMonth
                ? isEn
                  ? "Today's & Recent Expenses"
                  : 'আজকের ও সাম্প্রতিক খরচ'
                : isEn
                  ? 'Monthly Expenses'
                  : 'এই মাসের খরচ'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('expenses')}
              className="min-h-[36px] px-2 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              {isEn ? 'See All' : 'সব দেখুন'}
            </button>
          </div>

          {monthExpenses.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
              {isEn
                ? 'No expenses recorded this month yet. Tap + below to add one.'
                : 'এই মাসে এখনো কোনো খরচ লেখা হয়নি। নিচের + বোতামে ট্যাপ করে খরচ লিখুন।'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(isCurrentMonth && todayExpenses.length > 0 ? todayExpenses : monthExpenses)
                .slice(0, 5)
                .map((exp) => {
                  const isLoanRepayTag = Boolean(
                    exp.linkedDebtSettlementId ||
                      exp.linkedLoanRepaymentId ||
                      exp.category === 'ঋণ পরিশোধ'
                  );
                  const isDebtLinked = Boolean(
                    (!exp.linkedDebtSettlementId && exp.linkedDebtTxId) ||
                      exp.category === 'দেনা পরিশোধ'
                  );
                  const isLoanLinked = Boolean(
                    !isLoanRepayTag && (exp.account === 'loan' || exp.linkedLoanId)
                  );
                  return (
                    <div key={exp.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {exp.note || getCategoryLabel(exp.category, lang)}
                          </p>
                          {isDebtLinked && (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-rose-500/12 text-rose-700 dark:text-rose-300 text-[10px] font-semibold shrink-0">
                              {isEn ? 'Debt' : 'দেনা'}
                            </span>
                          )}
                          {isLoanRepayTag && (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-red-500/12 text-red-700 dark:text-red-300 text-[10px] font-semibold shrink-0">
                              {isEn ? 'Loan Repaid' : 'ঋণ পরিশোধ'}
                            </span>
                          )}
                          {isLoanLinked && (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-red-500/12 text-red-700 dark:text-red-300 text-[10px] font-semibold shrink-0">
                              {isEn ? 'Loan' : 'ঋণ'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {getCategoryLabel(exp.category, lang)} · {getAccountLabel(exp.account || 'cash', lang)} ·{' '}
                          {formatBengaliDate(exp.date, true, lang)}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                        {formatTaka(exp.amount, { lang })}
                      </span>
                    </div>
                  );
                })}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEn ? 'Pocket Money & Income' : 'হাতখরচ ও অতিরিক্ত আয়'}
            </h2>
            <button
              type="button"
              onClick={openIncomeEditor}
              className="min-h-[36px] px-2 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              {isEn ? '+ Add' : '+ যোগ করুন'}
            </button>
          </div>

          {monthIncomes.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
              {isEn
                ? 'No pocket money or extra income added this month.'
                : 'এই মাসে কোনো অতিরিক্ত আয় বা হাতখরচ যোগ করা হয়নি।'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {monthIncomes.map((inc) => {
                const isDebtLinked = Boolean(inc.linkedDebtTxId || inc.source === 'দেনা ফেরত');
                const sourceLabel = inc.source
                  ? isEn && inc.source === 'দেনা ফেরত'
                    ? 'Debt Return'
                    : inc.source
                  : null;
                return (
                  <div key={inc.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {inc.note}
                        </p>
                        {isDebtLinked && (
                          <span className="inline-block px-1.5 py-0.5 rounded bg-rose-500/12 text-rose-700 dark:text-rose-300 text-[10px] font-semibold shrink-0">
                            {isEn ? 'Debt' : 'দেনা'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {sourceLabel ? `${sourceLabel} · ` : ''}
                        {getAccountLabel(inc.account || 'cash', lang)} ·{' '}
                        {formatBengaliDate(inc.date, true, lang)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-sm font-bold text-teal-700 dark:text-teal-400 tabular-nums">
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

      {/* Large Floating "+" Button */}
      <button
        type="button"
        onClick={onOpenQuickAdd}
        aria-label={isEn ? 'Quick add expense' : 'দ্রুত খরচ যোগ করুন'}
        className="fixed bottom-20 md:bottom-8 right-4 md:right-8 z-30 w-14 h-14 rounded-full bg-teal-700 hover:bg-teal-800 active:scale-95 text-white shadow-lg shadow-teal-900/25 flex items-center justify-center transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-600"
      >
        <Plus className="w-7 h-7" />
      </button>

      {/* Budget Modal */}
      {showBudgetModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Set Monthly Budget' : 'মাসিক বাজেট সেট করুন'}
        >
          <div className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {formatBengaliMonthYear(selectedMonth, lang)} — {isEn ? 'Budget' : 'বাজেট'}
              </h3>
              <button
                type="button"
                onClick={() => setShowBudgetModal(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBudget} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  {isEn ? 'Monthly Target Budget (৳)' : 'মাসিক লক্ষ্য বাজেট (৳)'}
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
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-lg font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isEn ? 'Category Limits (optional)' : 'ক্যাটাগরি অনুযায়ী সীমা (ঐচ্ছিক)'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CATEGORIES.map((cat) => (
                    <div key={cat}>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        {getCategoryLabel(cat, lang)} (৳)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder={isEn ? 'No limit' : 'সীমা নেই'}
                        value={catInputs[cat]}
                        onChange={(e) => {
                          setCatInputs((prev) => ({ ...prev, [cat]: e.target.value }));
                          setBudgetError('');
                        }}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {budgetError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">{budgetError}</p>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBudgetModal(false)}
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Add Pocket Money / Income' : 'হাতখরচ বা আয় যোগ করুন'}
        >
          <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {isEn ? 'Add Pocket Money / Income' : 'হাতখরচ / অতিরিক্ত আয় যোগ'}
              </h3>
              <button
                type="button"
                onClick={() => setShowIncomeModal(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveIncome} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {isEn ? 'Amount (৳)' : 'টাকার পরিমাণ (৳)'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  placeholder={isEn ? 'e.g. 1000' : 'যেমন: ১০০০'}
                  value={incomeAmount}
                  onChange={(e) => {
                    setIncomeAmount(e.target.value);
                    setIncomeError('');
                  }}
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-xl font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
                />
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {isEn ? 'Date' : 'তারিখ'}
                  </label>
                  <input
                    type="date"
                    value={incomeDate}
                    onChange={(e) => setIncomeDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {isEn ? 'Note' : 'বিবরণ / নোট'}
                  </label>
                  <input
                    type="text"
                    placeholder={isEn ? 'e.g. Tuition / Bonus' : 'যেমন: টিউশনি / বোনাস'}
                    value={incomeNote}
                    onChange={(e) => setIncomeNote(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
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
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Set Opening Balances' : 'শুরুর ব্যালেন্স সেট করুন'}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {isEn ? 'Account Opening Balances' : 'প্রতিটি অ্যাকাউন্টের শুরুর ব্যালেন্স'}
              </h3>
              <button
                type="button"
                onClick={() => setShowOpeningModal(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOpening} className="space-y-3.5">
              {CASH_ACCOUNTS.map((acc) => (
                <div key={acc}>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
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
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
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
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Transfer Between Accounts' : 'অ্যাকাউন্ট ট্রান্সফার'}
        >
          <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {isEn ? 'Transfer Between Accounts' : 'অ্যাকাউন্টে টাকা ট্রান্সফার'}
              </h3>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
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
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {isEn ? 'Transfer Amount (৳)' : 'ট্রান্সফারের পরিমাণ (৳)'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  placeholder={isEn ? 'e.g. 2000' : 'যেমন: ২০০০'}
                  value={transferAmount}
                  onChange={(e) => {
                    setTransferAmount(e.target.value);
                    setTransferError('');
                  }}
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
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
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {isEn ? 'Date' : 'তারিখ'}
                  </label>
                  <input
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {isEn ? 'Note (optional)' : 'নোট (ঐচ্ছিক)'}
                  </label>
                  <input
                    type="text"
                    placeholder={isEn ? 'e.g. Cash out' : 'যেমন: ক্যাশ আউট'}
                    value={transferNote}
                    onChange={(e) => setTransferNote(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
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
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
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
    </div>
  );
};
