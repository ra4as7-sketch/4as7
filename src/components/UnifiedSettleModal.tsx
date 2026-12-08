import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeft,
  ListChecks,
  Receipt,
  Sparkles,
  Store,
  User,
  X,
} from 'lucide-react';
import {
  AccountId,
  CashAccountId,
  CustomCategory,
  DebtTransaction,
  Friend,
  Language,
} from '../types';
import {
  formatDigits,
  formatShortBengaliDate,
  formatTaka,
  getAccountLabel,
  getCategoryLabel,
  getDebtTxExpensePortion,
  getDebtTxExtraCash,
  getDebtTxRemainingExpensePortion,
  getTodayISO,
  parseNumericInput,
} from '../utils/bengali';
import {
  computeSmartAllocation,
  getCreditKind,
  getCreditRemaining,
  isCreditRecord,
  roundMoney,
  SettlementReceiptSummary,
  sortOpenCreditRecords,
} from '../utils/creditRecords';
import { useDialogBackAndCooldown } from '../utils/dialogBackStack';
import {
  SettleAction,
  SettleControllerState,
  SmartSettleMode,
} from '../utils/settleController';
import { resolveDisplayNote } from '../utils/systemNotes';
import { AccountSelector } from './AccountSelector';

interface UnifiedSettleModalProps {
  state: SettleControllerState;
  dispatch: React.Dispatch<SettleAction>;
  debtTransactions: DebtTransaction[];
  friends: Friend[];
  customCategories: CustomCategory[];
  balances: Record<AccountId, number>;
  defaultAccount: CashAccountId;
  lang: Language;
  onConfirmSingle: (
    debtTxId: string,
    params: {
      amount: number;
      account: CashAccountId;
      date: string;
      idempotencyKey?: string;
    }
  ) => SettlementReceiptSummary | null;
  onConfirmBatch: (params: {
    allocations: { debtTxId: string; amount: number }[];
    account: CashAccountId;
    date: string;
    idempotencyKey?: string;
  }) => SettlementReceiptSummary | null;
}

/**
 * Single root-level settle dialog controlled strictly by App's settleControllerReducer.
 * Inner form mounts fresh ONLY when transitioning from closed -> open (keyed by session),
 * and has zero effects watching data.debtTransactions or defaultAccount that could reopen it.
 */
export const UnifiedSettleModal: React.FC<UnifiedSettleModalProps> = ({
  state,
  dispatch,
  debtTransactions,
  friends,
  customCategories,
  balances,
  defaultAccount,
  lang,
  onConfirmSingle,
  onConfirmBatch,
}) => {
  const isOpen = state.step !== 'closed';
  const sessionKey = `${state.batchId || 'none'}-${state.partyId || 'none'}-${state.recordIds.join(',')}`;

  useDialogBackAndCooldown(
    isOpen,
    () => {
      if (!state.isSaving) dispatch({ type: 'CLOSE' });
    },
    !state.isSaving
  );

  if (!isOpen) return null;

  return (
    <UnifiedSettleModalContent
      key={sessionKey}
      state={state}
      dispatch={dispatch}
      debtTransactions={debtTransactions}
      friends={friends}
      customCategories={customCategories}
      balances={balances}
      defaultAccount={defaultAccount}
      lang={lang}
      onConfirmSingle={onConfirmSingle}
      onConfirmBatch={onConfirmBatch}
    />
  );
};

