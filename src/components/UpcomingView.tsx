import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import { AccountId, CashAccountId, ExpenseCategory, HisabData, UpcomingItem } from '../types';
import {
  CATEGORIES,
  CATEGORY_DOT_BG,
  computeAccountBalances,
  formatBengaliDate,
  formatBengaliMonthYear,
  formatTaka,
  getAccountLabel,
  getCategoryLabel,
  getCurrentMonthKey,
  getMonthKeyFromDate,
  getTodayISO,
  parseNumericInput,
} from '../utils/bengali';
import { AccountSelector } from './AccountSelector';

interface UpcomingViewProps {
  data: HisabData;
  onAddUpcoming: (item: Omit<UpcomingItem, 'id' | 'createdAt' | 'completed'>) => void;
  onToggleComplete: (
    id: string,
    account?: AccountId,
    loanOptions?: {
      friendId?: string;
      friendName?: string;
      loanAmount?: number;
      extraCashAccount?: CashAccountId;
    }
  ) => void;
  onDeleteUpcoming: (id: string) => void;
  onDeleteRecurringTemplate: (id: string) => void;
}

export const UpcomingView: React.FC<UpcomingViewProps> = ({
  data,
  onAddUpcoming,
  onToggleComplete,
  onDeleteUpcoming,
  onDeleteRecurringTemplate,
}) => {
  const lang = data.settings.language;
  const isEn = lang === 'en';
  const currentMonth = getCurrentMonthKey();
  const today = getTodayISO();

  const balances = useMemo(() => computeAccountBalances(data), [data]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [expectedDate, setExpectedDate] = useState(today);
  const [category, setCategory] = useState<ExpenseCategory>('বিল');
  const [isRecurring, setIsRecurring] = useState(false);
  const [error, setError] = useState('');

  // Account picker modal when ticking an upcoming item
  const [payingItem, setPayingItem] = useState<UpcomingItem | null>(null);
  const [payAccount, setPayAccount] = useState<AccountId>(data.settings.lastUsedAccount);
  const [payLoanFriendId, setPayLoanFriendId] = useState<string>('');
  const [payLoanFriendName, setPayLoanFriendName] = useState<string>('');
  const [payLoanAmountStr, setPayLoanAmountStr] = useState<string>('');
  const [payExtraCashAccount, setPayExtraCashAccount] = useState<CashAccountId>(
    data.settings.lastUsedAccount || 'cash'
  );
  const [payError, setPayError] = useState<string>('');

  const monthUpcoming = useMemo(
    () =>
      data.upcoming
        .filter((u) => u.monthKey === currentMonth || getMonthKeyFromDate(u.expectedDate) >= currentMonth)
        .sort((a, b) => Number(a.completed) - Number(b.completed) || a.expectedDate.localeCompare(b.expectedDate)),
    [data.upcoming, currentMonth]
  );

  const pendingItems = useMemo(() => monthUpcoming.filter((u) => !u.completed), [monthUpcoming]);
  const completedItems = useMemo(() => monthUpcoming.filter((u) => u.completed), [monthUpcoming]);

  const pendingTotal = useMemo(
    () => pendingItems.reduce((sum, u) => sum + u.amount, 0),
    [pendingItems]
  );

  const currentAccountSummary = useMemo(() => {
    const availableBalance = balances.bkash + balances.bank + balances.cash;
    return {
      availableBalance,
      afterUpcoming: availableBalance - pendingTotal,
    };
  }, [balances, pendingTotal]);

  const openModal = () => {
    setName('');
    setAmountStr('');
    setExpectedDate(today);
    setCategory('বিল');
    setIsRecurring(false);
    setError('');
    setShowAddModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(
        isEn
          ? 'Enter expense name (e.g. House Rent or WiFi Bill)'
          : 'খরচের নাম লিখুন (যেমন: বাসা ভাড়া বা ইন্টারনেট বিল)'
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

    onAddUpcoming({
      name: name.trim(),
      amount: Math.round(num * 100) / 100,
      expectedDate,
      category,
      isMonthlyRecurring: isRecurring,
      monthKey: getMonthKeyFromDate(expectedDate),
    });
    setShowAddModal(false);
  };

  const handleTickItem = (item: UpcomingItem) => {
    if (item.completed) {
      onToggleComplete(item.id);
    } else {
      setPayAccount(data.settings.lastUsedAccount || 'cash');
      setPayLoanFriendId(data.friends.length > 0 ? data.friends[0].id : '__new__');
      setPayLoanFriendName('');
      setPayLoanAmountStr(String(item.amount));
      setPayExtraCashAccount(data.settings.lastUsedAccount || 'cash');
      setPayError('');
      setPayingItem(item);
    }
  };

  const parsedPayLoanAmount = payingItem
    ? payLoanAmountStr.trim() === ''
      ? payingItem.amount
      : parseNumericInput(payLoanAmountStr)
    : 0;
  const payExtraCash =
    payingItem &&
    payAccount === 'loan' &&
    Number.isFinite(parsedPayLoanAmount) &&
    parsedPayLoanAmount > payingItem.amount
      ? Math.round((parsedPayLoanAmount - payingItem.amount) * 100) / 100
      : 0;

  const confirmPayUpcoming = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingItem) return;
    if (payAccount === 'loan') {
      const isNew = data.friends.length === 0 || payLoanFriendId === '__new__';
      if (isNew && !payLoanFriendName.trim()) {
        setPayError(isEn ? 'Enter who you borrowed from' : 'কার কাছ থেকে নিলেন তা লিখুন');
        return;
      }
      if (!isNew && !data.friends.some((f) => f.id === payLoanFriendId)) {
        setPayError(isEn ? 'Select who you borrowed from' : 'কার কাছ থেকে নিলেন তা নির্বাচন করুন');
        return;
      }
      if (!Number.isFinite(parsedPayLoanAmount) || parsedPayLoanAmount < payingItem.amount) {
        setPayError(
          isEn
            ? 'Loan amount cannot be less than expense amount'
            : 'ধার নেওয়ার পরিমাণ খরচের চেয়ে কম হতে পারবে না'
        );
        return;
      }
      const roundedLoan = Math.round(parsedPayLoanAmount * 100) / 100;
      onToggleComplete(payingItem.id, payAccount, {
        ...(isNew ? { friendName: payLoanFriendName.trim() } : { friendId: payLoanFriendId }),
        loanAmount: roundedLoan,
        extraCashAccount: roundedLoan > payingItem.amount ? payExtraCashAccount : undefined,
      });
    } else {
      onToggleComplete(payingItem.id, payAccount);
    }
    setPayingItem(null);
  };

  return (
    <div className="space-y-4 pb-20 md:pb-10">
      <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {formatBengaliMonthYear(currentMonth, lang)} ·{' '}
              {isEn ? 'Total Pending Upcoming' : 'মোট বাকি আপকামিং খরচ'}
            </p>
            <p className="mt-1 text-2xl sm:text-3xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
              {formatTaka(pendingTotal, { lang })}
            </p>
          </div>
          <button
            type="button"
            onClick={openModal}
            className="min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Add Upcoming' : 'নতুন আপকামিং'}</span>
          </button>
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
              {isEn ? 'Balance After Upcoming' : 'আপকামিং পরিশোধের পর থাকবে'}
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

      {/* Pending Upcoming List */}
      <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {isEn ? 'Upcoming Expenses' : 'আসন্ন খরচের তালিকা'}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {isEn ? 'Tick to pay & convert' : 'টিক দিলে খরচে যোগ হবে'}
          </span>
        </div>

        {pendingItems.length === 0 ? (
          <div className="py-6 text-center space-y-1.5">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {isEn ? 'No pending upcoming expenses' : 'কোনো বাকি আপকামিং খরচ নেই'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn
                ? 'Add rent, utility bills, or planned purchases in advance.'
                : 'বাসা ভাড়া, বিল বা আসন্ন কেনাকাটা আগে থেকেই লিখে রাখুন।'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {pendingItems.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => handleTickItem(item)}
                    aria-label={
                      isEn
                        ? `Mark ${item.name} as paid`
                        : `${item.name} পরিশোধিত হিসেবে চিহ্নিত করুন`
                    }
                    className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  >
                    <span className="w-6 h-6 rounded-lg border-2 border-teal-700 dark:border-teal-400 flex items-center justify-center" />
                  </button>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${CATEGORY_DOT_BG[item.category]}`} />
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.name}
                      </p>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {getCategoryLabel(item.category, lang)} ·{' '}
                      {formatBengaliDate(item.expectedDate, false, lang)}
                      {item.isMonthlyRecurring && (isEn ? ' · Monthly recurring' : ' · মাসিক পুনরাবৃত্তি')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatTaka(item.amount, { lang })}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteUpcoming(item.id)}
                    aria-label={isEn ? 'Delete upcoming expense' : 'আপকামিং খরচ মুছুন'}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Completed Upcoming Items */}
      {completedItems.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <h2 className="text-sm font-bold text-slate-700 dark:text-slate-300">
            {isEn ? 'Paid (Added to Daily Expenses)' : 'পরিশোধিত (দৈনিক খরচে যুক্ত হয়েছে)'}
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {completedItems.map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-2.5 opacity-75">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => handleTickItem(item)}
                    aria-label={
                      isEn ? `Undo ${item.name}` : `${item.name} অপরিশোধিত অবস্থায় ফেরান`
                    }
                    className="min-h-[40px] min-w-[40px] -ml-1 flex items-center justify-center rounded-xl shrink-0"
                  >
                    <span className="w-6 h-6 rounded-lg bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center">
                      <Check className="w-4 h-4" />
                    </span>
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-300 line-through truncate">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {getCategoryLabel(item.category, lang)} ·{' '}
                      {formatBengaliDate(item.expectedDate, false, lang)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatTaka(item.amount, { lang })}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteUpcoming(item.id)}
                    aria-label={isEn ? 'Delete' : 'মুছুন'}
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

      {/* Monthly Recurring Templates */}
      {data.recurringTemplates.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <Repeat className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEn ? 'Monthly Recurring Bills' : 'মাসিক নিয়মিত খরচ (স্বয়ংক্রিয় যুক্ত হবে)'}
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
                    {getCategoryLabel(tpl.category, lang)} ·{' '}
                    {isEn ? 'Auto-added every month' : 'প্রতি মাসে স্বয়ংক্রিয়ভাবে যুক্ত হয়'}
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Choose Payment Account' : 'পরিশোধের অ্যাকাউন্ট নির্বাচন'}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {isEn ? 'Which account to pay from?' : 'কোন অ্যাকাউন্ট থেকে পরিশোধ করবেন?'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {payingItem.name} · {formatTaka(payingItem.amount, { lang })}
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

            <form onSubmit={confirmPayUpcoming} className="space-y-4">
              <AccountSelector
                value={payAccount}
                onChange={(acc) => {
                  setPayAccount(acc);
                  setPayError('');
                }}
                balances={balances}
                lang={lang}
                includeLoan={true}
              />

              {payAccount === 'loan' && (
                <div className="rounded-xl bg-amber-500/8 dark:bg-amber-950/25 border border-amber-500/30 p-3 space-y-2.5">
                  <label className="block text-xs font-semibold text-amber-900 dark:text-amber-200">
                    {isEn ? 'Who did you borrow from? *' : 'কার কাছ থেকে নিলেন? *'}
                  </label>
                  {data.friends.length > 0 && (
                    <select
                      value={payLoanFriendId}
                      onChange={(e) => {
                        setPayLoanFriendId(e.target.value);
                        setPayError('');
                      }}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                    >
                      {data.friends.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                      <option value="__new__">
                        {isEn ? '+ Add new person name' : '+ নতুন নাম লিখুন'}
                      </option>
                    </select>
                  )}
                  {(data.friends.length === 0 || payLoanFriendId === '__new__') && (
                    <input
                      type="text"
                      placeholder={isEn ? 'Enter person name' : 'ব্যক্তির নাম লিখুন'}
                      value={payLoanFriendName}
                      onChange={(e) => {
                        setPayLoanFriendName(e.target.value);
                        setPayError('');
                      }}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                    />
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-amber-900 dark:text-amber-200 mb-1">
                      {isEn ? 'Loan Amount Borrowed (৳)' : 'ধার নিয়েছি (৳)'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={payLoanAmountStr}
                      onChange={(e) => {
                        setPayLoanAmountStr(e.target.value);
                        setPayError('');
                      }}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums"
                    />
                  </div>
                  {payExtraCash > 0 && (
                    <AccountSelector
                      value={payExtraCashAccount}
                      onChange={(acc) => {
                        if (acc !== 'loan') setPayExtraCashAccount(acc);
                      }}
                      balances={balances}
                      lang={lang}
                      includeLoan={false}
                      label={
                        isEn
                          ? `Which account received extra ${formatTaka(payExtraCash, { lang })}?`
                          : `বাকি ${formatTaka(payExtraCash, { lang })} কোন অ্যাকাউন্টে রাখলেন?`
                      }
                    />
                  )}
                  <p className="text-[11px] text-amber-800 dark:text-amber-300">
                    {isEn
                      ? 'Saved under “Loan Expenses” & Debts until settled.'
                      : 'সেটেল না করা পর্যন্ত “ঋণে করা খরচ” ও দেনা-পাওনায় থাকবে।'}
                  </p>
                </div>
              )}

              {payAccount !== 'loan' && payingItem.amount > balances[payAccount] && (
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

              <div className="flex gap-2.5">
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
                  {isEn ? 'Confirm' : 'নিশ্চিত করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Upcoming Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Add Upcoming Expense' : 'নতুন আপকামিং খরচ যোগ'}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {isEn ? 'New Upcoming Expense' : 'নতুন আপকামিং খরচ'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {isEn ? 'Expense Name' : 'খরচের নাম'}
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder={isEn ? 'e.g. House Rent, Mobile Bill' : 'যেমন: বাসা ভাড়া, মোবাইল বিল'}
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
                    {isEn ? 'Amount (৳)' : 'পরিমাণ (৳)'}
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
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border ${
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

              <label className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 cursor-pointer min-h-[48px]">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="w-5 h-5 accent-teal-700 rounded"
                />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {isEn ? 'Monthly recurring expense' : 'প্রতি মাসে নিয়মিত খরচ'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn
                      ? 'Automatically added to Upcoming at the start of each month'
                      : 'নতুন মাস শুরু হলে স্বয়ংক্রিয়ভাবে আপকামিং তালিকায় যুক্ত হবে'}
                  </p>
                </div>
              </label>

              {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {isEn ? 'Cancel' : 'বাতিল'}
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
                >
                  {isEn ? 'Add' : 'যোগ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
