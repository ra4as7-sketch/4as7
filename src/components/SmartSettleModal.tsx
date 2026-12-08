import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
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
  formatShortBengaliDate,
  formatTaka,
  getAccountLabel,
  getCategoryLabel,
  getTodayISO,
  parseNumericInput,
} from '../utils/bengali';
import {
  computeSmartAllocation,
  getCreditKind,
  getCreditRemaining,
  roundMoney,
  SettlementReceiptSummary,
  sortOpenCreditRecords,
} from '../utils/creditRecords';
import { useDialogBackAndCooldown } from '../utils/dialogBackStack';
import { AccountSelector } from './AccountSelector';

export type SmartSettleMode = 'all' | 'amount' | 'select';

interface SettlementReceiptViewProps {
  receipt: SettlementReceiptSummary;
  customCategories: CustomCategory[];
  lang: Language;
  onClose: () => void;
}

export const SettlementReceiptView: React.FC<SettlementReceiptViewProps> = ({
  receipt,
  customCategories,
  lang,
  onClose,
}) => {
  const isEn = lang === 'en';
  return (
    <div className="space-y-4 py-1 animate-wallet-success">
      <div className="text-center space-y-1.5">
        <div className="mx-auto w-14 h-14 rounded-full bg-[#E8F8F1] dark:bg-[#1FA971]/20 flex items-center justify-center text-[#1FA971]">
          <CheckCircle2 className="w-8 h-8 stroke-[2.2]" />
        </div>
        <h3 className="text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
          {isEn ? 'Settlement Receipt' : 'পরিশোধের রসিদ'}
        </h3>
        <p className="text-xs text-[#7A8190] dark:text-[#9CA3AF]">
          {receipt.partyName} · {getAccountLabel(receipt.account, lang)} ·{' '}
          {formatShortBengaliDate(receipt.date, lang)}
        </p>
      </div>

      <div className="wallet-receipt-card bg-[#F6F6F8] dark:bg-[#121018] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#7A8190] dark:text-[#9CA3AF]">
            {isEn ? 'Total Paid' : 'মোট পরিশোধ'}
          </span>
          <span className="text-2xl font-extrabold text-[#1FA971] dark:text-[#34D399] tabular-nums">
            {formatTaka(receipt.totalPaid, { lang })}
          </span>
        </div>

        <div className="wallet-receipt-divider" />

        <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
          {receipt.items.map((item) => {
            const catLabel = getCategoryLabel(item.category, lang, customCategories);
            return (
              <div
                key={item.debtTxId}
                className="flex items-center justify-between gap-2 text-xs bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] rounded-xl px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                    {formatShortBengaliDate(item.date, lang)} · {item.note || catLabel}
                  </p>
                  <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF] tabular-nums">
                    {isEn ? 'Was' : 'ছিল'} {formatTaka(item.prevRemaining, { lang })} →{' '}
                    {item.settledFull ? (
                      <span className="text-[#1FA971] dark:text-[#34D399] font-bold">
                        {isEn ? 'Settled' : 'সেটেল হয়েছে'}
                      </span>
                    ) : (
                      <span className="text-[#E8590C] dark:text-[#FB923C] font-bold">
                        {isEn ? 'Remaining' : 'বাকি'}{' '}
                        {formatTaka(item.newRemaining, { lang })}
                      </span>
                    )}
                  </p>
                </div>
                <span className="font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums shrink-0">
                  {formatTaka(item.paidAmount, { lang })}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <button type="button" onClick={onClose} className="w-full wallet-btn-primary text-sm">
        {isEn ? 'Done' : 'ঠিক আছে'}
      </button>
    </div>
  );
};

interface SettlementReceiptModalProps {
  receipt: SettlementReceiptSummary | null;
  customCategories?: CustomCategory[];
  lang: Language;
  onClose: () => void;
}

export const SettlementReceiptModal: React.FC<SettlementReceiptModalProps> = ({
  receipt,
  customCategories = [],
  lang,
  onClose,
}) => {
  useDialogBackAndCooldown(Boolean(receipt), onClose, true);
  if (!receipt) return null;
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          e.stopPropagation();
          onClose();
        }
      }}
      className="fixed modal-above-nav z-[70] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'en' ? 'Settlement Receipt' : 'পরিশোধের রসিদ'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
        <SettlementReceiptView
          receipt={receipt}
          customCategories={customCategories}
          lang={lang}
          onClose={onClose}
        />
      </div>
    </div>
  );
};

