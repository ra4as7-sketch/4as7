import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import {
  CategoryGroupId,
  ExpenseCategory,
  HisabData,
  PlannedUpcomingItem,
  SavingsGoal,
  SavingsTransaction,
} from '../types';
import {
  computeAccountBalances,
  computeUnsettledLoanDebtsTotal,
  formatBengaliMonthYear,
  formatDigits,
  formatTaka,
  getCategoryLabel,
  getCurrentMonthKey,
  getDaysInMonth,
  getElapsedDaysInMonth,
  getMonthKeyFromDate,
  getNextMonthKey,
  getTodayISO,
  parseNumericInput,
} from '../utils/bengali';
import { CategoryIcon } from './CategoryIcon';
import { CategoryPicker } from './CategoryPicker';
import { SavingsGoalsSection } from './SavingsGoalsSection';

interface PlanningViewProps {
  data: HisabData;
  onSaveNextMonthBudget: (nextMonthKey: string, budget: number) => void;
  onAddNextMonthItem: (nextMonthKey: string, item: Omit<PlannedUpcomingItem, 'id'>) => void;
  onDeleteNextMonthItem: (nextMonthKey: string, itemId: string) => void;
  onSaveGoal: (goal: Omit<SavingsGoal, 'id' | 'createdAt'>, editId?: string) => void;
  onDeleteGoal: (goalId: string) => void;
  onAddSavingsTransaction: (tx: Omit<SavingsTransaction, 'id' | 'createdAt'>) => void;
  onDeleteSavingsTransaction: (txId: string) => void;
  onCreateCustomCategory?: (input: {
    nameBn: string;
    nameEn: string;
    groupId: CategoryGroupId;
  }) => string;
}

