import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  History,
  Landmark,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AccountId,
  CashAccountId,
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
  computeAccountBalances,
  computeLoanTotals,
  computeUnsettledLoanDebtsTotal,
  formatBengaliDate,
  formatBengaliMonthYear,
  formatDigits,
  formatTaka,
  getAccountLabel,
  getCurrentMonthKey,
  getMonthKeyFromDate,
  getNextMonthKey,
  getPrevMonthKey,
  getTodayISO,
  parseNumericInput,
} from '../utils/bengali';
import { getIncomeSourceLabel, INCOME_SOURCES } from '../utils/categories';
import { computeMonthBalances } from '../utils/balanceCarryForward';
import { AccountHistoryModal } from './AccountHistoryModal';
import { AccountSelector } from './AccountSelector';
import { LoansModal } from './LoansModal';


interface AccountsViewProps {
  data: HisabData;
  onNavigateTab: (tab: TabId) => void;
  onSaveOpeningBalances: (balances: Record<CashAccountId, number>) => void;
  onAddTransfer: (transfer: Omit<TransferEntry, 'id' | 'createdAt'>) => void;
  onDeleteTransfer: (id: string) => void;
  onAddIncome: (entry: Omit<IncomeEntry, 'id' | 'createdAt'>) => void;
  onDeleteIncome: (id: string) => void;
  onSaveLoan: (loan: Omit<LoanEntry, 'id' | 'createdAt'>, editId?: string) => void;
  onDeleteLoan: (loanId: string) => void;
  onSaveLoanRepayment: (
    repayment: Omit<LoanRepayment, 'id' | 'createdAt' | 'linkedExpenseId'>,
    editId?: string
  ) => void;
  onDeleteLoanRepayment: (repaymentId: string) => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  data,
  onNavigateTab,
  onSaveOpeningBalances,
  onAddTransfer,
  onDeleteTransfer,
  onAddIncome,
  onDeleteIncome,
  onSaveLoan,
  onDeleteLoan,
  onSaveLoanRepayment,
  onDeleteLoanRepayment,
}) => {
  const lang = data.settings.language;
  const isEn = lang === 'en';
  const today = getTodayISO();

  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());
  const isCurrentMonth = selectedMonth === getCurrentMonthKey();
  const monthBalances = useMemo(
    () => computeMonthBalances(data, selectedMonth),
    [data, selectedMonth]
  );

  const balances = useMemo(() => computeAccountBalances(data), [data]);
  const totalAccountBalance = balances.bkash + balances.bank + balances.cash;
  const loanStats = useMemo(() => computeLoanTotals(data), [data]);
  const unsettledLoanDebts = useMemo(() => computeUnsettledLoanDebtsTotal(data), [data]);
  const totalCombinedLoanOutstanding =
    Math.round((loanStats.totalOutstanding + unsettledLoanDebts) * 100) / 100;


  const recentTransfers = useMemo(
    () =>
      [...data.transfers]
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
        .slice(0, 12),
    [data.transfers]
  );

  const recentIncomes = useMemo(
    () =>
      [...data.incomes]
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
        .slice(0, 12),
    [data.incomes]
  );

  // Modals
  const [showOpeningModal, setShowOpeningModal] = useState(false);
  const [openingInputs, setOpeningInputs] = useState<Record<CashAccountId, string>>({
    bkash: '',
    bank: '',
    cash: '',
  });
  const [openingError, setOpeningError] = useState('');

  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferFrom, setTransferFrom] = useState<CashAccountId>('bkash');
  const [transferTo, setTransferTo] = useState<CashAccountId>('cash');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDate, setTransferDate] = useState(today);
  const [transferNote, setTransferNote] = useState('');
  const [transferError, setTransferError] = useState('');

  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [incomeAmount, setIncomeAmount] = useState('');
  const [incomeAccount, setIncomeAccount] = useState<CashAccountId>(
    data.settings.lastUsedAccount || 'cash'
  );
  const [incomeSource, setIncomeSource] = useState('pocket_money');
  const [customIncomeSource, setCustomIncomeSource] = useState('');
  const [incomeDate, setIncomeDate] = useState(today);
  const [incomeNote, setIncomeNote] = useState('');
  const [incomeError, setIncomeError] = useState('');

  const [loansModalState, setLoansModalState] = useState<{
    open: boolean;
    mode: 'list' | 'add_loan' | 'repay';
  }>({ open: false, mode: 'list' });

  const [historyModalState, setHistoryModalState] = useState<{
    open: boolean;
    account: AccountId | 'all';
  }>({ open: false, account: 'all' });

  const accountIcon = (acc: CashAccountId) => {
    switch (acc) {
      case 'bkash':
        return <Smartphone className="w-4 h-4 text-[#E2136E] dark:text-[#FF4D94] shrink-0" />;
      case 'bank':
        return <Landmark className="w-4 h-4 text-[#7C5CFC] dark:text-[#A78BFA] shrink-0" />;
      case 'cash':
        return <Wallet className="w-4 h-4 text-[#1FA971] dark:text-[#34D399] shrink-0" />;
    }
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

  const openIncomeEditor = () => {
    setIncomeAmount('');
    setIncomeAccount(data.settings.lastUsedAccount || 'cash');
    setIncomeSource('pocket_money');
    setCustomIncomeSource('');
    setIncomeDate(today);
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
      note: incomeNote.trim() || getIncomeSourceLabel(resolvedSource, lang),
      monthKey: getMonthKeyFromDate(incomeDate),
    });
    setShowIncomeModal(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-[#FDE7F1] dark:bg-[#FF4D94]/15 flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4 text-[#E2136E] dark:text-[#FF4D94]" />
          </div>
          <h1 className="text-lg font-bold text-[#1F2430] dark:text-[#F1EEF5]">
            {isEn ? 'Accounts & Balance' : 'ব্যালেন্স ও অ্যাকাউন্ট'}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setHistoryModalState({ open: true, account: 'all' })}
          className="min-h-[40px] px-3 rounded-[12px] wallet-btn-secondary text-xs font-semibold flex items-center gap-1.5"
        >
          <History className="w-3.5 h-3.5 text-[#E2136E] dark:text-[#FF4D94]" />
          <span>{isEn ? 'Full History' : 'সম্পূর্ণ ইতিহাস'}</span>
        </button>
      </div>

      {/* Month Selector */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[16px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] shadow-xs">
        <button
          type="button"
          onClick={() => setSelectedMonth((m) => getPrevMonthKey(m))}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-[#7A8190] hover:text-[#1F2430] dark:hover:text-white hover:bg-[#F6F6F8] dark:hover:bg-[#121018] transition-colors"
          aria-label={isEn ? 'Previous Month' : 'পূর্ববর্তী মাস'}
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
            {formatBengaliMonthYear(selectedMonth, lang)}
          </span>
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => setSelectedMonth(getCurrentMonthKey())}
              className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E2136E]/10 text-[#E2136E] dark:text-[#FF4D94] hover:bg-[#E2136E]/20"
            >
              {isEn ? 'Current Month' : 'চলতি মাস'}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setSelectedMonth((m) => getNextMonthKey(m))}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-[#7A8190] hover:text-[#1F2430] dark:hover:text-white hover:bg-[#F6F6F8] dark:hover:bg-[#121018] transition-colors"
          aria-label={isEn ? 'Next Month' : 'পরবর্তী মাস'}
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Total & Cash Accounts Card */}
      <section className="wallet-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-medium text-[#7A8190] dark:text-slate-400">
                {isEn ? 'Today\'s Live Balance' : 'আজকের লাইভ ব্যালেন্স'}
              </p>
              {!isCurrentMonth && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300">
                  {isEn ? 'Today' : 'আজকের'}
                </span>
              )}
            </div>
            <p
              className={`mt-1 text-3xl font-bold tabular-nums ${
                totalAccountBalance < 0
                  ? 'text-[#E8590C] dark:text-[#FB923C]'
                  : 'text-[#1F2430] dark:text-[#F1EEF5]'
              }`}
            >
              {formatTaka(totalAccountBalance, { lang })}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openTransferModal}
              className="min-h-[40px] px-3.5 rounded-[12px] wallet-btn-primary text-xs font-bold flex items-center gap-1.5"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{isEn ? 'Transfer' : 'ট্রান্সফার'}</span>
            </button>
            <button
              type="button"
              onClick={openOpeningEditor}
              className="min-h-[40px] px-3 rounded-[12px] wallet-btn-secondary text-xs font-semibold"
            >
              {isEn ? 'Opening Balance' : 'শুরুর ব্যালেন্স'}
            </button>
            <button
              type="button"
              onClick={openIncomeEditor}
              className="min-h-[40px] px-3 rounded-[12px] bg-[#E6F8F0] dark:bg-[#1FA971]/15 border border-[#1FA971]/25 text-xs font-semibold text-[#1FA971] dark:text-[#34D399] hover:bg-[#1FA971]/20 transition-colors"
            >
              {isEn ? '+ Add Income' : '+ আয় যোগ'}
            </button>
          </div>
        </div>

        {/* Monthly Carry Forward Flow Banner */}
        <div className="p-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-[#7A8190] dark:text-slate-400 font-medium">
              {isEn ? 'Month Opening:' : 'মাসের শুরুতে:'}
            </span>
            <span className="font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums">
              {formatTaka(monthBalances.totalOpening, { lang })}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[#7A8190] dark:text-slate-400 font-medium">
              {isEn ? 'Net Movement:' : 'নিট নড়াচড়া:'}
            </span>
            <span
              className={`font-bold tabular-nums ${
                monthBalances.totalClosing - monthBalances.totalOpening >= 0
                  ? 'text-[#1FA971] dark:text-[#34D399]'
                  : 'text-[#E8590C] dark:text-[#FB923C]'
              }`}
            >
              {formatTaka(monthBalances.totalClosing - monthBalances.totalOpening, {
                showSign: true,
                lang,
              })}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[#7A8190] dark:text-slate-400 font-medium">
              {isEn ? 'Month Closing:' : 'মাসের শেষে:'}
            </span>
            <span className="font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums">
              {formatTaka(monthBalances.totalClosing, { lang })}
            </span>
          </div>
        </div>

        {/* 3 Cash Accounts Cards with Month Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {CASH_ACCOUNTS.map((acc) => {
            const liveBal = balances[acc];
            const accDetail = monthBalances.byAccount[acc];
            return (
              <button
                key={acc}
                type="button"
                onClick={() => setHistoryModalState({ open: true, account: acc })}
                className="p-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-left hover:border-[#E2136E]/50 dark:hover:border-[#FF4D94]/50 transition-colors space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {accountIcon(acc)}
                    <span className="text-xs font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                      {getAccountLabel(acc, lang)}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#E2136E] dark:text-[#FF4D94] font-semibold">
                    {isEn ? 'History →' : 'ইতিহাস →'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[11px] text-[#7A8190] dark:text-slate-400">
                    {isEn ? 'Month Close:' : 'মাসের শেষ:'}
                  </span>
                  <span
                    className={`text-base font-bold tabular-nums ${
                      accDetail.closing < 0
                        ? 'text-[#E8590C] dark:text-[#FB923C]'
                        : 'text-[#1F2430] dark:text-[#F1EEF5]'
                    }`}
                  >
                    {formatTaka(accDetail.closing, { lang })}
                  </span>
                </div>
                <div className="pt-1 border-t border-[#ECECF1]/70 dark:border-[#2A2536]/70 flex items-center justify-between text-[11px] text-[#7A8190] dark:text-slate-400 tabular-nums">
                  <span>{isEn ? 'Open: ' : 'শুরু: '}{formatTaka(accDetail.opening, { lang })}</span>
                  <span>{isEn ? 'Live: ' : 'লাইভ: '}{formatTaka(liveBal, { lang })}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>


      {/* Loan Liability Card */}
      <section className="rounded-[18px] bg-[#7C5CFC]/8 dark:bg-[#7C5CFC]/15 border border-[#7C5CFC]/25 p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7C5CFC] dark:text-[#A78BFA]">
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>{isEn ? 'Total Loan Liability' : 'মোট ঋণ (দায়)'}</span>
            </div>
            <p className="mt-1 text-2xl font-bold text-[#E8590C] dark:text-[#FB923C] tabular-nums">
              {formatTaka(totalCombinedLoanOutstanding, { lang })}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {loanStats.totalOutstanding > 0 && (
              <button
                type="button"
                onClick={() => setLoansModalState({ open: true, mode: 'repay' })}
                className="min-h-[36px] px-2.5 rounded-[10px] bg-white dark:bg-[#1C1923] border border-[#7C5CFC]/30 text-xs font-semibold text-[#7C5CFC] dark:text-[#A78BFA]"
              >
                {isEn ? 'Repay' : 'পরিশোধ'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setLoansModalState({ open: true, mode: 'add_loan' })}
              className="min-h-[36px] px-2.5 rounded-[10px] bg-[#7C5CFC] hover:bg-[#6A48F0] text-xs font-semibold text-white transition-colors"
            >
              {isEn ? '+ Loan' : '+ ঋণ'}
            </button>
            <button
              type="button"
              onClick={() => setLoansModalState({ open: true, mode: 'list' })}
              className="min-h-[36px] px-2.5 rounded-[10px] text-xs font-semibold text-[#7C5CFC] dark:text-[#A78BFA] hover:bg-[#7C5CFC]/10"
            >
              {isEn ? 'Details' : 'বিস্তারিত'}
            </button>
          </div>
        </div>
        {unsettledLoanDebts > 0 && (
          <div className="rounded-[12px] bg-white/80 dark:bg-[#1C1923]/80 px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="text-[#1F2430] dark:text-[#F1EEF5] font-medium">
              {isEn ? 'Unsettled friend expense loans' : 'বন্ধুদের বাকি ঋণ'}:{' '}
              <strong className="tabular-nums text-[#E8590C] dark:text-[#FB923C]">
                {formatTaka(unsettledLoanDebts, { lang })}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('debts')}
              className="font-bold text-[#E2136E] dark:text-[#FF4D94] hover:underline whitespace-nowrap"
            >
              {isEn ? 'Settle →' : 'সেটেল →'}
            </button>
          </div>
        )}
      </section>

      {/* Recent Transfers & Recent Income */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <section className="wallet-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
              {isEn ? 'Account Transfers' : 'অ্যাকাউন্ট ট্রান্সফার'}
            </h2>
            <button
              type="button"
              onClick={openTransferModal}
              className="min-h-[36px] px-2 text-xs font-semibold text-[#E2136E] dark:text-[#FF4D94] hover:underline"
            >
              {isEn ? '+ Transfer' : '+ ট্রান্সফার'}
            </button>
          </div>

          {recentTransfers.length === 0 ? (
            <p className="text-xs text-[#7A8190] dark:text-slate-400 py-4 text-center">
              {isEn ? 'No account transfers recorded yet.' : 'এখনো কোনো ট্রান্সফার করা হয়নি।'}
            </p>
          ) : (
            <div className="divide-y divide-[#ECECF1] dark:divide-[#2A2536]">
              {recentTransfers.map((tr) => (
                <div key={tr.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                      {getAccountLabel(tr.fromAccount, lang)} → {getAccountLabel(tr.toAccount, lang)}
                    </p>
                    <p className="text-xs text-[#7A8190] dark:text-slate-400 truncate">
                      {formatBengaliDate(tr.date, true, lang)}
                      {tr.note ? ` · ${tr.note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums">
                      {formatTaka(tr.amount, { lang })}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteTransfer(tr.id)}
                      aria-label={isEn ? 'Delete transfer' : 'ট্রান্সফার মুছুন'}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#7A8190] hover:text-[#E8590C] hover:bg-[#E8590C]/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="wallet-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
              {isEn ? 'Recent Pocket Money & Income' : 'সাম্প্রতিক হাতখরচ ও আয়'}
            </h2>
            <button
              type="button"
              onClick={openIncomeEditor}
              className="min-h-[36px] px-2 text-xs font-semibold text-[#1FA971] dark:text-[#34D399] hover:underline"
            >
              {isEn ? '+ Add' : '+ যোগ করুন'}
            </button>
          </div>

          {recentIncomes.length === 0 ? (
            <p className="text-xs text-[#7A8190] dark:text-slate-400 py-4 text-center">
              {isEn ? 'No income added yet.' : 'এখনো কোনো অতিরিক্ত আয় যোগ করা হয়নি।'}
            </p>
          ) : (
            <div className="divide-y divide-[#ECECF1] dark:divide-[#2A2536]">
              {recentIncomes.map((inc) => {
                const sourceLabel = inc.source ? getIncomeSourceLabel(inc.source, lang) : null;
                return (
                  <div key={inc.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                        {inc.note}
                      </p>
                      <p className="text-xs text-[#7A8190] dark:text-slate-400 truncate">
                        {sourceLabel ? `${sourceLabel} · ` : ''}
                        {getAccountLabel(inc.account || 'cash', lang)} ·{' '}
                        {formatBengaliDate(inc.date, true, lang)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-sm font-bold text-[#1FA971] dark:text-[#34D399] tabular-nums">
                        +{formatTaka(inc.amount, { lang })}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteIncome(inc.id)}
                        aria-label={isEn ? 'Delete income' : 'আয় মুছুন'}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#7A8190] hover:text-[#E8590C] hover:bg-[#E8590C]/10"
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

      {/* Opening Balances Modal */}
      {showOpeningModal && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Set Opening Balances' : 'শুরুর ব্যালেন্স সেট করুন'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in">
            <div className="w-10 h-1.5 bg-[#ECECF1] dark:bg-[#2A2536] rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Account Opening Balances' : 'প্রতিটি অ্যাকাউন্টের শুরুর ব্যালেন্স'}
              </h3>
              <button
                type="button"
                onClick={() => setShowOpeningModal(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#7A8190] hover:bg-[#F6F6F8] dark:hover:bg-[#2A2536] transition-colors"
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
                    className="w-full min-h-[46px] px-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-lg font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                  />
                </div>
              ))}
              {openingError && (
                <p className="text-xs font-medium text-[#E8590C] dark:text-[#FB923C]">{openingError}</p>
              )}
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOpeningModal(false)}
                  className="flex-1 min-h-[48px] wallet-btn-secondary text-sm"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[48px] wallet-btn-primary text-sm"
                >
                  {isEn ? 'Save Balances' : 'ব্যালেন্স সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Modal */}
      {showTransferModal && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Transfer Between Accounts' : 'অ্যাকাউন্ট ট্রান্সফার'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in">
            <div className="w-10 h-1.5 bg-[#ECECF1] dark:bg-[#2A2536] rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Transfer Between Accounts' : 'অ্যাকাউন্টে টাকা ট্রান্সফার'}
              </h3>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#7A8190] hover:bg-[#F6F6F8] dark:hover:bg-[#2A2536] transition-colors"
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
                  className="w-full min-h-[48px] px-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-xl font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                />
              </div>
              {transferExceedsSource && (
                <div className="rounded-[14px] bg-[#F5A524]/15 border border-[#F5A524]/30 px-3 py-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-[#F5A524] shrink-0 mt-0.5" />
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
                    className="w-full min-h-[44px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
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
                    className="w-full min-h-[44px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                  />
                </div>
              </div>
              {transferError && (
                <p className="text-xs font-medium text-[#E8590C] dark:text-[#FB923C]">{transferError}</p>
              )}
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="flex-1 min-h-[48px] wallet-btn-secondary text-sm"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[48px] wallet-btn-primary text-sm"
                >
                  {isEn ? 'Transfer' : 'ট্রান্সফার করুন'}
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
            <div className="w-10 h-1.5 bg-[#ECECF1] dark:bg-[#2A2536] rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Add Pocket Money / Income' : 'হাতখরচ / অতিরিক্ত আয় যোগ'}
              </h3>
              <button
                type="button"
                onClick={() => setShowIncomeModal(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#7A8190] hover:bg-[#F6F6F8] dark:hover:bg-[#2A2536] transition-colors"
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
                  className="w-full min-h-[48px] px-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-xl font-bold text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E] tabular-nums"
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
                        className={`min-h-[36px] px-3 rounded-[12px] text-xs font-semibold border transition-colors ${
                          selected
                            ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-sm'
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
                    className={`min-h-[36px] px-3 rounded-[12px] text-xs font-semibold border transition-colors ${
                      incomeSource === '__custom__'
                        ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-sm'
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
                    className="mt-2 w-full min-h-[42px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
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
                    className="w-full min-h-[44px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
                    {isEn ? 'Note' : 'বিবরণ / নোট'}
                  </label>
                  <input
                    type="text"
                    placeholder={isEn ? 'e.g. Tuition / Bonus' : 'যেমন: টিউশনি / বোনাস'}
                    value={incomeNote}
                    onChange={(e) => setIncomeNote(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                  />
                </div>
              </div>
              {incomeError && (
                <p className="text-xs font-medium text-[#E8590C] dark:text-[#FB923C]">{incomeError}</p>
              )}
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowIncomeModal(false)}
                  className="flex-1 min-h-[48px] wallet-btn-secondary text-sm"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[48px] rounded-[14px] bg-[#1FA971] hover:bg-[#18905F] text-sm font-bold text-white shadow-sm transition-colors"
                >
                  {isEn ? 'Add to Account' : 'অ্যাকাউন্টে যোগ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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

      <AccountHistoryModal
        isOpen={historyModalState.open}
        initialAccount={historyModalState.account}
        initialMonth={selectedMonth}
        data={data}
        balances={balances}
        onClose={() => setHistoryModalState((prev) => ({ ...prev, open: false }))}
        onDeleteTransfer={onDeleteTransfer}
      />
    </div>
  );
};

