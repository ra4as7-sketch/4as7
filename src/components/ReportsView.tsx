import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Flame,
  Sparkles,
} from 'lucide-react';
import { AccountId, ExpenseEntry, HisabData, Language } from '../types';
import {
  ACCOUNT_COLORS,
  ALL_ACCOUNTS,
  computeLoanTotals,
  computeNoSpendStats,
  daysBetween,
  formatBengaliDate,
  formatBengaliMonthYear,
  formatDigits,
  formatPercent,
  formatTaka,
  getAccountLabel,
  getCategoryColor,
  getCategoryLabel,
  getCurrentMonthKey,
  getDaysInMonth,
  getMonthKeyFromDate,
  getNextMonthKey,
  getPrevMonthKey,
  getTodayISO,
  normalizeCategoryId,
} from '../utils/bengali';
import {
  getIncomeSourceColor,
  getIncomeSourceLabel,
  normalizeIncomeSource,
} from '../utils/categories';
import { exportMonthlyCsv, exportMonthlyPdf } from '../utils/exports';
import { MonthEndSummaryModal } from './MonthEndSummaryModal';

interface ReportsViewProps {
  data: HisabData;
  expenses: ExpenseEntry[];
  lang: Language;
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  onNotify: (msg: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  data,
  expenses,
  lang,
  selectedMonth,
  onChangeMonth,
  onNotify,
}) => {
  const isEn = lang === 'en';
  const today = getTodayISO();
  const currentMonth = getCurrentMonthKey();
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [activeDay, setActiveDay] = useState<number | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);

  const monthExpenses = useMemo(
    () => expenses.filter((e) => getMonthKeyFromDate(e.date) === selectedMonth),
    [expenses, selectedMonth]
  );

  const monthIncomes = useMemo(
    () =>
      data.incomes.filter(
        (i) => i.monthKey === selectedMonth || getMonthKeyFromDate(i.date) === selectedMonth
      ),
    [data.incomes, selectedMonth]
  );

  const totalSpent = useMemo(
    () => monthExpenses.reduce((sum, e) => sum + e.amount, 0),
    [monthExpenses]
  );

  const totalIncome = useMemo(
    () => monthIncomes.reduce((sum, i) => sum + i.amount, 0),
    [monthIncomes]
  );

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of monthExpenses) {
      const cid = normalizeCategoryId(e.category);
      map.set(cid, (map.get(cid) || 0) + e.amount);
    }
    return Array.from(map.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        percent: totalSpent > 0 ? (amount / totalSpent) * 100 : 0,
        color: getCategoryColor(category, data.customCategories),
      }))
      .filter((d) => d.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  }, [monthExpenses, totalSpent, data.customCategories]);

  const incomeSourceBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const inc of monthIncomes) {
      const src = normalizeIncomeSource(inc.source);
      map.set(src, (map.get(src) || 0) + inc.amount);
    }
    return Array.from(map.entries())
      .map(([source, amount]) => ({
        source,
        label: getIncomeSourceLabel(source, lang),
        color: getIncomeSourceColor(source),
        amount,
        percent: totalIncome > 0 ? (amount / totalIncome) * 100 : 0,
      }))
      .filter((d) => d.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  }, [monthIncomes, totalIncome, lang]);

  const accountBreakdown = useMemo(() => {
    const map: Record<AccountId, number> = { bkash: 0, bank: 0, cash: 0, loan: 0 };
    for (const e of monthExpenses) {
      const acc = e.account || 'cash';
      map[acc] += e.amount;
    }
    return ALL_ACCOUNTS.map((acc) => ({
      account: acc,
      amount: map[acc],
      percent: totalSpent > 0 ? (map[acc] / totalSpent) * 100 : 0,
      color: ACCOUNT_COLORS[acc],
    }));
  }, [monthExpenses, totalSpent]);

  const loanStats = useMemo(() => computeLoanTotals(data), [data]);
  const noSpendStats = useMemo(() => computeNoSpendStats(data, today), [data, today]);

  const pieSlices = useMemo(() => {
    const radius = 72;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return categoryData.map((d) => {
      const len = (d.percent / 100) * circumference;
      const slice = {
        ...d,
        dasharray: `${len} ${circumference}`,
        dashoffset: -offset,
      };
      offset += len;
      return slice;
    });
  }, [categoryData]);

  const daysInMonth = getDaysInMonth(selectedMonth);
  const dailyData = useMemo(() => {
    const totals = Array.from({ length: daysInMonth }, () => 0);
    for (const e of monthExpenses) {
      const dayIdx = Number(e.date.slice(8, 10)) - 1;
      if (dayIdx >= 0 && dayIdx < daysInMonth) {
        totals[dayIdx] += e.amount;
      }
    }
    const maxVal = Math.max(...totals, 1);
    return totals.map((amount, idx) => ({
      day: idx + 1,
      amount,
      heightPct: (amount / maxVal) * 100,
    }));
  }, [monthExpenses, daysInMonth]);

  const calendarCells = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const firstDow = new Date(y, m - 1, 1).getDay(); // 0=Sun..6=Sat
    // Shift so Saturday is column 0 (Bangladesh week)
    const offset = (firstDow + 1) % 7;
    const cells: ({ day: number; iso: string; spent: number; tracked: boolean } | null)[] = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    let noSpendCount = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${selectedMonth}-${String(d).padStart(2, '0')}`;
      const spent = dailyData[d - 1]?.amount || 0;
      const tracked = iso <= today;
      if (tracked && spent === 0) noSpendCount++;
      cells.push({ day: d, iso, spent, tracked });
    }
    return { cells, noSpendCount };
  }, [selectedMonth, daysInMonth, dailyData, today]);

  const peakDay = useMemo(() => {
    let best = { day: 1, amount: 0 };
    for (const d of dailyData) {
      if (d.amount > best.amount) best = d;
    }
    return best;
  }, [dailyData]);

  const inspectedCategory = activeCategory
    ? categoryData.find((c) => c.category === activeCategory) || categoryData[0]
    : categoryData[0];

  const inspectedDay = activeDay
    ? dailyData.find((d) => d.day === activeDay) || null
    : peakDay.amount > 0
      ? peakDay
      : null;

  const hasLoans = loanStats.totalBorrowed > 0 || loanStats.summaries.length > 0;

  const handleExportPdf = async () => {
    setExporting('pdf');
    const res = await exportMonthlyPdf(data, selectedMonth);
    setExporting(null);
    if (res === 'shared') onNotify(isEn ? 'PDF report shared/saved' : 'PDF রিপোর্ট শেয়ার/সংরক্ষিত হয়েছে');
    else if (res === 'downloaded') onNotify(isEn ? 'PDF report downloaded' : 'PDF রিপোর্ট ডাউনলোড হয়েছে');
    else if (res === 'copied') onNotify(isEn ? 'Report copied to clipboard' : 'রিপোর্ট কপি হয়েছে');
    else onNotify(isEn ? 'Failed to export PDF' : 'PDF এক্সপোর্ট করা যায়নি');
  };

  const handleExportCsv = async () => {
    setExporting('csv');
    const res = await exportMonthlyCsv(data, selectedMonth);
    setExporting(null);
    if (res === 'shared') onNotify(isEn ? 'CSV exported/shared' : 'CSV ফাইল শেয়ার/সংরক্ষিত হয়েছে');
    else if (res === 'downloaded') onNotify(isEn ? 'CSV report downloaded' : 'CSV রিপোর্ট ডাউনলোড হয়েছে');
    else if (res === 'copied') onNotify(isEn ? 'CSV copied to clipboard' : 'CSV ডাটা কপি হয়েছে');
    else onNotify(isEn ? 'Failed to export CSV' : 'CSV এক্সপোর্ট করা যায়নি');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 rounded-xl p-1">
          <button
            type="button"
            onClick={() => {
              onChangeMonth(getPrevMonthKey(selectedMonth));
              setActiveDay(null);
              setActiveCategory(null);
            }}
            aria-label={isEn ? 'Previous month' : 'আগের মাস'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2 text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {formatBengaliMonthYear(selectedMonth, lang)}
          </span>
          <button
            type="button"
            onClick={() => {
              onChangeMonth(getNextMonthKey(selectedMonth));
              setActiveDay(null);
              setActiveCategory(null);
            }}
            aria-label={isEn ? 'Next month' : 'পরের মাস'}
            disabled={selectedMonth >= currentMonth}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
          {isEn ? 'Total ' : 'মোট '}
          {formatTaka(totalSpent, { lang })}
        </span>
      </div>

      {/* Export & Month-End Summary Actions */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => void handleExportPdf()}
          disabled={exporting !== null}
          className="min-h-[44px] px-2 py-1.5 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1 min-w-0"
        >
          <FileText className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          <span className="truncate">{isEn ? 'PDF Report' : 'PDF রিপোর্ট'}</span>
        </button>
        <button
          type="button"
          onClick={() => void handleExportCsv()}
          disabled={exporting !== null}
          className="min-h-[44px] px-2 py-1.5 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1 min-w-0"
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span className="truncate">{isEn ? 'CSV / Excel' : 'CSV / এক্সেল'}</span>
        </button>
        <button
          type="button"
          onClick={() => setSummaryOpen(true)}
          className="min-h-[44px] px-2 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-[11px] sm:text-xs font-semibold text-white flex items-center justify-center gap-1 min-w-0"
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span className="truncate">{isEn ? 'Month Summary' : 'মাসের সারসংক্ষেপ'}</span>
        </button>
      </div>

      {monthExpenses.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {isEn
              ? `No spending records for ${formatBengaliMonthYear(selectedMonth, lang)}`
              : `${formatBengaliMonthYear(selectedMonth, lang)}-এ কোনো খরচের তথ্য নেই`}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isEn
              ? 'Add expenses to see category pie chart, account breakdown, and daily bar chart.'
              : 'খরচ যোগ করলে এখানে ক্যাটাগরি পাই চার্ট, অ্যাকাউন্ট বিভাজন ও দৈনিক বার চার্ট দেখা যাবে।'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Pie Chart */}
            <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {isEn ? 'Spending by Category' : 'ক্যাটাগরি অনুযায়ী খরচ'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isEn
                    ? 'Tap a slice or category to inspect details'
                    : 'কোন খাতে কত শতাংশ খরচ হয়েছে (অংশে ট্যাপ করুন)'}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-5">
                <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
                  <svg
                    viewBox="0 0 180 180"
                    className="w-full h-full -rotate-90"
                    role="img"
                    aria-label={isEn ? 'Category pie chart' : 'ক্যাটাগরি পাই চার্ট'}
                  >
                    <circle
                      cx="90"
                      cy="90"
                      r="72"
                      fill="none"
                      stroke="currentColor"
                      className="text-slate-100 dark:text-slate-800"
                      strokeWidth="26"
                    />
                    {pieSlices.map((slice) => {
                      const isFocused = inspectedCategory?.category === slice.category;
                      return (
                        <circle
                          key={slice.category}
                          cx="90"
                          cy="90"
                          r="72"
                          fill="none"
                          stroke={slice.color}
                          strokeWidth={isFocused ? 30 : 25}
                          strokeDasharray={slice.dasharray}
                          strokeDashoffset={slice.dashoffset}
                          className="cursor-pointer transition-all duration-200"
                          onClick={() => setActiveCategory(slice.category)}
                        />
                      );
                    })}
                  </svg>
                  {inspectedCategory && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {getCategoryLabel(inspectedCategory.category, lang, data.customCategories)}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatTaka(inspectedCategory.amount, { lang })}
                      </span>
                      <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                        {formatPercent(inspectedCategory.percent, lang)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="w-full space-y-2 max-h-56 overflow-y-auto pr-1">
                  {categoryData.map((d) => {
                    const selected = inspectedCategory?.category === d.category;
                    return (
                      <button
                        key={d.category}
                        type="button"
                        onClick={() => setActiveCategory(d.category)}
                        className={`w-full min-h-[40px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs transition-colors ${
                          selected
                            ? 'bg-slate-100 dark:bg-slate-800/90'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: d.color }}
                          />
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {getCategoryLabel(d.category, lang, data.customCategories)}
                          </span>
                        </div>
                        <span className="text-slate-700 dark:text-slate-300 font-semibold tabular-nums whitespace-nowrap">
                          {formatTaka(d.amount, { lang })} ({formatPercent(d.percent, lang)})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Bar Chart */}
            <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {isEn ? 'Daily Spending Bar Chart' : 'দিন অনুযায়ী খরচের বার চার্ট'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn
                      ? 'Tap any bar to view that day’s spending'
                      : 'যেকোনো দিনের বারে ট্যাপ করে খরচ দেখুন'}
                  </p>
                </div>
                {inspectedDay && (
                  <div className="text-right shrink-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatBengaliDate(
                        `${selectedMonth}-${String(inspectedDay.day).padStart(2, '0')}`,
                        false,
                        lang
                      )}
                    </p>
                    <p className="text-sm font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                      {formatTaka(inspectedDay.amount, { lang })}
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-2 overflow-x-auto">
                <div className="w-full">
                  <div className="h-44 flex items-end gap-[2px] sm:gap-[3px] border-b border-slate-200 dark:border-slate-800 pb-1">
                    {dailyData.map((d) => {
                      const isFocused = inspectedDay?.day === d.day;
                      const isPeak = peakDay.amount > 0 && peakDay.day === d.day;
                      return (
                        <button
                          key={d.day}
                          type="button"
                          onClick={() => setActiveDay(d.day)}
                          aria-label={`${formatDigits(d.day, lang)}: ${formatTaka(d.amount, { lang })}`}
                          className="flex-1 h-full flex flex-col justify-end items-center group focus:outline-none"
                        >
                          <div
                            className={`w-full rounded-t-sm transition-all ${
                              d.amount === 0
                                ? 'bg-slate-100 dark:bg-slate-800/60 h-[3px]'
                                : isFocused
                                  ? 'bg-teal-600 dark:bg-teal-400'
                                  : isPeak
                                    ? 'bg-amber-500'
                                    : 'bg-teal-700/75 dark:bg-teal-500/75 hover:bg-teal-700'
                            }`}
                            style={
                              d.amount > 0
                                ? { height: `${Math.max(8, d.heightPct)}%` }
                                : undefined
                            }
                          />
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between pt-1.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{formatDigits(1, lang)}</span>
                    <span>{formatDigits(Math.ceil(daysInMonth / 3), lang)}</span>
                    <span>{formatDigits(Math.ceil((daysInMonth * 2) / 3), lang)}</span>
                    <span>{formatDigits(daysInMonth, lang)}</span>
                  </div>
                </div>
              </div>

              {peakDay.amount > 0 && (
                <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {isEn
                    ? `Highest spending day: ${formatDigits(peakDay.day, lang)} ${formatBengaliMonthYear(selectedMonth, lang)} (${formatTaka(peakDay.amount, { lang })})`
                    : `সর্বোচ্চ খরচের দিন: ${formatDigits(peakDay.day, lang)} ${formatBengaliMonthYear(selectedMonth, lang)} (${formatTaka(peakDay.amount, { lang })})`}
                </p>
              )}
            </section>
          </div>

          {/* Spending Breakdown by Account (including Loan) */}
          <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3.5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isEn ? 'Spending by Account' : 'অ্যাকাউন্ট অনুযায়ী খরচ'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Breakdown across bKash, Bank, Hand Cash, and Loan'
                  : 'বিকাশ, ব্যাংক, হাতে নগদ ও ঋণ থেকে খরচের হিসাব'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {accountBreakdown.map(({ account, amount, percent, color }) => (
                <div
                  key={account}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {getAccountLabel(account, lang)}
                      </span>
                    </div>
                    <span className="font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatPercent(percent, lang)}
                    </span>
                  </div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatTaka(amount, { lang })}
                  </p>
                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, percent)}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
          {/* No-Spend Calendar & Streak */}
          <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {isEn ? 'No-Spend Days Calendar' : 'খরচ ছাড়া দিনের ক্যালেন্ডার'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn
                      ? `${formatDigits(calendarCells.noSpendCount, lang)} no-spend day(s) this month · Current streak: ${formatDigits(noSpendStats.currentStreak, lang)}d (Best: ${formatDigits(noSpendStats.bestStreak, lang)}d)`
                      : `এই মাসে খরচ ছাড়া দিন: ${formatDigits(calendarCells.noSpendCount, lang)} দিন · বর্তমান ধারা: ${formatDigits(noSpendStats.currentStreak, lang)} দিন (সর্বোচ্চ: ${formatDigits(noSpendStats.bestStreak, lang)})`}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {(isEn
                ? ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']
                : ['শনি', 'রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র']
              ).map((wd) => (
                <div key={wd} className="py-1">
                  {wd}
                </div>
              ))}
              {calendarCells.cells.map((cell, i) => {
                if (!cell) return <div key={`empty-${i}`} />;
                const isNoSpend = cell.tracked && cell.spent === 0;
                const hasSpend = cell.spent > 0;
                const isToday = cell.iso === today;
                return (
                  <div
                    key={cell.iso}
                    title={
                      cell.spent > 0
                        ? formatTaka(cell.spent, { lang })
                        : isEn
                          ? 'No spend'
                          : 'খরচ ছাড়া'
                    }
                    className={`min-h-[36px] rounded-lg flex flex-col items-center justify-center text-xs font-bold tabular-nums border ${
                      isToday ? 'ring-2 ring-teal-600 ' : ''
                    }${
                      isNoSpend
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                        : hasSpend
                          ? 'bg-slate-100 dark:bg-[#0B0F14] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                          : 'bg-slate-50/50 dark:bg-[#0B0F14]/40 border-transparent text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    <span>{formatDigits(cell.day, lang)}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Income by Source */}
      {incomeSourceBreakdown.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isEn ? 'Income by Source' : 'আয়ের উৎস অনুযায়ী আয়'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn ? 'Monthly total income:' : 'এই মাসে মোট আয়:'}{' '}
                <strong className="text-teal-700 dark:text-teal-400 tabular-nums">
                  {formatTaka(totalIncome, { lang })}
                </strong>
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {incomeSourceBreakdown.map((item) => (
              <div key={item.source} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {item.label}
                    </span>
                  </div>
                  <span className="font-semibold text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {formatTaka(item.amount, { lang })} ({formatPercent(item.percent, lang)})
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, item.percent)}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Loan Outstanding Summary */}
      {hasLoans && (
        <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isEn ? 'Loan Outstanding Summary' : 'বকেয়া ঋণের সারসংক্ষেপ'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Current outstanding loans, total borrowed, and total repaid'
                  : 'মোট গৃহীত ঋণ, পরিশোধিত পরিমাণ ও বর্তমানে বকেয়া'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-red-500/8 dark:bg-red-950/30 border border-red-500/25">
              <p className="text-xs font-medium text-red-700 dark:text-red-300">
                {isEn ? 'Loan Outstanding' : 'মোট বকেয়া ঋণ'}
              </p>
              <p className="mt-1 text-xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                {formatTaka(loanStats.totalOutstanding, { lang })}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn ? 'Total Borrowed' : 'মোট ঋণ নিয়েছেন'}
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatTaka(loanStats.totalBorrowed, { lang })}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn ? 'Total Repaid' : 'মোট পরিশোধিত'}
              </p>
              <p className="mt-1 text-xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                {formatTaka(loanStats.totalRepaid, { lang })}
              </p>
            </div>
          </div>

          {loanStats.summaries.length > 0 && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {loanStats.summaries.map(({ loan, totalBorrowed, remaining }) => {
                const due = loan.dueDate;
                const isOverdue = Boolean(due && remaining > 0 && due < today);
                const daysDiff = due
                  ? isOverdue
                    ? daysBetween(due, today)
                    : daysBetween(today, due)
                  : 0;
                return (
                  <div key={loan.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {loan.lenderName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                        <span>
                          {isEn ? 'Total: ' : 'মোট: '}
                          {formatTaka(totalBorrowed, { lang })}
                        </span>
                        {due && remaining > 0 && (
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              isOverdue
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            · <CalendarClock className="w-3 h-3" />
                            {isOverdue
                              ? isEn
                                ? `Overdue ${formatDigits(daysDiff, lang)}d`
                                : `${formatDigits(daysDiff, lang)} দিন পার`
                              : formatBengaliDate(due, false, lang)}
                          </span>
                        )}
                      </p>
                    </div>
                    <span
                      className={`text-sm font-bold tabular-nums shrink-0 ${
                        remaining > 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-teal-700 dark:text-teal-400'
                      }`}
                    >
                      {remaining > 0
                        ? formatTaka(remaining, { lang })
                        : isEn
                          ? 'Paid'
                          : 'পরিশোধিত'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <MonthEndSummaryModal
        isOpen={summaryOpen}
        monthKey={selectedMonth}
        data={data}
        onClose={() => setSummaryOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
};
