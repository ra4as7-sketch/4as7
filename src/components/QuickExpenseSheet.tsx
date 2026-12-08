import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Store,
  X,
} from 'lucide-react';
import {
  AccountId,
  CashAccountId,
  CategoryGroupId,
  CustomCategory,
  ExpenseCategory,
  ExpenseEntry,
  ExpensePaymentSource,
  Friend,
  Language,
} from '../types';
import {
  CASH_ACCOUNTS,
  formatDigits,
  formatTaka,
  getAccountLabel,
  getCategoryLabel,
  getTodayISO,
  normalizeCategoryId,
  parseNumericInput,
} from '../utils/bengali';
import { markDialogClosed } from '../utils/dialogBackStack';
import { AccountSelector } from './AccountSelector';
import { CategoryPicker } from './CategoryPicker';
import { CategoryIcon } from './CategoryIcon';

interface QuickExpenseSheetProps {
  isOpen: boolean;
  lang: Language;
  defaultAccount: CashAccountId;
  balances: Record<AccountId, number>;
  friends?: Friend[];
  bazarShopNames?: string[];
  customCategories?: CustomCategory[];
  onCreateCustomCategory?: (input: {
    nameBn: string;
    nameEn: string;
    groupId: CategoryGroupId;
  }) => string;
  onClose: () => void;
  onSave: (
    entry: Omit<ExpenseEntry, 'id' | 'createdAt' | 'account'> & {
      account: ExpensePaymentSource;
    },
    editId?: string,
    options?: {
      loanFriendId?: string;
      loanFriendName?: string;
      loanAmount?: number;
      extraCashAccount?: CashAccountId;
      saveAsTemplate?: boolean;
      storeId?: string;
      storeName?: string;
      dueDate?: string;
      creditPaymentAccount?: CashAccountId;
      creditImmediatePaidAmount?: number;
    }
  ) => void;
  initialEntry?: ExpenseEntry | null;
  quickMode?: boolean;
}