interface SmartSettleModalProps {
  isOpen: boolean;
  party: Friend | null;
  openRecords: DebtTransaction[];
  customCategories?: CustomCategory[];
  balances: Record<AccountId, number>;
  defaultAccount: CashAccountId;
  lang: Language;
  initialMode?: SmartSettleMode;
  onClose: () => void;
  onConfirmBatch: (params: {
    allocations: { debtTxId: string; amount: number }[];
    account: CashAccountId;
    date: string;
  }) => SettlementReceiptSummary | null;
}

export const SmartSettleModal: React.FC<SmartSettleModalProps> = ({
  isOpen,
  party,
  openRecords,
  customCategories = [],
  balances,
  defaultAccount,
  lang,
  initialMode = 'all',
  onClose,
  onConfirmBatch,
}) => {
  const isEn = lang === 'en';
  const sortedOpen = useMemo(() => sortOpenCreditRecords(openRecords, 'fifo'), [openRecords]);
  const totalRemaining = useMemo(
    () => roundMoney(sortedOpen.reduce((s, r) => s + getCreditRemaining(r), 0)),
    [sortedOpen]
  );

  const [mode, setMode] = useState<SmartSettleMode>(initialMode);
  const [account, setAccount] = useState<CashAccountId>(defaultAccount || 'cash');
  const [date, setDate] = useState<string>(getTodayISO());
  const [amountInput, setAmountInput] = useState<string>('');
  const [order, setOrder] = useState<'fifo' | 'lifo'>('fifo');
  const [customAllocOverrides, setCustomAllocOverrides] = useState<Record<string, string>>({});
  const [hasEditedAllocations, setHasEditedAllocations] = useState(false);

  // Mode 3 ("select")
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [selectedAmounts, setSelectedAmounts] = useState<Record<string, string>>({});

  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const wasOpenRef = useRef(false);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        setMode(initialMode);
        setAccount(defaultAccount || 'cash');
        setDate(getTodayISO());
        setAmountInput('');
        setOrder('fifo');
        setCustomAllocOverrides({});
        setHasEditedAllocations(false);
        setSelectedIds({});
        setSelectedAmounts({});
        setError('');
      }
      return;
    }

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      setMode(initialMode);
      setAccount(defaultAccount || 'cash');
      setDate(getTodayISO());
      setAmountInput(totalRemaining > 0 ? String(totalRemaining) : '');
      setOrder('fifo');
      setCustomAllocOverrides({});
      setHasEditedAllocations(false);
      const selInit: Record<string, boolean> = {};
      const amtInit: Record<string, string> = {};
      sortedOpen.forEach((r, idx) => {
        selInit[r.id] = idx === 0;
        amtInit[r.id] = String(getCreditRemaining(r));
      });
      setSelectedIds(selInit);
      setSelectedAmounts(amtInit);
      setError('');
    }
  }, [isOpen, initialMode, defaultAccount, totalRemaining, sortedOpen]);

  const parsedMode2Amount = parseNumericInput(amountInput);

  const autoPlan = useMemo(() => {
    const validAmt =
      Number.isFinite(parsedMode2Amount) && parsedMode2Amount > 0 ? parsedMode2Amount : 0;
    return computeSmartAllocation(sortedOpen, validAmt, order);
  }, [sortedOpen, parsedMode2Amount, order]);

  useEffect(() => {
    if (mode !== 'amount' || hasEditedAllocations) return;
    const nextMap: Record<string, string> = {};
    for (const item of autoPlan.allocations) {
      nextMap[item.debtTxId] = item.allocateAmount > 0 ? String(item.allocateAmount) : '0';
    }
    setCustomAllocOverrides(nextMap);
  }, [mode, hasEditedAllocations, autoPlan]);

  const shouldRender = Boolean(isOpen && party && sortedOpen.length > 0);
  useDialogBackAndCooldown(
    shouldRender,
    () => {
      if (!isSubmittingRef.current) onClose();
    },
    !isSubmitting
  );

  if (!shouldRender || !party) return null;

  const isStore =
    party.partyType === 'store' ||
    sortedOpen.some((tx) => getCreditKind(tx) === 'store_credit');

  const computedTotalPay = (() => {
    if (mode === 'all') return totalRemaining;
    if (mode === 'amount') {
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
    // mode === 'select'
    return roundMoney(
      sortedOpen.reduce((s, r) => {
        if (!selectedIds[r.id]) return s;
        const v = parseNumericInput(selectedAmounts[r.id] || '0');
        return s + (Number.isFinite(v) && v > 0 ? v : 0);
      }, 0)
    );
  })();

  const exceedsBalance = computedTotalPay > 0 && computedTotalPay > balances[account];

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;

    if (!date) {
      setError(isEn ? 'Select a settle date' : 'সেটেল তারিখ নির্বাচন করুন');
      return;
    }

    let finalAllocations: { debtTxId: string; amount: number }[] = [];

    if (mode === 'all') {
      finalAllocations = sortedOpen.map((r) => ({
        debtTxId: r.id,
        amount: getCreditRemaining(r),
      }));
    } else if (mode === 'amount') {
      if (!Number.isFinite(parsedMode2Amount) || parsedMode2Amount <= 0) {
        setError(isEn ? 'Enter a valid positive amount' : 'সঠিক ধনাত্মক টাকার পরিমাণ লিখুন');
        return;
      }
      if (parsedMode2Amount > totalRemaining + 0.001) {
        setError(
          isEn
            ? `Amount cannot exceed total remaining ${formatTaka(totalRemaining, { lang })}`
            : `মোট বাকি ${formatTaka(totalRemaining, { lang })}-এর বেশি পরিশোধ করা যাবে না`
        );
        return;
      }

      const targetTotal = Math.min(totalRemaining, roundMoney(parsedMode2Amount));
      if (hasEditedAllocations) {
        let sum = 0;
        const picked: { debtTxId: string; amount: number }[] = [];
        for (const item of autoPlan.allocations) {
          const val = parseNumericInput(customAllocOverrides[item.debtTxId] || '0');
          const clean = Number.isFinite(val) ? roundMoney(val) : 0;
          if (clean < 0) {
            setError(isEn ? 'Amounts cannot be negative' : 'টাকার পরিমাণ ঋণাত্মক হতে পারবে না');
            return;
          }
          if (clean > item.prevRemaining + 0.001) {
            setError(
              isEn
                ? `Amount for a record exceeds its remaining ${formatTaka(item.prevRemaining, { lang })}`
                : `একটি রেকর্ডের পরিমাণ তার বাকি ${formatTaka(item.prevRemaining, { lang })}-এর বেশি হয়েছে`
            );
            return;
          }
          if (clean > 0) {
            picked.push({ debtTxId: item.debtTxId, amount: Math.min(item.prevRemaining, clean) });
            sum = roundMoney(sum + Math.min(item.prevRemaining, clean));
          }
        }
        if (Math.abs(sum - targetTotal) > 0.02) {
          setError(
            isEn
              ? `Split sum (${formatTaka(sum, { lang })}) must equal entered amount (${formatTaka(targetTotal, { lang })})`
              : `ভাগের যোগফল (${formatTaka(sum, { lang })}) মোট পরিশোধ (${formatTaka(targetTotal, { lang })})-এর সমান হতে হবে`
          );
          return;
        }
        finalAllocations = picked;
      } else {
        finalAllocations = autoPlan.allocations
          .filter((a) => a.allocateAmount > 0)
          .map((a) => ({ debtTxId: a.debtTxId, amount: a.allocateAmount }));
      }
    } else {
      // mode === 'select'
      const picked: { debtTxId: string; amount: number }[] = [];
      for (const r of sortedOpen) {
        if (!selectedIds[r.id]) continue;
        const rem = getCreditRemaining(r);
        const val = parseNumericInput(selectedAmounts[r.id] || '0');
        if (!Number.isFinite(val) || val <= 0) {
          setError(
            isEn
              ? 'Enter positive amounts for all checked records'
              : 'নির্বাচিত প্রতিটি রেকর্ডের জন্য সঠিক টাকার পরিমাণ লিখুন'
          );
          return;
        }
        if (val > rem + 0.001) {
          setError(
            isEn
              ? `Cannot pay more than ${formatTaka(rem, { lang })} for a selected record`
              : `একটি রেকর্ডে বাকি ${formatTaka(rem, { lang })}-এর বেশি দেওয়া যাবে না`
          );
          return;
        }
        picked.push({ debtTxId: r.id, amount: Math.min(rem, roundMoney(val)) });
      }
      if (picked.length === 0) {
        setError(
          isEn ? 'Select at least one record' : 'অন্তত একটি রেকর্ড নির্বাচন করুন'
        );
        return;
      }
      finalAllocations = picked;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setError('');

    try {
      const res = onConfirmBatch({
        allocations: finalAllocations,
        account,
        date,
      });
      if (!res) {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        setError(
          isEn
            ? 'Unable to save settlement. Please check the amounts and try again.'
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

  const livePreviewSentence = (() => {
    if (mode !== 'amount' || !Number.isFinite(parsedMode2Amount) || parsedMode2Amount <= 0) {
      return '';
    }
    const parts = autoPlan.allocations
      .map((a) => {
        const rawAmt = hasEditedAllocations
          ? parseNumericInput(customAllocOverrides[a.debtTxId] || '0')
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

    const paidTotal = hasEditedAllocations
      ? roundMoney(
          autoPlan.allocations.reduce((s, a) => {
            const v = parseNumericInput(customAllocOverrides[a.debtTxId] || '0');
            return s + (Number.isFinite(v) && v > 0 ? v : 0);
          }, 0)
        )
      : autoPlan.totalAllocated;
    const leftover = Math.max(0, roundMoney(totalRemaining - paidTotal));
    const remSuffix = isEn
      ? `remaining ${formatTaka(leftover, { lang })}`
      : `বাকি ${formatTaka(leftover, { lang })}`;
    return parts.length > 0 ? `${parts.join(', ')}, ${remSuffix}` : '';
  })();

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
      aria-label={isEn ? 'How would you like to settle?' : 'কীভাবে সেটেল করবেন?'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />

        <form onSubmit={handleConfirm} className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#E2136E] dark:text-[#FF4D94]">
                  {isStore ? <Store className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                  <span>
                    {party.name} ·{' '}
                    {isEn
                      ? `${sortedOpen.length} open records`
                      : `${sortedOpen.length}টি বাকি রেকর্ড`}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5] mt-0.5">
                  {isEn ? 'How would you like to settle?' : 'কীভাবে সেটেল করবেন?'}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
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

            {/* Mode selector */}
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode('all');
                  setError('');
                }}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  mode === 'all'
                    ? 'bg-[#FDE7F1]/70 dark:bg-[#E2136E]/15 border-[#E2136E] text-[#1F2430] dark:text-[#F1EEF5]'
                    : 'bg-[#F6F6F8] dark:bg-[#121018] border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-extrabold">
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
                onClick={() => {
                  setMode('amount');
                  setError('');
                }}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  mode === 'amount'
                    ? 'bg-[#FDE7F1]/70 dark:bg-[#E2136E]/15 border-[#E2136E] text-[#1F2430] dark:text-[#F1EEF5]'
                    : 'bg-[#F6F6F8] dark:bg-[#121018] border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <ArrowDownUp className="w-4 h-4 text-[#7C5CFC]" />
                  <span>
                    {isEn
                      ? 'By Amount (Oldest First)'
                      : 'টাকার পরিমাণ দিয়ে (আগেরটা আগে)'}
                  </span>
                </div>
                <p className="text-[11px] text-[#7A8190] dark:text-[#9CA3AF] mt-1 pl-6">
                  {isEn
                    ? 'Enter a custom amount to distribute across records (editable split).'
                    : 'নির্দিষ্ট টাকা দিলে আগের বা নতুন রেকর্ড অনুযায়ী ভাগ হয়ে যাবে (সম্পাদনাযোগ্য)।'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('select');
                  setError('');
                }}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  mode === 'select'
                    ? 'bg-[#FDE7F1]/70 dark:bg-[#E2136E]/15 border-[#E2136E] text-[#1F2430] dark:text-[#F1EEF5]'
                    : 'bg-[#F6F6F8] dark:bg-[#121018] border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold">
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

            {/* Mode 2 controls */}
            {mode === 'amount' && (
              <div className="rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] p-3.5 space-y-3">
                <div className="flex items-end justify-between gap-2">
                  <div className="flex-1">
                    <label className="block text-xs font-bold text-[#7A8190] dark:text-[#9CA3AF] mb-1">
                      {isEn ? 'Amount Paying (৳)' : 'কত টাকা দিচ্ছেন (৳)'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={amountInput}
                      onChange={(e) => {
                        setAmountInput(e.target.value);
                        setHasEditedAllocations(false);
                        setError('');
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOrder((o) => (o === 'fifo' ? 'lifo' : 'fifo'));
                      setHasEditedAllocations(false);
                      setError('');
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

                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {autoPlan.allocations.map((a) => {
                    const catLabel = getCategoryLabel(
                      a.tx.expenseCategory || 'others',
                      lang,
                      customCategories
                    );
                    return (
                      <div
                        key={a.debtTxId}
                        className="flex items-center justify-between gap-2 text-xs bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] rounded-xl px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                            {formatShortBengaliDate(a.tx.date, lang)} · {a.tx.note || catLabel}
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
                              ? customAllocOverrides[a.debtTxId] ?? '0'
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
                            setError('');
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

            {/* Mode 3 controls */}
            {mode === 'select' && (
              <div className="rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] p-3 space-y-2 max-h-56 overflow-y-auto">
                {sortedOpen.map((r) => {
                  const rem = getCreditRemaining(r);
                  const checked = Boolean(selectedIds[r.id]);
                  const catLabel = getCategoryLabel(
                    r.expenseCategory || 'others',
                    lang,
                    customCategories
                  );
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
                            setError('');
                          }}
                          className="w-4 h-4 accent-[#E2136E] rounded shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                            {formatShortBengaliDate(r.date, lang)} · {r.note || catLabel}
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
                            setError('');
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
                  {formatTaka(computedTotalPay, { lang })}
                </span>
              </div>
            </div>

            {error && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400" role="alert">
                {error}
              </p>
            )}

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
                className="flex-[2] wallet-btn-primary text-sm flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Receipt className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? isEn
                      ? 'Saving...'
                      : 'সংরক্ষণ হচ্ছে...'
                    : isEn
                      ? 'Confirm Settle'
                      : 'সেটেল নিশ্চিত করুন'}
                </span>
              </button>
            </div>
          </form>
      </div>
    </div>
  );
};
