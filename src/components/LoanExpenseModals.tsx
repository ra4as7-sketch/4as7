import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  AccountId,
  CashAccountId,
  CategoryGroupId,
  CustomCategory,
  DebtSettlement,
  DebtTransaction,
  ExpenseCategory,
  Friend,
  Language,
} from '../types';
import {
  formatBengaliDate,
  formatTaka,
  getAccountLabel,
  getCategoryLabel,
  getDebtTxExpensePortion,
  getDebtTxExtraCash,
  getDebtTxRemaining,
  getDebtTxRemainingExpensePortion,
  getDebtTxSettledAmount,
  getTodayISO,
  parseNumericInput,
} from '../utils/bengali';
import {
  getCreditKind,
  getDueDateUrgency,
  SettlementReceiptSummary,
} from '../utils/creditRecords';
import { useDialogBackAndCooldown } from '../utils/dialogBackStack';
import { AccountSelector } from './AccountSelector';
import { CategoryPicker } from './CategoryPicker';

export type PendingSettledLoanConfirm =
  | { kind: 'delete'; tx: DebtTransaction }
  | {
      kind: 'edit';
      txId: string;
      payload: Omit<DebtTransaction, 'id' | 'createdAt' | 'linkedExpenseId' | 'linkedIncomeId'>;
    };

interface SettleLoanExpenseModalProps {
  tx: DebtTransaction | null;
  friends: Friend[];
  customCategories?: CustomCategory[];
  balances: Record<AccountId, number>;
  defaultAccount: CashAccountId;
  lang: Language;
  onClose: () => void;
  onConfirmSettle: (
    debtTxId: string,
    params: { amount: number; account: CashAccountId; date: string }
  ) => SettlementReceiptSummary | boolean | null | void;
}

