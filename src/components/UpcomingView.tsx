import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import {
  CashAccountId,
  CategoryGroupId,
  EstimatedExpenseItem,
  ExpenseCategory,
  HisabData,
  UpcomingItem,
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
  getMonthKeyFromDate,
  getTodayISO,
  normalizeCategoryId,
  parseNumericInput,
} from '../utils/bengali';
import { AccountSelector } from './AccountSelector';
import { CategoryIcon } from './CategoryIcon';
import { CategoryPicker } from './CategoryPicker';
import { EstimatedUpcomingSection } from './EstimatedUpcomingSection';

type UpcomingPart = 'fixed' | 'estimated';
type UpcomingTabView = 'pending' | 'paid';

interface UpcomingViewProps {
  data: HisabData;
  onSaveUpcoming: (
    item: Omit<UpcomingItem, 'id' | 'createdAt' | 'completed'>,
    editId?: string,
    paidUpdates?: {
      paidAmount?: number;
      paidDate?: string;
      paidAccount?: CashAccountId;
    }
  ) => void;
  onToggleComplete: (
    id: string,
    params?: {
      account?: CashAccountId;
      amount?: number;
      date?: string;
    }
  ) => void;
  onDeleteUpcoming: (id: string) => void;
  onDeleteRecurringTemplate: (id: string) => void;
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

function calendarDaysDiff(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86400000);
}

