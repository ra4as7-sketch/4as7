import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CreditCard,
  History,
  Landmark,
  ShoppingBasket,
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
  computeBazarWalletBalance,
  computeLoanTotals,
  computeUnsettledLoanDebtsTotal,
  formatBengaliDate,
  formatDigits,
  formatTaka,
  getAccountLabel,
  getMonthKeyFromDate,
  getTodayISO,
  parseNumericInput,
} from '../utils/bengali';
import { getIncomeSourceLabel, INCOME_SOURCES } from '../utils/categories';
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

  const balances = useMemo(() => computeAccountBalances(data), [data]);
  const totalAccountBalance = balances.bkash + balances.bank + balances.cash;
  const bazarWalletBalance = useMemo(() => computeBazarWalletBalance(data), [data]);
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
        return <Smartphone className="w-4 h-4 text-pink-600 dark:text-pink-400 shrink-0" />;
      case 'bank':
        return <Landmark className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />;
      case 'cash':
        return <Wallet className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />;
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
        <div className="flex items-center gap-2">
          <Wallet className="w-5 h-5 text-teal-700 dark:text-teal-400" />
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {isEn ? 'Accounts & Balance' : 'ব্যালেন্স ও অ্যাকাউন্ট'}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setHistoryModalState({ open: true, account: 'all' })}
          className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A22] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
        >
          <History className="w-3.5 h-3.5" />
          <span>{isEn ? 'Full History' : 'সম্পূর্ণ ইতিহাস'}</span>
        </button>
      </div>

      {/* Primary Total & Cash Accounts Card */}
      <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isEn ? 'Total Available Balance (Excl. Loan)' : 'মোট ব্যালেন্স (বিকাশ, ব্যাংক ও নগদ)'}
            </p>
            <p
              className={`mt-1 text-3xl font-bold tabular-nums ${
                totalAccountBalance < 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {formatTaka(totalAccountBalance, { lang })}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openTransferModal}
              className="min-h-[40px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{isEn ? 'Transfer' : 'ট্রান্সফার'}</span>
            </button>
            <button
              type="button"
              onClick={openOpeningEditor}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {isEn ? 'Opening Balance' : 'শুরুর ব্যালেন্স'}
            </button>
            <button
              type="button"
              onClick={openIncomeEditor}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {isEn ? '+ Add Income' : '+ আয় যোগ'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {CASH_ACCOUNTS.map((acc) => {
            const bal = balances[acc];
            const opening = data.openingBalances[acc] || 0;
            return (
              <button
                key={acc}
                type="button"
                onClick={() => setHistoryModalState({ open: true, account: acc })}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 text-left hover:border-teal-600/50 dark:hover:border-teal-500/50 transition-colors space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {accountIcon(acc)}
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {getAccountLabel(acc, lang)}
                    </span>
                  </div>
                  <span className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
                    {isEn ? 'History →' : 'ইতিহাস →'}
                  </span>
                </div>
                <p
                  className={`text-xl font-bold tabular-nums ${
                    bal < 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {formatTaka(bal, { lang })}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {isEn ? 'Opening: ' : 'শুরুর ব্যালেন্স: '}
                  {formatTaka(opening, { lang })}
                </p>
              </button>
            );
          })}
        </div>

        {bazarWalletBalance > 0 && (
          <button
            type="button"
            onClick={() => onNavigateTab('bazar')}
            className="w-full rounded-xl bg-emerald-500/10 dark:bg-emerald-950/30 border border-emerald-500/30 px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-emerald-500/15"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ShoppingBasket className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  {isEn ? 'Bazar Wallet' : 'বাজারের টাকা'}
                </p>
                <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 truncate">
                  {isEn
                    ? `Separated from ${getAccountLabel(data.bazarBudget.account, lang)}`
                    : `${getAccountLabel(data.bazarBudget.account, lang)} থেকে আলাদা করা`}
                </p>
              </div>
            </div>
            <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
              {formatTaka(bazarWalletBalance, { lang })}
            </span>
          </button>
        )}
      </section>

      {/* Loan Liability Card */}
      <section className="rounded-2xl bg-red-500/8 dark:bg-red-950/30 border border-red-500/25 dark:border-red-500/30 p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-300">
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>{isEn ? 'Total Loan Liability' : 'মোট ঋণ (দায়)'}</span>
            </div>
            <p className="mt-1 text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
              {formatTaka(totalCombinedLoanOutstanding, { lang })}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {loanStats.totalOutstanding > 0 && (
              <button
                type="button"
                onClick={() => setLoansModalState({ open: true, mode: 'repay' })}
                className="min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#0B0F14] border border-red-500/30 text-xs font-semibold text-red-700 dark:text-red-300"
              >
                {isEn ? 'Repay' : 'পরিশোধ'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setLoansModalState({ open: true, mode: 'add_loan' })}
              className="min-h-[36px] px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white"
            >
              {isEn ? '+ Loan' : '+ ঋণ'}
            </button>
            <button
              type="button"
              onClick={() => setLoansModalState({ open: true, mode: 'list' })}
              className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-500/10"
            >
              {isEn ? 'Details' : 'বিস্তারিত'}
            </button>
          </div>
        </div>
        {unsettledLoanDebts > 0 && (
          <div className="rounded-xl bg-white/75 dark:bg-[#0B0F14]/75 px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="text-red-800 dark:text-red-200 font-medium">
              {isEn ? 'Unsettled friend expense loans' : 'বন্ধুদের বাকি ঋণ'}:{' '}
              <strong className="tabular-nums">{formatTaka(unsettledLoanDebts, { lang })}</strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('debts')}
              className="font-bold text-red-700 dark:text-red-300 hover:underline whitespace-nowrap"
            >
              {isEn ? 'Settle →' : 'সেটেল →'}
            </button>
          </div>
        )}
      </section>

      {/* Recent Transfers & Recent Income */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEn ? 'Account Transfers' : 'অ্যাকাউন্ট ট্রান্সফার'}
            </h2>
            <button
              type="button"
              onClick={openTransferModal}
              className="min-h-[36px] px-2 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              {isEn ? '+ Transfer' : '+ ট্রান্সফার'}
            </button>
          </div>

          {recentTransfers.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              {isEn ? 'No account transfers recorded yet.' : 'এখনো কোনো ট্রান্সফার করা হয়নি।'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTransfers.map((tr) => (
                <div key={tr.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {getAccountLabel(tr.fromAccount, lang)} → {getAccountLabel(tr.toAccount, lang)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {formatBengaliDate(tr.date, true, lang)}
                      {tr.note ? ` · ${tr.note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatTaka(tr.amount, { lang })}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteTransfer(tr.id)}
                      aria-label={isEn ? 'Delete transfer' : 'ট্রান্সফার মুছুন'}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEn ? 'Recent Pocket Money & Income' : 'সাম্প্রতিক হাতখরচ ও আয়'}
            </h2>
            <button
              type="button"
              onClick={openIncomeEditor}
              className="min-h-[36px] px-2 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              {isEn ? '+ Add' : '+ যোগ করুন'}
            </button>
          </div>

          {recentIncomes.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              {isEn ? 'No income added yet.' : 'এখনো কোনো অতিরিক্ত আয় যোগ করা হয়নি।'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentIncomes.map((inc) => {
                const sourceLabel = inc.source ? getIncomeSourceLabel(inc.source, lang) : null;
                return (
                  <div key={inc.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {inc.note}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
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

      {/* Opening Balances Modal */}
      {showOpeningModal && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Set Opening Balances' : 'শুরুর ব্যালেন্স সেট করুন'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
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

      {/* Transfer Modal */}
      {showTransferModal && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Transfer Between Accounts' : 'অ্যাকাউন্ট ট্রান্সফার'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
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

      {/* Income Modal */}
      {showIncomeModal && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Add Pocket Money / Income' : 'হাতখরচ বা আয় যোগ করুন'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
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
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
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
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-slate-50 dark:bg-[#0B0F14] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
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
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-slate-50 dark:bg-[#0B0F14] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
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
                    className="mt-2 w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                )}
              </div>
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
        data={data}
        balances={balances}
        onClose={() => setHistoryModalState((prev) => ({ ...prev, open: false }))}
        onDeleteTransfer={onDeleteTransfer}
      />
    </div>
  );
};
