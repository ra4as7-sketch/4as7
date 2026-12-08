import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  PiggyBank,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CashAccountId,
  HisabData,
  SavingsGoal,
  SavingsTransaction,
} from '../types';
import {
  computeAccountBalances,
  computeSavingsSummary,
  formatBengaliDate,
  formatDigits,
  formatPercent,
  formatTaka,
  getAccountLabel,
  getTodayISO,
  parseNumericInput,
} from '../utils/bengali';
import { AccountSelector } from './AccountSelector';

interface SavingsGoalsSectionProps {
  data: HisabData;
  variant: 'compact' | 'full';
  onSaveGoal: (goal: Omit<SavingsGoal, 'id' | 'createdAt'>, editId?: string) => void;
  onDeleteGoal: (goalId: string) => void;
  onAddSavingsTransaction: (tx: Omit<SavingsTransaction, 'id' | 'createdAt'>) => void;
  onDeleteSavingsTransaction?: (txId: string) => void;
}

function computeMonthsLeft(targetDate: string, todayIso: string): number {
  if (!targetDate || targetDate <= todayIso) return 1;
  const [ty, tm] = targetDate.split('-').map(Number);
  const [cy, cm] = todayIso.split('-').map(Number);
  const diff = (ty - cy) * 12 + (tm - cm);
  return Math.max(1, diff + 1);
}