export const PlanningView: React.FC<PlanningViewProps> = ({
  data,
  onSaveNextMonthBudget,
  onAddNextMonthItem,
  onDeleteNextMonthItem,
  onSaveGoal,
  onDeleteGoal,
  onAddSavingsTransaction,
  onDeleteSavingsTransaction,
  onCreateCustomCategory,
}) => {
  const lang = data.settings.language;
  const isEn = lang === 'en';
  const today = getTodayISO();
  const currentMonth = getCurrentMonthKey();
  const nextMonth = getNextMonthKey(currentMonth);

  const nextPlan = data.nextMonthPlans[nextMonth] || { budget: 0, plannedItems: [] };

  const [nextBudgetStr, setNextBudgetStr] = useState(
    nextPlan.budget > 0 ? String(nextPlan.budget) : ''
  );
  const [budgetSavedMsg, setBudgetSavedMsg] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemAmountStr, setItemAmountStr] = useState('');
  const [itemCategory, setItemCategory] = useState<ExpenseCategory>('shopping');
  const [formError, setFormError] = useState('');

  const projections = useMemo(() => {
    const balances = computeAccountBalances(data);
    const currentBalance = balances.bkash + balances.bank + balances.cash;

    const spentSoFar = data.expenses
      .filter((e) => getMonthKeyFromDate(e.date) === currentMonth)
      .reduce((s, e) => s + e.amount, 0);

    const pendingUpcoming = data.upcoming
      .filter((u) => u.monthKey === currentMonth && !u.completed)
      .reduce((s, u) => s + u.amount, 0);

    const unsettledLoanDebts = computeUnsettledLoanDebtsTotal(data);

    const totalDays = getDaysInMonth(currentMonth);
    const elapsedDays = getElapsedDaysInMonth(currentMonth, today);
    const avgDaily = elapsedDays > 0 ? spentSoFar / elapsedDays : 0;
    const remainingDaysAfterToday = Math.max(0, totalDays - elapsedDays);
    const projectedRemainingSpend = Math.round(avgDaily * remainingDaysAfterToday);
    const projectedSpendAtPace = Math.round(avgDaily * totalDays);
    const expectedBalanceAtEnd = Math.round(
      currentBalance - projectedRemainingSpend - pendingUpcoming - unsettledLoanDebts
    );

    return {
      currentBalance,
      spentSoFar,
      pendingUpcoming,
      unsettledLoanDebts,
      elapsedDays,
      totalDays,
      avgDaily: Math.round(avgDaily),
      projectedRemainingSpend,
      projectedSpendAtPace,
      expectedBalanceAtEnd,
    };
  }, [data, currentMonth, today]);

  const plannedTotal = useMemo(
    () => nextPlan.plannedItems.reduce((sum, i) => sum + i.estimatedAmount, 0),
    [nextPlan.plannedItems]
  );

  const recurringTotal = useMemo(
    () => data.recurringTemplates.reduce((sum, t) => sum + t.amount, 0),
    [data.recurringTemplates]
  );

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const num = nextBudgetStr.trim() === '' ? 0 : parseNumericInput(nextBudgetStr);
    if (!Number.isFinite(num) || num < 0) {
      setFormError(isEn ? 'Enter a valid budget' : 'সঠিক বাজেট লিখুন');
      return;
    }
    setFormError('');
    onSaveNextMonthBudget(nextMonth, Math.round(num));
    setBudgetSavedMsg(
      isEn ? "Next month's budget saved" : 'আগামী মাসের বাজেট সংরক্ষিত হয়েছে'
    );
    setTimeout(() => setBudgetSavedMsg(''), 2500);
  };

  const handleAddPlannedItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      setFormError(isEn ? 'Enter expected expense name' : 'সম্ভাব্য খরচের নাম লিখুন');
      return;
    }
    const num = parseNumericInput(itemAmountStr);
    if (!Number.isFinite(num) || num <= 0) {
      setFormError(isEn ? 'Enter a positive amount' : 'সঠিক ধনাত্মক পরিমাণ লিখুন');
      return;
    }
    setFormError('');
    onAddNextMonthItem(nextMonth, {
      name: itemName.trim(),
      category: itemCategory,
      estimatedAmount: Math.round(num),
    });
    setItemName('');
    setItemAmountStr('');
  };

  return (
    <div className="space-y-5 pb-20 md:pb-10">
      {/* Current Month Projections */}
      <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isEn ? 'Current Month Projections' : 'চলতি মাসের পূর্বাভাস'} ·{' '}
            {formatBengaliMonthYear(currentMonth, lang)}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isEn
              ? `Based on your spending pace over the past ${formatDigits(projections.elapsedDays, lang)} days`
              : `গত ${formatDigits(projections.elapsedDays, lang)} দিনের খরচের গতির ওপর ভিত্তি করে হিসাব`}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn ? 'Avg. Daily Spending' : 'দৈনিক গড় খরচ'}
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatTaka(projections.avgDaily, { lang })}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn ? 'Projected Remaining Spend' : 'বাকি দিনের সম্ভাব্য খরচ'}
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatTaka(projections.projectedRemainingSpend, { lang })}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {isEn ? 'Full month pace: ' : 'মাস শেষে মোট গতি: '}
              {formatTaka(projections.projectedSpendAtPace, { lang })}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-red-500/8 dark:bg-red-950/25 border border-red-500/20">
            <p className="text-xs text-red-700 dark:text-red-300 font-medium">
              {isEn ? 'Unsettled Loan Debts' : 'বাকি ঋণ'}
            </p>
            <p className="mt-1 text-xl font-bold text-red-600 dark:text-red-400 tabular-nums">
              {formatTaka(projections.unsettledLoanDebts, { lang })}
            </p>
            <p className="mt-0.5 text-[11px] text-red-700/80 dark:text-red-300/80 tabular-nums">
              {isEn ? 'Borrowed expense obligations' : 'সেটেল বাকি ধার'}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn ? 'Expected End Balance' : 'মাস শেষে সম্ভাব্য ব্যালেন্স'}
            </p>
            <p
              className={`mt-1 text-xl font-bold tabular-nums ${
                projections.expectedBalanceAtEnd < 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-teal-700 dark:text-teal-400'
              }`}
            >
              {formatTaka(projections.expectedBalanceAtEnd, { lang })}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {isEn
                ? `Balance ${formatTaka(projections.currentBalance, { lang })} − Upcoming ${formatTaka(projections.pendingUpcoming, { lang })} − Loans ${formatTaka(projections.unsettledLoanDebts, { lang })}`
                : `ব্যালেন্স ${formatTaka(projections.currentBalance, { lang })} − আপকামিং ${formatTaka(projections.pendingUpcoming, { lang })} − বাকি ঋণ ${formatTaka(projections.unsettledLoanDebts, { lang })}`}
            </p>
          </div>
        </div>

        {projections.expectedBalanceAtEnd < 0 ? (
          <div className="rounded-xl bg-red-600/10 border border-red-600/25 p-3.5 flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="text-sm text-red-800 dark:text-red-200">
              <p className="font-bold">
                {isEn
                  ? `Warning: At this pace you will be short by ${formatTaka(Math.abs(projections.expectedBalanceAtEnd), { lang })}`
                  : `সতর্কতা: এই গতিতে চললে মাস শেষে ${formatTaka(Math.abs(projections.expectedBalanceAtEnd), { lang })} ঘাটতি হবে`}
              </p>
              <p className="text-xs mt-0.5 text-red-700 dark:text-red-300">
                {isEn
                  ? `Current balance (${formatTaka(projections.currentBalance, { lang })}) minus projected spend (${formatTaka(projections.projectedRemainingSpend, { lang })}), upcoming (${formatTaka(projections.pendingUpcoming, { lang })}), and unsettled loan debts (${formatTaka(projections.unsettledLoanDebts, { lang })}).`
                  : `বর্তমান ব্যালেন্স (${formatTaka(projections.currentBalance, { lang })}) থেকে সম্ভাব্য খরচ (${formatTaka(projections.projectedRemainingSpend, { lang })}), আপকামিং (${formatTaka(projections.pendingUpcoming, { lang })}) ও বাকি ঋণ (${formatTaka(projections.unsettledLoanDebts, { lang })}) বাদ দিয়ে হিসাব।`}
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-teal-700/10 border border-teal-700/20 p-3.5 flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div className="text-sm text-teal-900 dark:text-teal-200">
              <p className="font-semibold">
                {isEn
                  ? `On track — expected balance at month end: ${formatTaka(projections.expectedBalanceAtEnd, { lang })}`
                  : `ভালো গতিতে আছেন — মাস শেষে ${formatTaka(projections.expectedBalanceAtEnd, { lang })} অবশিষ্ট থাকতে পারে`}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Savings Goals Section */}
      <SavingsGoalsSection
        data={data}
        variant="full"
        onSaveGoal={onSaveGoal}
        onDeleteGoal={onDeleteGoal}
        onAddSavingsTransaction={onAddSavingsTransaction}
        onDeleteSavingsTransaction={onDeleteSavingsTransaction}
      />

      {/* Next Month Advance Planning */}
      <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isEn ? 'Next Month Plan' : 'আগামী মাসের পরিকল্পনা'} ·{' '}
            {formatBengaliMonthYear(nextMonth, lang)}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isEn
              ? 'When the new month starts, this budget and list will automatically roll over as your active budget and upcoming items.'
              : 'নতুন মাস শুরু হলে এই বাজেট ও তালিকা স্বয়ংক্রিয়ভাবে মূল বাজেট ও আপকামিং হিসেবে চালু হবে।'}
          </p>
        </div>

        <form onSubmit={handleSaveBudget} className="space-y-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            {isEn
              ? `Advance Budget for ${formatBengaliMonthYear(nextMonth, lang)} (৳)`
              : `${formatBengaliMonthYear(nextMonth, lang)}-এর আগাম বাজেট (৳)`}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="decimal"
              placeholder={isEn ? 'e.g. 20000' : 'যেমন: ২০০০০'}
              value={nextBudgetStr}
              onChange={(e) => setNextBudgetStr(e.target.value)}
              className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button
              type="submit"
              className="min-h-[46px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white whitespace-nowrap"
            >
              {isEn ? 'Save' : 'সেট করুন'}
            </button>
          </div>
          {budgetSavedMsg && (
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">{budgetSavedMsg}</p>
          )}
        </form>

        <form
          onSubmit={handleAddPlannedItem}
          className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3"
        >
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {isEn ? "Add Next Month's Expected Expense" : 'আগামী মাসের সম্ভাব্য খরচ যোগ করুন'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              placeholder={isEn ? 'Expense name (e.g. Books)' : 'খরচের নাম (যেমন: বই কেনা)'}
              value={itemName}
              onChange={(e) => {
                setItemName(e.target.value);
                setFormError('');
              }}
              className="sm:col-span-2 min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              inputMode="decimal"
              placeholder={isEn ? 'Est. ৳' : 'আনুমানিক ৳'}
              value={itemAmountStr}
              onChange={(e) => {
                setItemAmountStr(e.target.value);
                setFormError('');
              }}
              className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
            <div className="flex-1">
              <CategoryPicker
                value={itemCategory}
                onChange={setItemCategory}
                customCategories={data.customCategories}
                onCreateCustomCategory={onCreateCustomCategory}
                lang={lang}
                label={isEn ? 'Category' : 'ক্যাটাগরি'}
              />
            </div>
            <button
              type="submit"
              className="min-h-[46px] px-4 rounded-xl bg-slate-900 dark:bg-teal-600 text-xs font-semibold text-white flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'Add to Plan' : 'তালিকায় যোগ'}</span>
            </button>
          </div>
          {formError && <p className="text-xs font-medium text-red-600 dark:text-red-400">{formError}</p>}
        </form>

        <div className="pt-2 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>
              {isEn ? 'Planned expenses: ' : 'পরিকল্পিত খরচ: '}
              {formatTaka(plannedTotal, { lang })}
            </span>
            {recurringTotal > 0 && (
              <span>
                {isEn ? 'Recurring bills: ' : 'নিয়মিত মাসিক বিল: '}
                {formatTaka(recurringTotal, { lang })}
              </span>
            )}
          </div>

          {nextPlan.plannedItems.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
              {isEn
                ? 'No expected expenses planned for next month yet.'
                : 'আগামী মাসের জন্য এখনো কোনো সম্ভাব্য খরচ যোগ করা হয়নি।'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {nextPlan.plannedItems.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CategoryIcon
                      categoryId={item.category}
                      customCategories={data.customCategories}
                      className="w-4 h-4"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {getCategoryLabel(item.category, lang, data.customCategories)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatTaka(item.estimatedAmount, { lang })}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteNextMonthItem(nextMonth, item.id)}
                      aria-label={isEn ? 'Delete' : 'মুছুন'}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
