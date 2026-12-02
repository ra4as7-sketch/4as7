import React, { useEffect, useState } from 'react';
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
  DebtTransaction,
  ExpenseCategory,
  Friend,
  Language,
} from '../types';
import {
  CATEGORIES,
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
import { AccountSelector } from './AccountSelector';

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
  balances: Record<AccountId, number>;
  defaultAccount: CashAccountId;
  lang: Language;
  onClose: () => void;
  onConfirmSettle: (
    debtTxId: string,
    params: { amount: number; account: CashAccountId; date: string }
  ) => void;
}

export const SettleLoanExpenseModal: React.FC<SettleLoanExpenseModalProps> = ({
  tx,
  friends,
  balances,
  defaultAccount,
  lang,
  onClose,
  onConfirmSettle,
}) => {
  const isEn = lang === 'en';
  const today = getTodayISO();
  const [amountStr, setAmountStr] = useState('');
  const [account, setAccount] = useState<CashAccountId>(defaultAccount || 'cash');
  const [date, setDate] = useState(today);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!tx) return;
    const rem = getDebtTxRemaining(tx);
    setAmountStr(String(rem));
    setAccount(defaultAccount || 'cash');
    setDate(getTodayISO());
    setError('');
  }, [tx, defaultAccount]);

  if (!tx) return null;

  const friendName = friends.find((f) => f.id === tx.friendId)?.name || (isEn ? 'Friend' : 'বন্ধু');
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
    onConfirmSettle(tx.id, {
      amount: Math.min(maxRemaining, Math.round(parsedAmount * 100) / 100),
      account,
      date,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Settle Borrowed Expense' : 'খরচের ধার সেটেল করুন'}
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {isEn ? 'Settle Loan Expense' : 'ঋণের খরচ সেটেল করুন'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {friendName} · {getCategoryLabel(tx.expenseCategory || 'অন্যান্য', lang)}
              {tx.note ? ` · ${tx.note}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600 dark:text-slate-400">
                {isEn ? 'Remaining to settle' : 'বাকি পরিশোধযোগ্য'}
              </span>
              <span className="text-base font-bold text-red-600 dark:text-red-400 tabular-nums">
                {formatTaka(maxRemaining, { lang })}
              </span>
            </div>
            {extraCash > 0 && (
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  {isEn ? 'Expense portion' : 'খরচের অংশ'}: {formatTaka(expPortion, { lang })}
                </span>
                <span>
                  {isEn ? 'Extra cash' : 'অতিরিক্ত নগদ'}: {formatTaka(extraCash, { lang })}
                </span>
              </div>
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
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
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
                className="w-full min-h-[46px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isEn ? 'Settle Date' : 'সেটেল তারিখ'}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {clampedAmt > 0 && (
            <div className="text-xs rounded-xl bg-slate-100 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 px-3 py-2.5 space-y-1 text-slate-600 dark:text-slate-300 tabular-nums">
              {expPortionPreview > 0 && (
                <p>
                  {isEn
                    ? `• Records ${formatTaka(expPortionPreview, { lang })} as “${getCategoryLabel(tx.expenseCategory || 'অন্যান্য', lang)}” expense (tagged Loan Repaid) on ${date}.`
                    : `• “${tx.expenseCategory || 'অন্যান্য'}” ক্যাটাগরিতে ${formatTaka(expPortionPreview, { lang })} খরচ যুক্ত হবে (ট্যাগ: ঋণ পরিশোধ)।`}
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
              className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {isEn ? 'Cancel' : 'বাতিল'}
            </button>
            <button
              type="submit"
              className="flex-[2] min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
            >
              {isEn ? 'Confirm Settle' : 'সেটেল নিশ্চিত করুন'}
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
  lang: Language;
  onClose: () => void;
  onOpenSettle: (tx: DebtTransaction) => void;
  onOpenEdit: (tx: DebtTransaction) => void;
  onRequestDelete: (tx: DebtTransaction) => void;
  onUndoSettlement: (debtTxId: string, settlementId: string) => void;
}

export const LoanExpenseDetailModal: React.FC<LoanExpenseDetailModalProps> = ({
  tx,
  friends,
  lang,
  onClose,
  onOpenSettle,
  onOpenEdit,
  onRequestDelete,
  onUndoSettlement,
}) => {
  if (!tx) return null;
  const isEn = lang === 'en';
  const friendName = friends.find((f) => f.id === tx.friendId)?.name || (isEn ? 'Friend' : 'বন্ধু');
  const catLabel = getCategoryLabel(tx.expenseCategory || 'অন্যান্য', lang);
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Loan Expense Details' : 'ঋণে করা খরচের বিবরণ'}
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto -mb-1 sm:hidden" />

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              {isEn ? 'Borrowed for expense' : 'খরচের জন্য ধার'} · {statusText}
            </p>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5 break-words">
              {tx.note || catLabel}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {friendName} · {catLabel} · {formatBengaliDate(tx.date, true, lang)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 text-xs tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">
              {isEn ? 'Expense Amount' : 'খরচের পরিমাণ'}
            </span>
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {formatTaka(expPortion, { lang })}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">
              {isEn ? 'Total Loan Borrowed' : 'মোট ধার নিয়েছি'}
            </span>
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {formatTaka(tx.amount, { lang })}
            </span>
          </div>
          {extraCash > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">
                {isEn ? 'Extra Cash Received' : 'হাতে পাওয়া অতিরিক্ত নগদ'}
              </span>
              <span className="font-semibold text-teal-700 dark:text-teal-400">
                +{formatTaka(extraCash, { lang })} →{' '}
                {getAccountLabel(tx.extraCashAccount || 'cash', lang)}
              </span>
            </div>
          )}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">
              {isEn ? 'Already Settled' : 'ইতিমধ্যে পরিশোধিত'}
            </span>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {formatTaka(settledSum, { lang })}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {isEn ? 'Remaining Unpaid' : 'বাকি আছে'}
            </span>
            <span
              className={`text-sm font-bold ${
                isSettled ? 'text-teal-700 dark:text-teal-400' : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatTaka(remaining, { lang })}
            </span>
          </div>
          {isSettled && tx.settledDate && (
            <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400 pt-1">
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
                    className="flex items-center justify-between gap-2 text-xs bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2"
                  >
                    <div className="min-w-0 tabular-nums">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {formatTaka(st.amount, { lang })} · {getAccountLabel(st.account, lang)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatBengaliDate(st.date, false, lang)}
                        {expPaid !== st.amount &&
                          (isEn
                            ? ` · Expense: ${formatTaka(expPaid, { lang })}`
                            : ` · খরচ: ${formatTaka(expPaid, { lang })}`)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUndoSettlement(tx.id, st.id)}
                      className="inline-flex items-center gap-1 min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Undo' : 'পূর্বাবস্থায় ফেরান'}</span>
                    </button>
                  </div>
                );
              })}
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
              className="flex-1 min-w-[120px] min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              <span>{isEn ? 'Settle' : 'সেটেল করুন'}</span>
            </button>
          )}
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
        </div>
      </div>
    </div>
  );
};

