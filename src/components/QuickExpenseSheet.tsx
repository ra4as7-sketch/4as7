import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, X } from 'lucide-react';
import {
  AccountId,
  CashAccountId,
  CategoryGroupId,
  CustomCategory,
  ExpenseCategory,
  ExpenseEntry,
  Friend,
  Language,
} from '../types';
import {
  formatDigits,
  formatTaka,
  getAccountLabel,
  getCategoryLabel,
  getTodayISO,
  normalizeCategoryId,
  parseNumericInput,
} from '../utils/bengali';
import { AccountSelector } from './AccountSelector';
import { CategoryPicker } from './CategoryPicker';
import { CategoryIcon } from './CategoryIcon';

interface QuickExpenseSheetProps {
  isOpen: boolean;
  lang: Language;
  defaultAccount: CashAccountId;
  balances: Record<AccountId, number>;
  friends?: Friend[];
  customCategories?: CustomCategory[];
  onCreateCustomCategory?: (input: {
    nameBn: string;
    nameEn: string;
    groupId: CategoryGroupId;
  }) => string;
  onClose: () => void;
  onSave: (
    entry: Omit<ExpenseEntry, 'id' | 'createdAt'>,
    editId?: string,
    options?: {
      loanFriendId?: string;
      loanFriendName?: string;
      loanAmount?: number;
      extraCashAccount?: CashAccountId;
      saveAsTemplate?: boolean;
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
  const [account, setAccount] = useState<AccountId>(defaultAccount);
  const [loanFriendId, setLoanFriendId] = useState<string>('');
  const [loanFriendName, setLoanFriendName] = useState<string>('');
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState('');
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [showDetails, setShowDetails] = useState(!quickMode);
  const [error, setError] = useState('');
  const [savedSummary, setSavedSummary] = useState<{
    amount: number;
    category: ExpenseCategory;
    account: AccountId;
    date: string;
    note: string;
  } | null>(null);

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
      setLoanFriendId(friends[0]?.id || '__new__');
      setLoanFriendName('');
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
      setLoanFriendId(friends.length > 0 ? friends[0].id : '__new__');
      setLoanFriendName('');
      setDate(getTodayISO());
      setNote('');
      setSaveAsTemplate(false);
      setShowDetails(!quickMode);
    }
    setError('');
  }, [isOpen, initialEntry, quickMode, defaultAccount, friends]);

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

  const effectiveBalance =
    initialEntry && initialEntry.account === account && account !== 'loan'
      ? balances[account] + initialEntry.amount
      : balances[account];
  const exceedsAccountBalance =
    account !== 'loan' &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    parsedAmount > effectiveBalance;

  const isCreatingNewFriend = account === 'loan' && (friends.length === 0 || loanFriendId === '__new__');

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

    const normCat = normalizeCategoryId(category);
    onSave(
      {
        amount: roundedExpense,
        category: normCat,
        account,
        date,
        note: note.trim(),
      },
      initialEntry?.id,
      account === 'loan'
        ? {
            ...(isCreatingNewFriend
              ? { loanFriendName: loanFriendName.trim() }
              : { loanFriendId }),
            loanAmount: roundedLoan,
            extraCashAccount: roundedLoan > roundedExpense ? extraCashAccount : undefined,
          }
        : !initialEntry && saveAsTemplate
          ? { saveAsTemplate: true }
          : undefined
    );
    if (initialEntry) {
      onClose();
    } else {
      setSavedSummary({
        amount: roundedExpense,
        category: normCat,
        account,
        date,
        note: note.trim(),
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

  const shouldShowDetails = showDetails || account === 'loan';

  return (
    <div
      className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 pb-7 sm:pb-5 shadow-2xl animate-wallet-in">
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
                {isEn ? 'Your expense has been recorded.' : 'আপনার খরচ সফলভাবে হিসাব হয়েছে।'}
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
                    {isEn ? 'Account' : 'অ্যাকাউন্ট'}
                  </p>
                  <p className="font-bold text-[#1F2430] dark:text-[#F1EEF5] mt-0.5">
                    {getAccountLabel(savedSummary.account, lang)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[#7A8190] dark:text-[#9CA3AF]">{isEn ? 'Date' : 'তারিখ'}</p>
                  <p className="font-bold text-[#1F2430] dark:text-[#F1EEF5] mt-0.5">
                    {savedSummary.date}
                  </p>
                </div>
              </div>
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
                  setNote('');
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

          <AccountSelector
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
            includeLoan={
              !initialEntry?.linkedDebtTxId &&
              !initialEntry?.linkedDebtSettlementId &&
              !initialEntry?.linkedLoanRepaymentId
            }
            label={isEn ? 'Payment Source' : 'কোন অ্যাকাউন্ট থেকে খরচ'}
          />

          {account === 'loan' && (
            <div className="rounded-xl bg-amber-500/8 dark:bg-amber-950/25 border border-amber-500/30 p-3.5 space-y-3">
              <div>
                <label
                  htmlFor="loan-borrow-from"
                  className="block text-xs font-semibold text-amber-900 dark:text-amber-200 mb-1.5"
                >
                  {isEn ? 'Who did you borrow from? *' : 'কার কাছ থেকে নিলেন? *'}
                </label>

                {friends.length > 0 && (
                  <select
                    id="loan-borrow-from"
                    value={loanFriendId}
                    onChange={(e) => {
                      setLoanFriendId(e.target.value);
                      if (error) setError('');
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5]"
                  >
                    {friends.map((f) => (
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
                      friends.length > 0 ? 'mt-2' : ''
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
                  ? `Warning: ${getAccountLabel(account, lang)} balance is ${formatTaka(effectiveBalance, { lang })} — this expense is higher than the account balance.`
                  : `সতর্কতা: ${getAccountLabel(account, lang)} অ্যাকাউন্টে আছে ${formatTaka(effectiveBalance, { lang })} — এই খরচ অ্যাকাউন্ট ব্যালেন্সের চেয়ে বেশি।`}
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

          {quickMode && !initialEntry && account !== 'loan' && (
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
                  placeholder={isEn ? 'e.g. Lunch' : 'যেমন: দুপুরের খাবার'}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                />
              </div>
            </div>
          )}

          {!initialEntry && account !== 'loan' && (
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
                  : 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] hover:brightness-105'
              }`}
            >
              {account === 'loan'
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
