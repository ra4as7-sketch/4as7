import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  AccountId,
  CashAccountId,
  CategoryGroupId,
  DebtTransaction,
  ExpenseEntry,
  Friend,
  HisabData,
} from '../types';
import {
  ALL_ACCOUNTS,
  computeAccountBalances,
  computeUnsettledLoanDebtsTotal,
  formatBengaliDate,
  formatBengaliMonthYear,
  formatBengaliTime,
  formatDigits,
  formatShortBengaliDate,
  formatTaka,
  getAccountLabel,
  getCategoryDef,
  getCategoryGroupLabel,
  getCategoryLabel,
  getCurrentMonthKey,
  getDebtTxExpensePortion,
  getDebtTxRemaining,
  getDebtTxSettledAmount,
  getMonthKeyFromDate,
  getNextMonthKey,
  getPrevMonthKey,
  getTodayISO,
  normalizeCategoryId,
} from '../utils/bengali';
import {
  getCreditKind,
  getCreditRemaining,
  getDueDateUrgency,
  SettlementReceiptSummary,
} from '../utils/creditRecords';
import { CATEGORY_GROUPS, getAllCategories } from '../utils/categories';
import { isInDialogCloseCooldown } from '../utils/dialogBackStack';
import { getAccountEmoji, getCategoryEmoji } from '../utils/emoji';
import { CategoryIcon } from './CategoryIcon';
import { ExpensesNavigationFilters } from './HomeDailyExpensesCard';
import {
  ConfirmSettledLoanActionModal,
  EditLoanExpenseModal,
  LoanExpenseDetailModal,
  PendingSettledLoanConfirm,
  SettleLoanExpenseModal,
} from './LoanExpenseModals';
import { SmartSettleModal } from './SmartSettleModal';

type ExpenseSectionFilter = 'daily' | 'loan' | 'all';

type ExpensesDialogState =
  | { kind: 'none' }
  | { kind: 'detail'; txId: string }
  | { kind: 'settle'; txId: string }
  | { kind: 'smart'; partyId: string }
  | { kind: 'edit_loan'; txId: string }
  | { kind: 'confirm_settled'; confirm: PendingSettledLoanConfirm };