export const SavingsGoalsSection: React.FC<SavingsGoalsSectionProps> = ({
  data,
  variant,
  onSaveGoal,
  onDeleteGoal,
  onAddSavingsTransaction,
  onDeleteSavingsTransaction,
}) => {
  const lang = data.settings.language;
  const isEn = lang === 'en';
  const today = getTodayISO();

  const balances = useMemo(() => computeAccountBalances(data), [data]);
  const { savedByGoal, totalSaved } = useMemo(() => computeSavingsSummary(data), [data]);
  const goals = data.savingsGoals || [];
  const [showAllCompact, setShowAllCompact] = useState(false);

  // Goal create modal
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalTargetStr, setGoalTargetStr] = useState('');
  const [goalDate, setGoalDate] = useState('');
  const [goalError, setGoalError] = useState('');

  // Deposit / Withdraw modal
  const [txGoal, setTxGoal] = useState<SavingsGoal | null>(null);
  const [txType, setTxType] = useState<'deposit' | 'withdraw'>('deposit');
  const [txAmountStr, setTxAmountStr] = useState('');
  const [txAccount, setTxAccount] = useState<CashAccountId>(
    data.settings.lastUsedAccount || 'cash'
  );
  const [txDate, setTxDate] = useState(today);
  const [txNote, setTxNote] = useState('');
  const [txError, setTxError] = useState('');

  const openNewGoal = () => {
    setGoalName('');
    setGoalTargetStr('');
    setGoalDate('');
    setGoalError('');
    setGoalModalOpen(true);
  };

  const openTxModal = (goal: SavingsGoal, type: 'deposit' | 'withdraw') => {
    setTxGoal(goal);
    setTxType(type);
    setTxAmountStr('');
    setTxAccount(data.settings.lastUsedAccount || 'cash');
    setTxDate(today);
    setTxNote('');
    setTxError('');
  };

  const handleSaveGoalForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalName.trim()) {
      setGoalError(isEn ? 'Enter a goal name' : 'সঞ্চয়ের লক্ষ্যের নাম লিখুন');
      return;
    }
    const num = parseNumericInput(goalTargetStr);
    if (!Number.isFinite(num) || num <= 0) {
      setGoalError(isEn ? 'Enter a positive target amount' : 'সঠিক লক্ষ্য পরিমাণ লিখুন');
      return;
    }
    onSaveGoal({
      name: goalName.trim(),
      targetAmount: Math.round(num * 100) / 100,
      targetDate: goalDate || undefined,
    });
    setGoalModalOpen(false);
  };

  const handleSaveTxForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!txGoal) return;
    const num = parseNumericInput(txAmountStr);
    if (!Number.isFinite(num) || num <= 0) {
      setTxError(isEn ? 'Enter a positive amount' : 'সঠিক ধনাত্মক পরিমাণ লিখুন');
      return;
    }
    const goalSaved = savedByGoal[txGoal.id] || 0;
    if (txType === 'withdraw' && num > goalSaved) {
      setTxError(
        isEn
          ? `Cannot withdraw more than saved ${formatTaka(goalSaved, { lang })}`
          : `জমা ${formatTaka(goalSaved, { lang })}-এর বেশি তোলা যাবে না`
      );
      return;
    }
    if (!txDate) {
      setTxError(isEn ? 'Select a date' : 'তারিখ দিন');
      return;
    }
    onAddSavingsTransaction({
      goalId: txGoal.id,
      type: txType,
      amount: Math.round(num * 100) / 100,
      account: txAccount,
      date: txDate,
      note: txNote.trim(),
    });
    setTxGoal(null);
  };

  const recentSavingsTxs = useMemo(
    () =>
      [...(data.savingsTransactions || [])].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
      ),
    [data.savingsTransactions]
  );

  const visibleGoals =
    variant === 'compact' && !showAllCompact ? goals.slice(0, 3) : goals;

  return (
    <section className="wallet-card p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-full bg-[#E6F8F0] dark:bg-[#1FA971]/15 flex items-center justify-center shrink-0">
            <PiggyBank className="w-4 h-4 text-[#1FA971] dark:text-[#34D399]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-[#1F2430] dark:text-[#F1EEF5]">
              {isEn ? 'Savings Goals' : 'সঞ্চয় লক্ষ্য'}
            </h2>
            <p className="text-xs text-[#7A8190] dark:text-slate-400 tabular-nums">
              {isEn ? 'Total Saved: ' : 'মোট সঞ্চয়: '}
              <strong className="text-[#1FA971] dark:text-[#34D399]">
                {formatTaka(totalSaved, { lang })}
              </strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {variant === 'compact' && goals.length > 3 && (
            <button
              type="button"
              onClick={() => setShowAllCompact((p) => !p)}
              className="min-h-[36px] px-2 text-xs font-semibold text-[#E2136E] dark:text-[#FF4D94] hover:underline whitespace-nowrap"
            >
              {showAllCompact
                ? isEn
                  ? 'Show less'
                  : 'কম দেখুন'
                : isEn
                  ? 'See all'
                  : 'সব দেখুন'}
            </button>
          )}
          <button
            type="button"
            onClick={openNewGoal}
            className="min-h-[38px] px-3 rounded-[12px] bg-[#1FA971] hover:bg-[#18905F] text-xs font-semibold text-white flex items-center gap-1 whitespace-nowrap shadow-xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isEn ? 'Goal' : 'নতুন লক্ষ্য'}</span>
          </button>
        </div>
      </div>

      {goals.length === 0 ? (
        <p className="text-xs text-[#7A8190] dark:text-slate-400 py-2">
          {isEn
            ? 'Save toward a laptop, emergency fund, or trip. Transfers deduct from your account without counting as expenses.'
            : 'নতুন ফোন, জরুরি তহবিল বা ভ্রমণের জন্য লক্ষ্য ঠিক করুন। সঞ্চয় জমা দিলে তা খরচ হিসেবে ধরা হয় না।'}
        </p>
      ) : (
        <div className="space-y-3">
          {visibleGoals.map((goal) => {
            const saved = savedByGoal[goal.id] || 0;
            const remaining = Math.max(0, Math.round((goal.targetAmount - saved) * 100) / 100);
            const pct = goal.targetAmount > 0 ? Math.min(100, (saved / goal.targetAmount) * 100) : 0;
            const monthsLeft = goal.targetDate ? computeMonthsLeft(goal.targetDate, today) : 0;
            const monthlyNeeded =
              goal.targetDate && remaining > 0 ? Math.ceil(remaining / monthsLeft) : 0;

            return (
              <div
                key={goal.id}
                className="p-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                      {goal.name}
                    </p>
                    <p className="text-xs text-[#7A8190] dark:text-slate-400 tabular-nums">
                      {isEn ? 'Saved ' : 'জমা '}
                      <strong className="text-[#1FA971] dark:text-[#34D399]">
                        {formatTaka(saved, { lang })}
                      </strong>{' '}
                      / {formatTaka(goal.targetAmount, { lang })} ({formatPercent(pct, lang)})
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openTxModal(goal, 'deposit')}
                      className="min-h-[36px] px-2.5 rounded-[10px] bg-[#1FA971] hover:bg-[#18905F] text-xs font-semibold text-white flex items-center gap-1 whitespace-nowrap transition-colors"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Save' : 'জমা'}</span>
                    </button>
                    {saved > 0 && (
                      <button
                        type="button"
                        onClick={() => openTxModal(goal, 'withdraw')}
                        className="min-h-[36px] px-2.5 rounded-[10px] wallet-btn-secondary text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                      >
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Withdraw' : 'তুলুন'}</span>
                      </button>
                    )}
                    {variant === 'full' && (
                      <button
                        type="button"
                        onClick={() => onDeleteGoal(goal.id)}
                        aria-label={isEn ? 'Delete goal' : 'লক্ষ্য মুছুন'}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#7A8190] hover:text-[#E8590C]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="h-2 w-full rounded-full bg-[#ECECF1] dark:bg-[#2A2536] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1FA971] dark:bg-[#34D399] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-[#7A8190] dark:text-slate-400 tabular-nums">
                  <span>
                    {remaining === 0
                      ? isEn
                        ? 'Goal completed!'
                        : 'লক্ষ্য পূরণ হয়েছে!'
                      : isEn
                        ? `Remaining: ${formatTaka(remaining, { lang })}`
                        : `বাকি: ${formatTaka(remaining, { lang })}`}
                  </span>
                  {goal.targetDate && remaining > 0 && (
                    <span>
                      {isEn
                        ? `${formatTaka(monthlyNeeded, { lang })}/mo needed (${formatDigits(monthsLeft, lang)} mo)`
                        : `মাসে প্রয়োজন ${formatTaka(monthlyNeeded, { lang })} (${formatBengaliDate(goal.targetDate, false, lang)})`}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Savings transfer history in full mode */}
      {variant === 'full' && recentSavingsTxs.length > 0 && (
        <div className="pt-2 border-t border-[#ECECF1] dark:border-[#2A2536] space-y-2">
          <p className="text-xs font-bold text-[#1F2430] dark:text-[#F1EEF5]">
            {isEn ? 'Savings Transfers' : 'সঞ্চয় লেনদেনের ইতিহাস'}
          </p>
          <div className="divide-y divide-[#ECECF1] dark:divide-[#2A2536]">
            {recentSavingsTxs.slice(0, 10).map((stx) => {
              const goalName =
                goals.find((g) => g.id === stx.goalId)?.name ||
                (isEn ? 'Savings Goal' : 'সঞ্চয়');
              const isDep = stx.type === 'deposit';
              return (
                <div key={stx.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                      {goalName} {stx.note ? `· ${stx.note}` : ''}
                    </p>
                    <p className="text-[#7A8190] dark:text-slate-400">
                      {isDep
                        ? isEn
                          ? `Saved from ${getAccountLabel(stx.account, lang)}`
                          : `${getAccountLabel(stx.account, lang)} থেকে সঞ্চয়`
                        : isEn
                          ? `Withdrawn to ${getAccountLabel(stx.account, lang)}`
                          : `${getAccountLabel(stx.account, lang)}-এ তোলা`}{' '}
                      · {formatBengaliDate(stx.date, true, lang)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`font-bold tabular-nums ${
                        isDep
                          ? 'text-[#1FA971] dark:text-[#34D399]'
                          : 'text-[#F5A524] dark:text-amber-400'
                      }`}
                    >
                      {isDep ? '+' : '-'}
                      {formatTaka(stx.amount, { lang })}
                    </span>
                    {onDeleteSavingsTransaction && (
                      <button
                        type="button"
                        onClick={() => onDeleteSavingsTransaction(stx.id)}
                        aria-label={isEn ? 'Delete savings entry' : 'মুছুন'}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#7A8190] hover:text-[#E8590C]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create Goal Modal */}
      {goalModalOpen && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'New Savings Goal' : 'নতুন সঞ্চয় লক্ষ্য'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in">
            <div className="w-10 h-1.5 bg-[#ECECF1] dark:bg-[#2A2536] rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Create Savings Goal' : 'নতুন সঞ্চয় লক্ষ্য'}
              </h3>
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-[#F6F6F8] dark:hover:bg-[#2A2536]"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveGoalForm} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
                  {isEn ? 'Goal Name' : 'লক্ষ্যের নাম'}
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder={isEn ? 'e.g. Emergency Fund, Laptop' : 'যেমন: জরুরি তহবিল, ল্যাপটপ'}
                  value={goalName}
                  onChange={(e) => {
                    setGoalName(e.target.value);
                    setGoalError('');
                  }}
                  className="w-full min-h-[46px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
                    {isEn ? 'Target Amount (৳)' : 'লক্ষ্য পরিমাণ (৳)'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={isEn ? 'e.g. 10000' : 'যেমন: ১০০০০'}
                    value={goalTargetStr}
                    onChange={(e) => {
                      setGoalTargetStr(e.target.value);
                      setGoalError('');
                    }}
                    className="w-full min-h-[46px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-base font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
                    {isEn ? 'Target Date (Optional)' : 'লক্ষ্যের তারিখ (ঐচ্ছিক)'}
                  </label>
                  <input
                    type="date"
                    value={goalDate}
                    onChange={(e) => setGoalDate(e.target.value)}
                    className="w-full min-h-[46px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                  />
                </div>
              </div>

              {goalError && (
                <p className="text-xs font-medium text-[#E8590C] dark:text-[#FB923C]">{goalError}</p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setGoalModalOpen(false)}
                  className="flex-1 min-h-[48px] rounded-[14px] wallet-btn-secondary text-sm font-semibold"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[48px] rounded-[14px] bg-[#1FA971] hover:bg-[#18905F] text-sm font-bold text-white transition-colors"
                >
                  {isEn ? 'Create Goal' : 'তৈরি করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deposit / Withdraw Modal */}
      {txGoal && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={txType === 'deposit' ? 'Save Money' : 'Withdraw Savings'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in">
            <div className="w-10 h-1.5 bg-[#ECECF1] dark:bg-[#2A2536] rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-lg font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                  {txType === 'deposit'
                    ? isEn
                      ? `Save to ${txGoal.name}`
                      : `${txGoal.name}-এ সঞ্চয় জমা`
                    : isEn
                      ? `Withdraw from ${txGoal.name}`
                      : `${txGoal.name} থেকে টাকা তুলুন`}
                </h3>
                <p className="text-xs text-[#7A8190] dark:text-slate-400">
                  {txType === 'deposit'
                    ? isEn
                      ? 'Deducts from chosen account as a “Savings” transfer (not an expense).'
                      : 'নির্বাচিত অ্যাকাউন্ট থেকে “সঞ্চয়” হিসেবে সরানো হবে (খরচ নয়)।'
                    : isEn
                      ? 'Returns money to your chosen cash account.'
                      : 'সঞ্চয় থেকে টাকা নির্বাচিত অ্যাকাউন্টে ফেরত আসবে।'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTxGoal(null)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-[#F6F6F8] dark:hover:bg-[#2A2536]"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTxForm} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
                  {isEn ? 'Amount (৳)' : 'টাকার পরিমাণ (৳)'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  placeholder={isEn ? 'e.g. 500' : 'যেমন: ৫০০'}
                  value={txAmountStr}
                  onChange={(e) => {
                    setTxAmountStr(e.target.value);
                    setTxError('');
                  }}
                  className="w-full min-h-[48px] px-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-xl font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                />
              </div>

              <AccountSelector
                value={txAccount}
                onChange={(acc) => {
                  if (acc !== 'loan') setTxAccount(acc);
                }}
                balances={balances}
                lang={lang}
                includeLoan={false}
                label={
                  txType === 'deposit'
                    ? isEn
                      ? 'Transfer From Account'
                      : 'কোন অ্যাকাউন্ট থেকে জমা দেবেন'
                    : isEn
                      ? 'Withdraw To Account'
                      : 'কোন অ্যাকাউন্টে ফেরত নেবেন'
                }
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
                    {isEn ? 'Date' : 'তারিখ'}
                  </label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full min-h-[46px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400 mb-1">
                    {isEn ? 'Note (optional)' : 'নোট (ঐচ্ছিক)'}
                  </label>
                  <input
                    type="text"
                    value={txNote}
                    onChange={(e) => setTxNote(e.target.value)}
                    placeholder={isEn ? 'Optional note' : 'ঐচ্ছিক নোট'}
                    className="w-full min-h-[46px] px-3 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                  />
                </div>
              </div>

              {txError && (
                <p className="text-xs font-medium text-[#E8590C] dark:text-[#FB923C]">{txError}</p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setTxGoal(null)}
                  className="flex-1 min-h-[48px] rounded-[14px] wallet-btn-secondary text-sm font-semibold"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[48px] rounded-[14px] bg-[#1FA971] hover:bg-[#18905F] text-sm font-bold text-white transition-colors"
                >
                  {txType === 'deposit'
                    ? isEn
                      ? 'Save Money'
                      : 'সঞ্চয় জমা করুন'
                    : isEn
                      ? 'Withdraw'
                      : 'টাকা তুলুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