export const QuickExpenseSheet: React.FC<QuickExpenseSheetProps> = ({
  isOpen,
  lang,
  defaultAccount,
  balances,
  friends = [],
  bazarShopNames = [],
  customCategories = [],
  onCreateCustomCategory,
  onClose,
  onSave,
  initialEntry,
  quickMode = false,
}) => {
  const isEn = lang === 'en';
  const [amountStr, setAmountStr] = useState('');
  const [loanAmountStr, setLoanAmountStr] = useState('');
  const [loanAmountEdited, setLoanAmountEdited] = useState(false);
  const [extraCashAccount, setExtraCashAccount] = useState<CashAccountId>(defaultAccount || 'cash');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [account, setAccount] = useState<ExpensePaymentSource>(defaultAccount);
  const [loanFriendId, setLoanFriendId] = useState<string>('');
  const [loanFriendName, setLoanFriendName] = useState<string>('');
  const [storeName, setStoreName] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');
  const [creditPaymentSource, setCreditPaymentSource] = useState<'none' | CashAccountId>('none');
  const [creditImmediatePaidStr, setCreditImmediatePaidStr] = useState<string>('');
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState('');
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [showDetails, setShowDetails] = useState(!quickMode);
  const [error, setError] = useState('');
  const [savedSummary, setSavedSummary] = useState<{
    amount: number;
    category: ExpenseCategory;
    account: ExpensePaymentSource;
    date: string;
    note: string;
    partyName?: string;
    creditPaymentAccount?: CashAccountId;
    creditImmediatePaid?: number;
    creditRemaining?: number;
  } | null>(null);

  const personFriends = useMemo(
    () => friends.filter((f) => f.partyType !== 'store'),
    [friends]
  );

  const storeSuggestions = useMemo(() => {
    const map = new Map<string, { name: string; id?: string }>();
    for (const f of friends) {
      if (f.partyType === 'store') {
        const clean = f.name.trim();
        if (clean) map.set(clean.toLowerCase(), { name: clean, id: f.id });
      }
    }
    for (const shop of bazarShopNames) {
      const clean = shop.trim();
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), { name: clean });
      }
    }
    return Array.from(map.values());
  }, [friends, bazarShopNames]);

  const filteredStoreSuggestions = useMemo(() => {
    const q = storeName.trim().toLowerCase();
    if (!q) return storeSuggestions.slice(0, 8);
    return storeSuggestions
      .filter((s) => s.name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [storeSuggestions, storeName]);

  useEffect(() => {
    if (!isOpen) return;
    setSavedSummary(null);
    if (initialEntry) {
      setAmountStr(String(initialEntry.amount));
      setLoanAmountStr(String(initialEntry.amount));
      setLoanAmountEdited(false);
      setExtraCashAccount(
        initialEntry.account !== 'loan' ? initialEntry.account : defaultAccount || 'cash'
      );
      setCategory(normalizeCategoryId(initialEntry.category));
      setAccount(initialEntry.account || defaultAccount);
      setLoanFriendId(personFriends[0]?.id || '__new__');
      setLoanFriendName('');
      setStoreName('');
      setDueDate('');
      setCreditPaymentSource('none');
      setCreditImmediatePaidStr('');
      setDate(initialEntry.date);
      setNote(initialEntry.note);
      setSaveAsTemplate(false);
      setShowDetails(true);
    } else {
      setAmountStr('');
      setLoanAmountStr('');
      setLoanAmountEdited(false);
      setExtraCashAccount(defaultAccount || 'cash');
      setCategory('food');
      setAccount(defaultAccount);
      setLoanFriendId(personFriends.length > 0 ? personFriends[0].id : '__new__');
      setLoanFriendName('');
      setStoreName('');
      setDueDate('');
      setCreditPaymentSource('none');
      setCreditImmediatePaidStr('');
      setDate(getTodayISO());
      setNote('');
      setSaveAsTemplate(false);
      setShowDetails(!quickMode);
    }
    setError('');
  }, [isOpen, initialEntry, quickMode, defaultAccount, personFriends]);

  useEffect(() => {
    if (!isOpen) {
      markDialogClosed();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const parsedAmount = parseNumericInput(amountStr);
  const parsedLoanAmount = loanAmountStr.trim() === '' ? parsedAmount : parseNumericInput(loanAmountStr);
  const extraCashAmount =
    account === 'loan' &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    Number.isFinite(parsedLoanAmount) &&
    parsedLoanAmount > parsedAmount
      ? Math.round((parsedLoanAmount - parsedAmount) * 100) / 100
      : 0;

  const isSpecialCreditOrLoan = account === 'loan' || account === 'credit';

  const effectiveBalance =
    !isSpecialCreditOrLoan &&
    initialEntry &&
    initialEntry.account === account
      ? balances[account] + initialEntry.amount
      : !isSpecialCreditOrLoan
        ? balances[account]
        : 0;

  const exceedsAccountBalance =
    !isSpecialCreditOrLoan &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    parsedAmount > effectiveBalance;

  const parsedCreditImmediate =
    account === 'credit' && creditPaymentSource !== 'none'
      ? parseNumericInput(creditImmediatePaidStr)
      : 0;
  const validCreditImmediate =
    account === 'credit' &&
    creditPaymentSource !== 'none' &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    Number.isFinite(parsedCreditImmediate) &&
    parsedCreditImmediate > 0
      ? Math.min(Math.round(parsedAmount * 100) / 100, Math.round(parsedCreditImmediate * 100) / 100)
      : 0;
  const creditRemainingPreview =
    account === 'credit' && Number.isFinite(parsedAmount) && parsedAmount > 0
      ? Math.max(0, Math.round((Math.round(parsedAmount * 100) / 100 - validCreditImmediate) * 100) / 100)
      : 0;
  const creditExceedsBalance =
    account === 'credit' &&
    creditPaymentSource !== 'none' &&
    validCreditImmediate > 0 &&
    validCreditImmediate > balances[creditPaymentSource];

  const isCreatingNewFriend =
    account === 'loan' && (personFriends.length === 0 || loanFriendId === '__new__');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError(
        isEn
          ? 'Please enter a valid positive amount'
          : 'সঠিক ধনাত্মক টাকার পরিমাণ লিখুন (শূন্যের বেশি)'
      );
      return;
    }
    if (!date) {
      setError(isEn ? 'Please select a date' : 'তারিখ নির্বাচন করুন');
      return;
    }
    if (account === 'credit') {
      if (!storeName.trim()) {
        setError(
          isEn
            ? 'Please enter the store name'
            : 'দোকানের নাম লিখুন'
        );
        return;
      }
      if (creditPaymentSource !== 'none') {
        if (!Number.isFinite(parsedCreditImmediate) || parsedCreditImmediate <= 0) {
          setError(
            isEn
              ? 'Enter the immediate payment amount, or select "No Immediate Payment"'
              : 'এখন প্রদেয় টাকার পরিমাণ লিখুন, অথবা "এখন পেমেন্ট নেই" বেছে নিন'
          );
          return;
        }
        if (parsedCreditImmediate > parsedAmount + 0.001) {
          setError(
            isEn
              ? 'Immediate payment cannot exceed purchase amount'
              : 'নগদ পেমেন্ট মোট ক্রয়ের চেয়ে বেশি হতে পারবে না'
          );
          return;
        }
      }
    }
    if (account === 'loan') {
      if (isCreatingNewFriend) {
        if (!loanFriendName.trim()) {
          setError(
            isEn
              ? 'Please enter who you borrowed from'
              : 'কার কাছ থেকে নিলেন তা লিখুন'
          );
          return;
        }
      } else if (!loanFriendId || !friends.some((f) => f.id === loanFriendId)) {
        setError(
          isEn
            ? 'Please select who you borrowed from'
            : 'কার কাছ থেকে নিলেন তা নির্বাচন করুন'
        );
        return;
      }

      if (!Number.isFinite(parsedLoanAmount) || parsedLoanAmount <= 0) {
        setError(isEn ? 'Enter a valid loan amount' : 'ধার নেওয়ার সঠিক পরিমাণ লিখুন');
        return;
      }
      if (parsedLoanAmount < parsedAmount) {
        setError(
          isEn
            ? 'Loan amount cannot be less than expense amount'
            : 'ধার নেওয়ার পরিমাণ খরচের চেয়ে কম হতে পারবে না'
        );
        return;
      }
    }

    const roundedExpense = Math.round(parsedAmount * 100) / 100;
    const roundedLoan =
      account === 'loan'
        ? Math.max(roundedExpense, Math.round(parsedLoanAmount * 100) / 100)
        : roundedExpense;
    const roundedImmediatePaid =
      account === 'credit' && creditPaymentSource !== 'none'
        ? Math.min(roundedExpense, Math.round(parsedCreditImmediate * 100) / 100)
        : 0;
    const creditPayAcc =
      account === 'credit' && creditPaymentSource !== 'none' && roundedImmediatePaid > 0
        ? creditPaymentSource
        : undefined;

    const normCat = normalizeCategoryId(category);
    const matchedStore =
      account === 'credit'
        ? friends.find(
            (f) => f.name.trim().toLowerCase() === storeName.trim().toLowerCase()
          )
        : undefined;

    onSave(
      {
        amount: roundedExpense,
        category: normCat,
        account,
        date,
        note: note.trim(),
      },
      initialEntry?.id,
      account === 'credit'
        ? {
            storeId: matchedStore?.id,
            storeName: storeName.trim(),
            dueDate: dueDate.trim() || undefined,
            ...(creditPayAcc
              ? {
                  creditPaymentAccount: creditPayAcc,
                  creditImmediatePaidAmount: roundedImmediatePaid,
                }
              : {}),
          }
        : account === 'loan'
          ? {
              ...(isCreatingNewFriend
                ? { loanFriendName: loanFriendName.trim() }
                : { loanFriendId }),
              loanAmount: roundedLoan,
              extraCashAccount: roundedLoan > roundedExpense ? extraCashAccount : undefined,
              dueDate: dueDate.trim() || undefined,
            }
          : !initialEntry && saveAsTemplate
            ? { saveAsTemplate: true }
            : undefined
    );

    if (initialEntry) {
      onClose();
    } else {
      const partyName =
        account === 'credit'
          ? storeName.trim()
          : account === 'loan'
            ? isCreatingNewFriend
              ? loanFriendName.trim()
              : friends.find((f) => f.id === loanFriendId)?.name
            : undefined;
      setSavedSummary({
        amount: roundedExpense,
        category: normCat,
        account,
        date,
        note: note.trim(),
        partyName,
        creditPaymentAccount: creditPayAcc,
        creditImmediatePaid: creditPayAcc ? roundedImmediatePaid : undefined,
        creditRemaining:
          account === 'credit'
            ? Math.max(0, Math.round((roundedExpense - roundedImmediatePaid) * 100) / 100)
            : undefined,
      });
    }
  };

  const title = initialEntry
    ? isEn
      ? 'Edit Expense'
      : 'খরচ সম্পাদনা করুন'
    : quickMode
      ? isEn
        ? 'Quick Add Expense'
        : 'দ্রুত খরচ যোগ'
      : isEn
        ? 'Add Expense'
        : 'নতুন খরচ লিখুন';

  const normInitCat = initialEntry ? normalizeCategoryId(initialEntry.category) : '';
  const isLockedSpecialCategory = Boolean(
    initialEntry &&
      (normInitCat === 'debt_repayment' ||
        normInitCat === 'loan_repayment' ||
        initialEntry.linkedDebtTxId ||
        initialEntry.linkedLoanRepaymentId)
  );

  const canChooseLoanOrCredit =
    !initialEntry?.linkedDebtTxId &&
    !initialEntry?.linkedDebtSettlementId &&
    !initialEntry?.linkedLoanRepaymentId;

  const shouldShowDetails = showDetails || isSpecialCreditOrLoan;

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
      aria-label={title}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 pb-7 sm:pb-5 shadow-2xl animate-wallet-in"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />

        {savedSummary ? (
          <div className="py-3 space-y-5 text-center animate-wallet-success">
            <div className="mx-auto w-16 h-16 rounded-full bg-[#FDE7F1] dark:bg-[#E2136E]/20 flex items-center justify-center text-[#E2136E] dark:text-[#FF4D94]">
              <CheckCircle2 className="w-9 h-9 stroke-[2.2]" />
            </div>

            <div>
              <h2 className="text-xl font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Success!' : 'সফল হয়েছে'}
              </h2>
              <p className="text-xs text-[#7A8190] dark:text-[#9CA3AF] mt-1">
                {savedSummary.account === 'credit'
                  ? savedSummary.creditPaymentAccount && (savedSummary.creditImmediatePaid || 0) > 0
                    ? (savedSummary.creditRemaining || 0) > 0
                      ? isEn
                        ? `${formatTaka(savedSummary.creditImmediatePaid || 0, { lang })} paid from ${getAccountLabel(savedSummary.creditPaymentAccount, lang)}; ${formatTaka(savedSummary.creditRemaining || 0, { lang })} saved as Store Credit.`
                        : `${getAccountLabel(savedSummary.creditPaymentAccount, lang)} থেকে ${formatTaka(savedSummary.creditImmediatePaid || 0, { lang })} পরিশোধ ও বাকি ${formatTaka(savedSummary.creditRemaining || 0, { lang })} বকেয়া সংরক্ষিত হয়েছে।`
                      : isEn
                        ? `Full ${formatTaka(savedSummary.creditImmediatePaid || 0, { lang })} paid from ${getAccountLabel(savedSummary.creditPaymentAccount, lang)} & recorded.`
                        : `${getAccountLabel(savedSummary.creditPaymentAccount, lang)} থেকে সম্পূর্ণ ${formatTaka(savedSummary.creditImmediatePaid || 0, { lang })} পরিশোধিত হয়েছে।`
                    : isEn
                      ? 'Store credit saved under Debts (counted in expenses when paid).'
                      : 'দোকানের বাকি দেনা-পাওনায় সংরক্ষিত হয়েছে (পরিশোধ করলে খরচে যোগ হবে)।'
                  : savedSummary.account === 'loan'
                    ? isEn
                      ? 'Borrowed expense saved under Debts & Loan Expenses.'
                      : 'ঋণে করা খরচ দেনা-পাওনায় সংরক্ষিত হয়েছে।'
                    : isEn
                      ? 'Your expense has been recorded.'
                      : 'আপনার খরচ সফলভাবে হিসাব হয়েছে।'}
              </p>
            </div>

            <div className="wallet-receipt-card p-4 text-left space-y-2.5 bg-[#F6F6F8] dark:bg-[#121018]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#FDF1EA] dark:bg-[#E8590C]/20 flex items-center justify-center shrink-0">
                    <CategoryIcon
                      categoryId={savedSummary.category}
                      customCategories={customCategories}
                      className="w-4 h-4 text-[#E8590C]"
                    />
                  </div>
                  <span className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                    {getCategoryLabel(savedSummary.category, lang, customCategories)}
                  </span>
                </div>
                <span className="text-xl font-extrabold text-[#E8590C] dark:text-[#FB923C] tabular-nums shrink-0">
                  -{formatTaka(savedSummary.amount, { lang })}
                </span>
              </div>

              <div className="wallet-receipt-divider" />

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-[#7A8190] dark:text-[#9CA3AF]">
                    {savedSummary.account === 'credit'
                      ? isEn
                        ? 'Store'
                        : 'দোকান'
                      : isEn
                        ? 'Account'
                        : 'অ্যাকাউন্ট'}
                  </p>
                  <p className="font-bold text-[#1F2430] dark:text-[#F1EEF5] mt-0.5">
                    {savedSummary.account === 'credit'
                      ? savedSummary.partyName || (isEn ? 'Buy on Credit' : 'বাকিতে ক্রয়')
                      : savedSummary.partyName
                        ? `${getAccountLabel(savedSummary.account, lang)} (${savedSummary.partyName})`
                        : getAccountLabel(savedSummary.account, lang)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[#7A8190] dark:text-[#9CA3AF]">{isEn ? 'Date' : 'তারিখ'}</p>
                  <p className="font-bold text-[#1F2430] dark:text-[#F1EEF5] mt-0.5">
                    {savedSummary.date}
                  </p>
                </div>
              </div>
              {savedSummary.account === 'credit' && savedSummary.creditPaymentAccount && (savedSummary.creditImmediatePaid || 0) > 0 && (
                <div className="grid grid-cols-2 gap-2 text-xs pt-1.5 border-t border-[#ECECF1] dark:border-[#2A2536] tabular-nums">
                  <div>
                    <p className="text-[#7A8190] dark:text-[#9CA3AF]">
                      {isEn ? 'Paid Now' : 'নগদ পরিশোধ'}
                    </p>
                    <p className="font-bold text-[#1FA971] dark:text-[#34D399] mt-0.5">
                      {formatTaka(savedSummary.creditImmediatePaid || 0, { lang })} ({getAccountLabel(savedSummary.creditPaymentAccount, lang)})
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[#7A8190] dark:text-[#9CA3AF]">
                      {isEn ? 'Remaining Credit' : 'বাকি আছে'}
                    </p>
                    <p className="font-bold text-[#E8590C] dark:text-[#FB923C] mt-0.5">
                      {formatTaka(savedSummary.creditRemaining || 0, { lang })}
                    </p>
                  </div>
                </div>
              )}
              {savedSummary.note && (
                <p className="text-xs text-[#7A8190] dark:text-[#9CA3AF] pt-1 border-t border-[#ECECF1] dark:border-[#2A2536]">
                  {savedSummary.note}
                </p>
              )}
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSavedSummary(null);
                  setAmountStr('');
                  setLoanAmountStr('');
                  setCreditPaymentSource('none');
                  setCreditImmediatePaidStr('');
                  setNote('');
                  setDueDate('');
                  setSaveAsTemplate(false);
                }}
                className="flex-1 wallet-btn-secondary text-sm"
              >
                {isEn ? 'Add More' : 'আরও যোগ করুন'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 wallet-btn-primary text-sm"
              >
                {isEn ? 'Done' : 'ঠিক আছে'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#1F2430] dark:text-[#F1EEF5]">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-[18px] bg-[#FDE7F1]/55 dark:bg-[#E2136E]/12 border border-[#E2136E]/25 p-4 text-center">
                <label
                  htmlFor="expense-amount"
                  className="block text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] mb-1"
                >
                  {account === 'loan'
                    ? isEn
                      ? 'Expense Amount (৳)'
                      : 'খরচ (৳)'
                    : account === 'credit'
                      ? isEn
                        ? 'Credit Purchase Amount (৳)'
                        : 'বাকিতে ক্রয়ের পরিমাণ (৳)'
                      : isEn
                        ? 'Amount (৳)'
                        : 'টাকার পরিমাণ (৳)'}
                </label>
                <div className="flex items-center justify-center gap-1.5">
                  <span className="text-3xl font-extrabold text-[#E2136E] dark:text-[#FF4D94]">
                    ৳
                  </span>
                  <input
                    id="expense-amount"
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    placeholder={formatDigits('0', lang)}
                    value={amountStr}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAmountStr(val);
                      if (!loanAmountEdited) {
                        setLoanAmountStr(val);
                      }
                      if (error) setError('');
                    }}
                    className="w-44 min-h-[54px] text-center bg-transparent text-4xl font-extrabold text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none tabular-nums placeholder:text-[#7A8190]/40"
                  />
                </div>
              </div>

              <AccountSelector<ExpensePaymentSource>
                value={account}
                onChange={(acc) => {
                  setAccount(acc);
                  if (acc === 'loan' && !loanAmountEdited) {
                    setLoanAmountStr(amountStr);
                  }
                  if (error) setError('');
                }}
                balances={balances}
                lang={lang}
                includeLoan={canChooseLoanOrCredit}
                includeCredit={canChooseLoanOrCredit}
                label={isEn ? 'Payment Source' : 'কোন অ্যাকাউন্ট / মাধ্যমে খরচ'}
              />

              {account === 'credit' && (
                <div className="rounded-xl bg-[#FDF1EA] dark:bg-[#E8590C]/15 border border-[#E8590C]/30 p-3.5 space-y-3">
                  <div>
                    <label
                      htmlFor="credit-store-name"
                      className="flex items-center gap-1.5 text-xs font-bold text-[#B45309] dark:text-[#FDBA74] mb-1.5"
                    >
                      <Store className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Store Name *' : 'দোকানের নাম *'}</span>
                    </label>
                    <input
                      id="credit-store-name"
                      type="text"
                      placeholder={isEn ? 'e.g. Karim Store / Pharmacy' : 'যেমন: করিম স্টোর / ফার্মেসি'}
                      value={storeName}
                      onChange={(e) => {
                        setStoreName(e.target.value);
                        if (error) setError('');
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5]"
                    />
                    {filteredStoreSuggestions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {filteredStoreSuggestions.map((s) => (
                          <button
                            key={s.name}
                            type="button"
                            onClick={() => {
                              setStoreName(s.name);
                              if (error) setError('');
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                              storeName.trim().toLowerCase() === s.name.toLowerCase()
                                ? 'bg-[#E8590C] text-white border-[#E8590C]'
                                : 'bg-white dark:bg-[#121018] text-[#1F2430] dark:text-[#F1EEF5] border-[#ECECF1] dark:border-[#2A2536] hover:border-[#E8590C]/50'
                            }`}
                          >
                            {s.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Dynamic Payment Method / Immediate Payment Source */}
                  <div className="space-y-2 pt-1 border-t border-[#E8590C]/20">
                    <label className="block text-xs font-bold text-[#9A3412] dark:text-[#FDBA74]">
                      {isEn
                        ? 'Payment Source (Immediate / Partial Payment)'
                        : 'পেমেন্ট মাধ্যম (এখন কোনো টাকা পরিশোধ করলে)'}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCreditPaymentSource('none');
                          setCreditImmediatePaidStr('');
                          if (error) setError('');
                        }}
                        className={`min-h-[44px] px-2.5 py-1.5 rounded-xl border text-left transition-colors ${
                          creditPaymentSource === 'none'
                            ? 'bg-white dark:bg-[#1C1923] border-[#E8590C] ring-1 ring-[#E8590C] text-[#1F2430] dark:text-[#F1EEF5]'
                            : 'bg-white/70 dark:bg-[#121018] border-[#ECECF1] dark:border-[#2A2536] text-[#7A8190] dark:text-[#9CA3AF]'
                        }`}
                      >
                        <p className="text-xs font-bold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                          {isEn ? 'No Immediate Payment' : 'এখন পেমেন্ট নেই'}
                        </p>
                        <p className="text-[10px] text-[#7A8190] dark:text-[#9CA3AF] truncate">
                          {isEn ? 'Full on credit' : 'পুরোটাই বাকি'}
                        </p>
                      </button>

                      {CASH_ACCOUNTS.map((acc) => {
                        const selected = creditPaymentSource === acc;
                        return (
                          <button
                            key={acc}
                            type="button"
                            onClick={() => {
                              setCreditPaymentSource(acc);
                              if (error) setError('');
                            }}
                            className={`min-h-[44px] px-2.5 py-1.5 rounded-xl border text-left transition-colors ${
                              selected
                                ? 'bg-white dark:bg-[#1C1923] border-[#E8590C] ring-1 ring-[#E8590C]'
                                : 'bg-white/70 dark:bg-[#121018] border-[#ECECF1] dark:border-[#2A2536] hover:border-[#E8590C]/40'
                            }`}
                          >
                            <p className="text-xs font-bold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                              {getAccountLabel(acc, lang)}
                            </p>
                            <p className="text-[10px] font-semibold text-[#7A8190] dark:text-[#9CA3AF] tabular-nums truncate">
                              {formatTaka(balances[acc], { lang })}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {creditPaymentSource !== 'none' && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="credit-immediate-paid"
                            className="text-xs font-semibold text-[#9A3412] dark:text-[#FDBA74]"
                          >
                            {isEn
                              ? `Paid now from ${getAccountLabel(creditPaymentSource, lang)} (৳)`
                              : `${getAccountLabel(creditPaymentSource, lang)} থেকে এখন দিচ্ছেন (৳)`}
                          </label>
                          {Number.isFinite(parsedAmount) && parsedAmount > 0 && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  const half = Math.round((parsedAmount / 2) * 100) / 100;
                                  setCreditImmediatePaidStr(String(half));
                                  if (error) setError('');
                                }}
                                className="px-2 py-1 rounded-md bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-[10px] font-bold text-[#1F2430] dark:text-[#F1EEF5]"
                              >
                                50%
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCreditImmediatePaidStr(String(Math.round(parsedAmount * 100) / 100));
                                  if (error) setError('');
                                }}
                                className="px-2 py-1 rounded-md bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-[10px] font-bold text-[#E8590C]"
                              >
                                {isEn ? 'Full' : 'পুরো'}
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-base font-bold text-slate-500 dark:text-slate-400">
                            ৳
                          </span>
                          <input
                            id="credit-immediate-paid"
                            type="text"
                            inputMode="decimal"
                            placeholder={formatDigits('0', lang)}
                            value={creditImmediatePaidStr}
                            onChange={(e) => {
                              setCreditImmediatePaidStr(e.target.value);
                              if (error) setError('');
                            }}
                            className="w-full min-h-[44px] pl-8 pr-3 rounded-xl bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-base font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums"
                          />
                        </div>

                        {Number.isFinite(parsedAmount) && parsedAmount > 0 && validCreditImmediate > 0 && (
                          <div className="rounded-xl bg-white/85 dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] px-3 py-2 flex items-center justify-between text-[11px] tabular-nums">
                            <span className="text-[#1FA971] dark:text-[#34D399] font-bold">
                              {isEn ? 'Paid now:' : 'নগদ পরিশোধ:'}{' '}
                              {formatTaka(validCreditImmediate, { lang })}
                            </span>
                            <span className="text-[#E8590C] dark:text-[#FB923C] font-bold">
                              {isEn ? 'Remaining credit:' : 'বাকি থাকবে:'}{' '}
                              {formatTaka(creditRemainingPreview, { lang })}
                            </span>
                          </div>
                        )}

                        {creditExceedsBalance && (
                          <div className="rounded-xl bg-amber-500/12 border border-amber-600/30 px-3 py-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            <span>
                              {isEn
                                ? `Warning: ${getAccountLabel(creditPaymentSource, lang)} only has ${formatTaka(balances[creditPaymentSource], { lang })}.`
                                : `সতর্কতা: ${getAccountLabel(creditPaymentSource, lang)} অ্যাকাউন্টে আছে ${formatTaka(balances[creditPaymentSource], { lang })}।`}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="credit-due-date"
                      className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1"
                    >
                      {isEn ? 'Due Date (optional)' : 'পরিশোধের তারিখ (ঐচ্ছিক)'}
                    </label>
                    <input
                      id="credit-due-date"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
                    />
                  </div>

                  <p className="text-[11px] leading-relaxed text-[#9A3412] dark:text-[#FED7AA] tabular-nums">
                    {creditPaymentSource !== 'none' && validCreditImmediate > 0
                      ? creditRemainingPreview > 0
                        ? isEn
                          ? `${formatTaka(validCreditImmediate, { lang })} will be deducted from ${getAccountLabel(creditPaymentSource, lang)} & logged as an expense; ${formatTaka(creditRemainingPreview, { lang })} remains in Store Credit.`
                          : `${getAccountLabel(creditPaymentSource, lang)} থেকে ${formatTaka(validCreditImmediate, { lang })} কাটা ও খরচে যুক্ত হবে; বাকি ${formatTaka(creditRemainingPreview, { lang })} দোকানের বাকি হিসেবে থাকবে।`
                        : isEn
                          ? `Full ${formatTaka(validCreditImmediate, { lang })} paid from ${getAccountLabel(creditPaymentSource, lang)} & logged as expense (saved in store history).`
                          : `সম্পূর্ণ ${formatTaka(validCreditImmediate, { lang })} ${getAccountLabel(creditPaymentSource, lang)} থেকে পরিশোধিত হয়ে খরচে যুক্ত হবে।`
                      : isEn
                        ? 'Saved under Debts as “Buy on Credit”. Cash balance & daily expenses stay unchanged until you pay.'
                        : 'দেনা-পাওনায় “বাকিতে ক্রয়” হিসেবে সংরক্ষিত থাকবে। পরিশোধ না করা পর্যন্ত নগদ ব্যালেন্স বা দৈনিক খরচে যোগ হবে না।'}
                  </p>
                </div>
              )}

              {account === 'loan' && (
                <div className="rounded-xl bg-amber-500/8 dark:bg-amber-950/25 border border-amber-500/30 p-3.5 space-y-3">
                  <div>
                    <label
                      htmlFor="loan-borrow-from"
                      className="block text-xs font-semibold text-amber-900 dark:text-amber-200 mb-1.5"
                    >
                      {isEn ? 'Who did you borrow from? *' : 'কার কাছ থেকে নিলেন? *'}
                    </label>

                    {personFriends.length > 0 && (
                      <select
                        id="loan-borrow-from"
                        value={loanFriendId}
                        onChange={(e) => {
                          setLoanFriendId(e.target.value);
                          if (error) setError('');
                        }}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
                      >
                        {personFriends.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                        <option value="__new__">
                          {isEn ? '+ Add new person name' : '+ নতুন নাম লিখুন'}
                        </option>
                      </select>
                    )}

                    {isCreatingNewFriend && (
                      <input
                        type="text"
                        placeholder={isEn ? 'Enter person name (e.g. Rahim)' : 'ব্যক্তির নাম লিখুন (যেমন: রহিম)'}
                        value={loanFriendName}
                        onChange={(e) => {
                          setLoanFriendName(e.target.value);
                          if (error) setError('');
                        }}
                        className={`w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] ${
                          personFriends.length > 0 ? 'mt-2' : ''
                        }`}
                      />
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="loan-borrowed-amount"
                      className="block text-xs font-semibold text-amber-900 dark:text-amber-200 mb-1"
                    >
                      {isEn ? 'Loan Amount Borrowed (৳)' : 'ধার নিয়েছি (৳)'}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-base font-bold text-slate-500 dark:text-slate-400">
                        ৳
                      </span>
                      <input
                        id="loan-borrowed-amount"
                        type="text"
                        inputMode="decimal"
                        placeholder={amountStr || formatDigits('0', lang)}
                        value={loanAmountStr}
                        onChange={(e) => {
                          setLoanAmountEdited(true);
                          setLoanAmountStr(e.target.value);
                          if (error) setError('');
                        }}
                        className="w-full min-h-[44px] pl-8 pr-3 rounded-xl bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-base font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums"
                      />
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                      {isEn
                        ? 'Defaults to expense amount. If you borrowed more, the extra cash goes to an account.'
                        : 'খরচের সমান বা তার বেশি হতে হবে। বেশি ধার নিলে বাড়তি টাকা অ্যাকাউন্টে যোগ হবে।'}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="loan-due-date"
                      className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1"
                    >
                      {isEn ? 'Due Date (optional)' : 'পরিশোধের তারিখ (ঐচ্ছিক)'}
                    </label>
                    <input
                      id="loan-due-date"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
                    />
                  </div>

                  {extraCashAmount > 0 && (
                    <div className="pt-1 space-y-2 border-t border-amber-500/20">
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
                            ? `Which account did you put the extra ${formatTaka(extraCashAmount, { lang })} in?`
                            : `বাকি ${formatTaka(extraCashAmount, { lang })} কোন অ্যাকাউন্টে রাখলেন?`
                        }
                      />
                      <p className="text-[11px] font-semibold text-[#1FA971] dark:text-[#34D399]">
                        {isEn
                          ? `${formatTaka(extraCashAmount, { lang })} will be added to ${getAccountLabel(extraCashAccount, lang)} immediately (not counted as income).`
                          : `অতিরিক্ত ${formatTaka(extraCashAmount, { lang })} এখনই ${getAccountLabel(extraCashAccount, lang)} ব্যালেন্সে যোগ হবে (আয় নয়)।`}
                      </p>
                    </div>
                  )}

                  <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                    {isEn
                      ? 'Saved under “Loan Expenses” & Debts as “Borrowed for expense”. Only the expense portion counts toward daily expenses when settled.'
                      : 'এটি “ঋণে করা খরচ” ও দেনা-পাওনায় সংরক্ষিত থাকবে। সেটেল করার দিন শুধু খরচের অংশ দৈনিক খরচে যুক্ত হবে।'}
                  </p>
                </div>
              )}

              {exceedsAccountBalance && (
                <div
                  role="alert"
                  className="rounded-xl bg-amber-500/12 border border-amber-600/30 px-3 py-2.5 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    {isEn
                      ? `Warning: ${getAccountLabel(account as AccountId, lang)} balance is ${formatTaka(effectiveBalance, { lang })} — this expense is higher than the account balance.`
                      : `সতর্কতা: ${getAccountLabel(account as AccountId, lang)} অ্যাকাউন্টে আছে ${formatTaka(effectiveBalance, { lang })} — এই খরচ অ্যাকাউন্ট ব্যালেন্সের চেয়ে বেশি।`}
                  </span>
                </div>
              )}

              <CategoryPicker
                value={category}
                onChange={setCategory}
                customCategories={customCategories}
                onCreateCustomCategory={onCreateCustomCategory}
                lang={lang}
                disabled={isLockedSpecialCategory}
                label={isEn ? 'Select Category' : 'ক্যাটাগরি নির্বাচন করুন'}
              />

              {quickMode && !initialEntry && !isSpecialCreditOrLoan && (
                <button
                  type="button"
                  onClick={() => setShowDetails((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-bold text-[#E2136E] dark:text-[#FF4D94] hover:underline"
                >
                  {showDetails ? (
                    <>
                      <ChevronUp className="w-4 h-4" />
                      <span>{isEn ? 'Hide date & note' : 'তারিখ ও নোট লুকান'}</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4" />
                      <span>{isEn ? 'Add date & note (optional)' : 'তারিখ ও নোট যোগ করুন (ঐচ্ছিক)'}</span>
                    </>
                  )}
                </button>
              )}

              {shouldShowDetails && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label
                      htmlFor="expense-date"
                      className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1"
                    >
                      {isEn ? 'Date' : 'তারিখ'}
                    </label>
                    <input
                      id="expense-date"
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="expense-note"
                      className="block text-xs font-medium text-[#7A8190] dark:text-[#9CA3AF] mb-1"
                    >
                      {isEn ? 'Note (optional)' : 'নোট (ঐচ্ছিক)'}
                    </label>
                    <input
                      id="expense-note"
                      type="text"
                      placeholder={
                        account === 'credit'
                          ? isEn
                            ? 'e.g. Rice, oil, biscuits'
                            : 'যেমন: চাল, তেল, বিস্কুট'
                          : isEn
                            ? 'e.g. Lunch'
                            : 'যেমন: দুপুরের খাবার'
                      }
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                    />
                  </div>
                </div>
              )}

              {!initialEntry && !isSpecialCreditOrLoan && (
                <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={saveAsTemplate}
                    onChange={(e) => setSaveAsTemplate(e.target.checked)}
                    className="w-4 h-4 accent-[#E2136E] rounded"
                  />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {isEn
                      ? 'Save as quick one-tap button on Home'
                      : 'হোমে দ্রুত বাটন (টেমপ্লেট) হিসেবে সেভ করুন'}
                  </span>
                </label>
              )}

              {error && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400" role="alert">
                  {error}
                </p>
              )}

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
                  className={`flex-[2] min-h-[52px] rounded-[14px] text-sm font-bold text-white transition-all shadow-md ${
                    account === 'loan'
                      ? 'bg-[#7C5CFC] hover:bg-[#6846EB]'
                      : account === 'credit'
                        ? 'bg-[#E8590C] hover:bg-[#D94E06]'
                        : 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] hover:brightness-105'
                  }`}
                >
                  {account === 'credit'
                    ? isEn
                      ? 'Save Buy on Credit'
                      : 'বাকিতে ক্রয় সংরক্ষণ করুন'
                    : account === 'loan'
                      ? isEn
                        ? 'Save in Debts'
                        : 'ধার হিসেবে সংরক্ষণ করুন'
                      : initialEntry
                        ? isEn
                          ? 'Update'
                          : 'আপডেট করুন'
                        : isEn
                          ? 'Save Expense'
                          : 'খরচ সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