export const SettleLoanExpenseModal: React.FC<SettleLoanExpenseModalProps> = ({
  tx,
  friends,
  customCategories = [],
  balances,
  defaultAccount,
  lang,
  onClose,
  onConfirmSettle,
}) => {
  const isEn = lang === 'en';
  const [amountStr, setAmountStr] = useState('');
  const [account, setAccount] = useState<CashAccountId>(defaultAccount || 'cash');
  const [date, setDate] = useState(() => getTodayISO());
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const openedTxIdRef = useRef<string | null>(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (!tx) {
      openedTxIdRef.current = null;
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      setAmountStr('');
      setAccount(defaultAccount || 'cash');
      setDate(getTodayISO());
      setError('');
      return;
    }

    if (openedTxIdRef.current !== tx.id) {
      openedTxIdRef.current = tx.id;
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      const rem = getDebtTxRemaining(tx);
      setAmountStr(rem > 0 ? String(rem) : '');
      setAccount(defaultAccount || 'cash');
      setDate(getTodayISO());
      setError('');
    }
  }, [tx, defaultAccount]);

  useDialogBackAndCooldown(
    Boolean(tx),
    () => {
      if (!isSubmittingRef.current) onClose();
    },
    !isSubmitting
  );

  if (!tx) return null;

  const friendMap = new Map<string, Friend>(friends.map((f) => [f.id, f]));
  const isStoreCredit = getCreditKind(tx, friendMap) === 'store_credit';
  const friendName =
    friendMap.get(tx.friendId)?.name ||
    (isStoreCredit ? (isEn ? 'Store' : 'দোকান') : isEn ? 'Friend' : 'বন্ধু');
  const maxRemaining = getDebtTxRemaining(tx);
  const expPortion = getDebtTxExpensePortion(tx);
  const extraCash = getDebtTxExtraCash(tx);
  const remExpPortion = getDebtTxRemainingExpensePortion(tx);
  const parsedAmount = parseNumericInput(amountStr);
  const isValidAmt = Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= maxRemaining + 0.001;
  const clampedAmt = isValidAmt ? Math.min(maxRemaining, Math.round(parsedAmount * 100) / 100) : 0;
  const expPortionPreview = Math.min(clampedAmt, remExpPortion);
  const extraCashPreview = Math.max(0, Math.round((clampedAmt - expPortionPreview) * 100) / 100);
  const exceedsBalance = Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount > balances[account];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError(isEn ? 'Enter a positive amount' : 'সঠিক ধনাত্মক টাকার পরিমাণ লিখুন');
      return;
    }
    if (parsedAmount > maxRemaining + 0.001) {
      setError(
        isEn
          ? `Amount cannot exceed remaining ${formatTaka(maxRemaining, { lang })}`
          : `পরিমাণ বাকি ${formatTaka(maxRemaining, { lang })}-এর বেশি হতে পারবে না`
      );
      return;
    }
    if (!date) {
      setError(isEn ? 'Select a settle date' : 'সেটেল তারিখ নির্বাচন করুন');
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setError('');

    try {
      const res = onConfirmSettle(tx.id, {
        amount: Math.min(maxRemaining, Math.round(parsedAmount * 100) / 100),
        account,
        date,
      });

      if (res === null || res === false) {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        setError(
          isEn
            ? 'Unable to save settlement. Please verify the amount and try again.'
            : 'সেটেলমেন্ট সংরক্ষণ করা যায়নি। পরিমাণ যাচাই করে আবার চেষ্টা করুন।'
        );
        return;
      }

      onClose();
    } catch {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      setError(
        isEn
          ? 'Something went wrong while saving settlement.'
          : 'সেটেলমেন্ট সংরক্ষণ করতে সমস্যা হয়েছে।'
      );
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          e.stopPropagation();
          if (!isSubmittingRef.current) onClose();
        }
      }}
      className="fixed modal-above-nav z-[65] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={
        isStoreCredit
          ? isEn
            ? 'Settle Store Credit'
            : 'বাকিতে ক্রয় সেটেল করুন'
          : isEn
            ? 'Settle Borrowed Expense'
            : 'খরচের ধার সেটেল করুন'
      }
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
              {isStoreCredit
                ? isEn
                  ? 'Settle Store Credit'
                  : 'বাকিতে ক্রয় সেটেল করুন'
                : isEn
                  ? 'Settle Loan Expense'
                  : 'ঋণের খরচ সেটেল করুন'}
            </h3>
            <p className="text-xs text-[#7A8190] dark:text-[#9CA3AF]">
              {friendName} · {getCategoryLabel(tx.expenseCategory || 'others', lang, customCategories)}
              {tx.note ? ` · ${tx.note}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="wallet-receipt-card bg-[#F6F6F8] dark:bg-[#121018] p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#7A8190] dark:text-[#9CA3AF]">
                {isEn ? 'Remaining to settle' : 'বাকি পরিশোধযোগ্য'}
              </span>
              <span className="text-lg font-extrabold text-[#E8590C] dark:text-[#FB923C] tabular-nums">
                {formatTaka(maxRemaining, { lang })}
              </span>
            </div>
            {extraCash > 0 && (
              <>
                <div className="wallet-receipt-divider" />
                <div className="flex items-center justify-between text-[11px] text-[#7A8190] dark:text-[#9CA3AF] tabular-nums">
                  <span>
                    {isEn ? 'Expense portion' : 'খরচের অংশ'}: {formatTaka(expPortion, { lang })}
                  </span>
                  <span>
                    {isEn ? 'Extra cash' : 'অতিরিক্ত নগদ'}: {formatTaka(extraCash, { lang })}
                  </span>
                </div>
              </>
            )}
          </div>

          <AccountSelector
            value={account}
            onChange={(acc) => {
              if (acc !== 'loan') setAccount(acc);
            }}
            balances={balances}
            lang={lang}
            includeLoan={false}
            label={isEn ? 'Pay From Account' : 'কোন অ্যাকাউন্ট থেকে পরিশোধ করবেন?'}
          />

          {exceedsBalance && (
            <div className="rounded-xl bg-amber-500/12 border border-amber-600/30 px-3 py-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>
                {isEn
                  ? `Warning: ${getAccountLabel(account, lang)} only has ${formatTaka(balances[account], { lang })}.`
                  : `সতর্কতা: ${getAccountLabel(account, lang)} অ্যাকাউন্টে আছে ${formatTaka(balances[account], { lang })}।`}
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                {isEn ? 'Settle Amount (৳)' : 'পরিশোধের পরিমাণ (৳)'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={amountStr}
                onChange={(e) => {
                  setAmountStr(e.target.value);
                  setError('');
                }}
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                {isEn ? 'Settle Date' : 'সেটেল তারিখ'}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
              />
            </div>
          </div>

          {clampedAmt > 0 && (
            <div className="text-xs rounded-xl bg-[#FDE7F1]/50 dark:bg-[#E2136E]/10 border border-[#E2136E]/20 px-3 py-2.5 space-y-1 text-[#1F2430] dark:text-[#F1EEF5] tabular-nums">
              {expPortionPreview > 0 && (
                <p>
                  {isStoreCredit
                    ? isEn
                      ? `• Records ${formatTaka(expPortionPreview, { lang })} as “${getCategoryLabel(tx.expenseCategory || 'others', lang, customCategories)}” expense (tagged Buy on Credit) on ${date}.`
                      : `• “${getCategoryLabel(tx.expenseCategory || 'others', lang, customCategories)}” ক্যাটাগরিতে ${formatTaka(expPortionPreview, { lang })} খরচ যুক্ত হবে (ট্যাগ: বাকিতে ক্রয়)।`
                    : isEn
                      ? `• Records ${formatTaka(expPortionPreview, { lang })} as “${getCategoryLabel(tx.expenseCategory || 'others', lang, customCategories)}” expense (tagged Loan Repaid) on ${date}.`
                      : `• “${getCategoryLabel(tx.expenseCategory || 'others', lang, customCategories)}” ক্যাটাগরিতে ${formatTaka(expPortionPreview, { lang })} খরচ যুক্ত হবে (ট্যাগ: ঋণ পরিশোধ)।`}
                </p>
              )}
              {extraCashPreview > 0 && (
                <p>
                  {isEn
                    ? `• Returns ${formatTaka(extraCashPreview, { lang })} of extra borrowed cash (deducted from account, no expense entry created).`
                    : `• বাকি ${formatTaka(extraCashPreview, { lang })} অতিরিক্ত নগদ ফেরত হিসেবে শুধু অ্যাকাউন্ট থেকে কমবে (খরচ হিসেবে নয়)।`}
                </p>
              )}
            </div>
          )}

          {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 wallet-btn-secondary text-sm disabled:opacity-50"
            >
              {isEn ? 'Cancel' : 'বাতিল'}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-[2] wallet-btn-primary text-sm disabled:opacity-60"
            >
              {isSubmitting
                ? isEn
                  ? 'Saving...'
                  : 'সংরক্ষণ হচ্ছে...'
                : isEn
                  ? 'Confirm Settle'
                  : 'সেটেল নিশ্চিত করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface LoanExpenseDetailModalProps {
  tx: DebtTransaction | null;
  friends: Friend[];
  customCategories?: CustomCategory[];
  lang: Language;
  onClose: () => void;
  onOpenSettle: (tx: DebtTransaction) => void;
  onOpenEdit?: (tx: DebtTransaction) => void;
  onRequestDelete?: (tx: DebtTransaction) => void;
  onUndoSettlement?: (debtTxId: string, settlementId: string) => void;
  onUpdateSingleSettlement?: (
    debtTxId: string,
    settlementId: string,
    updates: { amount: number; account: CashAccountId; date: string }
  ) => void;
}

export const LoanExpenseDetailModal: React.FC<LoanExpenseDetailModalProps> = ({
  tx,
  friends,
  customCategories = [],
  lang,
  onClose,
  onOpenSettle,
  onOpenEdit,
  onRequestDelete,
  onUndoSettlement,
  onUpdateSingleSettlement,
}) => {
  const [editingSt, setEditingSt] = useState<DebtSettlement | null>(null);
  const [editStAmt, setEditStAmt] = useState('');
  const [editStAcc, setEditStAcc] = useState<CashAccountId>('cash');
  const [editStDate, setEditStDate] = useState('');
  const [confirmBatchTarget, setConfirmBatchTarget] = useState<
    { kind: 'undo'; st: DebtSettlement } | { kind: 'edit'; st: DebtSettlement } | null
  >(null);

  useDialogBackAndCooldown(Boolean(tx), onClose, true);

  if (!tx) return null;
  const isEn = lang === 'en';
  const friendMap = new Map<string, Friend>(friends.map((f) => [f.id, f]));
  const isStoreCredit = getCreditKind(tx, friendMap) === 'store_credit';
  const friendName =
    friendMap.get(tx.friendId)?.name ||
    (isStoreCredit ? (isEn ? 'Store' : 'দোকান') : isEn ? 'Friend' : 'বন্ধু');
  const today = getTodayISO();
  const urgency = getDueDateUrgency(tx.dueDate, today);
  const catLabel = getCategoryLabel(tx.expenseCategory || 'others', lang, customCategories);
  const expPortion = getDebtTxExpensePortion(tx);
  const extraCash = getDebtTxExtraCash(tx);
  const settledSum = getDebtTxSettledAmount(tx);
  const remaining = getDebtTxRemaining(tx);
  const isSettled = remaining === 0;
  const isPartial = settledSum > 0 && remaining > 0;
  const settlements = [...(tx.settlements || [])].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
  );

  const statusText = isSettled
    ? isEn
      ? 'Settled'
      : 'সেটেল হয়েছে'
    : isPartial
      ? isEn
        ? 'Partly Settled'
        : 'আংশিক সেটেল'
      : isEn
        ? 'Unpaid'
        : 'বাকি';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          e.stopPropagation();
          onClose();
        }
      }}
      className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Loan Expense Details' : 'ঋণে করা খরচের বিবরণ'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl space-y-4 animate-wallet-in"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto -mb-1 sm:hidden" />

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#7C5CFC] dark:text-[#A78BFA]">
              {isStoreCredit
                ? isEn
                  ? 'Buy on Credit'
                  : 'বাকিতে ক্রয়'
                : isEn
                  ? 'Borrowed for expense'
                  : 'খরচের জন্য ধার'}{' '}
              · {statusText}
            </p>
            <h3 className="text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5] mt-0.5 break-words">
              {tx.note || catLabel}
            </h3>
            <p className="text-xs text-[#7A8190] dark:text-[#9CA3AF] mt-0.5">
              {friendName} · {catLabel} · {formatBengaliDate(tx.date, true, lang)}
            </p>
            {tx.dueDate && !isSettled && (
              <p
                className={`text-[11px] font-bold mt-1 ${
                  urgency.state === 'overdue'
                    ? 'text-red-600 dark:text-red-400'
                    : urgency.state === 'due_soon'
                      ? 'text-[#E8590C] dark:text-[#FB923C]'
                      : 'text-[#7A8190] dark:text-[#9CA3AF]'
                }`}
              >
                {isEn ? 'Due' : 'পরিশোধের তারিখ'}: {formatBengaliDate(tx.dueDate, false, lang)}
                {urgency.state === 'overdue'
                  ? isEn
                    ? ' (Overdue)'
                    : ' (সময় পার হয়েছে)'
                  : urgency.state === 'due_soon'
                    ? isEn
                      ? ' (Due soon)'
                      : ' (কাছাকাছি)'
                    : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="wallet-receipt-card bg-[#F6F6F8] dark:bg-[#121018] p-4 space-y-2 text-xs tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-[#7A8190] dark:text-[#9CA3AF]">
              {isEn ? 'Expense Amount' : 'খরচের পরিমাণ'}
            </span>
            <span className="font-bold text-[#1F2430] dark:text-[#F1EEF5]">
              {formatTaka(expPortion, { lang })}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#7A8190] dark:text-[#9CA3AF]">
              {isEn ? 'Total Loan Borrowed' : 'মোট ধার নিয়েছি'}
            </span>
            <span className="font-bold text-[#1F2430] dark:text-[#F1EEF5]">
              {formatTaka(tx.amount, { lang })}
            </span>
          </div>
          {extraCash > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-[#7A8190] dark:text-[#9CA3AF]">
                {isEn ? 'Extra Cash Received' : 'হাতে পাওয়া অতিরিক্ত নগদ'}
              </span>
              <span className="font-bold text-[#1FA971] dark:text-[#34D399]">
                +{formatTaka(extraCash, { lang })} →{' '}
                {getAccountLabel(tx.extraCashAccount || 'cash', lang)}
              </span>
            </div>
          )}

          <div className="wallet-receipt-divider" />

          <div className="flex items-center justify-between">
            <span className="text-[#7A8190] dark:text-[#9CA3AF]">
              {isEn ? 'Already Settled' : 'ইতিমধ্যে পরিশোধিত'}
            </span>
            <span className="font-bold text-[#1F2430] dark:text-[#F1EEF5]">
              {formatTaka(settledSum, { lang })}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#1F2430] dark:text-[#F1EEF5]">
              {isEn ? 'Remaining Unpaid' : 'বাকি আছে'}
            </span>
            <span
              className={`text-sm font-extrabold ${
                isSettled ? 'text-[#1FA971] dark:text-[#34D399]' : 'text-[#E8590C] dark:text-[#FB923C]'
              }`}
            >
              {formatTaka(remaining, { lang })}
            </span>
          </div>
          {isSettled && tx.settledDate && (
            <p className="text-[11px] font-bold text-[#1FA971] dark:text-[#34D399] pt-1">
              {isEn
                ? `Fully settled on ${formatBengaliDate(tx.settledDate, false, lang)}`
                : `সম্পূর্ণ সেটেল হয়েছে: ${formatBengaliDate(tx.settledDate, false, lang)}`}
            </p>
          )}
        </div>

        {/* Settle History */}
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
            {isEn ? 'Settle History' : 'সেটেল ইতিহাস'}
          </h4>
          {settlements.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
              {isEn ? 'No payments recorded yet.' : 'এখনো কোনো পরিশোধ করা হয়নি।'}
            </p>
          ) : (
            <div className="space-y-1.5">
              {settlements.map((st) => {
                const expPaid =
                  typeof st.expensePortionPaid === 'number'
                    ? st.expensePortionPaid
                    : st.linkedExpenseId
                      ? st.amount
                      : 0;
                return (
                  <div
                    key={st.id}
                    className="flex items-center justify-between gap-2 text-xs bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] rounded-xl px-3 py-2"
                  >
                    <div className="min-w-0 tabular-nums">
                      <p className="font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                        {formatTaka(st.amount, { lang })} · {getAccountLabel(st.account, lang)}
                      </p>
                      <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF]">
                        {formatBengaliDate(st.date, false, lang)}
                        {expPaid !== st.amount &&
                          (isEn
                            ? ` · Expense: ${formatTaka(expPaid, { lang })}`
                            : ` · খরচ: ${formatTaka(expPaid, { lang })}`)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onUpdateSingleSettlement && (
                        <button
                          type="button"
                          onClick={() => {
                            if (st.batchId) {
                              setConfirmBatchTarget({ kind: 'edit', st });
                            } else {
                              setEditingSt(st);
                              setEditStAmt(String(st.amount));
                              setEditStAcc(st.account);
                              setEditStDate(st.date);
                            }
                          }}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                          aria-label={isEn ? 'Edit settlement' : 'সম্পাদনা'}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onUndoSettlement && (
                        <button
                          type="button"
                          onClick={() => {
                            if (st.batchId) {
                              setConfirmBatchTarget({ kind: 'undo', st });
                            } else {
                              onUndoSettlement(tx.id, st.id);
                            }
                          }}
                          className="inline-flex items-center gap-1 min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Undo' : 'পূর্বাবস্থায় ফেরান'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {confirmBatchTarget && (
            <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 p-3 space-y-2">
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                {isEn
                  ? 'This payment was part of a group settlement. Confirm changing this single record?'
                  : 'এই পেমেন্টটি একটি গ্রুপ সেটেলমেন্টের অংশ। শুধু এই রেকর্ডটি পরিবর্তন করতে চান?'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmBatchTarget(null)}
                  className="flex-1 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  {isEn ? 'Cancel' : 'না'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = confirmBatchTarget;
                    setConfirmBatchTarget(null);
                    if (target.kind === 'undo') {
                      onUndoSettlement?.(tx.id, target.st.id);
                    } else {
                      setEditingSt(target.st);
                      setEditStAmt(String(target.st.amount));
                      setEditStAcc(target.st.account);
                      setEditStDate(target.st.date);
                    }
                  }}
                  className="flex-1 min-h-[36px] rounded-lg bg-[#E2136E] text-white text-xs font-bold"
                >
                  {isEn ? 'Yes, Proceed' : 'হ্যাঁ, করুন'}
                </button>
              </div>
            </div>
          )}

          {editingSt && onUpdateSingleSettlement && (
            <div className="rounded-xl bg-[#FDE7F1]/50 dark:bg-[#E2136E]/10 border border-[#E2136E]/25 p-3 space-y-2.5">
              <p className="text-xs font-bold text-[#E2136E] dark:text-[#FF4D94]">
                {isEn ? 'Edit Settlement Payment' : 'পরিশোধ সম্পাদনা'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={editStAmt}
                  onChange={(e) => setEditStAmt(e.target.value)}
                  className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-xs font-bold tabular-nums"
                />
                <input
                  type="date"
                  value={editStDate}
                  onChange={(e) => setEditStDate(e.target.value)}
                  className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-xs"
                />
              </div>
              <select
                value={editStAcc}
                onChange={(e) => setEditStAcc(e.target.value as CashAccountId)}
                className="w-full min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-xs font-semibold"
              >
                <option value="bkash">{getAccountLabel('bkash', lang)}</option>
                <option value="bank">{getAccountLabel('bank', lang)}</option>
                <option value="cash">{getAccountLabel('cash', lang)}</option>
              </select>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSt(null)}
                  className="flex-1 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const amt = parseNumericInput(editStAmt);
                    if (Number.isFinite(amt) && amt > 0 && editStDate) {
                      onUpdateSingleSettlement(tx.id, editingSt.id, {
                        amount: amt,
                        account: editStAcc,
                        date: editStDate,
                      });
                      setEditingSt(null);
                    }
                  }}
                  className="flex-1 min-h-[36px] rounded-lg bg-[#E2136E] text-white text-xs font-bold"
                >
                  {isEn ? 'Save' : 'সেভ'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2 pt-1">
          {!isSettled && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettle(tx);
              }}
              className="flex-1 min-w-[120px] min-h-[48px] px-4 rounded-[14px] bg-gradient-to-r from-[#E2136E] to-[#FF4D94] hover:brightness-105 text-sm font-bold text-white flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm"
            >
              <Check className="w-4 h-4" />
              <span>{isEn ? 'Settle' : 'সেটেল করুন'}</span>
            </button>
          )}
          {onOpenEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEdit(tx);
              }}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Pencil className="w-4 h-4" />
              <span>{isEn ? 'Edit' : 'সম্পাদনা'}</span>
            </button>
          )}
          {onRequestDelete && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestDelete(tx);
              }}
              className="min-h-[44px] px-4 rounded-xl border border-red-300 dark:border-red-800 text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              <span>{isEn ? 'Delete' : 'মুছুন'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface EditLoanExpenseModalProps {
  tx: DebtTransaction | null;
  friends: Friend[];
  customCategories?: CustomCategory[];
  onCreateCustomCategory?: (input: {
    nameBn: string;
    nameEn: string;
    groupId: CategoryGroupId;
  }) => string;
  balances: Record<AccountId, number>;
  lang: Language;
  onClose: () => void;
  onSave: (
    payload: Omit<DebtTransaction, 'id' | 'createdAt' | 'linkedExpenseId' | 'linkedIncomeId'>,
    editId: string,
    hasSettlements: boolean
  ) => void;
}

export const EditLoanExpenseModal: React.FC<EditLoanExpenseModalProps> = ({
  tx,
  friends,
  customCategories = [],
  onCreateCustomCategory,
  balances,
  lang,
  onClose,
  onSave,
}) => {
  const isEn = lang === 'en';
  const [friendId, setFriendId] = useState('');
  const [expenseAmountStr, setExpenseAmountStr] = useState('');
  const [loanAmountStr, setLoanAmountStr] = useState('');
  const [extraCashAccount, setExtraCashAccount] = useState<CashAccountId>('cash');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [date, setDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!tx) return;
    setFriendId(tx.friendId);
    setExpenseAmountStr(String(getDebtTxExpensePortion(tx)));
    setLoanAmountStr(String(tx.amount));
    setExtraCashAccount(tx.extraCashAccount || tx.account || 'cash');
    setCategory(tx.expenseCategory || 'food');
    setDate(tx.date);
    setDueDate(tx.dueDate || '');
    setNote(tx.note || '');
    setError('');
  }, [tx]);

  useDialogBackAndCooldown(Boolean(tx), onClose, true);

  if (!tx) return null;

  const friendMap = new Map<string, Friend>(friends.map((f) => [f.id, f]));
  const isStoreCredit = getCreditKind(tx, friendMap) === 'store_credit';
  const parsedExp = parseNumericInput(expenseAmountStr);
  const parsedLoan = parseNumericInput(loanAmountStr);
  const extraCash =
    Number.isFinite(parsedExp) &&
    Number.isFinite(parsedLoan) &&
    parsedLoan > parsedExp
      ? Math.round((parsedLoan - parsedExp) * 100) / 100
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendId) {
      setError(
        isStoreCredit
          ? isEn
            ? 'Select a store'
            : 'দোকান নির্বাচন করুন'
          : isEn
            ? 'Select a lender'
            : 'ধারদাতা নির্বাচন করুন'
      );
      return;
    }
    if (!Number.isFinite(parsedExp) || parsedExp <= 0) {
      setError(isEn ? 'Enter a valid expense amount' : 'সঠিক খরচের পরিমাণ লিখুন');
      return;
    }
    if (!Number.isFinite(parsedLoan) || parsedLoan <= 0) {
      setError(isEn ? 'Enter a valid loan amount' : 'সঠিক ধারের পরিমাণ লিখুন');
      return;
    }
    if (parsedLoan < parsedExp) {
      setError(
        isEn
          ? 'Loan amount cannot be less than expense amount'
          : 'ধার নেওয়ার পরিমাণ খরচের চেয়ে কম হতে পারবে না'
      );
      return;
    }
    if (!date) {
      setError(isEn ? 'Select a date' : 'তারিখ নির্বাচন করুন');
      return;
    }

    const roundedExp = Math.round(parsedExp * 100) / 100;
    const roundedLoan = Math.round(parsedLoan * 100) / 100;
    const roundedExtra = Math.max(0, Math.round((roundedLoan - roundedExp) * 100) / 100);

    const payload: Omit<DebtTransaction, 'id' | 'createdAt' | 'linkedExpenseId' | 'linkedIncomeId'> = {
      friendId,
      type: 'took',
      creditKind: isStoreCredit ? 'store_credit' : 'person_loan',
      amount: roundedLoan,
      account: tx.account || 'cash',
      date,
      dueDate: dueDate.trim() || undefined,
      note: note.trim(),
      isLoanExpense: true,
      expenseCategory: category,
      expensePortion: roundedExp,
      extraCashAmount: roundedExtra,
      extraCashAccount: roundedExtra > 0 ? extraCashAccount : undefined,
      settlements: tx.settlements,
      settledDate: tx.settledDate,
    };

    onSave(payload, tx.id, (tx.settlements?.length || 0) > 0);
    onClose();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          e.stopPropagation();
          onClose();
        }
      }}
      className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Edit Loan Expense' : 'ঋণে করা খরচ সম্পাদনা'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
            {isEn ? 'Edit Loan Expense' : 'ঋণে করা খরচ সম্পাদনা'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
              {isEn ? 'Borrowed From' : 'কার কাছ থেকে নিলেন?'}
            </label>
            <select
              value={friendId}
              onChange={(e) => setFriendId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
            >
              {friends.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                {isEn ? 'Expense Amount (৳)' : 'খরচ (৳)'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={expenseAmountStr}
                onChange={(e) => {
                  setExpenseAmountStr(e.target.value);
                  setError('');
                }}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-base font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                {isEn ? 'Loan Amount (৳)' : 'ধার নিয়েছি (৳)'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={loanAmountStr}
                onChange={(e) => {
                  setLoanAmountStr(e.target.value);
                  setError('');
                }}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-base font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums"
              />
            </div>
          </div>

          {extraCash > 0 && (
            <AccountSelector
              value={extraCashAccount}
              onChange={(acc) => {
                if (acc !== 'loan') setExtraCashAccount(acc);
              }}
              balances={balances}
              lang={lang}
              includeLoan={false}
              label={
                isEn
                  ? `Which account received extra ${formatTaka(extraCash, { lang })}?`
                  : `বাকি ${formatTaka(extraCash, { lang })} কোন অ্যাকাউন্টে রাখলেন?`
              }
            />
          )}

          <CategoryPicker
            value={category}
            onChange={setCategory}
            customCategories={customCategories}
            onCreateCustomCategory={onCreateCustomCategory}
            lang={lang}
            label={isEn ? 'Category' : 'ক্যাটাগরি'}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                {isEn ? 'Date' : 'তারিখ'}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                {isEn ? 'Due Date' : 'পরিশোধের তারিখ'}
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                {isEn ? 'Note' : 'নোট'}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
              />
            </div>
          </div>

          {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 wallet-btn-secondary text-sm"
            >
              {isEn ? 'Cancel' : 'বাতিল'}
            </button>
            <button
              type="submit"
              className="flex-[2] wallet-btn-primary text-sm"
            >
              {isEn ? 'Save Changes' : 'আপডেট করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ConfirmSettledLoanActionModalProps {
  pendingConfirm: PendingSettledLoanConfirm | null;
  lang: Language;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmSettledLoanActionModal: React.FC<ConfirmSettledLoanActionModalProps> = ({
  pendingConfirm,
  lang,
  onCancel,
  onConfirm,
}) => {
  useDialogBackAndCooldown(Boolean(pendingConfirm), onCancel, true);

  if (!pendingConfirm) return null;
  const isEn = lang === 'en';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          e.stopPropagation();
          onCancel();
        }
      }}
      className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Confirm Action' : 'নিশ্চিত করুন'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl space-y-4 animate-wallet-in"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-amber-500/15 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#1F2430] dark:text-[#F1EEF5]">
              {pendingConfirm.kind === 'delete'
                ? isEn
                  ? 'Delete Settled Debt?'
                  : 'সেটেল করা ধার মুছবেন?'
                : isEn
                  ? 'Update Settled Debt?'
                  : 'সেটেল করা ধার আপডেট করবেন?'}
            </h3>
            <p className="text-xs text-[#7A8190] dark:text-[#9CA3AF] mt-1">
              {pendingConfirm.kind === 'delete'
                ? isEn
                  ? 'This item already has settle payments. Deleting it will also delete linked expense entries and revert extra cash and account balances.'
                  : 'এই ধারটির আংশিক বা সম্পূর্ণ পরিশোধ হয়েছে। মুছে ফেললে যুক্ত খরচের এন্ট্রি ও অতিরিক্ত নগদসহ অ্যাকাউন্ট ব্যালেন্স পূর্বের অবস্থায় ফিরবে।'
                : isEn
                  ? 'This item already has settle payments. Saving changes will update or recalculate linked expense entries and balances accordingly.'
                  : 'এই ধারটির আংশিক বা সম্পূর্ণ পরিশোধ হয়েছে। পরিবর্তন করলে যুক্ত খরচের এন্ট্রি ও হিসাব সেই অনুযায়ী আপডেট হবে।'}
            </p>
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 wallet-btn-secondary text-sm"
          >
            {isEn ? 'Cancel' : 'বাতিল'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 min-h-[48px] rounded-[14px] text-sm font-bold text-white ${
              pendingConfirm.kind === 'delete'
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] hover:brightness-105'
            }`}
          >
            {pendingConfirm.kind === 'delete'
              ? isEn
                ? 'Delete All'
                : 'মুছে ফেলুন'
              : isEn
                ? 'Update'
                : 'আপডেট করুন'}
          </button>
        </div>
      </div>
    </div>
  );
};
