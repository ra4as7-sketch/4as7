import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Image as ImageIcon,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CashAccountId,
  CategoryGroupId,
  EstimatedExpenseItem,
  ExpenseCategory,
  HisabData,
} from '../types';
import {
  computeAccountBalances,
  formatBengaliDate,
  formatBengaliMonthYear,
  formatDigits,
  formatTaka,
  getAccountLabel,
  getCategoryLabel,
  getCurrentMonthKey,
  getNextMonthKey,
  getPrevMonthKey,
  getTodayISO,
  normalizeCategoryId,
  parseNumericInput,
} from '../utils/bengali';
import { AccountSelector } from './AccountSelector';
import { CategoryIcon } from './CategoryIcon';
import { CategoryPicker } from './CategoryPicker';

interface EstimatedUpcomingSectionProps {
  data: HisabData;
  onSaveEstimated: (
    item: Omit<EstimatedExpenseItem, 'id' | 'createdAt' | 'completed'>,
    editId?: string,
    paidUpdates?: {
      actualAmount?: number;
      paidDate?: string;
      paidAccount?: CashAccountId;
    }
  ) => void;
  onToggleEstimatedComplete: (
    id: string,
    params?: {
      account?: CashAccountId;
      actualAmount?: number;
      date?: string;
    }
  ) => void;
  onDeleteEstimated: (id: string) => void;
  onMoveEstimatedToNextMonth: (ids: string[], targetMonthKey: string) => void;
  onCopyEstimatedFromMonth: (sourceMonthKey: string, targetMonthKey: string) => void;
  onCreateCustomCategory?: (input: {
    nameBn: string;
    nameEn: string;
    groupId: CategoryGroupId;
  }) => string;
  onOpenReportImage?: (monthKey: string) => void;
}

