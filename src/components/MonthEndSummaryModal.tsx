import React, { useMemo, useState } from 'react';
import { Share2, TrendingDown, TrendingUp, X } from 'lucide-react';
import { HisabData } from '../types';
import {
  computeMonthSummary,
  formatBengaliDate,
  formatBengaliMonthYear,
  formatDigits,
  formatPercent,
  formatTaka,
  getCategoryLabel,
} from '../utils/bengali';
import { exportMonthSummaryImage } from '../utils/exports';
import { CategoryIcon } from './CategoryIcon';

interface MonthEndSummaryModalProps {
  isOpen: boolean;
  monthKey: string;
  data: HisabData;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const MonthEndSummaryModal: React.FC<MonthEndSummaryModalProps> = ({
  isOpen,
  monthKey,
  data,
  onClose,
  onNotify,
}) => {
  const lang = data.settings.language;
  const isEn = lang === 'en';
  const [sharing, setSharing] = useState(false);

  const summary = useMemo(
    () => computeMonthSummary(data, monthKey),
    [data, monthKey]
  );

  if (!isOpen) return null;

  const handleShareCard = async () => {
    setSharing(true);
    const res = await exportMonthSummaryImage(data, monthKey);
    setSharing(false);
    if (res === 'shared') {
      onNotify(isEn ? 'Summary card shared' : 'সারসংক্ষেপ কার্ড শেয়ার হয়েছে');
    } else if (res === 'downloaded') {
      onNotify(isEn ? 'Summary image downloaded' : 'সারসংক্ষেপ ইমেজ ডাউনলোড হয়েছে');
    } else if (res === 'copied') {
      onNotify(isEn ? 'Summary text copied to clipboard' : 'সারসংক্ষেপ কপি হয়েছে');
    } else {
      onNotify(isEn ? 'Could not export summary' : 'এক্সপোর্ট করা যায়নি');
    }
  };

  return (
    <div
      className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Month-End Summary' : 'মাস শেষের সারসংক্ষেপ'}
    >
      <div className="w-full sm:max-w-lg max-h-full flex flex-col rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] shadow-2xl overflow-hidden animate-wallet-in">
        <div className="p-5 pb-3 border-b border-[#ECECF1] dark:border-[#2A2536] flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-[#E2136E] dark:text-[#FF4D94]">
              {isEn ? 'Month-End Summary' : 'মাস শেষের সারসংক্ষেপ'}
            </p>
            <h2 className="text-lg font-bold text-[#1F2430] dark:text-[#F1EEF5]">
              {formatBengaliMonthYear(monthKey, lang)}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-[#7A8190] hover:bg-[#FDE7F1]/70 hover:text-[#E2136E] dark:hover:bg-[#FF4D94]/15 dark:hover:text-[#FF4D94]"
            aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Core 4 Metrics */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
              <p className="text-xs text-[#7A8190] dark:text-slate-400">
                {isEn ? 'Total Income' : 'মোট আয়'}
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#1FA971] dark:text-[#34D399] tabular-nums">
                {formatTaka(summary.totalIncome, { lang })}
              </p>
            </div>
            <div className="p-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
              <p className="text-xs text-[#7A8190] dark:text-slate-400">
                {isEn ? 'Total Expense' : 'মোট খরচ'}
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#E8590C] dark:text-[#FB923C] tabular-nums">
                {formatTaka(summary.totalExpense, { lang })}
              </p>
            </div>
            <div className="p-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
              <p className="text-xs text-[#7A8190] dark:text-slate-400">
                {isEn ? 'Net Savings' : 'নিট সঞ্চয়'}
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#1FA971] dark:text-[#34D399] tabular-nums">
                {formatTaka(summary.netSavings, { lang })}
              </p>
            </div>
            <div className="p-3.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
              <p className="text-xs text-[#7A8190] dark:text-slate-400">
                {isEn ? 'Net Balance Change' : 'নিট ব্যালেন্স পরিবর্তন'}
              </p>
              <p
                className={`mt-0.5 text-lg font-bold tabular-nums ${
                  summary.netBalanceChange < 0
                    ? 'text-[#E8590C] dark:text-[#FB923C]'
                    : 'text-[#1FA971] dark:text-[#34D399]'
                }`}
              >
                {formatTaka(summary.netBalanceChange, { showSign: true, lang })}
              </p>
            </div>
          </div>

          {/* Highlights: Peak day, No-spend days, vs prev month */}
          <div className="rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#7A8190] dark:text-slate-400">
                {isEn ? 'No-Spend Days' : 'খরচ ছাড়া দিন'}
              </span>
              <span className="font-bold text-[#1FA971] dark:text-[#34D399] tabular-nums">
                {formatDigits(summary.noSpendDaysCount, lang)} /{' '}
                {formatDigits(summary.trackedDaysInMonth, lang)}
              </span>
            </div>
            {summary.highestSpendingDay && (
              <div className="flex items-center justify-between">
                <span className="text-[#7A8190] dark:text-slate-400">
                  {isEn ? 'Highest Spending Day' : 'সর্বোচ্চ খরচের দিন'}
                </span>
                <span className="font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums">
                  {formatBengaliDate(summary.highestSpendingDay.date, false, lang)} ·{' '}
                  {formatTaka(summary.highestSpendingDay.amount, { lang })}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-[#7A8190] dark:text-slate-400">
                {isEn
                  ? `vs ${formatBengaliMonthYear(summary.prevMonthKey, lang)}`
                  : `${formatBengaliMonthYear(summary.prevMonthKey, lang)}-এর তুলনায়`}
              </span>
              {summary.expenseChangePercent === null ? (
                <span className="text-[#7A8190]">
                  {isEn ? 'No prior data' : 'আগের মাসের তথ্য নেই'}
                </span>
              ) : (
                <span
                  className={`inline-flex items-center gap-1 font-bold tabular-nums ${
                    summary.expenseChangePercent > 0
                      ? 'text-[#E8590C] dark:text-[#FB923C]'
                      : 'text-[#1FA971] dark:text-[#34D399]'
                  }`}
                >
                  {summary.expenseChangePercent > 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  {summary.expenseChangePercent > 0 ? '+' : ''}
                  {formatPercent(summary.expenseChangePercent, lang)}
                </span>
              )}
            </div>
            {summary.unsettledLoanDebtsCarriedOver > 0 && (
              <div className="flex items-center justify-between pt-1 border-t border-[#ECECF1] dark:border-[#2A2536]">
                <span className="text-[#E8590C] dark:text-[#FB923C] font-medium">
                  {isEn ? 'Unsettled Loans Carried Over' : 'অপরিশোধিত ঋণের জের'}
                </span>
                <span className="font-bold text-[#E8590C] dark:text-[#FB923C] tabular-nums">
                  {formatTaka(summary.unsettledLoanDebtsCarriedOver, { lang })}
                </span>
              </div>
            )}
          </div>

          {/* Top 3 Categories */}
          {summary.topCategories.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#1F2430] dark:text-slate-300">
                {isEn ? 'Top 3 Categories' : 'শীর্ষ ৩ খরচের খাত'}
              </h3>
              <div className="space-y-1.5">
                {summary.topCategories.map((cat) => (
                  <div
                    key={cat.categoryId}
                    className="p-2.5 rounded-[14px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CategoryIcon
                        categoryId={cat.categoryId}
                        customCategories={data.customCategories}
                        className="w-4 h-4"
                      />
                      <span className="font-semibold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                        {getCategoryLabel(cat.categoryId, lang, data.customCategories)}
                      </span>
                    </div>
                    <span className="font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums shrink-0">
                      {formatTaka(cat.amount, { lang })} ({formatPercent(cat.percent, lang)})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Category-by-Category Comparison vs Previous Month */}
          {summary.categoryComparisons.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#1F2430] dark:text-slate-300">
                {isEn ? 'Category Comparison vs Last Month' : 'গত মাসের সাথে খাতভিত্তিক তুলনা'}
              </h3>
              <div className="divide-y divide-[#ECECF1] dark:divide-[#2A2536]">
                {summary.categoryComparisons.slice(0, 8).map((c) => (
                  <div key={c.categoryId} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#1F2430] dark:text-slate-300 truncate">
                      {getCategoryLabel(c.categoryId, lang, data.customCategories)}
                    </span>
                    <div className="text-right tabular-nums shrink-0">
                      <span className="font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                        {formatTaka(c.currentAmount, { lang })}
                      </span>
                      {c.prevAmount > 0 && c.diffPercent !== null && (
                        <span
                          className={`ml-1.5 text-[11px] font-semibold ${
                            c.diffPercent > 0
                              ? 'text-[#E8590C] dark:text-[#FB923C]'
                              : 'text-[#1FA971] dark:text-[#34D399]'
                          }`}
                        >
                          ({c.diffPercent > 0 ? '+' : ''}
                          {formatPercent(c.diffPercent, lang)})
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[#ECECF1] dark:border-[#2A2536] flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 wallet-btn-secondary"
          >
            {isEn ? 'Close' : 'বন্ধ করুন'}
          </button>
          <button
            type="button"
            disabled={sharing}
            onClick={() => void handleShareCard()}
            className="flex-[2] wallet-btn-primary gap-2 disabled:opacity-60"
          >
            <Share2 className="w-4 h-4" />
            <span>
              {sharing
                ? isEn
                  ? 'Creating...'
                  : 'তৈরি হচ্ছে...'
                : isEn
                  ? 'Share / Save Card'
                  : 'শেয়ার / ইমেজ কার্ড'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