const UnifiedSettleModalContent: React.FC<UnifiedSettleModalProps> = ({
  state,
  dispatch,
  debtTransactions,
  friends,
  customCategories,
  balances,
  defaultAccount,
  lang,
  onConfirmSingle,
  onConfirmBatch,
}) => {
  const isEn = lang === 'en';
  const friendMap = useMemo(
    () => new Map<string, Friend>(friends.map((f) => [f.id, f])),
    [friends]
  );

  const targetRecords = useMemo(() => {
    const idSet = new Set(state.recordIds);
    const matched = debtTransactions.filter(
      (tx) => idSet.has(tx.id) && isCreditRecord(tx) && getCreditRemaining(tx) > 0
    );
    return sortOpenCreditRecords(matched, 'fifo');
  }, [debtTransactions, state.recordIds]);

  const isMultiRecord = targetRecords.length >= 2;
  const singleTx = targetRecords.length === 1 ? targetRecords[0] : null;
  const singleRemaining = singleTx ? getCreditRemaining(singleTx) : 0;
  const totalRemaining = useMemo(
    () => roundMoney(targetRecords.reduce((s, r) => s + getCreditRemaining(r), 0)),
    [targetRecords]
  );

  const party = state.partyId ? friendMap.get(state.partyId) || null : null;
  const isStore =
    party?.partyType === 'store' ||
    targetRecords.some((tx) => getCreditKind(tx, friendMap) === 'store_credit');
  const partyName =
    party?.name ||
    (isStore ? (isEn ? 'Store' : 'দোকান') : isEn ? 'Friend' : 'বন্ধু');

  // Local form inputs — initialized ONCE on mount for this settle session
  const [account, setAccount] = useState<CashAccountId>(defaultAccount || 'cash');
  const [date, setDate] = useState<string>(() => getTodayISO());
  const [singleAmountStr, setSingleAmountStr] = useState<string>(() =>
    singleRemaining > 0 ? String(singleRemaining) : ''
  );
  const [batchAmountStr, setBatchAmountStr] = useState<string>(() =>
    totalRemaining > 0 ? String(totalRemaining) : ''
  );
  const [order, setOrder] = useState<'fifo' | 'lifo'>('fifo');
  const [customAllocOverrides, setCustomAllocOverrides] = useState<Record<string, string>>({});
  const [hasEditedAllocations, setHasEditedAllocations] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    targetRecords.forEach((r, idx) => {
      init[r.id] = idx === 0;
    });
    return init;
  });
  const [selectedAmounts, setSelectedAmounts] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    targetRecords.forEach((r) => {
      init[r.id] = String(getCreditRemaining(r));
    });
    return init;
  });

  const submittingLockRef = useRef(false);

  // If all records disappeared externally, close cleanly on user dismiss or show empty state safely
  if (targetRecords.length === 0) {
    return (
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            e.stopPropagation();
            dispatch({ type: 'CLOSE' });
          }
        }}
        className="fixed modal-above-nav z-[65] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full sm:max-w-sm rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl space-y-4 animate-wallet-in"
        >
          <p className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
            {isEn ? 'All records are already settled.' : 'সব রেকর্ড ইতিমধ্যে সেটেল হয়ে গেছে।'}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dispatch({ type: 'CLOSE' });
            }}
            className="w-full wallet-btn-primary text-sm"
          >
            {isEn ? 'Close' : 'বন্ধ করুন'}
          </button>
        </div>
      </div>
    );
  }

  const closeSafely = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (submittingLockRef.current || state.isSaving) return;
    dispatch({ type: 'CLOSE' });
  };

  // Calculations for multi-record mode === 'amount'
  const parsedBatchAmount = parseNumericInput(batchAmountStr);
  const autoPlan = computeSmartAllocation(
    targetRecords,
    Number.isFinite(parsedBatchAmount) && parsedBatchAmount > 0 ? parsedBatchAmount : 0,
    order
  );

  const computedMultiTotalPay = (() => {
    if (state.mode === 'all') return totalRemaining;
    if (state.mode === 'amount') {
      if (hasEditedAllocations) {
        return roundMoney(
          autoPlan.allocations.reduce((s, a) => {
            const v = parseNumericInput(customAllocOverrides[a.debtTxId] || '0');
            return s + (Number.isFinite(v) && v > 0 ? v : 0);
          }, 0)
        );
      }
      return autoPlan.totalAllocated;
    }
    return roundMoney(
      targetRecords.reduce((s, r) => {
        if (!selectedIds[r.id]) return s;
        const v = parseNumericInput(selectedAmounts[r.id] || '0');
        return s + (Number.isFinite(v) && v > 0 ? v : 0);
      }, 0)
    );
  })();

  // Calculations for single record
  const parsedSingleAmt = parseNumericInput(singleAmountStr);
  const isSingleAmtValid =
    Boolean(singleTx) &&
    Number.isFinite(parsedSingleAmt) &&
    parsedSingleAmt > 0 &&
    parsedSingleAmt <= singleRemaining + 0.001;
  const clampedSingleAmt = isSingleAmtValid
    ? Math.min(singleRemaining, roundMoney(parsedSingleAmt))
    : 0;
  const singleExpPortion = singleTx ? getDebtTxExpensePortion(singleTx) : 0;
  const singleExtraCash = singleTx ? getDebtTxExtraCash(singleTx) : 0;
  const singleRemExpPortion = singleTx ? getDebtTxRemainingExpensePortion(singleTx) : 0;
  const singleExpPreview = Math.min(clampedSingleAmt, singleRemExpPortion);
  const singleExtraPreview = Math.max(0, roundMoney(clampedSingleAmt - singleExpPreview));

  const effectivePayPreview = isMultiRecord ? computedMultiTotalPay : clampedSingleAmt;
  const exceedsBalance = effectivePayPreview > 0 && effectivePayPreview > balances[account];

  const handleSelectSmartMode = (nextMode: SmartSettleMode) => {
    if (submittingLockRef.current || state.isSaving) return;
    setHasEditedAllocations(false);
    setCustomAllocOverrides({});
    dispatch({ type: 'SELECT_MODE', mode: nextMode });
  };

  const handleConfirmSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (submittingLockRef.current || state.isSaving) return;

    if (!date) {
      dispatch({
        type: 'SAVE_ERROR',
        error: isEn ? 'Select a settle date' : 'সেটেল তারিখ নির্বাচন করুন',
      });
      return;
    }

    // Validate before locking & saving
    if (!isMultiRecord && singleTx) {
      if (!Number.isFinite(parsedSingleAmt) || parsedSingleAmt <= 0) {
        dispatch({
          type: 'SAVE_ERROR',
          error: isEn ? 'Enter a positive amount' : 'সঠিক ধনাত্মক টাকার পরিমাণ লিখুন',
        });
        return;
      }
      if (parsedSingleAmt > singleRemaining + 0.001) {
        dispatch({
          type: 'SAVE_ERROR',
          error: isEn
            ? `Amount cannot exceed remaining ${formatTaka(singleRemaining, { lang })}`
            : `পরিমাণ বাকি ${formatTaka(singleRemaining, { lang })}-এর বেশি হতে পারবে না`,
        });
        return;
      }

      submittingLockRef.current = true;
      dispatch({ type: 'START_SAVE' });
      try {
        const res = onConfirmSingle(singleTx.id, {
          amount: Math.min(singleRemaining, roundMoney(parsedSingleAmt)),
          account,
          date,
          idempotencyKey: state.batchId || undefined,
        });
        if (!res) {
          submittingLockRef.current = false;
          dispatch({
            type: 'SAVE_ERROR',
            error: isEn
              ? 'Unable to save settlement. Please check the amount and try again.'
              : 'সেটেলমেন্ট সংরক্ষণ করা যায়নি। পরিমাণ যাচাই করে আবার চেষ্টা করুন।',
          });
          return;
        }
        // Success: reset & close completely (no reopening, no receipt modal trap)
        submittingLockRef.current = false;
        dispatch({ type: 'SAVE_SUCCESS' });
      } catch {
        submittingLockRef.current = false;
        dispatch({
          type: 'SAVE_ERROR',
          error: isEn
            ? 'Something went wrong while saving settlement.'
            : 'সেটেলমেন্ট সংরক্ষণ করতে সমস্যা হয়েছে।',
        });
      }
      return;
    }

    // Multi-record batch settle
    let finalAllocations: { debtTxId: string; amount: number }[] = [];
    if (state.mode === 'all') {
      finalAllocations = targetRecords.map((r) => ({
        debtTxId: r.id,
        amount: getCreditRemaining(r),
      }));
    } else if (state.mode === 'amount') {
      if (!Number.isFinite(parsedBatchAmount) || parsedBatchAmount <= 0) {
        dispatch({
          type: 'SAVE_ERROR',
          error: isEn ? 'Enter a valid positive amount' : 'সঠিক ধনাত্মক টাকার পরিমাণ লিখুন',
        });
        return;
      }
      if (parsedBatchAmount > totalRemaining + 0.001) {
        dispatch({
          type: 'SAVE_ERROR',
          error: isEn
            ? `Amount cannot exceed total remaining ${formatTaka(totalRemaining, { lang })}`
            : `মোট বাকি ${formatTaka(totalRemaining, { lang })}-এর বেশি পরিশোধ করা যাবে না`,
        });
        return;
      }
      const targetTotal = Math.min(totalRemaining, roundMoney(parsedBatchAmount));
      if (hasEditedAllocations) {
        let sum = 0;
        const picked: { debtTxId: string; amount: number }[] = [];
        for (const item of autoPlan.allocations) {
          const val = parseNumericInput(
            customAllocOverrides[item.debtTxId] ?? String(item.allocateAmount)
          );
          const clean = Number.isFinite(val) ? roundMoney(val) : 0;
          if (clean < 0) {
            dispatch({
              type: 'SAVE_ERROR',
              error: isEn ? 'Amounts cannot be negative' : 'টাকার পরিমাণ ঋণাত্মক হতে পারবে না',
            });
            return;
          }
          if (clean > item.prevRemaining + 0.001) {
            dispatch({
              type: 'SAVE_ERROR',
              error: isEn
                ? `Amount for a record exceeds its remaining ${formatTaka(item.prevRemaining, { lang })}`
                : `একটি রেকর্ডের পরিমাণ তার বাকি ${formatTaka(item.prevRemaining, { lang })}-এর বেশি হয়েছে`,
            });
            return;
          }
          if (clean > 0) {
            const capped = Math.min(item.prevRemaining, clean);
            picked.push({ debtTxId: item.debtTxId, amount: capped });
            sum = roundMoney(sum + capped);
          }
        }
        if (Math.abs(sum - targetTotal) > 0.02) {
          dispatch({
            type: 'SAVE_ERROR',
            error: isEn
              ? `Split sum (${formatTaka(sum, { lang })}) must equal entered amount (${formatTaka(targetTotal, { lang })})`
              : `ভাগের যোগফল (${formatTaka(sum, { lang })}) মোট পরিশোধ (${formatTaka(targetTotal, { lang })})-এর সমান হতে হবে`,
          });
          return;
        }
        finalAllocations = picked;
      } else {
        finalAllocations = autoPlan.allocations
          .filter((a) => a.allocateAmount > 0)
          .map((a) => ({ debtTxId: a.debtTxId, amount: a.allocateAmount }));
      }
    } else {
      const picked: { debtTxId: string; amount: number }[] = [];
      for (const r of targetRecords) {
        if (!selectedIds[r.id]) continue;
        const rem = getCreditRemaining(r);
        const val = parseNumericInput(selectedAmounts[r.id] || '0');
        if (!Number.isFinite(val) || val <= 0) {
          dispatch({
            type: 'SAVE_ERROR',
            error: isEn
              ? 'Enter positive amounts for all checked records'
              : 'নির্বাচিত প্রতিটি রেকর্ডের জন্য সঠিক টাকার পরিমাণ লিখুন',
          });
          return;
        }
        if (val > rem + 0.001) {
          dispatch({
            type: 'SAVE_ERROR',
            error: isEn
              ? `Cannot pay more than ${formatTaka(rem, { lang })} for a selected record`
              : `একটি রেকর্ডে বাকি ${formatTaka(rem, { lang })}-এর বেশি দেওয়া যাবে না`,
          });
          return;
        }
        picked.push({ debtTxId: r.id, amount: Math.min(rem, roundMoney(val)) });
      }
      if (picked.length === 0) {
        dispatch({
          type: 'SAVE_ERROR',
          error: isEn ? 'Select at least one record' : 'অন্তত একটি রেকর্ড নির্বাচন করুন',
        });
        return;
      }
      finalAllocations = picked;
    }

    submittingLockRef.current = true;
    dispatch({ type: 'START_SAVE' });
    try {
      const res = onConfirmBatch({
        allocations: finalAllocations,
        account,
        date,
        idempotencyKey: state.batchId || undefined,
      });
      if (!res) {
        submittingLockRef.current = false;
        dispatch({
          type: 'SAVE_ERROR',
          error: isEn
            ? 'Unable to save settlement. Please verify and try again.'
            : 'সেটেলমেন্ট সংরক্ষণ করা যায়নি। যাচাই করে আবার চেষ্টা করুন।',
        });
        return;
      }
      submittingLockRef.current = false;
      dispatch({ type: 'SAVE_SUCCESS' });
    } catch {
      submittingLockRef.current = false;
      dispatch({
        type: 'SAVE_ERROR',
        error: isEn
          ? 'Something went wrong while saving settlement.'
          : 'সেটেলমেন্ট সংরক্ষণ করতে সমস্যা হয়েছে।',
      });
    }
  };

  const livePreviewSentence = (() => {
    if (!isMultiRecord || state.mode !== 'amount' || !Number.isFinite(parsedBatchAmount) || parsedBatchAmount <= 0) {
      return '';
    }
    const parts = autoPlan.allocations
      .map((a) => {
        const rawAmt = hasEditedAllocations
          ? parseNumericInput(customAllocOverrides[a.debtTxId] ?? String(a.allocateAmount))
          : a.allocateAmount;
        const amt = Number.isFinite(rawAmt) ? Math.max(0, roundMoney(rawAmt)) : 0;
        if (amt <= 0) return null;
        const newRem = Math.max(0, roundMoney(a.prevRemaining - amt));
        const dLabel = formatShortBengaliDate(a.tx.date, lang);
        if (newRem === 0) {
          return isEn
            ? `${dLabel}: ${formatTaka(amt, { lang })} full settle`
            : `${dLabel}: ${formatTaka(amt, { lang })} পুরো সেটেল`;
        }
        return isEn
          ? `${dLabel}: ${formatTaka(amt, { lang })} partial`
          : `${dLabel}: ${formatTaka(amt, { lang })} আংশিক`;
      })
      .filter(Boolean);
    const leftover = Math.max(0, roundMoney(totalRemaining - computedMultiTotalPay));
    const remSuffix = isEn
      ? `remaining ${formatTaka(leftover, { lang })}`
      : `বাকি ${formatTaka(leftover, { lang })}`;
    return parts.length > 0 ? `${parts.join(', ')}, ${remSuffix}` : '';
  })();

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeSafely(e);
        }
      }}
      className="fixed modal-above-nav z-[65] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Settle Credit' : 'সেটেল করুন'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />

        {/* STEP 1: OPTIONS (when party has >= 2 open records) */}
        {state.step === 'options' && isMultiRecord ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94]">
                  {isStore ? <Store className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                  <span>
                    {partyName} ·{' '}
                    {isEn
                      ? `${targetRecords.length} open records`
                      : `${formatDigits(targetRecords.length, lang)}টি বাকি রেকর্ড`}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5] mt-0.5">
                  {isEn ? 'How would you like to settle?' : 'কীভাবে সেটেল করবেন?'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeSafely}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-[#FDE7F1]/60 dark:bg-[#E2136E]/15 border border-[#E2136E]/25 px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-xs font-bold text-[#B80F5A] dark:text-[#FF8EC3]">
                {isEn ? 'Total Open Remaining' : 'মোট বাকি আছে'}
              </span>
              <span className="text-lg font-extrabold text-[#E2136E] dark:text-[#FF4D94] tabular-nums">
                {formatTaka(totalRemaining, { lang })}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectSmartMode('all');
                }}
                className="p-3.5 rounded-xl border border-[#ECECF1] dark:border-[#2A2536] bg-[#F6F6F8] dark:bg-[#121018] hover:border-[#E2136E] text-left transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
                    <Sparkles className="w-4 h-4 text-[#E2136E]" />
                    <span>{isEn ? 'All Together (Full Settle)' : 'সব একসাথে (ফুল সেটেল)'}</span>
                  </span>
                  <span className="text-xs font-extrabold text-[#E2136E] tabular-nums">
                    {formatTaka(totalRemaining, { lang })}
                  </span>
                </div>
                <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF] mt-1 pl-6">
                  {isEn
                    ? 'Settles all open records in full at once.'
                    : 'একসাথে সব বাকি রেকর্ড পুরো সেটেল হয়ে যাবে।'}
                </p>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectSmartMode('amount');
                }}
                className="p-3.5 rounded-xl border border-[#ECECF1] dark:border-[#2A2536] bg-[#F6F6F8] dark:bg-[#121018] hover:border-[#E2136E] text-left transition-colors"
              >
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
                  <ArrowDownUp className="w-4 h-4 text-[#7C5CFC]" />
                  <span>
                    {isEn ? 'By Amount (Oldest First)' : 'টাকার পরিমাণ দিয়ে (আগেরটা আগে)'}
                  </span>
                </div>
                <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF] mt-1 pl-6">
                  {isEn
                    ? 'Enter a custom amount to distribute across records.'
                    : 'নির্দিষ্ট টাকা দিলে আগের বা নতুন রেকর্ড অনুযায়ী ভাগ হয়ে যাবে।'}
                </p>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectSmartMode('select');
                }}
                className="p-3.5 rounded-xl border border-[#ECECF1] dark:border-[#2A2536] bg-[#F6F6F8] dark:bg-[#121018] hover:border-[#E2136E] text-left transition-colors"
              >
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
                  <ListChecks className="w-4 h-4 text-[#1FA971]" />
                  <span>
                    {isEn ? 'Choose Specific Records' : 'নির্দিষ্ট রেকর্ড বেছে নিন'}
                  </span>
                </div>
                <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF] mt-1 pl-6">
                  {isEn
                    ? 'Pick one or more records and enter full or partial payments.'
                    : 'নিজে বেছে নিন কোন কোন রেকর্ডে কত টাকা দেবেন।'}
                </p>
              </button>
            </div>

            <button
              type="button"
              onClick={closeSafely}
              className="w-full wallet-btn-secondary text-sm"
            >
              {isEn ? 'Cancel' : 'বাতিল'}
            </button>
          </div>
        ) : (
          /* STEP 2: INPUT & CONFIRM */
          <form onSubmit={handleConfirmSubmit} className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                {isMultiRecord && (
                  <button
                    type="button"
                    disabled={state.isSaving}
                    onClick={(e) => {
                      e.stopPropagation();
                      dispatch({ type: 'BACK_TO_OPTIONS' });
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] mb-1 hover:underline disabled:opacity-50"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Change method' : 'পদ্ধতি বদলান'}</span>
                  </button>
                )}
                <h3 className="text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
                  {isMultiRecord
                    ? state.mode === 'all'
                      ? isEn
                        ? 'Full Group Settle'
                        : 'সব একসাথে সেটেল'
                      : state.mode === 'amount'
                        ? isEn
                          ? 'Settle by Amount'
                          : 'টাকার পরিমাণ দিয়ে সেটেল'
                        : isEn
                          ? 'Settle Selected Records'
                          : 'নির্বাচিত রেকর্ড সেটেল'
                    : isStore
                      ? isEn
                        ? 'Settle Store Credit'
                        : 'বাকিতে ক্রয় সেটেল করুন'
                      : isEn
                        ? 'Settle Loan Expense'
                        : 'ঋণের খরচ সেটেল করুন'}
                </h3>
                <p className="text-xs text-[#7A8190] dark:text-[#9CA3AF] truncate">
                  {partyName}
                  {!isMultiRecord && singleTx
                    ? ` · ${getCategoryLabel(singleTx.expenseCategory || 'others', lang, customCategories)}${
                        resolveDisplayNote(singleTx, lang, customCategories)
                          ? ` · ${resolveDisplayNote(singleTx, lang, customCategories)}`
                          : ''
                      }`
                    : isEn
                      ? ` · ${targetRecords.length} records`
                      : ` · ${formatDigits(targetRecords.length, lang)}টি রেকর্ড`}
                </p>
              </div>
              <button
                type="button"
                disabled={state.isSaving}
                onClick={closeSafely}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 disabled:opacity-40"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Single record summary + inputs */}
            {!isMultiRecord && singleTx && (
              <>
                <div className="wallet-receipt-card bg-[#F6F6F8] dark:bg-[#121018] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#7A8190] dark:text-[#9CA3AF]">
                      {isEn ? 'Remaining to settle' : 'বাকি পরিশোধযোগ্য'}
                    </span>
                    <span className="text-lg font-extrabold text-[#E8590C] dark:text-[#FB923C] tabular-nums">
                      {formatTaka(singleRemaining, { lang })}
                    </span>
                  </div>
                  {singleExtraCash > 0 && (
                    <>
                      <div className="wallet-receipt-divider" />
                      <div className="flex items-center justify-between text-[11px] text-[#7A8190] dark:text-[#9CA3AF] tabular-nums">
                        <span>
                          {isEn ? 'Expense portion' : 'খরচের অংশ'}:{' '}
                          {formatTaka(singleExpPortion, { lang })}
                        </span>
                        <span>
                          {isEn ? 'Extra cash' : 'অতিরিক্ত নগদ'}:{' '}
                          {formatTaka(singleExtraCash, { lang })}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                      {isEn ? 'Settle Amount (৳)' : 'পরিশোধের পরিমাণ (৳)'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoFocus
                      value={singleAmountStr}
                      onChange={(e) => {
                        setSingleAmountStr(e.target.value);
                        if (state.error) dispatch({ type: 'SAVE_ERROR', error: '' });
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
              </>
            )}

            {/* Multi-record mode === 'all' summary */}
            {isMultiRecord && state.mode === 'all' && (
              <div className="rounded-xl bg-[#FDE7F1]/60 dark:bg-[#E2136E]/15 border border-[#E2136E]/25 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-xs font-bold text-[#B80F5A] dark:text-[#FF8EC3]">
                  {isEn
                    ? `Settling all ${targetRecords.length} records`
                    : `মোট ${formatDigits(targetRecords.length, lang)}টি রেকর্ড সেটেল হবে`}
                </span>
                <span className="text-lg font-extrabold text-[#E2136E] dark:text-[#FF4D94] tabular-nums">
                  {formatTaka(totalRemaining, { lang })}
                </span>
              </div>
            )}

            {/* Multi-record mode === 'amount' */}
            {isMultiRecord && state.mode === 'amount' && (
              <div className="rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] p-3.5 space-y-3">
                <div className="flex items-end justify-between gap-2">
                  <div className="flex-1">
                    <label className="block text-xs font-bold text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                      {isEn ? 'Amount Paying (৳)' : 'কত টাকা দিচ্ছেন (৳)'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoFocus
                      value={batchAmountStr}
                      onChange={(e) => {
                        setBatchAmountStr(e.target.value);
                        setHasEditedAllocations(false);
                        if (state.error) dispatch({ type: 'SAVE_ERROR', error: '' });
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOrder((o) => (o === 'fifo' ? 'lifo' : 'fifo'));
                      setHasEditedAllocations(false);
                    }}
                    className="min-h-[44px] px-3 rounded-xl border border-[#ECECF1] dark:border-[#2A2536] bg-white dark:bg-[#1C1923] text-xs font-bold text-[#7C5CFC] dark:text-[#A78BFA] whitespace-nowrap"
                  >
                    {order === 'fifo'
                      ? isEn
                        ? 'Order: Oldest First'
                        : 'আগেরটা আগে'
                      : isEn
                        ? 'Order: Newest First'
                        : 'নতুনটা আগে'}
                  </button>
                </div>

                {livePreviewSentence && (
                  <p className="text-xs font-semibold text-[#1FA971] dark:text-[#34D399] bg-[#E8F8F1] dark:bg-[#1FA971]/15 rounded-lg px-2.5 py-2 leading-relaxed tabular-nums">
                    {livePreviewSentence}
                  </p>
                )}

                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {autoPlan.allocations.map((a) => {
                    const catLabel = getCategoryLabel(
                      a.tx.expenseCategory || 'others',
                      lang,
                      customCategories
                    );
                    const noteText = resolveDisplayNote(a.tx, lang, customCategories, catLabel);
                    return (
                      <div
                        key={a.debtTxId}
                        className="flex items-center justify-between gap-2 text-xs bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] rounded-xl px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                            {formatShortBengaliDate(a.tx.date, lang)} · {noteText}
                          </p>
                          <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF] tabular-nums">
                            {isEn ? 'Remaining' : 'বাকি'}: {formatTaka(a.prevRemaining, { lang })}
                          </p>
                        </div>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={
                            hasEditedAllocations
                              ? customAllocOverrides[a.debtTxId] ?? String(a.allocateAmount)
                              : String(a.allocateAmount)
                          }
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            if (!hasEditedAllocations) {
                              const seed: Record<string, string> = {};
                              for (const row of autoPlan.allocations) {
                                seed[row.debtTxId] =
                                  row.debtTxId === a.debtTxId
                                    ? nextVal
                                    : String(row.allocateAmount);
                              }
                              setCustomAllocOverrides(seed);
                              setHasEditedAllocations(true);
                            } else {
                              setCustomAllocOverrides((prev) => ({
                                ...prev,
                                [a.debtTxId]: nextVal,
                              }));
                            }
                            if (state.error) dispatch({ type: 'SAVE_ERROR', error: '' });
                          }}
                          className="w-24 min-h-[36px] px-2 rounded-lg bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-right font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums"
                          aria-label={isEn ? 'Allocated amount' : 'ভাগ করা পরিমাণ'}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Multi-record mode === 'select' */}
            {isMultiRecord && state.mode === 'select' && (
              <div className="rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] p-3 space-y-2 max-h-52 overflow-y-auto">
                {targetRecords.map((r) => {
                  const rem = getCreditRemaining(r);
                  const checked = Boolean(selectedIds[r.id]);
                  const catLabel = getCategoryLabel(
                    r.expenseCategory || 'others',
                    lang,
                    customCategories
                  );
                  const noteText = resolveDisplayNote(r, lang, customCategories, catLabel);
                  return (
                    <div
                      key={r.id}
                      className={`flex items-center justify-between gap-2 text-xs rounded-xl px-2.5 py-2 border transition-colors ${
                        checked
                          ? 'bg-white dark:bg-[#1C1923] border-[#E2136E]/50'
                          : 'bg-white/60 dark:bg-[#1C1923]/60 border-[#ECECF1] dark:border-[#2A2536]'
                      }`}
                    >
                      <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextChecked = e.target.checked;
                            setSelectedIds((prev) => ({ ...prev, [r.id]: nextChecked }));
                            if (state.error) dispatch({ type: 'SAVE_ERROR', error: '' });
                          }}
                          className="w-4 h-4 accent-[#E2136E] rounded shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                            {formatShortBengaliDate(r.date, lang)} · {noteText}
                          </p>
                          <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF] tabular-nums">
                            {isEn ? 'Remaining' : 'বাকি'}: {formatTaka(rem, { lang })}
                          </p>
                        </div>
                      </label>
                      {checked && (
                        <input
                          type="text"
                          inputMode="decimal"
                          value={selectedAmounts[r.id] ?? String(rem)}
                          onChange={(e) => {
                            setSelectedAmounts((prev) => ({
                              ...prev,
                              [r.id]: e.target.value,
                            }));
                            if (state.error) dispatch({ type: 'SAVE_ERROR', error: '' });
                          }}
                          className="w-24 min-h-[36px] px-2 rounded-lg bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-right font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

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

            {isMultiRecord && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                    {isEn ? 'Settle Date' : 'সেটেল তারিখ'}
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
                  />
                </div>
                <div className="rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] px-3 py-2 flex flex-col justify-center">
                  <span className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF]">
                    {isEn ? 'Total Paying' : 'মোট পরিশোধ'}
                  </span>
                  <span className="text-base font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums">
                    {formatTaka(computedMultiTotalPay, { lang })}
                  </span>
                </div>
              </div>
            )}

            {!isMultiRecord && clampedSingleAmt > 0 && singleTx && (
              <div className="text-xs rounded-xl bg-[#FDE7F1]/50 dark:bg-[#E2136E]/10 border border-[#E2136E]/20 px-3 py-2.5 space-y-1 text-[#1F2430] dark:text-[#F1EEF5] tabular-nums">
                {singleExpPreview > 0 && (
                  <p>
                    {isStore
                      ? isEn
                        ? `• Records ${formatTaka(singleExpPreview, { lang })} as “${getCategoryLabel(singleTx.expenseCategory || 'others', lang, customCategories)}” expense (Buy on Credit) on ${date}.`
                        : `• “${getCategoryLabel(singleTx.expenseCategory || 'others', lang, customCategories)}” ক্যাটাগরিতে ${formatTaka(singleExpPreview, { lang })} খরচ যুক্ত হবে (বাকিতে ক্রয়)।`
                      : isEn
                        ? `• Records ${formatTaka(singleExpPreview, { lang })} as “${getCategoryLabel(singleTx.expenseCategory || 'others', lang, customCategories)}” expense (Loan Repaid) on ${date}.`
                        : `• “${getCategoryLabel(singleTx.expenseCategory || 'others', lang, customCategories)}” ক্যাটাগরিতে ${formatTaka(singleExpPreview, { lang })} খরচ যুক্ত হবে (ঋণ পরিশোধ)।`}
                  </p>
                )}
                {singleExtraPreview > 0 && (
                  <p>
                    {isEn
                      ? `• Returns ${formatTaka(singleExtraPreview, { lang })} of extra borrowed cash (deducted from account, no expense entry created).`
                      : `• বাকি ${formatTaka(singleExtraPreview, { lang })} অতিরিক্ত নগদ ফেরত হিসেবে শুধু অ্যাকাউন্ট থেকে কমবে।`}
                  </p>
                )}
              </div>
            )}

            {state.error && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400" role="alert">
                {state.error}
              </p>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={state.isSaving}
                onClick={closeSafely}
                className="flex-1 wallet-btn-secondary text-sm disabled:opacity-50"
              >
                {isEn ? 'Cancel' : 'বাতিল'}
              </button>
              <button
                type="submit"
                disabled={state.isSaving}
                className="flex-[2] wallet-btn-primary text-sm flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Receipt className="w-4 h-4" />
                <span>
                  {state.isSaving
                    ? isEn
                      ? 'Saving...'
                      : 'সেভ হচ্ছে...'
                    : isEn
                      ? 'Confirm Settle'
                      : 'সেটেল নিশ্চিত করুন'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