export const EstimatedUpcomingSection: React.FC<EstimatedUpcomingSectionProps> = ({
  data,
  onSaveEstimated,
  onToggleEstimatedComplete,
  onDeleteEstimated,
  onMoveEstimatedToNextMonth,
  onCopyEstimatedFromMonth,
  onCreateCustomCategory,
  onOpenReportImage,
}) => {
  const lang = data.settings.language;
  const isEn = lang === 'en';
  const currentMonth = getCurrentMonthKey();
  const nextMonth = getNextMonthKey(currentMonth);
  const today = getTodayISO();

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const prevMonthOfSelected = getPrevMonthKey(selectedMonth);
  const isPastMonth = selectedMonth < currentMonth;
  const isFutureMonth = selectedMonth > currentMonth;

  const balances = useMemo(() => computeAccountBalances(data), [data]);

  // Add / Edit modal state
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingItem, setEditingItem] = useState<EstimatedExpenseItem | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food_meal');
  const [estimatedAmountStr, setEstimatedAmountStr] = useState('');
  const [note, setNote] = useState('');
  const [itemMonth, setItemMonth] = useState(selectedMonth);
  const [editActualStr, setEditActualStr] = useState('');
  const [editPaidDate, setEditPaidDate] = useState(today);
  const [editPaidAccount, setEditPaidAccount] = useState<CashAccountId>(
    data.settings.lastUsedAccount || 'cash'
  );
  const [formError, setFormError] = useState('');

  // Confirm edit of already-spent item
  const [pendingPaidEditConfirm, setPendingPaidEditConfirm] = useState<{
    editId: string;
    itemPayload: Omit<EstimatedExpenseItem, 'id' | 'createdAt' | 'completed'>;
    paidUpdates: {
      actualAmount: number;
      paidDate: string;
      paidAccount: CashAccountId;
    };
  } | null>(null);

  // Tick-to-spend modal state ("আসল খরচ কত হলো?")
  const [tickingItem, setTickingItem] = useState<EstimatedExpenseItem | null>(null);
  const [tickActualStr, setTickActualStr] = useState('');
  const [tickAccount, setTickAccount] = useState<CashAccountId>(
    data.settings.lastUsedAccount || 'cash'
  );
  const [tickDate, setTickDate] = useState(today);
  const [tickError, setTickError] = useState('');

  // Undo / Delete completed item confirmation modal
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'untick' | 'delete_paid';
    item: EstimatedExpenseItem;
  } | null>(null);

  const monthItems = useMemo(
    () =>
      (data.estimatedExpenses || [])
        .filter((e) => e.monthKey === selectedMonth)
        .sort((a, b) => a.createdAt - b.createdAt),
    [data.estimatedExpenses, selectedMonth]
  );

  const prevMonthItemCount = useMemo(
    () =>
      (data.estimatedExpenses || []).filter((e) => e.monthKey === prevMonthOfSelected)
        .length,
    [data.estimatedExpenses, prevMonthOfSelected]
  );

  const summary = useMemo(() => {
    let estimatedTotal = 0;
    let completedEstimatedTotal = 0;
    let actualTotal = 0;
    let doneCount = 0;
    const pendingIds: string[] = [];

    for (const item of monthItems) {
      estimatedTotal += item.estimatedAmount;
      if (item.completed) {
        doneCount += 1;
        completedEstimatedTotal += item.estimatedAmount;
        actualTotal += item.actualAmount ?? item.estimatedAmount;
      } else {
        pendingIds.push(item.id);
      }
    }

    estimatedTotal = Math.round(estimatedTotal * 100) / 100;
    completedEstimatedTotal = Math.round(completedEstimatedTotal * 100) / 100;
    actualTotal = Math.round(actualTotal * 100) / 100;
    const diff = Math.round((completedEstimatedTotal - actualTotal) * 100) / 100;

    return {
      estimatedTotal,
      completedEstimatedTotal,
      actualTotal,
      diff,
      doneCount,
      totalCount: monthItems.length,
      pendingIds,
    };
  }, [monthItems]);

  // Group items by normalized category
  const categoryGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        categoryId: string;
        estimatedSum: number;
        completedEstimatedSum: number;
        actualSum: number;
        doneCount: number;
        pendingItems: EstimatedExpenseItem[];
        doneItems: EstimatedExpenseItem[];
      }
    >();

    for (const item of monthItems) {
      const cid = normalizeCategoryId(item.category);
      let g = map.get(cid);
      if (!g) {
        g = {
          categoryId: cid,
          estimatedSum: 0,
          completedEstimatedSum: 0,
          actualSum: 0,
          doneCount: 0,
          pendingItems: [],
          doneItems: [],
        };
        map.set(cid, g);
      }
      g.estimatedSum = Math.round((g.estimatedSum + item.estimatedAmount) * 100) / 100;
      if (item.completed) {
        g.doneCount += 1;
        g.completedEstimatedSum =
          Math.round((g.completedEstimatedSum + item.estimatedAmount) * 100) / 100;
        g.actualSum =
          Math.round((g.actualSum + (item.actualAmount ?? item.estimatedAmount)) * 100) /
          100;
        g.doneItems.push(item);
      } else {
        g.pendingItems.push(item);
      }
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        Number(b.pendingItems.length > 0) - Number(a.pendingItems.length > 0) ||
        b.estimatedSum - a.estimatedSum
    );
  }, [monthItems]);

  const openAddModal = () => {
    setEditingItem(null);
    setName('');
    setCategory('food_meal');
    setEstimatedAmountStr('');
    setNote('');
    setItemMonth(selectedMonth);
    setFormError('');
    setShowFormModal(true);
  };

  const openEditModal = (item: EstimatedExpenseItem) => {
    setEditingItem(item);
    setName(item.name);
    setCategory(normalizeCategoryId(item.category));
    setEstimatedAmountStr(String(item.estimatedAmount));
    setNote(item.note || '');
    setItemMonth(item.monthKey);
    setEditActualStr(String(item.actualAmount ?? item.estimatedAmount));
    setEditPaidDate(item.paidDate || today);
    setEditPaidAccount(
      item.paidAccount || data.settings.lastUsedAccount || 'cash'
    );
    setFormError('');
    setShowFormModal(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError(
        isEn
          ? 'Enter expense name (e.g. Mess Meal or Salon)'
          : 'খরচের নাম লিখুন (যেমন: মেস মিল বা সেলুন)'
      );
      return;
    }
    const estNum = parseNumericInput(estimatedAmountStr);
    if (!Number.isFinite(estNum) || estNum <= 0) {
      setFormError(
        isEn ? 'Enter a valid positive estimated amount' : 'সঠিক সম্ভাব্য খরচের পরিমাণ লিখুন'
      );
      return;
    }
    if (!itemMonth || !/^\d{4}-\d{2}$/.test(itemMonth)) {
      setFormError(isEn ? 'Select a valid month' : 'সঠিক মাস নির্বাচন করুন');
      return;
    }

    const payload: Omit<EstimatedExpenseItem, 'id' | 'createdAt' | 'completed'> = {
      name: name.trim(),
      category,
      estimatedAmount: Math.round(estNum * 100) / 100,
      note: note.trim(),
      monthKey: itemMonth,
    };

    if (editingItem && editingItem.completed) {
      const actualAmt = parseNumericInput(editActualStr);
      if (!Number.isFinite(actualAmt) || actualAmt <= 0) {
        setFormError(
          isEn ? 'Enter a valid actual amount' : 'সঠিক আসল খরচের পরিমাণ লিখুন'
        );
        return;
      }
      if (!editPaidDate) {
        setFormError(isEn ? 'Select the expense date' : 'খরচের তারিখ দিন');
        return;
      }
      setShowFormModal(false);
      setPendingPaidEditConfirm({
        editId: editingItem.id,
        itemPayload: payload,
        paidUpdates: {
          actualAmount: Math.round(actualAmt * 100) / 100,
          paidDate: editPaidDate,
          paidAccount: editPaidAccount,
        },
      });
      return;
    }

    onSaveEstimated(payload, editingItem?.id);
    if (!editingItem && itemMonth !== selectedMonth) {
      setSelectedMonth(itemMonth);
    }
    setShowFormModal(false);
    setEditingItem(null);
  };

  const handleTickItem = (item: EstimatedExpenseItem) => {
    if (item.completed) {
      setConfirmAction({ kind: 'untick', item });
    } else {
      setTickAccount(data.settings.lastUsedAccount || 'cash');
      setTickActualStr(String(item.estimatedAmount));
      setTickDate(today);
      setTickError('');
      setTickingItem(item);
    }
  };

  const handleRequestDelete = (item: EstimatedExpenseItem) => {
    if (item.completed) {
      setConfirmAction({ kind: 'delete_paid', item });
    } else {
      onDeleteEstimated(item.id);
    }
  };

  const parsedTickActual =
    tickActualStr.trim() === '' ? 0 : parseNumericInput(tickActualStr);
  const tickExceedsBalance =
    Number.isFinite(parsedTickActual) &&
    parsedTickActual > 0 &&
    parsedTickActual > balances[tickAccount];

  const confirmTickEstimated = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tickingItem) return;
    if (!Number.isFinite(parsedTickActual) || parsedTickActual <= 0) {
      setTickError(
        isEn ? 'Enter a valid positive amount' : 'সঠিক ধনাত্মক টাকার পরিমাণ লিখুন'
      );
      return;
    }
    if (!tickDate) {
      setTickError(isEn ? 'Select the date' : 'তারিখ দিন');
      return;
    }
    onToggleEstimatedComplete(tickingItem.id, {
      account: tickAccount,
      actualAmount: Math.round(parsedTickActual * 100) / 100,
      date: tickDate,
    });
    setTickingItem(null);
  };

  const renderDiffBadge = (diff: number, hasDone: boolean) => {
    if (!hasDone) return null;
    if (diff > 0) {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold tabular-nums whitespace-nowrap">
          {isEn
            ? `Saved ${formatTaka(diff, { lang })}`
            : `৳${formatDigits(diff, lang)} সাশ্রয়`}
        </span>
      );
    }
    if (diff < 0) {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-red-500/12 text-red-700 dark:text-red-300 text-[11px] font-bold tabular-nums whitespace-nowrap">
          {isEn
            ? `Over ${formatTaka(Math.abs(diff), { lang })}`
            : `৳${formatDigits(Math.abs(diff), lang)} বেশি`}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold whitespace-nowrap">
        {isEn ? 'Exact' : 'সমান'}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Month Selector & Summary Card */}
      <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
        {/* Top Row: Quick month pills ("চলতি মাস" | "আগামী মাস") + arrows */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedMonth(currentMonth)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedMonth === currentMonth
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {isEn ? 'This Month' : 'চলতি মাস'}
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonth(nextMonth)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedMonth === nextMonth
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {isEn ? 'Next Month' : 'আগামী মাস'}
            </button>

            <div className="flex items-center gap-0.5 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => setSelectedMonth(getPrevMonthKey(selectedMonth))}
                aria-label={isEn ? 'Previous month' : 'আগের মাস'}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {formatBengaliMonthYear(selectedMonth, lang)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMonth(getNextMonthKey(selectedMonth))}
                aria-label={isEn ? 'Next month' : 'পরের মাস'}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenReportImage?.(selectedMonth)}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs sm:text-sm font-semibold text-teal-700 dark:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ImageIcon className="w-4 h-4" />
              <span>{isEn ? 'Create report image' : 'রিপোর্ট ছবি করুন'}</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="min-h-[42px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs sm:text-sm font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'Add Estimated' : 'নতুন সম্ভাব্য খরচ'}</span>
            </button>
          </div>
        </div>

        {isFutureMonth && (
          <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 px-3 py-2 text-xs text-sky-900 dark:text-sky-200">
            {isEn
              ? 'Next/future month planning — items here do not affect any balance until ticked.'
              : 'আগামী মাসের পরিকল্পনা — টিক না দেওয়া পর্যন্ত কোনো ব্যালেন্স থেকে টাকা কাটা হবে না।'}
          </div>
        )}

        {/* Summary Numbers */}
        <div className="grid grid-cols-3 gap-2.5 text-xs tabular-nums">
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-100 dark:border-slate-800">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isEn ? 'Estimated Total' : 'সম্ভাব্য মোট'}
            </p>
            <p className="mt-0.5 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 break-words">
              {formatTaka(summary.estimatedTotal, { lang })}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-100 dark:border-slate-800">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isEn ? 'Actual So Far' : 'এখন পর্যন্ত আসল'}
            </p>
            <p className="mt-0.5 text-sm sm:text-base font-bold text-teal-700 dark:text-teal-400 break-words">
              {formatTaka(summary.actualTotal, { lang })}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-100 dark:border-slate-800">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {summary.doneCount === 0
                ? isEn
                  ? 'Completed'
                  : 'সম্পন্ন'
                : summary.diff >= 0
                  ? isEn
                    ? 'Saved'
                    : 'সাশ্রয়'
                  : isEn
                    ? 'Extra Spent'
                    : 'বেশি খরচ'}
            </p>
            <p
              className={`mt-0.5 text-sm sm:text-base font-bold break-words ${
                summary.doneCount === 0
                  ? 'text-slate-700 dark:text-slate-300'
                  : summary.diff >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
              }`}
            >
              {summary.doneCount === 0
                ? isEn
                  ? `0/${summary.totalCount}`
                  : `০/${formatDigits(summary.totalCount, lang)}`
                : formatTaka(Math.abs(summary.diff), { lang })}
            </p>
          </div>
        </div>

        {/* Completion count + Copy from Last Month */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            {summary.totalCount > 0
              ? isEn
                ? `${summary.doneCount} of ${summary.totalCount} done`
                : `${formatDigits(summary.totalCount, lang)}টির মধ্যে ${formatDigits(summary.doneCount, lang)}টি হয়েছে`
              : isEn
                ? 'No items planned for this month'
                : 'এই মাসের কোনো সম্ভাব্য খরচ নেই'}
          </span>

          {prevMonthItemCount > 0 && (
            <button
              type="button"
              onClick={() => onCopyEstimatedFromMonth(prevMonthOfSelected, selectedMonth)}
              className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isEn ? 'Copy last month’s list' : 'আগের মাসের তালিকা কপি করুন'}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Past Month Unspent Rollover Banner */}
      {isPastMonth && summary.pendingIds.length > 0 && (
        <section className="rounded-2xl bg-amber-500/10 dark:bg-amber-950/30 border border-amber-500/35 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
              {isEn
                ? `${summary.pendingIds.length} unticked item(s) left in ${formatBengaliMonthYear(selectedMonth, lang)}`
                : `${formatBengaliMonthYear(selectedMonth, lang)}-এ ${formatDigits(summary.pendingIds.length, lang)}টি খরচ বাকি আছে`}
            </p>
            <p className="text-[11px] text-amber-800/85 dark:text-amber-300/85">
              {isEn
                ? `Move unticked items to ${formatBengaliMonthYear(getNextMonthKey(selectedMonth), lang)}`
                : `বাকি খরচগুলো ${formatBengaliMonthYear(getNextMonthKey(selectedMonth), lang)}-এ নিতে পারেন`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const targetMk = getNextMonthKey(selectedMonth);
              onMoveEstimatedToNextMonth(summary.pendingIds, targetMk);
              setSelectedMonth(targetMk);
            }}
            className="min-h-[38px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>{isEn ? 'Move all to next month' : 'পরের মাসে নিন'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* Category-Grouped Estimated Expenses List */}
      {categoryGroups.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-6 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {isEn
              ? `No estimated expenses for ${formatBengaliMonthYear(selectedMonth, lang)}`
              : `${formatBengaliMonthYear(selectedMonth, lang)}-এর কোনো সম্ভাব্য খরচ লেখা হয়নি`}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isEn
              ? 'Plan expected monthly expenses by category without exact dates. Tick them as you spend.'
              : 'নির্দিষ্ট তারিখ ছাড়াই মাসের সম্ভাব্য খরচ লিখে রাখুন। খরচ হলে টিক দিয়ে আসল টাকা লিখুন।'}
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {categoryGroups.map((group) => (
            <section
              key={group.categoryId}
              className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
            >
              {/* Category Header with Estimated Total, Actual Total, Diff & Count */}
              <div className="pb-2 border-b border-slate-100 dark:border-slate-800 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CategoryIcon
                      categoryId={group.categoryId}
                      customCategories={data.customCategories}
                      className="w-4 h-4 shrink-0"
                    />
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {getCategoryLabel(group.categoryId, lang, data.customCategories)}
                    </h2>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {isEn
                      ? `${group.doneCount} of ${group.pendingItems.length + group.doneItems.length} done`
                      : `${formatDigits(group.pendingItems.length + group.doneItems.length, lang)}টির মধ্যে ${formatDigits(group.doneCount, lang)}টি হয়েছে`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-400">
                    <span>
                      {isEn ? 'Est:' : 'সম্ভাব্য:'}{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {formatTaka(group.estimatedSum, { lang })}
                      </strong>
                    </span>
                    <span>
                      {isEn ? 'Actual:' : 'আসল:'}{' '}
                      <strong className="text-teal-700 dark:text-teal-400">
                        {formatTaka(group.actualSum, { lang })}
                      </strong>
                    </span>
                  </div>
                  {renderDiffBadge(
                    Math.round((group.completedEstimatedSum - group.actualSum) * 100) / 100,
                    group.doneCount > 0
                  )}
                </div>
              </div>

              {/* Unticked Items */}
              {group.pendingItems.length > 0 && (
                <div className="space-y-2">
                  {group.pendingItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0B0F14]/45 p-3 flex items-start justify-between gap-2"
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleTickItem(item)}
                          aria-label={
                            isEn
                              ? `Mark ${item.name} as spent`
                              : `${item.name} খরচ হিসেবে চিহ্নিত করুন`
                          }
                          className="min-h-[42px] min-w-[42px] -ml-1 -mt-1 flex items-center justify-center rounded-xl hover:bg-slate-200/50 dark:hover:bg-slate-800 shrink-0"
                        >
                          <span className="w-6 h-6 rounded-lg border-2 border-teal-700 dark:border-teal-400 flex items-center justify-center" />
                        </button>

                        <div className="min-w-0 pt-0.5 flex-1">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-words">
                            {item.name}
                          </p>
                          {item.note && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                              {item.note}
                            </p>
                          )}
                          {isPastMonth && (
                            <button
                              type="button"
                              onClick={() =>
                                onMoveEstimatedToNextMonth(
                                  [item.id],
                                  getNextMonthKey(selectedMonth)
                                )
                              }
                              className="mt-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/12 text-amber-800 dark:text-amber-300 text-[11px] font-semibold hover:bg-amber-500/20"
                            >
                              <span>{isEn ? 'Move to next month' : 'পরের মাসে নিন'}</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums mr-1">
                          {formatTaka(item.estimatedAmount, { lang })}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={isEn ? 'Edit estimated expense' : 'সম্পাদনা'}
                          className="min-h-[38px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-teal-700 dark:hover:text-teal-400"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestDelete(item)}
                          aria-label={isEn ? 'Delete estimated expense' : 'মুছুন'}
                          className="min-h-[38px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Ticked / Completed Items (Struck-through, moved below within category) */}
              {group.doneItems.length > 0 && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-1">
                  {group.doneItems.map((item) => {
                    const actualAmt = item.actualAmount ?? item.estimatedAmount;
                    const itemDiff =
                      Math.round((item.estimatedAmount - actualAmt) * 100) / 100;
                    const diffText =
                      itemDiff > 0
                        ? isEn
                          ? ` (${formatTaka(itemDiff, { lang })} saved)`
                          : ` (${formatTaka(itemDiff, { lang })} সাশ্রয়)`
                        : itemDiff < 0
                          ? isEn
                            ? ` (${formatTaka(Math.abs(itemDiff), { lang })} over)`
                            : ` (${formatTaka(Math.abs(itemDiff), { lang })} বেশি)`
                          : '';

                    return (
                      <div
                        key={item.id}
                        className="py-2.5 flex items-start justify-between gap-2"
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => handleTickItem(item)}
                            aria-label={
                              isEn
                                ? `Undo ${item.name}`
                                : `${item.name} অপরিশোধিত অবস্থায় ফেরান`
                            }
                            className="min-h-[40px] min-w-[40px] -ml-1 -mt-0.5 flex items-center justify-center rounded-xl shrink-0"
                          >
                            <span className="w-6 h-6 rounded-lg bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center">
                              <Check className="w-4 h-4" />
                            </span>
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400 line-through break-words">
                              {item.name}
                            </p>
                            <p className="text-xs tabular-nums mt-0.5 break-words">
                              <span className="text-slate-600 dark:text-slate-300 font-medium">
                                {isEn
                                  ? `Est ${formatTaka(item.estimatedAmount, { lang })} → Actual ${formatTaka(actualAmt, { lang })}`
                                  : `সম্ভাব্য ${formatTaka(item.estimatedAmount, { lang })} → আসল ${formatTaka(actualAmt, { lang })}`}
                              </span>
                              {diffText && (
                                <span
                                  className={`font-bold ${
                                    itemDiff > 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-red-600 dark:text-red-400'
                                  }`}
                                >
                                  {diffText}
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {item.paidDate
                                ? formatBengaliDate(item.paidDate, true, lang)
                                : ''}
                              {item.paidAccount
                                ? `${item.paidDate ? ' · ' : ''}${getAccountLabel(item.paidAccount, lang)}`
                                : ''}
                              {item.note ? ` · ${item.note}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={isEn ? 'Edit completed item' : 'সম্পাদনা'}
                            className="min-h-[38px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-teal-700 dark:hover:text-teal-400"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDelete(item)}
                            aria-label={isEn ? 'Delete completed item' : 'মুছুন'}
                            className="min-h-[38px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600"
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
          ))}
        </div>
      )}

      {/* Tick Modal ("আসল খরচ কত হলো?") */}
      {tickingItem && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Enter Actual Expense' : 'আসল খরচ লিখুন'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {isEn ? 'How much was actually spent?' : 'আসল খরচ কত হলো?'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tickingItem.name} ·{' '}
                  {getCategoryLabel(tickingItem.category, lang, data.customCategories)} ·{' '}
                  {isEn ? 'Est.' : 'সম্ভাব্য'}{' '}
                  {formatTaka(tickingItem.estimatedAmount, { lang })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTickingItem(null)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={confirmTickEstimated} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {isEn ? 'Actual Amount (৳)' : 'আসল খরচ (৳)'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    value={tickActualStr}
                    onChange={(e) => {
                      setTickActualStr(e.target.value);
                      setTickError('');
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-base font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {isEn ? 'Date' : 'তারিখ'}
                  </label>
                  <input
                    type="date"
                    value={tickDate}
                    onChange={(e) => {
                      setTickDate(e.target.value);
                      setTickError('');
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <AccountSelector
                value={tickAccount}
                onChange={(acc) => {
                  if (acc !== 'loan') setTickAccount(acc);
                  setTickError('');
                }}
                balances={balances}
                lang={lang}
                includeLoan={false}
                label={isEn ? 'Pay From Account' : 'কোন অ্যাকাউন্ট থেকে খরচ হলো'}
              />

              {tickExceedsBalance && (
                <div className="rounded-xl bg-amber-500/12 border border-amber-600/30 px-3 py-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    {isEn
                      ? `Warning: ${getAccountLabel(tickAccount, lang)} only has ${formatTaka(balances[tickAccount], { lang })}.`
                      : `সতর্কতা: ${getAccountLabel(tickAccount, lang)} অ্যাকাউন্টে আছে ${formatTaka(balances[tickAccount], { lang })}।`}
                  </span>
                </div>
              )}

              {tickError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">
                  {tickError}
                </p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setTickingItem(null)}
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
                >
                  {isEn ? 'Confirm & Record Expense' : 'নিশ্চিত ও খরচ যোগ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Undo / Delete Completed Item Confirmation Modal */}
      {confirmAction && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Confirm Action' : 'নিশ্চিত করুন'}
        >
          <div className="w-full sm:max-w-sm max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-1 sm:hidden" />
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {confirmAction.kind === 'untick'
                    ? isEn
                      ? 'Mark as Unspent?'
                      : 'অপরিশোধিত অবস্থায় ফেরাবেন?'
                    : isEn
                      ? 'Delete Completed Item?'
                      : 'খরচ হওয়া আইটেম মুছবেন?'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {confirmAction.kind === 'untick'
                    ? isEn
                      ? `This will remove "${confirmAction.item.name}" from Daily Expenses and restore ${formatTaka(confirmAction.item.actualAmount ?? confirmAction.item.estimatedAmount, { lang })} to your account balance.`
                      : `এতে “${confirmAction.item.name}” দৈনিক খরচ থেকে মুছে যাবে এবং অ্যাকাউন্টে ${formatTaka(confirmAction.item.actualAmount ?? confirmAction.item.estimatedAmount, { lang })} ব্যালেন্স ফিরে আসবে।`
                    : isEn
                      ? `Deleting "${confirmAction.item.name}" will also delete its linked Daily Expense entry (${formatTaka(confirmAction.item.actualAmount ?? confirmAction.item.estimatedAmount, { lang })}) and restore the account balance.`
                      : `“${confirmAction.item.name}” মুছলে দৈনিক খরচে যুক্ত হিসাবটিও (${formatTaka(confirmAction.item.actualAmount ?? confirmAction.item.estimatedAmount, { lang })}) মুছে যাবে এবং ব্যালেন্স ফিরে আসবে।`}
                </p>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {isEn ? 'Cancel' : 'বাতিল'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction.kind === 'untick') {
                    onToggleEstimatedComplete(confirmAction.item.id);
                  } else {
                    onDeleteEstimated(confirmAction.item.id);
                  }
                  setConfirmAction(null);
                }}
                className={`flex-1 min-h-[44px] rounded-xl text-sm font-semibold text-white ${
                  confirmAction.kind === 'delete_paid'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {confirmAction.kind === 'untick'
                  ? isEn
                    ? 'Yes, Undo'
                    : 'হ্যাঁ, ফেরান'
                  : isEn
                    ? 'Yes, Delete'
                    : 'হ্যাঁ, মুছুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Edit of Completed Item Modal */}
      {pendingPaidEditConfirm && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Confirm Update' : 'আপডেট নিশ্চিত করুন'}
        >
          <div className="w-full sm:max-w-sm max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-1 sm:hidden" />
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-600/15 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {isEn ? 'Update Linked Expense?' : 'যুক্ত দৈনিক খরচ আপডেট করবেন?'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {isEn
                    ? 'Saving these edits will also update the linked Daily Expense entry and recalculate your account balance.'
                    : 'এই পরিবর্তন সেভ করলে “দৈনিক খরচ”-এর যুক্ত হিসাব এবং অ্যাকাউন্ট ব্যালেন্সও আপডেট হবে।'}
                </p>
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setPendingPaidEditConfirm(null);
                  setEditingItem(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {isEn ? 'Cancel' : 'বাতিল'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveEstimated(
                    pendingPaidEditConfirm.itemPayload,
                    pendingPaidEditConfirm.editId,
                    pendingPaidEditConfirm.paidUpdates
                  );
                  setPendingPaidEditConfirm(null);
                  setEditingItem(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
              >
                {isEn ? 'Confirm Update' : 'আপডেট নিশ্চিত করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Estimated Expense Modal */}
      {showFormModal && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={
            editingItem
              ? isEn
                ? 'Edit Estimated Expense'
                : 'সম্ভাব্য খরচ সম্পাদনা'
              : isEn
                ? 'Add Estimated Expense'
                : 'নতুন সম্ভাব্য খরচ যোগ'
          }
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {editingItem
                  ? isEn
                    ? 'Edit Estimated Expense'
                    : 'সম্ভাব্য খরচ সম্পাদনা'
                  : isEn
                    ? 'New Estimated Expense'
                    : 'নতুন সম্ভাব্য খরচ'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowFormModal(false);
                  setEditingItem(null);
                }}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {isEn ? 'Expense Name' : 'খরচের নাম'}
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder={
                    isEn ? 'e.g. Mess Meal, Salon, Rickshaw' : 'যেমন: মেস মিল, সেলুন, রিকশা ভাড়া'
                  }
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setFormError('');
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {isEn ? 'Estimated Cost (৳)' : 'সম্ভাব্য খরচ (৳)'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={isEn ? 'e.g. 500' : 'যেমন: ৫০০'}
                    value={estimatedAmountStr}
                    onChange={(e) => {
                      setEstimatedAmountStr(e.target.value);
                      setFormError('');
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-base font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {isEn ? 'Month' : 'মাস'}
                  </label>
                  <input
                    type="month"
                    value={itemMonth}
                    onChange={(e) => {
                      setItemMonth(e.target.value);
                      setFormError('');
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {editingItem?.completed && (
                <div className="rounded-xl bg-teal-500/8 dark:bg-teal-950/20 border border-teal-500/25 p-3 space-y-3">
                  <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                    {isEn ? 'Actual Payment Details' : 'আসল খরচের তথ্য'}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        {isEn ? 'Actual Amount (৳)' : 'আসল খরচ (৳)'}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editActualStr}
                        onChange={(e) => {
                          setEditActualStr(e.target.value);
                          setFormError('');
                        }}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        {isEn ? 'Date' : 'তারিখ'}
                      </label>
                      <input
                        type="date"
                        value={editPaidDate}
                        onChange={(e) => setEditPaidDate(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <AccountSelector
                    value={editPaidAccount}
                    onChange={(acc) => {
                      if (acc !== 'loan') setEditPaidAccount(acc);
                    }}
                    balances={balances}
                    lang={lang}
                    includeLoan={false}
                    label={isEn ? 'Paid Account' : 'অ্যাকাউন্ট'}
                  />
                </div>
              )}

              <CategoryPicker
                value={category}
                onChange={setCategory}
                customCategories={data.customCategories}
                onCreateCustomCategory={onCreateCustomCategory}
                lang={lang}
                label={isEn ? 'Category' : 'ক্যাটাগরি'}
              />

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {isEn ? 'Note (Optional)' : 'নোট (ঐচ্ছিক)'}
                </label>
                <input
                  type="text"
                  placeholder={isEn ? 'e.g. Monthly haircut or snack' : 'যেমন: আনুমানিক বাজেট'}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              {formError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">
                  {formError}
                </p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowFormModal(false);
                    setEditingItem(null);
                  }}
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
                >
                  {editingItem
                    ? isEn
                      ? 'Save Changes'
                      : 'পরিবর্তন সেভ করুন'
                    : isEn
                      ? 'Add'
                      : 'যোগ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