export const UpcomingView: React.FC<UpcomingViewProps> = ({
  data,
  onSaveUpcoming,
  onToggleComplete,
  onDeleteUpcoming,
  onDeleteRecurringTemplate,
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
  const today = getTodayISO();

  const [upcomingPart, setUpcomingPart] = useState<UpcomingPart>('fixed');
  const [activeSubTab, setActiveSubTab] = useState<UpcomingTabView>('pending');

  const balances = useMemo(() => computeAccountBalances(data), [data]);

  // Add / Edit modal state
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingItem, setEditingItem] = useState<UpcomingItem | null>(null);
  const [name, setName] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [expectedDate, setExpectedDate] = useState(today);
  const [category, setCategory] = useState<ExpenseCategory>('bills');
  const [note, setNote] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [editPaidAmountStr, setEditPaidAmountStr] = useState('');
  const [editPaidDate, setEditPaidDate] = useState(today);
  const [editPaidAccount, setEditPaidAccount] = useState<CashAccountId>(
    data.settings.lastUsedAccount || 'cash'
  );
  const [error, setError] = useState('');

  // Confirm edit of paid item
  const [pendingPaidEditConfirm, setPendingPaidEditConfirm] = useState<{
    editId: string;
    itemPayload: Omit<UpcomingItem, 'id' | 'createdAt' | 'completed'>;
    paidUpdates: {
      paidAmount: number;
      paidDate: string;
      paidAccount: CashAccountId;
    };
  } | null>(null);

  // Tick-to-pay modal state
  const [payingItem, setPayingItem] = useState<UpcomingItem | null>(null);
  const [payAccount, setPayAccount] = useState<CashAccountId>(
    data.settings.lastUsedAccount || 'cash'
  );
  const [payAmountStr, setPayAmountStr] = useState('');
  const [payDate, setPayDate] = useState(today);
  const [payError, setPayError] = useState('');

  // Undo / Delete paid item confirmation modal state
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'untick' | 'delete_paid';
    item: UpcomingItem;
  } | null>(null);

  const allPendingItems = useMemo(() => {
    return data.upcoming
      .filter((u) => !u.completed)
      .sort((a, b) => a.expectedDate.localeCompare(b.expectedDate) || a.createdAt - b.createdAt);
  }, [data.upcoming]);

  const pendingThisMonthItems = useMemo(
    () => allPendingItems.filter((u) => u.monthKey <= currentMonth),
    [allPendingItems, currentMonth]
  );

  const pendingLaterItems = useMemo(
    () => allPendingItems.filter((u) => u.monthKey > currentMonth),
    [allPendingItems, currentMonth]
  );

  const pendingGroupedByMonth = useMemo(() => {
    const groupsMap = new Map<
      string,
      { monthKey: string; isLater: boolean; subtotal: number; items: UpcomingItem[] }
    >();
    for (const item of allPendingItems) {
      const mk = item.monthKey || getMonthKeyFromDate(item.expectedDate);
      const existing = groupsMap.get(mk);
      if (existing) {
        existing.items.push(item);
        existing.subtotal = Math.round((existing.subtotal + item.amount) * 100) / 100;
      } else {
        groupsMap.set(mk, {
          monthKey: mk,
          isLater: mk > currentMonth,
          subtotal: Math.round(item.amount * 100) / 100,
          items: [item],
        });
      }
    }
    return Array.from(groupsMap.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  }, [allPendingItems, currentMonth]);

  const paidItems = useMemo(() => {
    return data.upcoming
      .filter((u) => u.completed)
      .sort(
        (a, b) =>
          (b.paidDate || b.expectedDate).localeCompare(a.paidDate || a.expectedDate) ||
          b.createdAt - a.createdAt
      );
  }, [data.upcoming]);

  const paidGroupedByMonth = useMemo(() => {
    const groupsMap = new Map<
      string,
      { monthKey: string; subtotal: number; items: UpcomingItem[] }
    >();
    for (const item of paidItems) {
      const mk = item.paidDate ? getMonthKeyFromDate(item.paidDate) : item.monthKey;
      const amt = item.paidAmount ?? item.amount;
      const existing = groupsMap.get(mk);
      if (existing) {
        existing.items.push(item);
        existing.subtotal = Math.round((existing.subtotal + amt) * 100) / 100;
      } else {
        groupsMap.set(mk, {
          monthKey: mk,
          subtotal: Math.round(amt * 100) / 100,
          items: [item],
        });
      }
    }
    return Array.from(groupsMap.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [paidItems]);

  const pendingThisMonthTotal = useMemo(
    () => Math.round(pendingThisMonthItems.reduce((sum, u) => sum + u.amount, 0) * 100) / 100,
    [pendingThisMonthItems]
  );

  const pendingLaterTotal = useMemo(
    () => Math.round(pendingLaterItems.reduce((sum, u) => sum + u.amount, 0) * 100) / 100,
    [pendingLaterItems]
  );

  const paidThisMonthTotal = useMemo(
    () =>
      Math.round(
        paidItems
          .filter(
            (u) => (u.paidDate ? getMonthKeyFromDate(u.paidDate) : u.monthKey) === currentMonth
          )
          .reduce((sum, u) => sum + (u.paidAmount ?? u.amount), 0) * 100
      ) / 100,
    [paidItems, currentMonth]
  );

  const currentAccountSummary = useMemo(() => {
    const availableBalance = balances.bkash + balances.bank + balances.cash;
    return {
      availableBalance,
      afterUpcoming: availableBalance - pendingThisMonthTotal,
    };
  }, [balances, pendingThisMonthTotal]);

  const openAddModal = () => {
    setEditingItem(null);
    setName('');
    setAmountStr('');
    setExpectedDate(today);
    setCategory('bills');
    setNote('');
    setIsRecurring(false);
    setError('');
    setShowFormModal(true);
  };

  const openEditModal = (item: UpcomingItem) => {
    setEditingItem(item);
    setName(item.name);
    setAmountStr(String(item.amount));
    setExpectedDate(item.expectedDate);
    setCategory(normalizeCategoryId(item.category));
    setNote(item.note || '');
    setIsRecurring(item.isMonthlyRecurring);
    setEditPaidAmountStr(String(item.paidAmount ?? item.amount));
    setEditPaidDate(item.paidDate || item.expectedDate);
    setEditPaidAccount(
      item.paidAccount && item.paidAccount !== 'loan'
        ? item.paidAccount
        : data.settings.lastUsedAccount || 'cash'
    );
    setError('');
    setShowFormModal(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(
        isEn
          ? 'Enter expense name (e.g. Mess Bill or WiFi Bill)'
          : 'খরচের নাম লিখুন (যেমন: মেস বিল বা ইন্টারনেট বিল)'
      );
      return;
    }
    const num = parseNumericInput(amountStr);
    if (!Number.isFinite(num) || num <= 0) {
      setError(isEn ? 'Enter a valid positive amount' : 'সঠিক ধনাত্মক টাকার পরিমাণ লিখুন');
      return;
    }
    if (!expectedDate) {
      setError(isEn ? 'Select an expected date' : 'সম্ভাব্য তারিখ দিন');
      return;
    }

    const itemMonth = getMonthKeyFromDate(expectedDate);
    const payload: Omit<UpcomingItem, 'id' | 'createdAt' | 'completed'> = {
      name: name.trim(),
      amount: Math.round(num * 100) / 100,
      expectedDate,
      category,
      note: note.trim(),
      isMonthlyRecurring: isRecurring,
      monthKey: itemMonth,
    };

    if (editingItem && editingItem.completed) {
      const paidAmt = parseNumericInput(editPaidAmountStr);
      if (!Number.isFinite(paidAmt) || paidAmt <= 0) {
        setError(
          isEn ? 'Enter a valid paid amount' : 'সঠিক পরিশোধিত টাকার পরিমাণ লিখুন'
        );
        return;
      }
      if (!editPaidDate) {
        setError(isEn ? 'Select the paid date' : 'পরিশোধের তারিখ দিন');
        return;
      }
      setShowFormModal(false);
      setPendingPaidEditConfirm({
        editId: editingItem.id,
        itemPayload: payload,
        paidUpdates: {
          paidAmount: Math.round(paidAmt * 100) / 100,
          paidDate: editPaidDate,
          paidAccount: editPaidAccount,
        },
      });
      return;
    }

    onSaveUpcoming(payload, editingItem?.id);
    setShowFormModal(false);
    setEditingItem(null);
  };

  const handleTickItem = (item: UpcomingItem) => {
    if (item.completed) {
      setConfirmAction({ kind: 'untick', item });
    } else {
      setPayAccount(data.settings.lastUsedAccount || 'cash');
      setPayAmountStr(String(item.amount));
      setPayDate(today);
      setPayError('');
      setPayingItem(item);
    }
  };

  const handleRequestDelete = (item: UpcomingItem) => {
    if (item.completed) {
      setConfirmAction({ kind: 'delete_paid', item });
    } else {
      onDeleteUpcoming(item.id);
    }
  };

  const parsedPayAmount = payAmountStr.trim() === '' ? 0 : parseNumericInput(payAmountStr);
  const payExceedsBalance =
    Number.isFinite(parsedPayAmount) &&
    parsedPayAmount > 0 &&
    parsedPayAmount > balances[payAccount];

  const confirmPayUpcoming = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingItem) return;
    if (!Number.isFinite(parsedPayAmount) || parsedPayAmount <= 0) {
      setPayError(isEn ? 'Enter a valid positive amount' : 'সঠিক ধনাত্মক টাকার পরিমাণ লিখুন');
      return;
    }
    if (!payDate) {
      setPayError(isEn ? 'Select the payment date' : 'পরিশোধের তারিখ দিন');
      return;
    }
    onToggleComplete(payingItem.id, {
      account: payAccount,
      amount: Math.round(parsedPayAmount * 100) / 100,
      date: payDate,
    });
    setPayingItem(null);
  };

  const getDueStatus = (expected: string) => {
    const diff = calendarDaysDiff(today, expected);
    if (diff < 0) {
      return {
        tone: 'overdue' as const,
        badge: isEn
          ? `Overdue (${Math.abs(diff)}d)`
          : `বকেয়া (${formatDigits(Math.abs(diff), lang)} দিন)`,
      };
    }
    if (diff <= 3) {
      const label =
        diff === 0
          ? isEn
            ? 'Due today'
            : 'আজ শেষ তারিখ'
          : diff === 1
            ? isEn
              ? 'Due tomorrow'
              : 'আগামীকাল'
            : isEn
              ? `In ${diff} days`
              : `${formatDigits(diff, lang)} দিন বাকি`;
      return { tone: 'soon' as const, badge: label };
    }
    return { tone: 'normal' as const, badge: '' };
  };

  return (
    <div className="space-y-4">
      {/* Top Two-Part Switcher: নির্ধারিত খরচ | সম্ভাব্য খরচ */}
      <div
        role="tablist"
        aria-label={isEn ? 'Upcoming expense modes' : 'আপকামিং খরচের ধরন'}
        className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-200/80 dark:bg-[#131A22] border border-slate-200 dark:border-slate-800"
      >
        <button
          type="button"
          role="tab"
          aria-selected={upcomingPart === 'fixed'}
          onClick={() => setUpcomingPart('fixed')}
          className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
            upcomingPart === 'fixed'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          {isEn ? 'Fixed Bills' : 'নির্ধারিত খরচ'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={upcomingPart === 'estimated'}
          onClick={() => setUpcomingPart('estimated')}
          className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
            upcomingPart === 'estimated'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          {isEn ? 'Estimated Plan' : 'সম্ভাব্য খরচ'}
        </button>
      </div>

      {upcomingPart === 'estimated' ? (
        <EstimatedUpcomingSection
          data={data}
          onSaveEstimated={onSaveEstimated}
          onToggleEstimatedComplete={onToggleEstimatedComplete}
          onDeleteEstimated={onDeleteEstimated}
          onMoveEstimatedToNextMonth={onMoveEstimatedToNextMonth}
          onCopyEstimatedFromMonth={onCopyEstimatedFromMonth}
          onCreateCustomCategory={onCreateCustomCategory}
          onOpenReportImage={onOpenReportImage}
        />
      ) : (
        <>
      {/* Top Month & Summary Card */}
      <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {formatBengaliMonthYear(currentMonth, lang)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isEn ? 'Upcoming Expenses' : 'আপকামিং খরচ'}
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[42px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs sm:text-sm font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Add Upcoming' : 'নতুন আপকামিং'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isEn ? 'Total Pending Upcoming Expenses' : 'মোট বাকি আপকামিং খরচ'}
            </p>
            <p className="mt-0.5 text-2xl sm:text-3xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
              {formatTaka(pendingThisMonthTotal, { lang })}
            </p>
            {pendingLaterTotal > 0 && (
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {isEn
                  ? `Coming in future months: ${formatTaka(pendingLaterTotal, { lang })} (not counted above)`
                  : `পরে আসছে (ভবিষ্যৎ মাস): ${formatTaka(pendingLaterTotal, { lang })} (এই মাসে ধরা হয়নি)`}
              </p>
            )}
          </div>
          {paidThisMonthTotal > 0 && (
            <div className="text-right">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isEn ? 'Paid this month' : 'এই মাসে পরিশোধিত'}
              </p>
              <p className="text-sm font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                {formatTaka(paidThisMonthTotal, { lang })}
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <p className="text-slate-500 dark:text-slate-400">
              {isEn ? 'Available Balance' : 'মোট ব্যালেন্স'}
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatTaka(currentAccountSummary.availableBalance, { lang })}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">
              {isEn ? 'After This Month’s Upcoming' : 'এই মাসের বাকি শোধের পর থাকবে'}
            </p>
            <p
              className={`mt-0.5 text-sm font-bold tabular-nums ${
                currentAccountSummary.afterUpcoming < 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-teal-700 dark:text-teal-400'
              }`}
            >
              {formatTaka(currentAccountSummary.afterUpcoming, { lang })}
            </p>
          </div>
        </div>
      </section>

      {/* Two Views Switcher: বাকি | পরিশোধিত */}
      <div
        role="tablist"
        aria-label={isEn ? 'Upcoming status tabs' : 'আপকামিং খরচের অবস্থা'}
        className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131A22] border border-slate-200 dark:border-slate-800"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'pending'}
          onClick={() => setActiveSubTab('pending')}
          className={`min-h-[42px] px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
            activeSubTab === 'pending'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          {isEn
            ? `Pending (${allPendingItems.length})`
            : `বাকি (${formatDigits(allPendingItems.length, lang)})`}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'paid'}
          onClick={() => setActiveSubTab('paid')}
          className={`min-h-[42px] px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
            activeSubTab === 'paid'
              ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          {isEn
            ? `Paid (${paidItems.length})`
            : `পরিশোধিত (${formatDigits(paidItems.length, lang)})`}
        </button>
      </div>

      {/* Pending List View (বাকি) - Grouped by Month */}
      {activeSubTab === 'pending' && (
        <div className="space-y-3">
          {pendingGroupedByMonth.length === 0 ? (
            <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-6 text-center space-y-1.5">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {isEn ? 'No pending upcoming expenses' : 'কোনো বাকি আপকামিং খরচ নেই'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Add bills, fees, or future expenses for this month or any future month.'
                  : 'চলতি মাস বা ভবিষ্যতের যেকোনো মাসের সম্ভাব্য খরচ আগে থেকেই লিখে রাখুন।'}
              </p>
            </section>
          ) : (
            pendingGroupedByMonth.map((group) => (
              <section
                key={group.monthKey}
                className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {formatBengaliMonthYear(group.monthKey, lang)}
                    </h2>
                    {group.isLater && (
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        · {isEn ? 'Coming later' : 'পরে আসছে'}
                      </span>
                    )}
                  </div>
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                    {formatTaka(group.subtotal, { lang })}
                  </span>
                </div>

                <div className="space-y-2">
                  {group.items.map((item) => {
                    const status = getDueStatus(item.expectedDate);
                    const rowToneClass =
                      status.tone === 'overdue'
                        ? 'border-red-500/45 bg-red-500/5 dark:bg-red-950/20'
                        : status.tone === 'soon'
                          ? 'border-amber-500/45 bg-amber-500/5 dark:bg-amber-950/20'
                          : 'border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-[#0B0F14]/40';
                    const checkBorderClass =
                      status.tone === 'overdue'
                        ? 'border-red-600 dark:border-red-400'
                        : status.tone === 'soon'
                          ? 'border-amber-600 dark:border-amber-400'
                          : 'border-teal-700 dark:border-teal-400';

                    return (
                      <div
                        key={item.id}
                        className={`rounded-xl border p-3 flex items-start justify-between gap-2 ${rowToneClass}`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleTickItem(item)}
                            aria-label={
                              isEn
                                ? `Mark ${item.name} as paid`
                                : `${item.name} পরিশোধিত হিসেবে চিহ্নিত করুন`
                            }
                            className="min-h-[42px] min-w-[42px] -ml-1 -mt-1 flex items-center justify-center rounded-xl hover:bg-slate-200/50 dark:hover:bg-slate-800 shrink-0"
                          >
                            <span
                              className={`w-6 h-6 rounded-lg border-2 ${checkBorderClass} flex items-center justify-center`}
                            />
                          </button>

                          <div className="min-w-0 pt-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <CategoryIcon
                                categoryId={item.category}
                                customCategories={data.customCategories}
                                className="w-4 h-4 shrink-0"
                              />
                              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {item.name}
                              </p>
                              {status.badge && (
                                <span
                                  className={`text-[11px] font-bold whitespace-nowrap ${
                                    status.tone === 'overdue'
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  · {status.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                              {getCategoryLabel(item.category, lang, data.customCategories)} ·{' '}
                              <span
                                className={
                                  status.tone === 'overdue'
                                    ? 'text-red-600 dark:text-red-400 font-semibold'
                                    : status.tone === 'soon'
                                      ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                      : ''
                                }
                              >
                                {formatBengaliDate(item.expectedDate, true, lang)}
                              </span>
                              {item.isMonthlyRecurring &&
                                (isEn ? ' · Repeat monthly' : ' · প্রতি মাসে')}
                            </p>
                            {item.note && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                {item.note}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums mr-1">
                            {formatTaka(item.amount, { lang })}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={isEn ? 'Edit upcoming expense' : 'সম্পাদনা'}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-teal-700 dark:hover:text-teal-400"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDelete(item)}
                            aria-label={isEn ? 'Delete upcoming expense' : 'মুছুন'}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      )}

      {/* Paid List View (পরিশোধিত) */}
      {activeSubTab === 'paid' && (
        <div className="space-y-3">
          {paidGroupedByMonth.length === 0 ? (
            <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-6 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'No paid upcoming expenses yet.'
                  : 'এখনো কোনো আপকামিং খরচ পরিশোধিত হয়নি।'}
              </p>
            </section>
          ) : (
            paidGroupedByMonth.map((group) => (
              <section
                key={group.monthKey}
                className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-2"
              >
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    {formatBengaliMonthYear(group.monthKey, lang)}
                  </h2>
                  <span className="text-sm font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                    {formatTaka(group.subtotal, { lang })}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {group.items.map((item) => {
                    const actualPaidAmt = item.paidAmount ?? item.amount;
                    const effectivePaidDate = item.paidDate || item.expectedDate;
                    return (
                      <div
                        key={item.id}
                        className="py-3 flex items-start justify-between gap-2.5"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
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
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <CategoryIcon
                                categoryId={item.category}
                                customCategories={data.customCategories}
                                className="w-4 h-4 shrink-0 opacity-75"
                              />
                              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 line-through truncate">
                                {item.name}
                              </p>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {getCategoryLabel(item.category, lang, data.customCategories)} ·{' '}
                              {isEn ? 'Paid: ' : 'পরিশোধ: '}
                              {formatBengaliDate(effectivePaidDate, true, lang)}
                              {item.paidAccount
                                ? ` · ${getAccountLabel(item.paidAccount, lang)}`
                                : ''}
                            </p>
                            {item.note && (
                              <p className="text-xs text-slate-400 dark:text-slate-500 truncate">
                                {item.note}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <div className="text-right mr-1">
                            <span className="block text-sm font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                              {formatTaka(actualPaidAmt, { lang })}
                            </span>
                            {actualPaidAmt !== item.amount && (
                              <span className="block text-[10px] text-slate-400 line-through tabular-nums">
                                {formatTaka(item.amount, { lang })}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={isEn ? 'Edit paid upcoming expense' : 'সম্পাদনা'}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-teal-700 dark:hover:text-teal-400"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDelete(item)}
                            aria-label={isEn ? 'Delete paid upcoming expense' : 'মুছুন'}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      )}

      {/* Monthly Recurring Templates */}
      {data.recurringTemplates.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <Repeat className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEn ? 'Monthly Recurring Bills' : 'মাসিক নিয়মিত খরচ (প্রতি মাসে যুক্ত হবে)'}
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.recurringTemplates.map((tpl) => (
              <div key={tpl.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {tpl.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {getCategoryLabel(tpl.category, lang, data.customCategories)} ·{' '}
                    {isEn ? 'Auto-created every month' : 'প্রতি মাসে স্বয়ংক্রিয়ভাবে তৈরি হয়'}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-sm font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                    {formatTaka(tpl.amount, { lang })}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteRecurringTemplate(tpl.id)}
                    aria-label={isEn ? 'Stop recurring' : 'মাসিক পুনরাবৃত্তি বন্ধ করুন'}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pay From Account Modal (when ticking an upcoming item) */}
      {payingItem && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Confirm Payment' : 'পরিশোধ নিশ্চিত করুন'}
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {isEn ? 'Which account to pay from?' : 'কোন অ্যাকাউন্ট থেকে পরিশোধ করবেন?'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {payingItem.name} ·{' '}
                  {getCategoryLabel(payingItem.category, lang, data.customCategories)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingItem(null)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={confirmPayUpcoming} className="space-y-3.5">
              <AccountSelector
                value={payAccount}
                onChange={(acc) => {
                  if (acc !== 'loan') setPayAccount(acc);
                  setPayError('');
                }}
                balances={balances}
                lang={lang}
                includeLoan={false}
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {isEn ? 'Actual Amount (৳)' : 'প্রকৃত খরচ (৳)'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={payAmountStr}
                    onChange={(e) => {
                      setPayAmountStr(e.target.value);
                      setPayError('');
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-base font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {isEn ? 'Payment Date' : 'পরিশোধের তারিখ'}
                  </label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => {
                      setPayDate(e.target.value);
                      setPayError('');
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {payExceedsBalance && (
                <div className="rounded-xl bg-amber-500/12 border border-amber-600/30 px-3 py-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    {isEn
                      ? `Warning: ${getAccountLabel(payAccount, lang)} only has ${formatTaka(balances[payAccount], { lang })}.`
                      : `সতর্কতা: ${getAccountLabel(payAccount, lang)} অ্যাকাউন্টে আছে ${formatTaka(balances[payAccount], { lang })}।`}
                  </span>
                </div>
              )}

              {payError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">{payError}</p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPayingItem(null)}
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
                >
                  {isEn ? 'Confirm & Pay' : 'পরিশোধ নিশ্চিত করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Undo / Delete Paid Item Confirmation Modal */}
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
                      ? 'Mark as Unpaid?'
                      : 'অপরিশোধিত অবস্থায় ফেরাবেন?'
                    : isEn
                      ? 'Delete Paid Item?'
                      : 'পরিশোধিত আইটেম মুছবেন?'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {confirmAction.kind === 'untick'
                    ? isEn
                      ? `This will remove "${confirmAction.item.name}" from Daily Expenses and restore ${formatTaka(confirmAction.item.paidAmount ?? confirmAction.item.amount, { lang })} to your account balance.`
                      : `এতে “${confirmAction.item.name}” দৈনিক খরচ থেকে মুছে যাবে এবং অ্যাকাউন্টে ${formatTaka(confirmAction.item.paidAmount ?? confirmAction.item.amount, { lang })} ব্যালেন্স ফিরে আসবে।`
                    : isEn
                      ? `Deleting "${confirmAction.item.name}" will also delete its linked Daily Expense entry (${formatTaka(confirmAction.item.paidAmount ?? confirmAction.item.amount, { lang })}) and restore the account balance.`
                      : `“${confirmAction.item.name}” মুছলে দৈনিক খরচে যুক্ত হিসাবটিও (${formatTaka(confirmAction.item.paidAmount ?? confirmAction.item.amount, { lang })}) মুছে যাবে এবং ব্যালেন্স ফিরে আসবে।`}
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
                    onToggleComplete(confirmAction.item.id);
                  } else {
                    onDeleteUpcoming(confirmAction.item.id);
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

      {/* Confirm Edit of Paid Item Modal */}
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
                  onSaveUpcoming(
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

      {/* Add / Edit Upcoming Modal */}
      {showFormModal && (
        <div
          className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={
            editingItem
              ? isEn
                ? 'Edit Upcoming Expense'
                : 'আপকামিং খরচ সম্পাদনা'
              : isEn
                ? 'Add Upcoming Expense'
                : 'নতুন আপকামিং খরচ যোগ'
          }
        >
          <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {editingItem
                  ? isEn
                    ? 'Edit Upcoming Expense'
                    : 'আপকামিং খরচ সম্পাদনা'
                  : isEn
                    ? 'New Upcoming Expense'
                    : 'নতুন আপকামিং খরচ'}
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
                  placeholder={isEn ? 'e.g. Mess Bill, Mobile Bill' : 'যেমন: মেস বিল, মোবাইল বিল'}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {isEn ? 'Planned Amount (৳)' : 'সম্ভাব্য পরিমাণ (৳)'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={isEn ? 'e.g. 500' : 'যেমন: ৫০০'}
                    value={amountStr}
                    onChange={(e) => {
                      setAmountStr(e.target.value);
                      setError('');
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-base font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {isEn ? 'Expected Date' : 'সম্ভাব্য তারিখ'}
                  </label>
                  <input
                    type="date"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {editingItem?.completed && (
                <div className="rounded-xl bg-teal-500/8 dark:bg-teal-950/20 border border-teal-500/25 p-3 space-y-3">
                  <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                    {isEn ? 'Payment Details' : 'পরিশোধের তথ্য'}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        {isEn ? 'Paid Amount (৳)' : 'পরিশোধিত টাকা (৳)'}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editPaidAmountStr}
                        onChange={(e) => {
                          setEditPaidAmountStr(e.target.value);
                          setError('');
                        }}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        {isEn ? 'Paid Date' : 'পরিশোধের তারিখ'}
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
                    label={isEn ? 'Paid Account' : 'পরিশোধিত অ্যাকাউন্ট'}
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
                  placeholder={isEn ? 'e.g. Room 302, Oct-Nov bill' : 'যেমন: রুম ৩০২, কারেন্ট বিলসহ'}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <label className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 cursor-pointer min-h-[48px]">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="w-5 h-5 accent-teal-700 rounded"
                />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {isEn ? 'Repeat monthly' : 'প্রতি মাসে পুনরাবৃত্তি'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn
                      ? 'Automatically creates next month’s item when ticked'
                      : 'টিক দিলে স্বয়ংক্রিয়ভাবে পরের মাসের আইটেম তৈরি হবে'}
                  </p>
                </div>
              </label>

              {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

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
        </>
      )}
    </div>
  );
};
