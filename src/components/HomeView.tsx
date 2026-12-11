import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Home as HomeIcon,
  Landmark,
  Minus,
  Plus,
  Smartphone,
  Store,
  Wallet,
  X,
  Zap,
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
  CASH_ACCOUNTS,
  computeAccountBalances,
  computeMonthBudgetProgress,
  daysBetween,
  formatBengaliMonthYear,
  formatDigits,
  formatPercent,
  formatRelativeTime,
  formatTaka,
  getAccountLabel,
  getBazarExtraDebtSummary,
  getCategoryLabel,
  getCurrentMonthKey,
  getDebtTxRemaining,
  getMonthKeyFromDate,
  getNextMonthKey,
  getPrevMonthKey,
  getTodayISO,
  parseNumericInput,
  roundMoney,
} from '../utils/bengali';
import { getIncomeSourceLabel, INCOME_SOURCES } from '../utils/categories';
import { computeOpenCreditBreakdown, SettlementReceiptSummary } from '../utils/creditRecords';
import { isInDialogCloseCooldown, useDialogBackAndCooldown } from '../utils/dialogBackStack';
import { buildHomeGreeting } from '../utils/greeting';
import { getAccountEmoji, getIncomeSourceEmoji } from '../utils/emoji';
import { AccountHistoryModal } from './AccountHistoryModal';
import { AccountSelector } from './AccountSelector';
import { CategoryIcon } from './CategoryIcon';
import { CategoryPicker } from './CategoryPicker';
import { HomeCreditTab } from './HomeCreditTab';
import { computeMonthBalances } from '../utils/balanceCarryForward';
import { ExpensesNavigationFilters } from './HomeDailyExpensesCard';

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
    emoji?: string;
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
  onSettleLoanDebt: (
    debtTxId: string,
    params: { amount: number; account: CashAccountId; date: string }
  ) => SettlementReceiptSummary | null;
  onSmartSettleBatch: (params: {
    friendId: string;
    date: string;
    account: CashAccountId;
    allocations: { debtTxId: string; amount: number }[];
  }) => SettlementReceiptSummary | null;
  onUndoDebtSettlement?: (debtTxId: string, settlementId: string) => void;
  onUndoSettlementBatch?: (batchId: string) => void;
  onUpdateSingleSettlement?: (
    debtTxId: string,
    settlementId: string,
    updates: { amount: number; account: CashAccountId; date: string }
  ) => void;
  onChooseSampleData: () => void;
  onDismissOnboarding: () => void;
  onCopyPreviousMonthBudget?: (targetMonthKey: string) => void;
  onUpdateUserName?: (name: string) => void;
  onToggleHideBalances?: (hidden: boolean) => void;
  onNotify: (msg: string) => void;
}

type HomeDialogState =
  | { kind: 'none' }
  | { kind: 'history'; account: AccountId | 'all' }
  | { kind: 'income' }
  | { kind: 'transfer' }
  | { kind: 'opening' };

const WalletCoinsIllustration: React.FC = () => (
  <svg
    viewBox="0 0 112 88"
    className="w-[78px] h-[62px] sm:w-[94px] sm:h-[74px] shrink-0 select-none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="hisabWalletBody" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FF4D94" />
        <stop offset="100%" stopColor="#E2136E" />
      </linearGradient>
      <linearGradient id="hisabWalletFlap" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FF75AE" />
        <stop offset="100%" stopColor="#E2136E" />
      </linearGradient>
      <linearGradient id="hisabCoinGold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FDE68A" />
        <stop offset="55%" stopColor="#FBBF24" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
    </defs>

    {/* Celebration rays */}
    <path
      d="M16 17 L24 25 M10 30 L21 32 M17 42 L25 38"
      stroke="#F472B6"
      strokeWidth="3.2"
      strokeLinecap="round"
    />

    {/* Soft floor shadow */}
    <ellipse cx="64" cy="81" rx="34" ry="5" fill="#E2136E" fillOpacity="0.14" />

    {/* Right coin (higher) */}
    <g transform="translate(65, 6)">
      <circle cx="17" cy="17" r="15" fill="url(#hisabCoinGold)" stroke="#D97706" strokeWidth="1.5" />
      <circle cx="17" cy="17" r="11.5" fill="none" stroke="#FEF3C7" strokeWidth="1.2" opacity="0.85" />
      <text
        x="17"
        y="22.5"
        textAnchor="middle"
        fontSize="16"
        fontWeight="700"
        fill="#B45309"
      >
        ৳
      </text>
    </g>

    {/* Left coin (tucked) */}
    <g transform="translate(38, 16)">
      <circle cx="16" cy="16" r="14.5" fill="url(#hisabCoinGold)" stroke="#D97706" strokeWidth="1.5" />
      <circle cx="16" cy="16" r="11" fill="none" stroke="#FEF3C7" strokeWidth="1.2" opacity="0.85" />
      <text
        x="16"
        y="21.5"
        textAnchor="middle"
        fontSize="15.5"
        fontWeight="700"
        fill="#B45309"
      >
        ৳
      </text>
    </g>

    {/* Wallet back pocket */}
    <rect
      x="30"
      y="32"
      width="68"
      height="44"
      rx="11"
      transform="rotate(-9 64 54)"
      fill="#C80F5E"
    />

    {/* Wallet main front body */}
    <g transform="rotate(-9 64 56)">
      <rect x="30" y="34" width="68" height="44" rx="11" fill="url(#hisabWalletBody)" />
      {/* Stitched trim */}
      <rect
        x="34"
        y="38"
        width="60"
        height="36"
        rx="8"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.65"
        strokeWidth="1.2"
        strokeDasharray="3 2.5"
      />
      {/* Top pocket crease */}
      <path
        d="M32 41 Q64 36 96 41"
        fill="none"
        stroke="#FF9EC6"
        strokeOpacity="0.45"
        strokeWidth="1.4"
      />
      {/* Side strap clasp */}
      <rect x="78" y="47" width="24" height="16" rx="8" fill="url(#hisabWalletFlap)" stroke="#FCE7F3" strokeOpacity="0.6" strokeWidth="1" />
      <circle cx="87" cy="55" r="4.2" fill="#374151" stroke="#E5E7EB" strokeWidth="1" />
    </g>
  </svg>
);