interface ExpensesViewProps {
  data: HisabData;
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  onAddNew: () => void;
  onEdit: (entry: ExpenseEntry) => void;
  onDelete: (id: string) => void;
  onSettleLoanDebt: (
    debtTxId: string,
    params: { amount: number; account: CashAccountId; date: string }
  ) => SettlementReceiptSummary | null | void;
  onSmartSettleBatch: (params: {
    allocations: { debtTxId: string; amount: number }[];
    account: CashAccountId;
    date: string;
  }) => SettlementReceiptSummary | null;
  onUndoDebtSettlement: (debtTxId: string, settlementId: string) => void;
  onUndoSettlementBatch?: (batchId: string) => void;
  onUpdateSingleSettlement: (
    debtTxId: string,
    settlementId: string,
    updates: { amount: number; account: CashAccountId; date: string }
  ) => void;
  onSaveDebtTransaction: (
    tx: Omit<DebtTransaction, 'id' | 'createdAt' | 'linkedExpenseId' | 'linkedIncomeId'>,
    editId?: string
  ) => void;
  onDeleteDebtTransaction: (txId: string) => void;
  onCreateCustomCategory?: (input: {
    nameBn: string;
    nameEn: string;
    groupId: CategoryGroupId;
    emoji?: string;
  }) => string;
  navigationFilter?: ExpensesNavigationFilters | null;
  onClearNavigationFilter?: () => void;
  onOpenReportImage?: () => void;
  onOpenReportPdf?: () => void;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  data,
  selectedMonth,
  onChangeMonth,
  onAddNew,
  onEdit,
  onDelete,
  onSettleLoanDebt,
  onSmartSettleBatch,
  onUndoDebtSettlement,
  onUpdateSingleSettlement,
  onSaveDebtTransaction,
  onDeleteDebtTransaction,
  onCreateCustomCategory,
  navigationFilter,
  onClearNavigationFilter,
  onOpenReportImage,
  onOpenReportPdf,
}) => {
  const lang = data.settings.language;
  const isEn = lang === 'en';
  const today = getTodayISO();
  const currentMonth = getCurrentMonthKey();

  const [sectionFilter, setSectionFilter] = useState<ExpenseSectionFilter>('all');
  const [filterCat, setFilterCat] = useState<string>('all');
  const [filterAcc, setFilterAcc] = useState<'all' | AccountId>('all');
  const [specificDateFilter, setSpecificDateFilter] = useState<string | null>(null);

  useEffect(() => {
    if (!navigationFilter) return;
    if (navigationFilter.section) {
      setSectionFilter(navigationFilter.section);
    }
    if (navigationFilter.category !== undefined) {
      setFilterCat(navigationFilter.category);
    }
    if (navigationFilter.account !== undefined) {
      setFilterAcc(navigationFilter.account);
    }
    setSpecificDateFilter(navigationFilter.specificDate || null);
    onClearNavigationFilter?.();
  }, [navigationFilter, onClearNavigationFilter]);

  const [activeDialog, setActiveDialog] = useState<ExpensesDialogState>({ kind: 'none' });
  const closeDialog = () => setActiveDialog({ kind: 'none' });

  const balances = useMemo(() => computeAccountBalances(data), [data]);
  const friendObjMap = useMemo(
    () => new Map<string, Friend>(data.friends.map((f) => [f.id, f])),
    [data.friends]
  );
  const friendMap = useMemo(
    () => new Map(data.friends.map((f) => [f.id, f.name])),
    [data.friends]
  );

  const allCategories = useMemo(
    () => getAllCategories(data.customCategories, true),
    [data.customCategories]
  );

  const matchesCategoryFilter = (rawCat: string, filter: string): boolean => {
    if (filter === 'all') return true;
    if (filter.startsWith('group:')) {
      const gid = filter.slice(6);
      return getCategoryDef(rawCat, data.customCategories).groupId === gid;
    }
    return normalizeCategoryId(rawCat) === normalizeCategoryId(filter);
  };

  const selectedFilterDisplayLabel = useMemo(() => {
    if (filterCat === 'all') return isEn ? 'All' : 'সব';
    if (filterCat.startsWith('group:')) {
      return getCategoryGroupLabel(filterCat.slice(6) as CategoryGroupId, lang);
    }
    return getCategoryLabel(filterCat, lang, data.customCategories);
  }, [filterCat, lang, isEn, data.customCategories]);

  // Unsettled loan-funded expenses ("ঋণে করা খরচ")
  const unsettledLoanExpenses = useMemo(() => {
    return data.debtTransactions
      .filter((tx) => tx.isLoanExpense && getDebtTxRemaining(tx) > 0)
      .filter((tx) => matchesCategoryFilter(tx.expenseCategory || 'others', filterCat))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [data.debtTransactions, filterCat, data.customCategories]);

  const totalUnsettledLoansAll = useMemo(
    () => computeUnsettledLoanDebtsTotal(data),
    [data]
  );

  const filteredUnsettledLoansTotal = useMemo(
    () =>
      Math.round(
        unsettledLoanExpenses.reduce((sum, tx) => sum + getDebtTxRemaining(tx), 0) * 100
      ) / 100,
    [unsettledLoanExpenses]
  );

  const multiRecordParties = useMemo(() => {
    const byParty = new Map<string, DebtTransaction[]>();
    for (const tx of data.debtTransactions) {
      if (!tx.isLoanExpense || getCreditRemaining(tx) <= 0) continue;
      const arr = byParty.get(tx.friendId) || [];
      arr.push(tx);
      byParty.set(tx.friendId, arr);
    }
    const list: { party: Friend; records: DebtTransaction[]; totalRemaining: number }[] = [];
    for (const [partyId, records] of byParty.entries()) {
      if (records.length >= 2) {
        const party = friendObjMap.get(partyId);
        if (party) {
          list.push({
            party,
            records,
            totalRemaining:
              Math.round(records.reduce((s, r) => s + getCreditRemaining(r), 0) * 100) / 100,
          });
        }
      }
    }
    return list;
  }, [data.debtTransactions, friendObjMap]);

  const smartSettlePartyData = useMemo(
    () =>
      activeDialog.kind === 'smart'
        ? multiRecordParties.find((p) => p.party.id === activeDialog.partyId) || null
        : null,
    [multiRecordParties, activeDialog]
  );

  // Normal daily expenses ("দৈনিক খরচ", including settled loan-funded expense entries)
  const monthExpenses = useMemo(() => {
    return data.expenses
      .filter((e) => getMonthKeyFromDate(e.date) === selectedMonth)
      .filter((e) => (specificDateFilter ? e.date === specificDateFilter : true))
      .filter((e) => matchesCategoryFilter(e.category, filterCat))
      .filter((e) => (filterAcc === 'all' ? true : (e.account || 'cash') === filterAcc))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [data.expenses, selectedMonth, specificDateFilter, filterCat, filterAcc, data.customCategories]);

  const todayExpenses = useMemo(
    () => monthExpenses.filter((e) => e.date === today),
    [monthExpenses, today]
  );

  const todayTotal = useMemo(
    () => todayExpenses.reduce((sum, e) => sum + e.amount, 0),
    [todayExpenses]
  );

  const monthTotal = useMemo(
    () => monthExpenses.reduce((sum, e) => sum + e.amount, 0),
    [monthExpenses]
  );

  const groupedByDay = useMemo(() => {
    const groups: { date: string; total: number; items: ExpenseEntry[] }[] = [];
    const map = new Map<string, ExpenseEntry[]>();
    for (const exp of monthExpenses) {
      if (selectedMonth === currentMonth && !specificDateFilter && exp.date === today) continue;
      const arr = map.get(exp.date) || [];
      arr.push(exp);
      map.set(exp.date, arr);
    }
    for (const [date, items] of map.entries()) {
      const total = items.reduce((s, i) => s + i.amount, 0);
      groups.push({ date, total, items });
    }
    groups.sort((a, b) => b.date.localeCompare(a.date));
    return groups;
  }, [monthExpenses, selectedMonth, currentMonth, specificDateFilter, today]);

  const detailTx = useMemo(
    () =>
      activeDialog.kind === 'detail'
        ? data.debtTransactions.find((t) => t.id === activeDialog.txId) || null
        : null,
    [data.debtTransactions, activeDialog]
  );
  const settlingTx = useMemo(
    () =>
      activeDialog.kind === 'settle'
        ? data.debtTransactions.find((t) => t.id === activeDialog.txId) || null
        : null,
    [data.debtTransactions, activeDialog]
  );
  const editingLoanTx = useMemo(
    () =>
      activeDialog.kind === 'edit_loan'
        ? data.debtTransactions.find((t) => t.id === activeDialog.txId) || null
        : null,
    [data.debtTransactions, activeDialog]
  );
  const pendingConfirm =
    activeDialog.kind === 'confirm_settled' ? activeDialog.confirm : null;

  const handleRequestDeleteLoanTx = (tx: DebtTransaction) => {
    if ((tx.settlements?.length || 0) > 0) {
      setActiveDialog({ kind: 'confirm_settled', confirm: { kind: 'delete', tx } });
    } else {
      closeDialog();
      onDeleteDebtTransaction(tx.id);
    }
  };

  const renderExpenseRow = (exp: ExpenseEntry) => {
    const normCat = normalizeCategoryId(exp.category);
    const isStoreCreditPayment = Boolean(exp.isStoreCreditPayment);
    const isLoanRepayTag = Boolean(
      !isStoreCreditPayment &&
        (exp.linkedDebtSettlementId ||
          exp.linkedLoanRepaymentId ||
          normCat === 'loan_repayment')
    );
    const isDebtLinked = Boolean(
      !exp.isBazarWriteoff &&
        !exp.isErrandWriteoff &&
        !isStoreCreditPayment &&
        ((!exp.linkedDebtSettlementId && exp.linkedDebtTxId) ||
          normCat === 'debt_repayment')
    );
    const isLoanLinked = Boolean(!isLoanRepayTag && !isStoreCreditPayment && exp.account === 'loan');
    const isFromUpcoming = Boolean(exp.linkedUpcomingId);
    const isFromEstimated = Boolean(exp.linkedEstimatedId);
    const isFromBazar = Boolean(exp.linkedBazarTripId);
    const isFromErrand = Boolean(exp.linkedErrandId);
    const isBazarWriteoff = Boolean(exp.isBazarWriteoff || exp.isErrandWriteoff);
    const timeStr = formatBengaliTime(exp.createdAt, lang);
    const badges: { label: string; colorClass: string }[] = [];
    if (isFromUpcoming) badges.push({ label: isEn ? 'Upcoming' : 'আপকামিং', colorClass: 'bg-[#FDE7F1] dark:bg-[#FF4D94]/15 text-[#E2136E] dark:text-[#FF4D94]' });
    if (isFromEstimated) badges.push({ label: isEn ? 'Estimated' : 'সম্ভাব্য', colorClass: 'bg-[#FDE7F1] dark:bg-[#FF4D94]/15 text-[#E2136E] dark:text-[#FF4D94]' });
    if (isFromBazar) badges.push({ label: isEn ? 'Bazar' : 'বাজার', colorClass: 'bg-[#E8F7F0] dark:bg-[#1FA971]/20 text-[#1FA971] dark:text-[#34D399]' });
    if (isFromErrand && !isBazarWriteoff) badges.push({ label: isEn ? 'Errand' : 'কাজ', colorClass: 'bg-[#FDE7F1] dark:bg-[#FF4D94]/15 text-[#E2136E] dark:text-[#FF4D94]' });
    if (isBazarWriteoff) badges.push({ label: isEn ? 'Written off' : 'ছেড়ে দেওয়া', colorClass: 'bg-[#FEF6E9] dark:bg-[#F5A524]/20 text-[#B45309] dark:text-amber-300' });
    if (isStoreCreditPayment) badges.push({ label: isEn ? 'Credit' : 'বাকিতে ক্রয়', colorClass: 'bg-[#FDF1EA] dark:bg-[#E8590C]/20 text-[#E8590C] dark:text-[#FB923C]' });
    if (isDebtLinked) badges.push({ label: isEn ? 'Debt' : 'দেনা', colorClass: 'bg-[#F2EEFF] dark:bg-[#7C5CFC]/20 text-[#7C5CFC] dark:text-[#A78BFA]' });
    if (isLoanRepayTag) badges.push({ label: isEn ? 'Loan Repaid' : 'ঋণ শোধ', colorClass: 'bg-[#FDF1EA] dark:bg-[#E8590C]/20 text-[#E8590C] dark:text-[#FB923C]' });
    if (isLoanLinked) badges.push({ label: isEn ? 'Loan' : 'ঋণ', colorClass: 'bg-[#FDF1EA] dark:bg-[#E8590C]/20 text-[#E8590C] dark:text-[#FB923C]' });

    return (
      <div key={exp.id} className="py-3 flex items-center justify-between gap-2.5">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <CategoryIcon
            categoryId={exp.category}
            customCategories={data.customCategories}
            tile
            tileSize="md"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F5EFF4] line-clamp-2">
                {exp.note || getCategoryLabel(exp.category, lang, data.customCategories)}
              </p>
              {badges.map((b) => (
                <span
                  key={b.label}
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${b.colorClass}`}
                >
                  {b.label}
                </span>
              ))}
            </div>
            <p className="text-xs text-[#7A8190] dark:text-[#A496A4] mt-0.5 truncate">
              {getCategoryLabel(exp.category, lang, data.customCategories)} ·{' '}
              {getAccountLabel(exp.account || 'cash', lang)}
              {timeStr ? ` · ${timeStr}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <span className="text-sm font-bold text-[#1F2430] dark:text-[#F5EFF4] tabular-nums mr-1">
            {formatTaka(exp.amount, { lang })}
          </span>
          <button
            type="button"
            onClick={() => onEdit(exp)}
            aria-label={isEn ? 'Edit expense' : 'খরচ সম্পাদনা'}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#7A8190] hover:text-[#E2136E] dark:hover:text-[#FF4D94] hover:bg-[#FDE7F1]/70 dark:hover:bg-[#FF4D94]/15"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(exp.id)}
            aria-label={isEn ? 'Delete expense' : 'খরচ মুছুন'}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#7A8190] hover:text-[#E8590C] dark:hover:text-[#FB923C] hover:bg-[#E8590C]/10"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  const showLoanSection = sectionFilter === 'loan' || sectionFilter === 'all';
  const showDailySection = sectionFilter === 'daily' || sectionFilter === 'all';

  return (
    <div className="space-y-3.5">
      {/* Month + Report Buttons Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-0.5 bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.10)] dark:border-[rgba(255,77,148,0.14)] rounded-[16px] p-1 shadow-[0_6px_20px_rgba(226,19,110,0.06)] min-w-0">
          <button
            type="button"
            onClick={() => onChangeMonth(getPrevMonthKey(selectedMonth))}
            aria-label={isEn ? 'Previous month' : 'আগের মাস'}
            className="min-h-[38px] min-w-[36px] flex items-center justify-center rounded-xl text-[#7A8190] dark:text-[#A496A4] hover:bg-[#FDE7F1]/70 hover:text-[#E2136E] dark:hover:bg-[#FF4D94]/15 dark:hover:text-[#FF4D94]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-1.5 text-xs sm:text-sm font-bold text-[#1F2430] dark:text-[#F5EFF4] whitespace-nowrap truncate">
            {formatBengaliMonthYear(selectedMonth, lang)}
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(getNextMonthKey(selectedMonth))}
            aria-label={isEn ? 'Next month' : 'পরের মাস'}
            disabled={selectedMonth >= currentMonth}
            className="min-h-[38px] min-w-[36px] flex items-center justify-center rounded-xl text-[#7A8190] dark:text-[#A496A4] hover:bg-[#FDE7F1]/70 hover:text-[#E2136E] dark:hover:bg-[#FF4D94]/15 dark:hover:text-[#FF4D94] disabled:opacity-35 disabled:pointer-events-none"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenReportImage && (
            <button
              type="button"
              onClick={onOpenReportImage}
              className="min-h-[44px] px-3 rounded-[16px] bg-[#FDE7F1] dark:bg-[#FF4D94]/15 border border-[#E2136E]/20 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap"
            >
              <ImageIcon className="w-4 h-4 shrink-0" />
              <span>{isEn ? 'Report Image' : 'রিপোর্ট ছবি'}</span>
            </button>
          )}
          {onOpenReportPdf && (
            <button
              type="button"
              onClick={onOpenReportPdf}
              aria-label={isEn ? 'Create PDF' : 'PDF তৈরি করুন'}
              className="min-h-[44px] px-3 rounded-[16px] bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.12)] text-xs font-bold text-[#1F2430] dark:text-[#F5EFF4] hover:bg-[#FDE7F1]/50 dark:hover:bg-[#2A1A29] flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-[#E2136E] dark:text-[#FF4D94] shrink-0" />
              <span>PDF</span>
            </button>
          )}
        </div>
      </div>

      {/* Full-Width Primary CTA: + New Expense */}
      <button
        type="button"
        onClick={onAddNew}
        className="w-full wallet-btn-primary text-sm"
      >
        <Plus className="w-4 h-4" />
        <span>{isEn ? 'New Expense' : 'নতুন খরচ'}</span>
      </button>

      {/* Section Filter: Daily Expenses | Loans | All (44px Segmented Track) */}
      <div
        role="tablist"
        aria-label={isEn ? 'Expense sections' : 'খরচের বিভাগ'}
        className="segmented-track"
      >
        {(
          [
            {
              id: 'daily',
              label: isEn ? 'Daily Expenses' : 'দৈনিক খরচ',
            },
            {
              id: 'loan',
              label: isEn
                ? `Loans${unsettledLoanExpenses.length > 0 ? ` (${unsettledLoanExpenses.length})` : ''}`
                : `ঋণে খরচ${unsettledLoanExpenses.length > 0 ? ` (${formatDigits(unsettledLoanExpenses.length, lang)})` : ''}`,
            },
            {
              id: 'all',
              label: isEn ? 'All' : 'সব',
            },
          ] as const
        ).map((tab) => {
          const active = sectionFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSectionFilter(tab.id)}
              className={`segmented-btn truncate ${
                active
                  ? tab.id === 'loan'
                    ? 'bg-[#7C5CFC] text-white shadow-xs'
                    : 'segmented-btn-active-pink'
                  : 'text-[#7A8190] dark:text-[#A496A4] hover:text-[#1F2430] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Category, Account & Specific Date Filters */}
      <div className="space-y-2.5">
        <select
          aria-label={isEn ? 'Filter by category' : 'ক্যাটাগরি ফিল্টার'}
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value)}
          className="w-full min-h-[44px] px-3.5 rounded-[16px] bg-white dark:bg-[#211421] border border-[rgba(226,19,110,0.10)] dark:border-[rgba(255,77,148,0.14)] text-xs font-semibold text-[#1F2430] dark:text-[#F5EFF4] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
        >
          <option value="all">{isEn ? 'All Categories' : 'সব ক্যাটাগরি'}</option>
          <optgroup label={isEn ? 'By Group' : 'গ্রুপ অনুযায়ী'}>
            {CATEGORY_GROUPS.map((g) => (
              <option key={`g-${g.id}`} value={`group:${g.id}`}>
                {isEn ? `${g.nameEn} (All)` : `${g.nameBn} (সব)`}
              </option>
            ))}
          </optgroup>
          {CATEGORY_GROUPS.map((g) => {
            const cats = allCategories.filter((c) => c.groupId === g.id);
            if (cats.length === 0) return null;
            return (
              <optgroup key={g.id} label={isEn ? g.nameEn : g.nameBn}>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getCategoryEmoji(c.id, data.customCategories)}{' '}
                    {isEn ? c.nameEn || c.nameBn : c.nameBn || c.nameEn}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </select>

        {showDailySection && (
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 fade-mask-right-24 pr-6">
            {(['all', ...ALL_ACCOUNTS] as const).map((acc) => {
              const active = filterAcc === acc;
              const label =
                acc === 'all'
                  ? isEn
                    ? 'All Accounts'
                    : 'সব অ্যাকাউন্ট'
                  : `${getAccountEmoji(acc)} ${getAccountLabel(acc, lang)}`;
              return (
                <button
                  key={acc}
                  type="button"
                  onClick={() => setFilterAcc(acc)}
                  className={`min-h-[40px] px-3.5 rounded-[14px] text-xs font-bold whitespace-nowrap shrink-0 transition-colors border ${
                    active
                      ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-xs'
                      : 'bg-white dark:bg-[#211421] text-[#7A8190] dark:text-[#A496A4] border-[rgba(226,19,110,0.10)] dark:border-[rgba(255,77,148,0.14)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {specificDateFilter && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[16px] bg-[#FDE7F1]/80 dark:bg-[#FF4D94]/12 border border-[#E2136E]/25 text-xs">
            <span className="font-semibold text-[#B80F5A] dark:text-[#FF4D94]">
              {isEn ? 'Date filter:' : 'নির্বাচিত তারিখ:'}{' '}
              {formatBengaliDate(specificDateFilter, true, lang)}
            </span>
            <button
              type="button"
              onClick={() => setSpecificDateFilter(null)}
              className="inline-flex items-center gap-1 font-semibold text-[#7A8190] dark:text-[#A496A4] hover:text-[#E8590C]"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isEn ? 'Clear' : 'সরান'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Section 2: ঋণে করা খরচ (Distinct Orange/Amber Card) */}
      {showLoanSection && (unsettledLoanExpenses.length > 0 || sectionFilter === 'loan') && (
        <section
          aria-label={isEn ? 'Loan-Funded Expenses' : 'ঋণে করা খরচ'}
          className="rounded-[24px] bg-gradient-to-br from-[#FEF6E9] via-white to-[#FDF1EA] dark:from-[#2A1C16] dark:via-[#211421] dark:to-[#24151E] border border-[#F5A524]/30 p-4 space-y-3 shadow-[0_6px_20px_rgba(226,19,110,0.06)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#1F2430] dark:text-amber-200">
                {isEn ? 'Loan-Funded Expenses (Unsettled)' : 'ঋণে করা খরচ'}
              </h2>
              <p className="text-xs text-[#7A8190] dark:text-amber-300/90">
                {isEn
                  ? 'Not counted in daily expenses, charts, or budget until settled. Tap an item for details.'
                  : 'সেটেল না করা পর্যন্ত দৈনিক খরচ, চার্ট বা বাজেটে যুক্ত হয় না। বিস্তারিত দেখতে ট্যাপ করুন।'}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] font-medium text-[#E8590C] dark:text-[#FB923C]">
                {isEn ? 'Total Unsettled Loan' : 'মোট বাকি ঋণ'}
              </p>
              <p className="text-lg font-bold text-[#E8590C] dark:text-[#FB923C] tabular-nums">
                {formatTaka(
                  filterCat === 'all' ? totalUnsettledLoansAll : filteredUnsettledLoansTotal,
                  { lang }
                )}
              </p>
            </div>
          </div>

          {multiRecordParties.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {multiRecordParties.map((mp) => (
                <button
                  key={mp.party.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isInDialogCloseCooldown()) return;
                    setActiveDialog({ kind: 'smart', partyId: mp.party.id });
                  }}
                  className="min-h-[34px] px-3 rounded-xl bg-white dark:bg-[#1C1923] border border-[#E8590C]/35 text-[11px] font-bold text-[#E8590C] dark:text-[#FB923C] hover:bg-[#E8590C] hover:text-white transition-colors tabular-nums"
                >
                  {isEn
                    ? `Smart Settle: ${mp.party.name} (${mp.records.length} · ${formatTaka(mp.totalRemaining, { lang })})`
                    : `স্মার্ট সেটেল: ${mp.party.name} (${formatDigits(mp.records.length, lang)}টি · ${formatTaka(mp.totalRemaining, { lang })})`}
                </button>
              ))}
            </div>
          )}

          {unsettledLoanExpenses.length === 0 ? (
            <p className="text-xs text-[#7A8190] dark:text-amber-300 py-3 text-center">
              {isEn
                ? 'No unsettled loan-funded expenses right now.'
                : 'এই মুহূর্তে কোনো অপরিশোধিত ঋণের খরচ নেই।'}
            </p>
          ) : (
            <div className="divide-y divide-[#F5A524]/20">
              {unsettledLoanExpenses.map((tx) => {
                const cat = tx.expenseCategory || 'others';
                const catLabel = getCategoryLabel(cat, lang, data.customCategories);
                const isStoreCredit = getCreditKind(tx, friendObjMap) === 'store_credit';
                const urgency = getDueDateUrgency(tx.dueDate, today);
                const friendName =
                  friendMap.get(tx.friendId) ||
                  (isStoreCredit ? (isEn ? 'Store' : 'দোকান') : isEn ? 'Friend' : 'বন্ধু');
                const expPortion = getDebtTxExpensePortion(tx);
                const settledSum = getDebtTxSettledAmount(tx);
                const remaining = getDebtTxRemaining(tx);
                const isPartial = settledSum > 0;
                const statusLabel = isPartial
                  ? isEn
                    ? 'Partly Settled'
                    : 'আংশিক সেটেল'
                  : isEn
                    ? 'Unpaid'
                    : 'বাকি';

                return (
                  <div
                    key={tx.id}
                    onClick={() => {
                      if (isInDialogCloseCooldown()) return;
                      setActiveDialog({ kind: 'detail', txId: tx.id });
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (isInDialogCloseCooldown()) return;
                        setActiveDialog({ kind: 'detail', txId: tx.id });
                      }
                    }}
                    className="py-3 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-[#F5A524]/10 px-2 rounded-2xl transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <CategoryIcon
                        categoryId={cat}
                        customCategories={data.customCategories}
                        tile
                        tileSize="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-bold text-[#1F2430] dark:text-[#F5EFF4] line-clamp-2">
                            {tx.note || catLabel}
                          </p>
                          {isStoreCredit && (
                            <span className="px-1.5 py-0.5 rounded-md bg-[#E8590C]/12 text-[#E8590C] dark:text-[#FB923C] text-[10px] font-bold whitespace-nowrap">
                              {isEn ? 'Buy on Credit' : 'বাকিতে ক্রয়'}
                            </span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap ${
                              isPartial
                                ? 'bg-[#F5A524]/15 text-[#B45309] dark:text-amber-300'
                                : 'bg-[#E8590C]/10 text-[#E8590C] dark:text-[#FB923C]'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#1F2430] dark:text-[#F5EFF4] mt-0.5 truncate">
                          {friendName}
                        </p>
                        <p className="text-[11px] text-[#7A8190] dark:text-[#A496A4] tabular-nums">
                          {catLabel} · {formatBengaliDate(tx.date, true, lang)}
                        </p>
                        {tx.dueDate && (
                          <p
                            className={`text-[11px] font-semibold mt-0.5 ${
                              urgency.state === 'overdue'
                                ? 'text-red-600 dark:text-red-400'
                                : urgency.state === 'due_soon'
                                  ? 'text-orange-600 dark:text-orange-400'
                                  : 'text-[#7A8190] dark:text-[#A496A4]'
                            }`}
                          >
                            {isEn ? 'Due:' : 'পরিশোধ:'} {formatShortBengaliDate(tx.dueDate, lang)}
                            {urgency.state === 'overdue'
                              ? isEn
                                ? ' (Overdue)'
                                : ' (মেয়াদ পার)'
                              : urgency.state === 'due_soon'
                                ? isEn
                                  ? ' (Due soon)'
                                  : ' (শিগগির)'
                                : ''}
                          </p>
                        )}
                        <p className="text-[11px] text-[#7A8190] dark:text-[#A496A4] tabular-nums mt-0.5">
                          {isEn ? 'Amount:' : isStoreCredit ? 'বাকি:' : 'খরচ:'}{' '}
                          {formatTaka(expPortion, { lang })}
                          {tx.amount !== expPortion && (
                            <>
                              {' '}
                              · {isEn ? 'Loan:' : 'ধার:'} {formatTaka(tx.amount, { lang })}
                            </>
                          )}
                          {isPartial && (
                            <>
                              {' '}
                              · {isEn ? 'Paid:' : 'শোধ:'} {formatTaka(settledSum, { lang })}
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div className="text-right">
                        <p className="text-[11px] text-[#E8590C] dark:text-[#FB923C] font-semibold">
                          {isEn ? 'Due' : 'বাকি'}
                        </p>
                        <p className="text-sm font-bold text-[#E8590C] dark:text-[#FB923C] tabular-nums">
                          {formatTaka(remaining, { lang })}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isInDialogCloseCooldown()) return;
                          setActiveDialog({ kind: 'settle', txId: tx.id });
                        }}
                        className="min-h-[38px] px-3.5 rounded-[14px] bg-[#E8590C] hover:bg-[#D14B05] text-xs font-bold text-white flex items-center gap-1 whitespace-nowrap shrink-0 shadow-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Settle' : 'সেটেল'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Section 1: দৈনিক খরচ */}
      {showDailySection && (
        <>
          {/* Month Summary Strip */}
          <div className="wallet-card px-4 py-3.5 flex items-center justify-between">
            <span className="text-xs font-medium text-[#7A8190] dark:text-slate-400">
              {filterCat === 'all'
                ? isEn
                  ? 'Total Daily Expenses (This Month)'
                  : 'মোট দৈনিক খরচ (এই মাস)'
                : isEn
                  ? `${selectedFilterDisplayLabel} Spending`
                  : `${selectedFilterDisplayLabel} খাতে খরচ`}
              {filterAcc !== 'all' && ` · ${getAccountLabel(filterAcc, lang)}`}
            </span>
            <span className="text-lg font-bold text-[#E8590C] dark:text-[#FB923C] tabular-nums">
              {formatTaka(monthTotal, { lang })}
            </span>
          </div>

          {/* Today's Expenses */}
          {selectedMonth === currentMonth && !specificDateFilter && (
            <section className="wallet-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                  {isEn ? "Today's Expenses" : 'আজকের খরচ'} · {formatBengaliDate(today, false, lang)}
                </h2>
                <span className="text-sm font-bold text-[#E2136E] dark:text-[#FF4D94] tabular-nums">
                  {formatTaka(todayTotal, { lang })}
                </span>
              </div>

              {todayExpenses.length === 0 ? (
                <p className="text-xs text-[#7A8190] dark:text-slate-400 py-3">
                  {isEn ? 'No expenses recorded today yet.' : 'আজ এখনো কোনো খরচ লেখা হয়নি।'}
                </p>
              ) : (
                <div className="divide-y divide-[#ECECF1] dark:divide-[#2A2536]">
                  {todayExpenses.map(renderExpenseRow)}
                </div>
              )}
            </section>
          )}

          {/* Day-by-Day Grouped List */}
          {groupedByDay.length === 0 && (selectedMonth !== currentMonth || specificDateFilter !== null || todayExpenses.length === 0) ? (
            <div className="wallet-card p-8 text-center space-y-3">
              <svg className="w-12 h-12 mx-auto text-[#E2136E]/35" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                <rect x="8" y="8" width="32" height="34" rx="8" stroke="currentColor" strokeWidth="2.5" strokeDasharray="4 3" />
                <path d="M16 19h16M16 26h10M16 33h13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
              <p className="text-sm font-bold text-[#1F2430] dark:text-[#F5EFF4]">
                {isEn ? 'No daily expenses found' : 'কোনো দৈনিক খরচের হিসাব পাওয়া যায়নি'}
              </p>
              <p className="text-xs text-[#7A8190] dark:text-[#A496A4]">
                {isEn
                  ? 'Tap "New Expense" above to log your spending.'
                  : 'এই মাসে খরচ যোগ করতে “নতুন খরচ” বোতামে ট্যাপ করুন।'}
              </p>
              <button
                type="button"
                onClick={onAddNew}
                className="min-h-[40px] px-4 rounded-[14px] border border-[#E2136E]/35 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] hover:bg-[#FDE7F1]/60"
              >
                + {isEn ? 'New Expense' : 'নতুন খরচ'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {groupedByDay.map((group) => (
                <section
                  key={group.date}
                  className="wallet-card p-4 space-y-1"
                >
                  <div className="flex items-center justify-between pb-1.5 border-b border-[#ECECF1] dark:border-[#2A2536]">
                    <h3 className="text-xs font-semibold text-[#7A8190] dark:text-slate-400">
                      {formatBengaliDate(group.date, true, lang)}
                    </h3>
                    <span className="text-xs font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums">
                      {isEn ? 'Total ' : 'মোট '}
                      {formatTaka(group.total, { lang })}
                    </span>
                  </div>
                  <div className="divide-y divide-[#ECECF1] dark:divide-[#2A2536]">
                    {group.items.map(renderExpenseRow)}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {/* Shared Loan Expense Modals */}
      <LoanExpenseDetailModal
        tx={detailTx}
        friends={data.friends}
        customCategories={data.customCategories}
        lang={lang}
        onClose={closeDialog}
        onOpenSettle={(tx) => setActiveDialog({ kind: 'settle', txId: tx.id })}
        onOpenEdit={(tx) => setActiveDialog({ kind: 'edit_loan', txId: tx.id })}
        onRequestDelete={handleRequestDeleteLoanTx}
        onUndoSettlement={onUndoDebtSettlement}
        onUpdateSingleSettlement={onUpdateSingleSettlement}
      />

      <SettleLoanExpenseModal
        tx={settlingTx}
        friends={data.friends}
        customCategories={data.customCategories}
        balances={balances}
        defaultAccount={data.settings.lastUsedAccount || 'cash'}
        lang={lang}
        onClose={closeDialog}
        onConfirmSettle={onSettleLoanDebt}
      />

      <SmartSettleModal
        isOpen={Boolean(smartSettlePartyData)}
        party={smartSettlePartyData?.party || null}
        openRecords={smartSettlePartyData?.records || []}
        customCategories={data.customCategories}
        balances={balances}
        defaultAccount={data.settings.lastUsedAccount || 'cash'}
        lang={lang}
        onClose={closeDialog}
        onConfirmBatch={onSmartSettleBatch}
      />

      <EditLoanExpenseModal
        tx={editingLoanTx}
        friends={data.friends}
        balances={balances}
        customCategories={data.customCategories}
        onCreateCustomCategory={onCreateCustomCategory}
        lang={lang}
        onClose={closeDialog}
        onSave={(payload, editId, hasSettlements) => {
          if (hasSettlements) {
            setActiveDialog({
              kind: 'confirm_settled',
              confirm: { kind: 'edit', txId: editId, payload },
            });
          } else {
            onSaveDebtTransaction(payload, editId);
            closeDialog();
          }
        }}
      />

      <ConfirmSettledLoanActionModal
        pendingConfirm={pendingConfirm}
        lang={lang}
        onCancel={closeDialog}
        onConfirm={() => {
          if (!pendingConfirm) return;
          if (pendingConfirm.kind === 'delete') {
            onDeleteDebtTransaction(pendingConfirm.tx.id);
          } else {
            onSaveDebtTransaction(pendingConfirm.payload, pendingConfirm.txId);
          }
          closeDialog();
        }}
      />
    </div>
  );
};