interface EditLoanExpenseModalProps {
  tx: DebtTransaction | null;
  friends: Friend[];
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
  const [category, setCategory] = useState<ExpenseCategory>('খাবার');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!tx) return;
    setFriendId(tx.friendId);
    setExpenseAmountStr(String(getDebtTxExpensePortion(tx)));
    setLoanAmountStr(String(tx.amount));
    setExtraCashAccount(tx.extraCashAccount || tx.account || 'cash');
    setCategory(tx.expenseCategory || 'খাবার');
    setDate(tx.date);
    setNote(tx.note || '');
    setError('');
  }, [tx]);

  if (!tx) return null;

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
      setError(isEn ? 'Select a lender' : 'ধারদাতা নির্বাচন করুন');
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
      amount: roundedLoan,
      account: tx.account || 'cash',
      date,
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Edit Loan Expense' : 'ঋণে করা খরচ সম্পাদনা'}
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {isEn ? 'Edit Loan Expense' : 'ঋণে করা খরচ সম্পাদনা'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {isEn ? 'Borrowed From' : 'কার কাছ থেকে নিলেন?'}
            </label>
            <select
              value={friendId}
              onChange={(e) => setFriendId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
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
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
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
                className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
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
                className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums"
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

          <div>
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {isEn ? 'Category' : 'ক্যাটাগরি'}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border whitespace-nowrap ${
                    category === cat
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-slate-50 dark:bg-[#0B0F14] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {getCategoryLabel(cat, lang)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isEn ? 'Date' : 'তারিখ'}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isEn ? 'Note' : 'নোট'}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {isEn ? 'Cancel' : 'বাতিল'}
            </button>
            <button
              type="submit"
              className="flex-[2] min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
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
  if (!pendingConfirm) return null;
  const isEn = lang === 'en';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Confirm Action' : 'নিশ্চিত করুন'}
    >
      <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {pendingConfirm.kind === 'delete'
                ? isEn
                  ? 'Delete Settled Debt?'
                  : 'সেটেল করা ধার মুছবেন?'
                : isEn
                  ? 'Update Settled Debt?'
                  : 'সেটেল করা ধার আপডেট করবেন?'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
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
            className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            {isEn ? 'Cancel' : 'বাতিল'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 min-h-[44px] rounded-xl text-sm font-semibold text-white ${
              pendingConfirm.kind === 'delete'
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-teal-700 hover:bg-teal-800'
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