export const HomeView: React.FC<HomeViewProps> = ({
  data,
  selectedMonth,
  onChangeMonth,
  onOpenQuickAdd,
  onEditExpense,
  onNavigateTab,
  onAddIncome,
  onSaveOpeningBalances,
  onAddTransfer,
  onDeleteTransfer,
  onChooseSampleData,
  onDismissOnboarding,
  onSettleLoanDebt,
  onSmartSettleBatch,
  onUndoDebtSettlement,
  onUpdateSingleSettlement,
  onUseTemplate,
  onSaveTemplate,
  onDeleteTemplate,
  onCopyPreviousMonthBudget,
  onUpdateUserName,
  onToggleHideBalances,
}) => {

  const lang = data.settings.language;
  const isEn = lang === 'en';
  const today = getTodayISO();
  const currentMonth = getCurrentMonthKey();
  const nextMonth = getNextMonthKey(currentMonth);
  const isCurrentMonth = selectedMonth === currentMonth;

  const balances = useMemo(() => computeAccountBalances(data), [data]);
  const totalAccountBalance = balances.bkash + balances.bank + balances.cash;

  const [homeSubTab, setHomeSubTab] = useState<'overview' | 'credit'>('overview');
  const [activeDialog, setActiveDialog] = useState<HomeDialogState>({ kind: 'none' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);

  // Greeting User Name edit modal
  const [nameModalOpen, setNameModalOpen] = useState(false);
  const [nameInput, setNameInput] = useState(data.settings.userName || '');

  // Opening balance dialog state
  const [openingInputs, setOpeningInputs] = useState<Record<CashAccountId, string>>({
    bkash: '',
    bank: '',
    cash: '',
  });
  const [openingError, setOpeningError] = useState('');

  // Add Income dialog state
  const [incomeAmount, setIncomeAmount] = useState('');
  const [incomeAccount, setIncomeAccount] = useState<CashAccountId>(
    data.settings.lastUsedAccount || 'cash'
  );
  const [incomeSource, setIncomeSource] = useState('pocket_money');
  const [customIncomeSource, setCustomIncomeSource] = useState('');
  const [incomeDate, setIncomeDate] = useState(today);
  const [incomeNote, setIncomeNote] = useState('');
  const [incomeError, setIncomeError] = useState('');

  // Transfer dialog state
  const [transferFrom, setTransferFrom] = useState<CashAccountId>('bkash');
  const [transferTo, setTransferTo] = useState<CashAccountId>('cash');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDate, setTransferDate] = useState(today);
  const [transferNote, setTransferNote] = useState('');
  const [transferError, setTransferError] = useState('');

  const [localBalanceHidden, setLocalBalanceHidden] = useState<boolean>(() => {
    if (typeof data.settings.hideBalances === 'boolean') return data.settings.hideBalances;
    try {
      return localStorage.getItem('hisab_hide_balance') === 'true';
    } catch {
      return false;
    }
  });
  const isBalanceHidden =
    typeof data.settings.hideBalances === 'boolean' ? data.settings.hideBalances : localBalanceHidden;

  const toggleBalanceHidden = () => {
    const next = !isBalanceHidden;
    setLocalBalanceHidden(next);
    try {
      localStorage.setItem('hisab_hide_balance', String(next));
    } catch {
      // ignore
    }
    onToggleHideBalances?.(next);
  };

  // Quick Expense Template Modal State & touch long-press
  const tplLongPressRef = useRef<number | null>(null);
  const tplLongPressedRef = useRef(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ExpenseTemplate | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplAmount, setTplAmount] = useState('');
  const [tplCategory, setTplCategory] = useState<ExpenseCategory>('food');
  const [tplAccount, setTplAccount] = useState<CashAccountId>(data.settings.lastUsedAccount || 'cash');
  const [tplError, setTplError] = useState('');

  const starterTemplates = [
    { name: isEn ? 'Bus Fare' : 'বাস ভাড়া', amount: 20, category: 'bus_fare' as ExpenseCategory, account: data.settings.lastUsedAccount || 'cash' },
    { name: isEn ? 'Tea' : 'চা', amount: 10, category: 'tea_coffee' as ExpenseCategory, account: data.settings.lastUsedAccount || 'cash' },
    { name: isEn ? 'Rickshaw' : 'রিকশা ভাড়া', amount: 30, category: 'transport' as ExpenseCategory, account: data.settings.lastUsedAccount || 'cash' },
    { name: isEn ? 'Snacks' : 'নাস্তা', amount: 50, category: 'breakfast_snacks' as ExpenseCategory, account: data.settings.lastUsedAccount || 'cash' },
  ];

  const userTemplates = data.expenseTemplates || [];

  const closeDialog = () => {
    if (isSubmittingRef.current) return;
    setIsSubmitting(false);
    isSubmittingRef.current = false;
    setIncomeError('');
    setTransferError('');
    setOpeningError('');
    setActiveDialog({ kind: 'none' });
  };

  // AccountHistoryModal manages its own useDialogBackAndCooldown hook, so only hook local modals here
  const isLocalModalOpen =
    activeDialog.kind === 'income' ||
    activeDialog.kind === 'transfer' ||
    activeDialog.kind === 'opening';
  useDialogBackAndCooldown(isLocalModalOpen, closeDialog, !isSubmittingRef.current);

  const monthExpenses = useMemo(
    () =>
      data.expenses
        .filter((exp) => getMonthKeyFromDate(exp.date) === selectedMonth)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [data.expenses, selectedMonth]
  );

  const totalMonthSpent = useMemo(
    () => Math.round(monthExpenses.reduce((sum, e) => sum + e.amount, 0) * 100) / 100,
    [monthExpenses]
  );

  const budgetProgress = useMemo(
    () => computeMonthBudgetProgress(data, selectedMonth),
    [data, selectedMonth]
  );

  const monthBal = useMemo(
    () => computeMonthBalances(data, selectedMonth),
    [data, selectedMonth]
  );

  const openCreditBreakdown = useMemo(
    () => computeOpenCreditBreakdown(data.debtTransactions || [], data.friends || []),
    [data.debtTransactions, data.friends]
  );

  const receivablesTotal = useMemo(() => {
    const netByFriend: Record<string, number> = {};
    for (const f of data.friends) {
      netByFriend[f.id] = 0;
    }
    for (const tx of data.debtTransactions) {
      if (!(tx.friendId in netByFriend)) netByFriend[tx.friendId] = 0;
      if (tx.isLoanExpense) {
        netByFriend[tx.friendId] -= getDebtTxRemaining(tx);
      } else if (tx.isBazarExtra) {
        netByFriend[tx.friendId] += getBazarExtraDebtSummary(tx).remaining;
      } else if (tx.type === 'gave' || tx.type === 'repayment_paid') {
        netByFriend[tx.friendId] += tx.amount;
      } else {
        netByFriend[tx.friendId] -= tx.amount;
      }
    }
    let willReceive = 0;
    for (const net of Object.values(netByFriend)) {
      if (net > 0) willReceive += net;
    }
    return Math.round(willReceive * 100) / 100;
  }, [data.friends, data.debtTransactions]);

  const hasAnyRecords =
    data.expenses.length > 0 ||
    data.incomes.length > 0 ||
    data.transfers.length > 0 ||
    data.debtTransactions.length > 0 ||
    data.upcoming.length > 0;

  const needsBackupReminder = useMemo(() => {
    if (!hasAnyRecords) return false;
    const last = data.settings.lastBackupDate;
    if (!last) return true;
    return daysBetween(last, today) >= 7;
  }, [hasAnyRecords, data.settings.lastBackupDate, today]);

  const monthRecord = data.months[selectedMonth] || {
    budget: 0,
    categoryBudgets: {},
  };

  const isBrandEmpty =
    !data.settings.onboardingDismissed &&
    data.expenses.length === 0 &&
    data.incomes.length === 0 &&
    monthRecord.budget === 0 &&
    data.friends.length === 0 &&
    (data.loans?.length || 0) === 0 &&
    totalAccountBalance === 0;

  const recentTransactions = useMemo(() => {
    type TxItem = {
      id: string;
      type: 'expense' | 'income' | 'transfer';
      date: string;
      createdAt: number;
      amount: number;
      title: string;
      subtitle: string;
      relTime: string;
      category?: ExpenseCategory;
      incomeSource?: string;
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
        ]
          .filter(Boolean)
          .join(' · '),
        relTime: formatRelativeTime(exp.createdAt, exp.date, lang),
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
        ]
          .filter(Boolean)
          .join(' · '),
        relTime: formatRelativeTime(inc.createdAt, inc.date, lang),
        incomeSource: inc.source,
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
        ]
          .filter(Boolean)
          .join(' · '),
        relTime: formatRelativeTime(tr.createdAt, tr.date, lang),
      });
    }

    list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    return list.slice(0, 5);
  }, [data.expenses, data.incomes, data.transfers, lang, data.customCategories, isEn]);

  const homeReceivableTotal = useMemo(() => {
    return roundMoney(
      (data.debtTransactions || [])
        .filter((t) => t.isBazarExtra)
        .reduce((sum, t) => sum + getBazarExtraDebtSummary(t).remaining, 0)
    );
  }, [data.debtTransactions]);

  const staleErrandsCount = useMemo(() => {
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    return (data.errands || []).filter(
      (e) =>
        e.status === 'active' &&
        now - new Date(e.date + 'T00:00:00').getTime() >= threeDaysMs
    ).length;
  }, [data.errands]);

  const greetingInfo = useMemo(
    () => buildHomeGreeting(data, lang, isBalanceHidden),
    [data, lang, isBalanceHidden]
  );

  const openHistoryModal = (account: AccountId | 'all') => {
    if (isInDialogCloseCooldown()) return;
    setActiveDialog({ kind: 'history', account });
  };

  const openIncomeModal = () => {
    if (isInDialogCloseCooldown()) return;
    setIncomeAmount('');
    setIncomeAccount(data.settings.lastUsedAccount || 'cash');
    setIncomeSource('pocket_money');
    setCustomIncomeSource('');
    setIncomeDate(today);
    setIncomeNote('');
    setIncomeError('');
    setActiveDialog({ kind: 'income' });
  };

  const openTransferModal = () => {
    if (isInDialogCloseCooldown()) return;
    setTransferFrom('bkash');
    setTransferTo('cash');
    setTransferAmount('');
    setTransferDate(today);
    setTransferNote('');
    setTransferError('');
    setActiveDialog({ kind: 'transfer' });
  };

  const openOpeningModal = () => {
    if (isInDialogCloseCooldown()) return;
    setOpeningInputs({
      bkash: data.openingBalances.bkash > 0 ? String(data.openingBalances.bkash) : '',
      bank: data.openingBalances.bank > 0 ? String(data.openingBalances.bank) : '',
      cash: data.openingBalances.cash > 0 ? String(data.openingBalances.cash) : '',
    });
    setOpeningError('');
    setActiveDialog({ kind: 'opening' });
  };

  const handleSaveIncome = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    const num = parseNumericInput(incomeAmount);
    if (!Number.isFinite(num) || num <= 0) {
      setIncomeError(isEn ? 'Please enter a positive amount' : 'সঠিক ধনাত্মক টাকার পরিমাণ লিখুন');
      return;
    }
    if (!incomeDate) {
      setIncomeError(isEn ? 'Please select a date' : 'তারিখ দিন');
      return;
    }
    isSubmittingRef.current = true;
    setIsSubmitting(true);

    const resolvedSource =
      incomeSource === '__custom__'
        ? customIncomeSource.trim() || 'others'
        : incomeSource;

    onAddIncome({
      amount: Math.round(num * 100) / 100,
      account: incomeAccount,
      date: incomeDate,
      source: resolvedSource,
      note: incomeNote.trim() || getIncomeSourceLabel(resolvedSource, lang),
      monthKey: getMonthKeyFromDate(incomeDate),
    });

    isSubmittingRef.current = false;
    setIsSubmitting(false);
    closeDialog();
  };

  const parsedTransferAmount = parseNumericInput(transferAmount);
  const transferExceedsSource =
    Number.isFinite(parsedTransferAmount) &&
    parsedTransferAmount > 0 &&
    parsedTransferAmount > balances[transferFrom];

  const handleSaveTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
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
    isSubmittingRef.current = true;
    setIsSubmitting(true);

    onAddTransfer({
      fromAccount: transferFrom,
      toAccount: transferTo,
      amount: Math.round(parsedTransferAmount * 100) / 100,
      date: transferDate,
      note: transferNote.trim(),
    });

    isSubmittingRef.current = false;
    setIsSubmitting(false);
    closeDialog();
  };

  const handleSaveOpening = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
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
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    onSaveOpeningBalances(next);
    isSubmittingRef.current = false;
    setIsSubmitting(false);
    closeDialog();
  };

  const hasAlerts =
    openCreditBreakdown.totalAmount > 0 ||
    receivablesTotal > 0 ||
    homeReceivableTotal > 0 ||
    staleErrandsCount > 0 ||
    needsBackupReminder;

  const budgetPercentRaw =
    budgetProgress.budget > 0
      ? Math.round((budgetProgress.actualSpent / budgetProgress.budget) * 100)
      : 0;
  const budgetBarWidth = Math.min(100, Math.max(0, budgetPercentRaw));
  const isOverBudget = budgetProgress.budget > 0 && budgetProgress.actualSpent > budgetProgress.budget;

  const openTemplateEditModal = (tpl: ExpenseTemplate) => {
    setEditingTemplate(tpl);
    setTplName(tpl.name);
    setTplAmount(String(tpl.amount));
    setTplCategory(tpl.category);
    setTplAccount(tpl.account);
    setTplError('');
    setTemplateModalOpen(true);
  };

  return (
    <div className="pt-1 pb-6 min-h-full space-y-3.5 sm:space-y-4">
      {/* 1. Compact Greeting Row directly under Header */}
      <button
        type="button"
        onClick={() => {
          setNameInput(data.settings.userName || '');
          setNameModalOpen(true);
        }}
        className="w-full text-left flex items-center justify-between gap-2 px-1 py-0.5 rounded-2xl hover:bg-white/60 dark:hover:bg-white/5 transition-colors group"
      >
        <div className="min-w-0">
          <p className="text-[15px] font-bold text-[#1F2430] dark:text-[#F5EFF4] leading-snug flex items-center gap-1.5">
            <span className="select-none">{greetingInfo.emoji}</span>
            <span className="truncate">{greetingInfo.line1}</span>
            <Edit3 className="w-3.5 h-3.5 text-[#7A8190] opacity-60 group-hover:opacity-100 shrink-0" />
          </p>
          <p
            className={`text-xs mt-0.5 truncate ${
              greetingInfo.tone === 'warning'
                ? 'text-[#E8590C] dark:text-[#FF8547] font-semibold'
                : greetingInfo.tone === 'info'
                  ? 'text-[#1FA971] dark:text-[#26C281] font-medium'
                  : 'text-[#7A8190] dark:text-[#A496A4]'
            }`}
          >
            {greetingInfo.line2}
          </p>
        </div>
      </button>

      {/* 2. Segmented Switch + Full-Width Month Selector */}
      <div className="space-y-2.5">
        <div
          role="tablist"
          aria-label={isEn ? 'Home views' : 'হোম ভিউ'}
          className="segmented-track w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={homeSubTab === 'overview'}
            onClick={() => setHomeSubTab('overview')}
            className={`segmented-btn ${
              homeSubTab === 'overview'
                ? 'segmented-btn-active-pink'
                : 'text-[#7A8190] dark:text-[#A496A4]'
            }`}
          >
            {isEn ? 'Overview' : 'সারসংক্ষেপ'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={homeSubTab === 'credit'}
            onClick={() => setHomeSubTab('credit')}
            className={`segmented-btn ${
              homeSubTab === 'credit'
                ? 'segmented-btn-active-pink'
                : 'text-[#7A8190] dark:text-[#A496A4]'
            }`}
          >
            <span>{isEn ? 'Buy on Credit' : 'বাকিতে ক্রয়'}</span>
            {openCreditBreakdown.openCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  homeSubTab === 'credit'
                    ? 'bg-white/25 text-white'
                    : 'bg-[#E2136E]/12 text-[#E2136E] dark:text-[#FF4D94]'
                }`}
              >
                {formatDigits(openCreditBreakdown.openCount, lang)}
              </span>
            )}
          </button>
        </div>

        <div className="w-full h-[44px] flex items-center justify-between bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.10)] rounded-[16px] px-2 shadow-[0_4px_14px_rgba(226,19,110,0.04)]">
          <button
            type="button"
            onClick={() => onChangeMonth(getPrevMonthKey(selectedMonth))}
            aria-label={isEn ? 'Previous month' : 'আগের মাস'}
            className="w-9 h-9 flex items-center justify-center rounded-xl text-[#7A8190] dark:text-[#A496A4] hover:text-[#E2136E] dark:hover:text-[#FF4D94] transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold text-[#1F2430] dark:text-[#F5EFF4] whitespace-nowrap">
            {formatBengaliMonthYear(selectedMonth, lang)}
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(getNextMonthKey(selectedMonth))}
            aria-label={isEn ? 'Next month' : 'পরের মাস'}
            disabled={selectedMonth >= nextMonth}
            className="w-9 h-9 flex items-center justify-center rounded-xl text-[#7A8190] dark:text-[#A496A4] hover:text-[#E2136E] dark:hover:text-[#FF4D94] transition-colors disabled:opacity-35 disabled:pointer-events-none"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {homeSubTab === 'credit' ? (
        <HomeCreditTab
          data={data}
          balances={balances}
          onSettleLoanDebt={onSettleLoanDebt}
          onSmartSettleBatch={onSmartSettleBatch}
          onUndoDebtSettlement={onUndoDebtSettlement}
          onUpdateSingleSettlement={onUpdateSingleSettlement}
          onOpenAddCredit={onOpenQuickAdd}
          onNavigateDebts={() => onNavigateTab('debts')}
        />
      ) : (
        <>
          {/* 3. Hero Gradient Balance Card (#4A0A33 -> #B5155F) with 3 Glass Tiles */}
          <section
            aria-label={isEn ? 'Total Balance & Accounts' : 'মোট ব্যালেন্স ও অ্যাকাউন্ট'}
            className="rounded-[24px] bg-gradient-to-br from-[#4A0A33] via-[#7A104B] to-[#B5155F] text-white p-4 sm:p-5 shadow-[0_12px_28px_rgba(116,13,67,0.28)] space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-medium text-[#FFE6F1]">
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
                    className="min-h-[36px] min-w-[36px] -my-1.5 flex items-center justify-center rounded-xl text-[#FFE6F1]/90 hover:text-white transition-colors"
                  >
                    {isBalanceHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  {!isCurrentMonth && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/18 text-white whitespace-nowrap">
                      {isEn ? "Today's Live Balance" : 'আজকের লাইভ ব্যালেন্স'}
                    </span>
                  )}
                </div>

                <p
                  className={`text-[30px] sm:text-[34px] font-extrabold tracking-tight tabular-nums leading-tight ${
                    totalAccountBalance < 0 ? 'text-[#FF8A8A]' : 'text-white'
                  }`}
                >
                  {isBalanceHidden ? '৳ ••••••' : formatTaka(totalAccountBalance, { lang })}
                </p>
              </div>

              <WalletCoinsIllustration />
            </div>

            {/* Three equal high-contrast glass tiles: bKash, Bank, Cash */}
            <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
              {/* bKash */}
              <button
                type="button"
                onClick={() => openHistoryModal('bkash')}
                className="min-h-[70px] rounded-[16px] bg-white/12 border border-white/20 p-2.5 sm:p-3 text-left flex flex-col justify-between transition-transform duration-150 active:scale-[0.98] hover:bg-white/18"
              >
                <div className="flex items-center gap-1 min-w-0">
                  <Smartphone className="w-3.5 h-3.5 text-[#FFE6F1] shrink-0" />
                  <span className="text-[11px] sm:text-xs font-bold text-[#FFE6F1] truncate">
                    {isEn ? 'bKash' : 'বিকাশ'}
                  </span>
                </div>
                <p
                  className={`mt-1.5 text-xs sm:text-sm font-bold tabular-nums truncate ${
                    balances.bkash < 0 ? 'text-[#FF8A8A]' : 'text-white'
                  }`}
                >
                  {isBalanceHidden ? '••••' : formatTaka(balances.bkash, { lang })}
                </p>
              </button>

              {/* Bank */}
              <button
                type="button"
                onClick={() => openHistoryModal('bank')}
                className="min-h-[70px] rounded-[16px] bg-white/12 border border-white/20 p-2.5 sm:p-3 text-left flex flex-col justify-between transition-transform duration-150 active:scale-[0.98] hover:bg-white/18"
              >
                <div className="flex items-center gap-1 min-w-0">
                  <Landmark className="w-3.5 h-3.5 text-[#DCE8FF] shrink-0" />
                  <span className="text-[11px] sm:text-xs font-bold text-[#DCE8FF] truncate">
                    {isEn ? 'Bank' : 'ব্যাংক'}
                  </span>
                </div>
                <p
                  className={`mt-1.5 text-xs sm:text-sm font-bold tabular-nums truncate ${
                    balances.bank < 0 ? 'text-[#FF8A8A]' : 'text-white'
                  }`}
                >
                  {isBalanceHidden ? '••••' : formatTaka(balances.bank, { lang })}
                </p>
              </button>

              {/* Cash */}
              <button
                type="button"
                onClick={() => openHistoryModal('cash')}
                className="min-h-[70px] rounded-[16px] bg-white/12 border border-white/20 p-2.5 sm:p-3 text-left flex flex-col justify-between transition-transform duration-150 active:scale-[0.98] hover:bg-white/18"
              >
                <div className="flex items-center gap-1 min-w-0">
                  <Wallet className="w-3.5 h-3.5 text-[#D9F7E7] shrink-0" />
                  <span className="text-[11px] sm:text-xs font-bold text-[#D9F7E7] truncate">
                    {isEn ? 'Cash' : 'হাতে নগদ'}
                  </span>
                </div>
                <p
                  className={`mt-1.5 text-xs sm:text-sm font-bold tabular-nums truncate ${
                    balances.cash < 0 ? 'text-[#FF8A8A]' : 'text-white'
                  }`}
                >
                  {isBalanceHidden ? '••••' : formatTaka(balances.cash, { lang })}
                </p>
              </button>
            </div>
          </section>

          {/* 4. Three Compact Action Cards: Add Expense, Add Income, Transfer */}
          <section
            aria-label={isEn ? 'Quick Actions' : 'দ্রুত কাজ'}
            className="grid grid-cols-3 gap-2.5"
          >
            {/* Add Expense */}
            <button
              type="button"
              onClick={() => {
                if (!isInDialogCloseCooldown()) onOpenQuickAdd();
              }}
              className="min-h-[112px] rounded-[18px] bg-[#FCEEF5] dark:bg-[#2B1523] border border-[#E2136E]/20 p-3 flex flex-col items-start justify-between text-left shadow-[0_4px_12px_rgba(226,19,110,0.06)] transition-transform duration-150 active:scale-[0.98]"
            >
              <div className="w-9 h-9 rounded-full bg-white dark:bg-[#211421] flex items-center justify-center relative shadow-2xs">
                <Wallet className="w-4 h-4 text-[#E2136E] dark:text-[#FF4D94]" />
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#E2136E] text-white flex items-center justify-center">
                  <Minus className="w-2.5 h-2.5" strokeWidth={3} />
                </span>
              </div>
              <div className="w-full flex items-end justify-between gap-1">
                <span className="text-xs font-bold text-[#1F2430] dark:text-[#F5EFF4] leading-tight">
                  {isEn ? 'Add\nExpense' : 'খরচ\nযোগ'}
                </span>
                <span className="w-6 h-6 rounded-full bg-white/90 dark:bg-white/10 text-[#E2136E] dark:text-[#FF4D94] flex items-center justify-center shrink-0">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>

            {/* Add Income */}
            <button
              type="button"
              onClick={openIncomeModal}
              className="min-h-[112px] rounded-[18px] bg-[#EAF9F1] dark:bg-[#132920] border border-[#1FA971]/20 p-3 flex flex-col items-start justify-between text-left shadow-[0_4px_12px_rgba(31,169,113,0.06)] transition-transform duration-150 active:scale-[0.98]"
            >
              <div className="w-9 h-9 rounded-full bg-white dark:bg-[#211421] flex items-center justify-center relative shadow-2xs">
                <Wallet className="w-4 h-4 text-[#1FA971] dark:text-[#26C281]" />
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#1FA971] text-white flex items-center justify-center">
                  <Plus className="w-2.5 h-2.5" strokeWidth={3} />
                </span>
              </div>
              <div className="w-full flex items-end justify-between gap-1">
                <span className="text-xs font-bold text-[#1F2430] dark:text-[#F5EFF4] leading-tight">
                  {isEn ? 'Add\nIncome' : 'আয়\nযোগ'}
                </span>
                <span className="w-6 h-6 rounded-full bg-white/90 dark:bg-white/10 text-[#1FA971] dark:text-[#26C281] flex items-center justify-center shrink-0">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>

            {/* Transfer */}
            <button
              type="button"
              onClick={openTransferModal}
              className="min-h-[112px] rounded-[18px] bg-[#EDF4FD] dark:bg-[#142236] border border-[#2B7BE4]/20 p-3 flex flex-col items-start justify-between text-left shadow-[0_4px_12px_rgba(43,123,228,0.06)] transition-transform duration-150 active:scale-[0.98]"
            >
              <div className="w-9 h-9 rounded-full bg-white dark:bg-[#211421] flex items-center justify-center shadow-2xs">
                <ArrowLeftRight className="w-4 h-4 text-[#2B7BE4] dark:text-[#4D96F2]" />
              </div>
              <div className="w-full flex items-end justify-between gap-1">
                <span className="text-xs font-bold text-[#1F2430] dark:text-[#F5EFF4] leading-tight">
                  {isEn ? 'Transfer' : 'ট্রান্সফার'}
                </span>
                <span className="w-6 h-6 rounded-full bg-white/90 dark:bg-white/10 text-[#2B7BE4] dark:text-[#4D96F2] flex items-center justify-center shrink-0">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          </section>

          {/* Optional first-launch prompt only when brand empty */}
          {isBrandEmpty && (
            <section className="rounded-[24px] bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.12)] p-4 space-y-3 shadow-[0_6px_20px_rgba(226,19,110,0.06)]">
              <p className="text-sm font-bold text-[#1F2430] dark:text-[#F5EFF4]">
                {isEn ? 'Welcome to Hisab' : 'হিসাব-এ স্বাগতম'}
              </p>
              <p className="text-xs font-medium text-[#7A8190] dark:text-[#A496A4]">
                {isEn
                  ? 'Set your current account balances or explore with sample data.'
                  : 'শুরু করতে অ্যাকাউন্টের বর্তমান ব্যালেন্স লিখুন বা নমুনা ডাটা দেখুন।'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={openOpeningModal}
                  className="min-h-[44px] px-4 rounded-2xl bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-xs font-bold text-white"
                >
                  {isEn ? 'Set Balances' : 'ব্যালেন্স সেট করুন'}
                </button>
                <button
                  type="button"
                  onClick={onChooseSampleData}
                  className="min-h-[44px] px-4 rounded-2xl border border-[rgba(226,19,110,0.14)] text-xs font-medium text-[#1F2430] dark:text-[#F5EFF4]"
                >
                  {isEn ? 'Sample Data' : 'নমুনা ডাটা'}
                </button>
                <button
                  type="button"
                  onClick={onDismissOnboarding}
                  className="min-h-[44px] px-3 rounded-2xl text-xs font-medium text-[#7A8190] dark:text-[#A496A4]"
                >
                  {isEn ? 'Dismiss' : 'বাদ দিন'}
                </button>
              </div>
            </section>
          )}

          {/* 5. QUICK EXPENSE Templates Row */}
          <section aria-label={isEn ? 'Quick Expense Templates' : 'দ্রুত খরচ'} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#F5A524] fill-[#F5A524] shrink-0" />
                <h3 className="text-xs font-extrabold text-[#1F2430] dark:text-[#F5EFF4] uppercase tracking-wide">
                  {isEn ? 'QUICK EXPENSE' : 'দ্রুত খরচ'}
                </h3>
              </div>
              <span className="text-[11px] text-[#7A8190] dark:text-[#A496A4] truncate">
                {isEn ? 'Tap to add • Long press to edit' : 'ট্যাপে যোগ • চেপে ধরে এডিট'}
              </span>
            </div>

            <div className="overflow-x-auto no-scrollbar fade-mask-right-24 flex items-center gap-2 py-1 pr-6">
              {userTemplates.length === 0 &&
                starterTemplates.map((st, idx) => (
                  <button
                    key={`starter-${idx}`}
                    type="button"
                    onClick={() => {
                      onSaveTemplate({
                        name: st.name,
                        amount: st.amount,
                        category: st.category,
                        account: st.account,
                      });
                      onUseTemplate({
                        id: 'temp-' + idx,
                        name: st.name,
                        amount: st.amount,
                        category: st.category,
                        account: st.account,
                        createdAt: Date.now(),
                      });
                    }}
                    className="min-h-[42px] px-3 rounded-[16px] bg-white dark:bg-[#211421] border border-dashed border-[#E2136E]/35 text-xs font-semibold text-[#1F2430] dark:text-[#F5EFF4] shrink-0 flex items-center gap-1.5 shadow-[0_2px_8px_rgba(226,19,110,0.04)] hover:border-[#E2136E] transition-colors"
                  >
                    <CategoryIcon
                      categoryId={st.category}
                      customCategories={data.customCategories}
                      className="w-3.5 h-3.5"
                    />
                    <span>{st.name}</span>
                    <span className="text-[#E2136E] dark:text-[#FF4D94] font-bold tabular-nums">
                      {isBalanceHidden ? '••' : `৳${formatDigits(st.amount, lang)}`}
                    </span>
                  </button>
                ))}

              {userTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onPointerDown={() => {
                    tplLongPressedRef.current = false;
                    tplLongPressRef.current = window.setTimeout(() => {
                      tplLongPressedRef.current = true;
                      openTemplateEditModal(tpl);
                    }, 500);
                  }}
                  onPointerUp={() => {
                    if (tplLongPressRef.current) {
                      clearTimeout(tplLongPressRef.current);
                      tplLongPressRef.current = null;
                    }
                  }}
                  onPointerCancel={() => {
                    if (tplLongPressRef.current) {
                      clearTimeout(tplLongPressRef.current);
                      tplLongPressRef.current = null;
                    }
                  }}
                  onPointerMove={() => {
                    if (tplLongPressRef.current) {
                      clearTimeout(tplLongPressRef.current);
                      tplLongPressRef.current = null;
                    }
                  }}
                  onClick={() => {
                    if (tplLongPressedRef.current) {
                      tplLongPressedRef.current = false;
                      return;
                    }
                    onUseTemplate(tpl);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    openTemplateEditModal(tpl);
                  }}
                  title={isEn ? 'Tap to add • Long press to edit' : 'ট্যাপে যোগ • চেপে ধরে এডিট'}
                  className="min-h-[42px] px-3 rounded-[16px] bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.12)] text-xs font-bold text-[#1F2430] dark:text-[#F5EFF4] shrink-0 flex items-center gap-1.5 shadow-[0_3px_10px_rgba(226,19,110,0.05)] hover:border-[#E2136E] transition-colors select-none"
                >
                  <CategoryIcon
                    categoryId={tpl.category}
                    customCategories={data.customCategories}
                    className="w-3.5 h-3.5"
                  />
                  <span>{tpl.name}</span>
                  <span className="text-[#E2136E] dark:text-[#FF4D94] tabular-nums">
                    {isBalanceHidden ? '••' : `৳${formatDigits(tpl.amount, lang)}`}
                  </span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  setEditingTemplate(null);
                  setTplName('');
                  setTplAmount('');
                  setTplCategory('food');
                  setTplAccount(data.settings.lastUsedAccount || 'cash');
                  setTplError('');
                  setTemplateModalOpen(true);
                }}
                className="min-h-[42px] px-3 rounded-[16px] border border-dashed border-[#E2136E] bg-[#FDE7F1]/45 dark:bg-[#E2136E]/12 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] shrink-0 flex items-center gap-1 transition-colors hover:bg-[#FDE7F1]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Add New' : 'নতুন যোগ'}</span>
              </button>
            </div>
          </section>

          {/* 6. "This Month Spent" Card with Opening -> Closing and Gradient Progress Bar */}
          <button
            type="button"
            onClick={() => onNavigateTab('reports')}
            className="w-full text-left rounded-[24px] bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.10)] p-4 sm:p-5 shadow-[0_6px_20px_rgba(226,19,110,0.06)] space-y-2.5 transition-transform duration-150 active:scale-[0.99]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#7A8190] dark:text-[#A496A4]">
                  {isEn ? 'This Month Spent' : 'এই মাসের খরচ'} ·{' '}
                  {formatBengaliMonthYear(selectedMonth, lang)}
                </p>
                <p className="mt-0.5 text-2xl font-extrabold text-[#1F2430] dark:text-[#F5EFF4] tabular-nums">
                  {isBalanceHidden ? '৳ ••••••' : formatTaka(totalMonthSpent, { lang })}
                </p>
                <p className="text-[11px] text-[#7A8190] dark:text-[#A496A4] mt-0.5 tabular-nums">
                  {isEn ? 'Start: ' : 'শুরুতে '}
                  {isBalanceHidden ? '৳ •••' : formatTaka(monthBal.totalOpening, { lang })} →{' '}
                  {isEn ? 'End: ' : 'শেষে '}
                  {isBalanceHidden ? '৳ •••' : formatTaka(monthBal.totalClosing, { lang })}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94]">
                  <span>{isEn ? 'Reports' : 'রিপোর্ট'}</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </div>
            </div>

            {budgetProgress.budget > 0 && (
              <div className="space-y-1.5 pt-0.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-medium text-[#7A8190] dark:text-[#A496A4]">
                    {isEn ? 'Budget: ' : 'বাজেট: '}
                    {isBalanceHidden ? '••••' : formatTaka(budgetProgress.budget, { lang })}
                  </span>
                  <span
                    className={`font-bold ${
                      isOverBudget
                        ? 'text-[#DC2626] dark:text-[#F87171]'
                        : 'text-[#1FA971] dark:text-[#26C281]'
                    }`}
                  >
                    {formatPercent(budgetPercentRaw, lang)}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#F3EBF0] dark:bg-[#2E1F2D] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      isOverBudget
                        ? 'bg-[#DC2626]'
                        : 'bg-gradient-to-r from-[#E2136E] to-[#FF6B2B]'
                    }`}
                    style={{ width: `${budgetBarWidth}%` }}
                  />
                </div>
              </div>
            )}

            {budgetProgress.budget === 0 &&
              (() => {
                const prevM = getPrevMonthKey(selectedMonth);
                const prevRec = data.months[prevM];
                const prevBudget = prevRec?.budget || 0;
                if (prevBudget > 0 && onCopyPreviousMonthBudget) {
                  return (
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyPreviousMonthBudget(selectedMonth);
                      }}
                      className="pt-1 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-[#7A8190] dark:text-[#A496A4]">
                        {isEn
                          ? `Last month: ${formatTaka(prevBudget, { lang })}`
                          : `গত মাসের বাজেট: ${formatTaka(prevBudget, { lang })}`}
                      </span>
                      <span className="px-2.5 py-1 rounded-xl bg-[#E2136E]/10 hover:bg-[#E2136E]/20 text-[#E2136E] dark:text-[#FF4D94] text-[11px] font-bold transition-colors">
                        {isEn ? "Copy Last Month's Budget" : 'গত মাসের বাজেট কপি করুন'}
                      </span>
                    </div>
                  );
                }
                return null;
              })()}
          </button>

          {/* 7. Recent Transactions with 44px emoji tiles and relative timestamps */}
          <section className="rounded-[24px] bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.10)] p-4 sm:p-5 shadow-[0_6px_20px_rgba(226,19,110,0.06)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#1F2430] dark:text-[#F5EFF4]">
                {isEn ? 'Recent Transactions' : 'সাম্প্রতিক লেনদেন'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('expenses')}
                className="min-h-[36px] px-2 -mr-2 flex items-center gap-0.5 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94]"
              >
                <span>{isEn ? 'See All' : 'সব দেখুন'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentTransactions.length === 0 ? (
              <p className="py-5 text-center text-xs font-medium text-[#7A8190] dark:text-[#A496A4]">
                {isEn ? 'No transactions recorded yet.' : 'এখনো কোনো লেনদেন লেখা হয়নি।'}
              </p>
            ) : (
              <div className="divide-y divide-[rgba(226,19,110,0.08)]">
                {recentTransactions.map((item) => {
                  const isExpense = item.type === 'expense';
                  const isIncome = item.type === 'income';
                  const content = (
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {isExpense && item.category ? (
                          <CategoryIcon
                            categoryId={item.category}
                            customCategories={data.customCategories}
                            tile
                            tileSize="md"
                          />
                        ) : (
                          <div
                            className={`w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0 text-lg ${
                              isIncome
                                ? 'bg-[#E8F7F0] dark:bg-[#1FA971]/20 text-[#1FA971]'
                                : 'bg-[#EAF2FD] dark:bg-[#2B7BE4]/20 text-[#2B7BE4]'
                            }`}
                          >
                            {isIncome ? (
                              <span>{getIncomeSourceEmoji(item.incomeSource)}</span>
                            ) : (
                              <ArrowLeftRight className="w-5 h-5" />
                            )}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1F2430] dark:text-[#F5EFF4] truncate">
                            {item.title}
                          </p>
                          <p className="text-xs text-[#7A8190] dark:text-[#A496A4] truncate">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`text-sm font-bold tabular-nums ${
                            isIncome
                              ? 'text-[#1FA971] dark:text-[#26C281]'
                              : isExpense
                                ? 'text-[#1F2430] dark:text-[#F5EFF4]'
                                : 'text-[#2B7BE4] dark:text-[#4D96F2]'
                          }`}
                        >
                          {isBalanceHidden
                            ? '••••'
                            : `${isIncome ? '+' : isExpense ? '-' : ''}${formatTaka(item.amount, { lang })}`}
                        </p>
                        <p className="text-[11px] text-[#7A8190] dark:text-[#A496A4]">
                          {item.relTime}
                        </p>
                      </div>
                    </div>
                  );

                  if (item.expenseRef) {
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (!isInDialogCloseCooldown()) onEditExpense(item.expenseRef!);
                        }}
                        className="w-full text-left"
                      >
                        {content}
                      </button>
                    );
                  }

                  return <div key={item.id}>{content}</div>;
                })}
              </div>
            )}
          </section>

          {/* 8. Conditional small alert chips ONLY when needed */}
          {hasAlerts && (
            <div className="flex flex-wrap gap-2">
              {openCreditBreakdown.totalAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setHomeSubTab('credit')}
                  className="min-h-[42px] px-3.5 rounded-[16px] bg-[#FCEEF5] dark:bg-[#E2136E]/16 border border-[#E2136E]/25 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] flex items-center gap-1.5 tabular-nums"
                >
                  <Store className="w-4 h-4 shrink-0" />
                  <span>
                    {isEn ? 'Credit Dues' : 'বাকিতে ক্রয়'}{' '}
                    {isBalanceHidden ? '••••' : formatTaka(openCreditBreakdown.totalAmount, { lang })}
                  </span>
                </button>
              )}

              {receivablesTotal > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('debts')}
                  className="min-h-[42px] px-3.5 rounded-[16px] bg-[#E8F7F0] dark:bg-[#1FA971]/16 border border-[#1FA971]/25 text-xs font-bold text-[#1FA971] dark:text-[#26C281] flex items-center gap-1.5 tabular-nums"
                >
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                  <span>
                    {isEn ? 'Receivable' : 'বাকি পাওনা'}{' '}
                    {isBalanceHidden ? '••••' : formatTaka(receivablesTotal, { lang })}
                  </span>
                </button>
              )}

              {homeReceivableTotal > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('debts')}
                  className="min-h-[42px] px-3.5 rounded-[16px] bg-[#FEF6E9] dark:bg-[#F5A524]/16 border border-[#F5A524]/30 text-xs font-bold text-[#D97706] dark:text-[#FFB340] flex items-center gap-1.5 tabular-nums"
                >
                  <HomeIcon className="w-4 h-4 shrink-0" />
                  <span>
                    {isEn ? 'Home Owes Me' : 'বাড়ির কাছে পাওনা'}{' '}
                    {isBalanceHidden ? '••••' : formatTaka(homeReceivableTotal, { lang })}
                  </span>
                </button>
              )}

              {staleErrandsCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('bazar')}
                  className="min-h-[42px] px-3.5 rounded-[16px] bg-[#FDF1EA] dark:bg-[#E8590C]/16 border border-[#E8590C]/25 text-xs font-bold text-[#E8590C] dark:text-[#FF8547] flex items-center gap-1.5 tabular-nums"
                >
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>
                    {isEn
                      ? `${staleErrandsCount} Errand${staleErrandsCount > 1 ? 's' : ''} (3d+)`
                      : `${formatDigits(staleErrandsCount, lang)}টি কাজ ৩+ দিন`}
                  </span>
                </button>
              )}

              {needsBackupReminder && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('settings')}
                  className="min-h-[42px] px-3.5 rounded-[16px] bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.14)] text-xs font-bold text-[#1F2430] dark:text-[#F5EFF4] flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4 text-[#2B7BE4] shrink-0" />
                  <span>{isEn ? 'Backup Reminder' : 'ব্যাকআপ নিন'}</span>
                </button>
              )}
            </div>
          )}
        </>
      )}

      {/* User Name Quick Edit Modal */}
      {nameModalOpen && (
        <div
          className="fixed modal-above-nav z-[90] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Your Name' : 'আপনার নাম'}
          onClick={() => setNameModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[24px] bg-white dark:bg-[#211421] p-5 shadow-2xl space-y-4 animate-wallet-in"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1F2430] dark:text-[#F5EFF4]">
                {isEn ? 'Your Name (Optional)' : 'আপনার নাম (ঐচ্ছিক)'}
              </h3>
              <button
                type="button"
                onClick={() => setNameModalOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#7A8190] hover:bg-pink-50 dark:hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onUpdateUserName?.(nameInput.trim());
                setNameModalOpen(false);
              }}
              className="space-y-3"
            >
              <input
                type="text"
                autoFocus
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={isEn ? 'e.g. Emon' : 'যেমন: ইমন'}
                className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#FFF4F9]/60 dark:bg-[#150B14] border border-[rgba(226,19,110,0.14)] text-sm font-semibold text-[#1F2430] dark:text-[#F5EFF4]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setNameModalOpen(false)}
                  className="flex-1 wallet-btn-secondary text-sm"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button type="submit" className="flex-1 wallet-btn-primary text-sm">
                  {isEn ? 'Save' : 'সংরক্ষণ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Account History Modal (tapping bKash, Bank, or Cash tile) */}
      <AccountHistoryModal
        isOpen={activeDialog.kind === 'history'}
        initialAccount={activeDialog.kind === 'history' ? activeDialog.account : 'all'}
        data={data}
        balances={balances}
        onClose={() => setActiveDialog({ kind: 'none' })}
        onDeleteTransfer={onDeleteTransfer}
      />

      {/* Add Income Modal */}
      {activeDialog.kind === 'income' && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Add Income' : 'আয় যোগ করুন'}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmittingRef.current) closeDialog();
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in"
          >
            <div className="w-10 h-1.5 bg-[#ECECF1] dark:bg-[#2A2536] rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Add Income' : 'আয় যোগ করুন'}
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={closeDialog}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-[#F6F6F8] dark:hover:bg-[#2A2536]"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveIncome} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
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
                  className="w-full min-h-[48px] px-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-xl font-bold text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#1FA971] tabular-nums"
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
              <div>
                <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1.5">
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
                        className={`min-h-[36px] px-3 rounded-[12px] text-xs font-medium border transition-colors ${
                          selected
                            ? 'bg-[#1FA971] text-white border-transparent'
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
                    className={`min-h-[36px] px-3 rounded-[12px] text-xs font-medium border transition-colors ${
                      incomeSource === '__custom__'
                        ? 'bg-[#1FA971] text-white border-transparent'
                        : 'bg-[#F6F6F8] dark:bg-[#121018] text-[#1F2430] dark:text-[#F1EEF5] border-[#ECECF1] dark:border-[#2A2536]'
                    }`}
                  >
                    {isEn ? 'Custom' : 'নিজস্ব'}
                  </button>
                </div>
                {incomeSource === '__custom__' && (
                  <input
                    type="text"
                    placeholder={isEn ? 'Enter source name' : 'উৎসের নাম লিখুন'}
                    value={customIncomeSource}
                    onChange={(e) => setCustomIncomeSource(e.target.value)}
                    className="mt-2 w-full min-h-[44px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#1FA971]"
                  />
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
                    {isEn ? 'Date' : 'তারিখ'}
                  </label>
                  <input
                    type="date"
                    value={incomeDate}
                    onChange={(e) => setIncomeDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#1FA971]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
                    {isEn ? 'Note' : 'নোট'}
                  </label>
                  <input
                    type="text"
                    placeholder={isEn ? 'e.g. Tuition' : 'যেমন: টিউশনি'}
                    value={incomeNote}
                    onChange={(e) => setIncomeNote(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#1FA971]"
                  />
                </div>
              </div>
              {incomeError && (
                <p className="text-xs font-medium text-[#DC2626] dark:text-[#F87171]">{incomeError}</p>
              )}
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={closeDialog}
                  className="flex-1 min-h-[48px] wallet-btn-secondary text-sm"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-[2] min-h-[48px] rounded-[14px] bg-[#1FA971] text-sm font-bold text-white shadow-sm disabled:opacity-60"
                >
                  {isSubmitting
                    ? isEn
                      ? 'Saving...'
                      : 'সংরক্ষণ হচ্ছে...'
                    : isEn
                      ? 'Save Income'
                      : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Modal */}
      {activeDialog.kind === 'transfer' && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Transfer Between Accounts' : 'অ্যাকাউন্ট ট্রান্সফার'}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmittingRef.current) closeDialog();
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in"
          >
            <div className="w-10 h-1.5 bg-[#ECECF1] dark:bg-[#2A2536] rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Transfer Between Accounts' : 'অ্যাকাউন্ট ট্রান্সফার'}
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={closeDialog}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-[#F6F6F8] dark:hover:bg-[#2A2536]"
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
                <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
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
                  className="w-full min-h-[48px] px-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-xl font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#2B7BE4]"
                />
              </div>
              {transferExceedsSource && (
                <div className="rounded-[14px] bg-[#E2136E]/10 border border-[#E2136E]/25 px-3 py-2 flex items-start gap-2 text-xs text-[#1F2430] dark:text-[#F1EEF5]">
                  <AlertTriangle className="w-4 h-4 text-[#E2136E] shrink-0 mt-0.5" />
                  <span>
                    {isEn
                      ? `Warning: ${getAccountLabel(transferFrom, lang)} only has ${formatTaka(balances[transferFrom], { lang })}.`
                      : `সতর্কতা: ${getAccountLabel(transferFrom, lang)} অ্যাকাউন্টে আছে ${formatTaka(balances[transferFrom], { lang })}।`}
                  </span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
                    {isEn ? 'Date' : 'তারিখ'}
                  </label>
                  <input
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#2B7BE4]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
                    {isEn ? 'Note (optional)' : 'নোট (ঐচ্ছিক)'}
                  </label>
                  <input
                    type="text"
                    placeholder={isEn ? 'e.g. Cash out' : 'যেমন: ক্যাশ আউট'}
                    value={transferNote}
                    onChange={(e) => setTransferNote(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#2B7BE4]"
                  />
                </div>
              </div>
              {transferError && (
                <p className="text-xs font-medium text-[#DC2626] dark:text-[#F87171]">{transferError}</p>
              )}
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={closeDialog}
                  className="flex-1 min-h-[48px] wallet-btn-secondary text-sm"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-[2] min-h-[48px] rounded-[14px] bg-[#2B7BE4] text-sm font-bold text-white shadow-sm disabled:opacity-60"
                >
                  {isSubmitting
                    ? isEn
                      ? 'Saving...'
                      : 'সংরক্ষণ হচ্ছে...'
                    : isEn
                      ? 'Transfer'
                      : 'ট্রান্সফার করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Opening Balances Modal (only from first-launch empty prompt) */}
      {activeDialog.kind === 'opening' && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Set Opening Balances' : 'শুরুর ব্যালেন্স সেট করুন'}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmittingRef.current) closeDialog();
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in"
          >
            <div className="w-10 h-1.5 bg-[#ECECF1] dark:bg-[#2A2536] rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Account Balances' : 'অ্যাকাউন্টের বর্তমান ব্যালেন্স'}
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={closeDialog}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-[#F6F6F8] dark:hover:bg-[#2A2536]"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveOpening} className="space-y-3.5">
              {CASH_ACCOUNTS.map((acc) => (
                <div key={acc}>
                  <label className="block text-xs font-medium text-[#1F2430] dark:text-[#F1EEF5] mb-1">
                    {getAccountLabel(acc, lang)} (৳)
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
                    className="w-full min-h-[46px] px-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-lg font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                  />
                </div>
              ))}
              {openingError && (
                <p className="text-xs font-medium text-[#DC2626] dark:text-[#F87171]">{openingError}</p>
              )}
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={closeDialog}
                  className="flex-1 min-h-[48px] wallet-btn-secondary text-sm"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-[2] min-h-[48px] wallet-btn-primary text-sm"
                >
                  {isEn ? 'Save' : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {templateModalOpen && (
        <div
          onClick={() => setTemplateModalOpen(false)}
          className="fixed modal-above-nav z-[65] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] p-5 shadow-2xl space-y-4 animate-wallet-in max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
                {editingTemplate
                  ? (isEn ? 'Edit Quick Template' : 'টেমপ্লেট সম্পাদনা করুন')
                  : (isEn ? 'Create Quick Template' : 'নতুন টেমপ্লেট তৈরি করুন')}
              </h3>
              <button
                type="button"
                onClick={() => setTemplateModalOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const num = parseNumericInput(tplAmount);
                if (!tplName.trim()) {
                  setTplError(isEn ? 'Enter template name' : 'টেমপ্লেটের নাম দিন');
                  return;
                }
                if (!Number.isFinite(num) || num <= 0) {
                  setTplError(isEn ? 'Enter valid amount' : 'সঠিক টাকার পরিমাণ দিন');
                  return;
                }
                onSaveTemplate(
                  {
                    name: tplName.trim(),
                    amount: Math.round(num * 100) / 100,
                    category: tplCategory,
                    account: tplAccount,
                  },
                  editingTemplate?.id
                );
                setTemplateModalOpen(false);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                  {isEn ? 'Template Name (e.g. Tea)' : 'টেমপ্লেটের নাম (যেমন: চা)'}
                </label>
                <input
                  type="text"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder={isEn ? 'e.g. Tea' : 'যেমন: চা'}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                  {isEn ? 'Amount (৳)' : 'টাকা (৳)'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={tplAmount}
                  onChange={(e) => setTplAmount(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                  {isEn ? 'Category' : 'ক্যাটাগরি'}
                </label>
                <CategoryPicker
                  value={tplCategory}
                  onChange={(cat) => setTplCategory(cat)}
                  lang={lang}
                  customCategories={data.customCategories}
                />
              </div>

              <AccountSelector
                value={tplAccount}
                onChange={(acc) => {
                  if (acc !== 'loan') setTplAccount(acc);
                }}
                balances={balances}
                lang={lang}
                includeLoan={false}
                label={isEn ? 'Default Account' : 'ডিফল্ট অ্যাকাউন্ট'}
              />

              {tplError && (
                <p className="text-xs font-medium text-red-600" role="alert">
                  {tplError}
                </p>
              )}

              <div className="flex gap-2 pt-2">
                {editingTemplate && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteTemplate(editingTemplate.id);
                      setTemplateModalOpen(false);
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-red-600/10 border border-red-600/25 text-xs font-bold text-red-600"
                  >
                    {isEn ? 'Delete' : 'মুছুন'}
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 wallet-btn-primary text-sm min-h-[44px]"
                >
                  {isEn ? 'Save Template' : 'টেমপ্লেট সেভ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
