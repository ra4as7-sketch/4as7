import { CategoryDef, CustomCategory, HisabData, Language } from '../types';
import { getBazarNodeName, getBazarUnitLabel, resolveBazarCatalog } from './bazarCatalog';
import {
  computeMonthBudgetProgress,
  computeMonthSummary,
  formatBengaliMonthYear,
  formatDigits,
  formatPercent,
  formatTaka,
  getAccountLabel,
  getBazarExtraDebtSummary,
  getCategoryColor,
  getCategoryDef,
  getCategoryLabel,
  getMonthKeyFromDate,
  normalizeCategoryId,
} from './bengali';
import { getIncomeSourceLabel } from './categories';

export interface DailyReportFilterOptions {
  mode: 'single' | 'range';
  fromDate: string;
  toDate: string;
  lang?: Language;
  includeNotes?: boolean;
  categoryFilter?: string; // 'all' | 'group:<groupId>' | '<categoryId>'
}

export interface MonthlyReportFilterOptions {
  monthKey: string;
  lang?: Language;
  includeNotes?: boolean;
  categoryFilter?: string; // 'all' | 'group:<groupId>' | '<categoryId>'
}

export interface BazarReportFilterOptions {
  mode: 'trip' | 'range' | 'month';
  tripId?: string;
  fromDate?: string;
  toDate?: string;
  monthKey?: string;
  lang?: Language;
  includeNotes?: boolean;
  categoryFilter?: string; // 'all' | '<l1Id>'
}

export interface EstimatedReportFilterOptions {
  monthKey: string;
  lang?: Language;
  includeNotes?: boolean;
  categoryFilter?: string; // 'all' | 'group:<groupId>' | '<categoryId>'
  status?: 'all' | 'pending' | 'completed';
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function matchesExpenseCategoryFilter(
  categoryId: string,
  filter: string | undefined,
  customCategories: CustomCategory[] = []
): boolean {
  if (!filter || filter === 'all') return true;
  const norm = normalizeCategoryId(categoryId);
  if (filter.startsWith('group:')) {
    const targetGroup = filter.slice(6);
    const def: CategoryDef = getCategoryDef(norm, customCategories);
    return def.groupId === targetGroup;
  }
  return norm === normalizeCategoryId(filter);
}

export async function downloadFile(
  blob: Blob,
  filename: string,
  fallbackText?: string
): Promise<'downloaded' | 'shared' | 'copied' | 'failed'> {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return 'downloaded';
  } catch {
    // ignore and try share / clipboard
  }

  if (typeof navigator !== 'undefined' && 'share' in navigator) {
    try {
      const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
      const navWithCanShare = navigator as Navigator & {
        canShare?: (d: { files?: File[] }) => boolean;
      };
      if (!navWithCanShare.canShare || navWithCanShare.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: filename,
        });
        return 'shared';
      }
    } catch {
      // ignore
    }
  }

  if (fallbackText && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(fallbackText);
      return 'copied';
    } catch {
      // ignore
    }
  }

  return 'failed';
}

export async function deliverFileOrFallback(
  blob: Blob,
  filename: string,
  fallbackText?: string
): Promise<'downloaded' | 'shared' | 'copied' | 'failed'> {
  return downloadFile(blob, filename, fallbackText);
}

export function buildDailyCsvContent(
  data: HisabData,
  opts: DailyReportFilterOptions
): string {
  const lang: Language = opts.lang || data.settings.language;
  const isEn = lang === 'en';
  const includeNotes = opts.includeNotes !== false;

  const from =
    opts.mode === 'single' ? opts.fromDate : opts.fromDate <= opts.toDate ? opts.fromDate : opts.toDate;
  const to =
    opts.mode === 'single' ? opts.fromDate : opts.fromDate <= opts.toDate ? opts.toDate : opts.fromDate;

  const filtered = data.expenses
    .filter(
      (e) =>
        e.date >= from &&
        e.date <= to &&
        matchesExpenseCategoryFilter(e.category, opts.categoryFilter, data.customCategories)
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  const total = filtered.reduce((s, e) => s + e.amount, 0);

  const lines: string[] = [];
  lines.push(
    [
      isEn ? 'Hisab Daily Expense Report' : 'হিসাব দৈনিক খরচের রিপোর্ট',
      from === to ? from : `${from} ~ ${to}`,
      isEn ? 'Total' : 'মোট',
      total,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push('');

  const headers = [
    isEn ? 'Date' : 'তারিখ',
    isEn ? 'Time' : 'সময়',
    isEn ? 'Category' : 'ক্যাটাগরি',
    ...(includeNotes ? [isEn ? 'Note' : 'নোট'] : []),
    isEn ? 'Account' : 'অ্যাকাউন্ট',
    isEn ? 'Amount (BDT)' : 'পরিমাণ (৳)',
  ];
  lines.push(headers.map(escapeCsvCell).join(','));

  for (const e of filtered) {
    const dt = new Date(e.createdAt);
    const timeStr = Number.isFinite(dt.getTime())
      ? `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
      : '';
    const row: (string | number)[] = [
      e.date,
      timeStr,
      getCategoryLabel(e.category, lang, data.customCategories),
      ...(includeNotes ? [e.note || ''] : []),
      getAccountLabel(e.account || 'cash', lang),
      e.amount,
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

export async function exportDailyCsv(
  data: HisabData,
  opts: DailyReportFilterOptions
): Promise<'downloaded' | 'shared' | 'copied' | 'failed'> {
  const csv = buildDailyCsvContent(data, opts);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const rangeTag =
    opts.mode === 'single' || opts.fromDate === opts.toDate
      ? opts.fromDate
      : `${opts.fromDate}_to_${opts.toDate}`;
  return downloadFile(blob, `hisab-daily-${rangeTag}.csv`, csv);
}

export function buildMonthlyCsvContent(
  data: HisabData,
  monthKeyOrOpts: string | MonthlyReportFilterOptions
): string {
  const opts: MonthlyReportFilterOptions =
    typeof monthKeyOrOpts === 'string' ? { monthKey: monthKeyOrOpts } : monthKeyOrOpts;
  const monthKey = opts.monthKey;
  const lang: Language = opts.lang || data.settings.language;
  const includeNotes = opts.includeNotes !== false;
  const isEn = lang === 'en';
  const summary = computeMonthSummary(data, monthKey);
  const budgetProg = computeMonthBudgetProgress(data, monthKey);

  const monthExpenses = data.expenses
    .filter(
      (e) =>
        getMonthKeyFromDate(e.date) === monthKey &&
        matchesExpenseCategoryFilter(e.category, opts.categoryFilter, data.customCategories)
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  const monthIncomes = data.incomes
    .filter((i) => i.monthKey === monthKey || getMonthKeyFromDate(i.date) === monthKey)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  const lines: string[] = [];
  lines.push(
    [
      isEn ? 'Hisab Monthly Report' : 'হিসাব মাসিক রিপোর্ট',
      formatBengaliMonthYear(monthKey, lang),
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push(
    [
      isEn ? 'Total Income' : 'মোট আয়',
      summary.totalIncome,
      isEn ? 'Total Expense' : 'মোট খরচ',
      summary.totalExpense,
      isEn ? 'Balance Change' : 'ব্যালেন্স পরিবর্তন',
      summary.netBalanceChange,
      isEn ? 'Budget' : 'মাসিক বাজেট',
      budgetProg.budget,
      isEn ? 'Estimated Upcoming' : 'সম্ভাব্য খরচ',
      budgetProg.estimatedTotal,
      isEn ? 'Budget Actual Spent' : 'বাজেটে আসল খরচ',
      budgetProg.actualSpent,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push('');

  const estItems = (data.estimatedExpenses || []).filter(
    (item) =>
      item.monthKey === monthKey &&
      matchesExpenseCategoryFilter(item.category, opts.categoryFilter, data.customCategories)
  );
  if (estItems.length > 0) {
    lines.push(
      [
        isEn ? 'Estimated Item' : 'সম্ভাব্য খরচের খাত',
        isEn ? 'Category' : 'ক্যাটাগরি',
        isEn ? 'Estimated (BDT)' : 'সম্ভাব্য (৳)',
        isEn ? 'Actual (BDT)' : 'আসল (৳)',
        isEn ? 'Status' : 'অবস্থা',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    for (const est of estItems) {
      lines.push(
        [
          est.name,
          getCategoryLabel(est.category, lang, data.customCategories),
          est.estimatedAmount,
          est.completed ? est.actualAmount ?? est.estimatedAmount : '',
          est.completed ? (isEn ? 'Completed' : 'সম্পন্ন') : isEn ? 'Pending' : 'বাকি',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
    lines.push('');
  }

  const headers = [
    isEn ? 'Type' : 'ধরন',
    isEn ? 'Date' : 'তারিখ',
    isEn ? 'Category / Source' : 'ক্যাটাগরি / উৎস',
    isEn ? 'Account' : 'অ্যাকাউন্ট',
    ...(includeNotes ? [isEn ? 'Note' : 'নোট'] : []),
    isEn ? 'Amount (BDT)' : 'পরিমাণ (৳)',
  ];
  lines.push(headers.map(escapeCsvCell).join(','));

  for (const e of monthExpenses) {
    lines.push(
      [
        isEn ? 'Expense' : 'খরচ',
        e.date,
        getCategoryLabel(e.category, lang, data.customCategories),
        getAccountLabel(e.account || 'cash', lang),
        ...(includeNotes ? [e.note || ''] : []),
        e.amount,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const inc of monthIncomes) {
    lines.push(
      [
        isEn ? 'Income' : 'আয়',
        inc.date,
        getIncomeSourceLabel(inc.source, lang),
        getAccountLabel(inc.account || 'cash', lang),
        ...(includeNotes ? [inc.note || ''] : []),
        inc.amount,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

export async function exportMonthlyCsv(
  data: HisabData,
  monthKeyOrOpts: string | MonthlyReportFilterOptions
): Promise<'downloaded' | 'shared' | 'copied' | 'failed'> {
  const monthKey = typeof monthKeyOrOpts === 'string' ? monthKeyOrOpts : monthKeyOrOpts.monthKey;
  const csv = buildMonthlyCsvContent(data, monthKeyOrOpts);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  return downloadFile(blob, `hisab-monthly-${monthKey}.csv`, csv);
}

export function buildBazarCsvContent(
  data: HisabData,
  opts: BazarReportFilterOptions
): string {
  const lang: Language = opts.lang || data.settings.language;
  const isEn = lang === 'en';
  const includeNotes = opts.includeNotes !== false;
  const catalog = resolveBazarCatalog(data.bazarCustomNodes);
  const history = [...(data.bazarHistory || [])].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt
  );

  const selectedTrips = history.filter((t) => {
    if (opts.mode === 'trip') return opts.tripId ? t.id === opts.tripId : false;
    if (opts.mode === 'month') return opts.monthKey ? getMonthKeyFromDate(t.date) === opts.monthKey : true;
    const from = opts.fromDate || '0000-00-00';
    const to = opts.toDate || '9999-12-31';
    const lo = from <= to ? from : to;
    const hi = from <= to ? to : from;
    return t.date >= lo && t.date <= hi;
  });

  const lines: string[] = [];
  lines.push(
    [
      isEn ? 'Hisab Bazar Report' : 'হিসাব বাজার খরচ রিপোর্ট',
      isEn ? 'Trips' : 'ট্রিপ সংখ্যা',
      selectedTrips.length,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push('');
  lines.push(
    [
      isEn ? 'Trip Date' : 'তারিখ',
      isEn ? 'Source' : 'টাকার উৎস',
      isEn ? 'Trip Budget (BDT)' : 'বাজেট (৳)',
      isEn ? 'Trip Spent (BDT)' : 'মোট খরচ (৳)',
      isEn ? 'Shop' : 'দোকান',
      isEn ? 'Category' : 'ক্যাটাগরি',
      isEn ? 'Item' : 'আইটেম',
      isEn ? 'Qty' : 'পরিমাণ',
      isEn ? 'Unit' : 'একক',
      isEn ? 'Unit Price (BDT)' : 'দর (৳)',
      isEn ? 'Line Total (BDT)' : 'মোট মূল্য (৳)',
      ...(includeNotes ? [isEn ? 'Note' : 'নোট'] : []),
      isEn ? 'Extra / Leftover Status' : 'অতিরিক্ত / বাকি হিসাব',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  for (const trip of selectedTrips) {
    const isHome =
      (trip.sourceType || (trip.linkedExpenseIds.length === 0 ? 'home_budget' : 'own_money')) ===
      'home_budget';
    const sourceLabel = isHome
      ? isEn
        ? `Home Budget${trip.fromWhom ? ` (${trip.fromWhom})` : ''}`
        : `বাড়ির বাজেট${trip.fromWhom ? ` (${trip.fromWhom})` : ''}`
      : isEn
        ? 'Own Money'
        : 'নিজের টাকা';

    const linkedDebt = trip.linkedDebtTxId
      ? data.debtTransactions.find((d) => d.id === trip.linkedDebtTxId)
      : undefined;
    const debtSummary = linkedDebt ? getBazarExtraDebtSummary(linkedDebt) : null;
    let extraStatus = '';
    if (debtSummary) {
      if (debtSummary.status === 'received') {
        extraStatus = isEn
          ? `Extra ${trip.extraAmount || debtSummary.totalExtra} (Received back)`
          : `নিজের থেকে ${trip.extraAmount || debtSummary.totalExtra} (আদায় হয়েছে)`;
      } else if (debtSummary.status === 'written_off') {
        extraStatus = isEn
          ? `Extra ${trip.extraAmount || debtSummary.totalExtra} (Written off as expense)`
          : `নিজের থেকে ${trip.extraAmount || debtSummary.totalExtra} (খরচ ধরা হয়েছে)`;
      } else if (debtSummary.status === 'settled_mixed') {
        extraStatus = isEn
          ? `Extra ${debtSummary.totalExtra} (Received ${debtSummary.received}, Written off ${debtSummary.writtenOff})`
          : `নিজের থেকে ${debtSummary.totalExtra} (আদায় ${debtSummary.received}, খরচ ধরা ${debtSummary.writtenOff})`;
      } else if (debtSummary.status === 'partial') {
        extraStatus = isEn
          ? `Extra ${debtSummary.totalExtra} (Remaining ${debtSummary.remaining})`
          : `নিজের থেকে ${debtSummary.totalExtra} (বাকি পাওনা ${debtSummary.remaining})`;
      } else {
        extraStatus = isEn
          ? `Extra ${debtSummary.totalExtra} (Pending receivable)`
          : `নিজের থেকে ${debtSummary.totalExtra} (পাওনা বাকি)`;
      }
    } else if ((trip.leftoverReturnedAmount || 0) > 0 || (trip.leftoverKeptAmount || 0) > 0) {
      extraStatus = isEn
        ? `Returned ${trip.leftoverReturnedAmount || 0}, Kept ${trip.leftoverKeptAmount || 0}`
        : `ফেরত ${trip.leftoverReturnedAmount || 0}, ব্যালেন্সে ${trip.leftoverKeptAmount || 0}`;
    }

    const filteredItems = trip.items.filter(
      (it) => !opts.categoryFilter || opts.categoryFilter === 'all' || it.l1Id === opts.categoryFilter
    );

    for (const item of filteredItems) {
      const l1Node = catalog.l1Map.get(item.l1Id);
      const l1Name = l1Node ? getBazarNodeName(l1Node, lang) : item.l1Id;
      const qty = item.actualQty ?? item.plannedQty;
      const unit = item.actualUnit || item.unit;
      const total = item.actualTotalPrice ?? item.estimatedPrice ?? 0;
      const unitPrice = item.pricePerUnit ?? (qty > 0 ? Math.round((total / qty) * 100) / 100 : total);
      const itemTitle =
        lang === 'en' ? item.nameEn || item.name : item.nameBn || item.name;
      lines.push(
        [
          trip.date,
          sourceLabel,
          trip.budget,
          trip.totalSpent,
          item.shopName?.trim() || (isEn ? 'No shop entered' : 'দোকান লেখা নেই'),
          l1Name,
          item.varietyNote ? `${itemTitle} (${item.varietyNote})` : itemTitle,
          qty,
          getBazarUnitLabel(unit, lang),
          unitPrice,
          total,
          ...(includeNotes ? [item.note || trip.note || ''] : []),
          extraStatus,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

export async function exportBazarCsv(
  data: HisabData,
  opts: BazarReportFilterOptions
): Promise<'downloaded' | 'shared' | 'copied' | 'failed'> {
  const csv = buildBazarCsvContent(data, opts);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const tag =
    opts.mode === 'trip'
      ? opts.tripId || 'trip'
      : opts.mode === 'month'
        ? opts.monthKey || 'month'
        : `${opts.fromDate || ''}_${opts.toDate || ''}`;
  return downloadFile(blob, `hisab-bazar-${tag}.csv`, csv);
}

export function buildEstimatedCsvContent(
  data: HisabData,
  opts: EstimatedReportFilterOptions
): string {
  const lang: Language = opts.lang || data.settings.language;
  const isEn = lang === 'en';
  const includeNotes = opts.includeNotes !== false;
  const monthKey = opts.monthKey;
  const status = opts.status || 'all';

  const items = (data.estimatedExpenses || [])
    .filter((item) => {
      if (item.monthKey !== monthKey) return false;
      if (!matchesExpenseCategoryFilter(item.category, opts.categoryFilter, data.customCategories)) {
        return false;
      }
      if (status === 'pending' && item.completed) return false;
      if (status === 'completed' && !item.completed) return false;
      return true;
    })
    .sort((a, b) => Number(a.completed) - Number(b.completed) || a.createdAt - b.createdAt);

  const lines: string[] = [];
  lines.push(
    [
      isEn ? 'Hisab Estimated Expenses Plan Report' : 'হিসাব সম্ভাব্য খরচের রিপোর্ট',
      formatBengaliMonthYear(monthKey, lang),
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push('');

  const headers = [
    isEn ? 'Item Name' : 'আইটেমের নাম',
    isEn ? 'Category' : 'ক্যাটাগরি',
    isEn ? 'Estimated Amount (BDT)' : 'সম্ভাব্য (৳)',
    isEn ? 'Actual Amount (BDT)' : 'আসল (৳)',
    isEn ? 'Difference (BDT)' : 'পার্থক্য (৳)',
    isEn ? 'Status' : 'অবস্থা',
    isEn ? 'Paid Date' : 'পরিশোধের তারিখ',
    isEn ? 'Account' : 'অ্যাকাউন্ট',
    ...(includeNotes ? [isEn ? 'Note' : 'নোট'] : []),
  ];
  lines.push(headers.map(escapeCsvCell).join(','));

  for (const it of items) {
    const act = it.completed ? it.actualAmount ?? it.estimatedAmount : '';
    const diff = it.completed
      ? Math.round((it.estimatedAmount - (it.actualAmount ?? it.estimatedAmount)) * 100) / 100
      : '';
    const st = it.completed ? (isEn ? 'Done' : 'হয়েছে') : isEn ? 'Pending' : 'বাকি';
    const row: (string | number)[] = [
      it.name,
      getCategoryLabel(it.category, lang, data.customCategories),
      it.estimatedAmount,
      act,
      diff,
      st,
      it.paidDate || '',
      it.paidAccount ? getAccountLabel(it.paidAccount, lang) : '',
      ...(includeNotes ? [it.note || ''] : []),
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

export async function exportEstimatedCsv(
  data: HisabData,
  opts: EstimatedReportFilterOptions
): Promise<'downloaded' | 'shared' | 'copied' | 'failed'> {
  const csv = buildEstimatedCsvContent(data, opts);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  return downloadFile(blob, `hisab-estimated-${opts.monthKey}.csv`, csv);
}

export async function exportMonthSummaryImage(
  data: HisabData,
  monthKey: string
): Promise<'downloaded' | 'shared' | 'copied' | 'failed'> {
  const lang: Language = data.settings.language;
  const isEn = lang === 'en';
  const summary = computeMonthSummary(data, monthKey);
  const W = 1080;
  const H = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 'failed';

  const fontFamily = '"Noto Sans Bengali", system-ui, sans-serif';
  ctx.fillStyle = '#F6F7F5';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#0F766E';
  ctx.fillRect(0, 0, W, 210);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 44px ${fontFamily}`;
  ctx.fillText(isEn ? 'Hisab Monthly Summary' : 'হিসাব — মাস শেষের সারসংক্ষেপ', 64, 96);
  ctx.font = `500 30px ${fontFamily}`;
  ctx.fillText(formatBengaliMonthYear(monthKey, lang), 64, 152);

  const drawBox = (
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    val: string,
    accent: string
  ) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = '#64748B';
    ctx.font = `600 24px ${fontFamily}`;
    ctx.fillText(label, x + 28, y + 48);

    ctx.fillStyle = accent;
    ctx.font = `700 40px ${fontFamily}`;
    ctx.fillText(val, x + 28, y + 106);
  };

  drawBox(64, 252, 460, 145, isEn ? 'Total Income' : 'মোট আয়', formatTaka(summary.totalIncome, { lang }), '#0F766E');
  drawBox(556, 252, 460, 145, isEn ? 'Total Expense' : 'মোট খরচ', formatTaka(summary.totalExpense, { lang }), '#0F172A');
  drawBox(64, 420, 460, 145, isEn ? 'Net Savings' : 'সঞ্চয়', formatTaka(summary.netSavings, { lang }), '#059669');
  drawBox(
    556,
    420,
    460,
    145,
    isEn ? 'No-Spend Days' : 'খরচ ছাড়া দিন',
    formatDigits(summary.noSpendDaysCount, lang),
    '#0284C7'
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(64, 600, 952, 340);
  ctx.strokeStyle = '#E2E8F0';
  ctx.strokeRect(64, 600, 952, 340);

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 28px ${fontFamily}`;
  ctx.fillText(isEn ? 'Top 3 Spending Categories' : 'শীর্ষ ৩ খরচের খাত', 92, 654);

  let ry = 716;
  summary.topCategories.forEach((cat, idx) => {
    ctx.fillStyle = getCategoryColor(cat.categoryId, data.customCategories);
    ctx.fillRect(92, ry - 20, 18, 18);

    ctx.fillStyle = '#1E293B';
    ctx.font = `600 26px ${fontFamily}`;
    ctx.fillText(
      `${formatDigits(idx + 1, lang)}. ${getCategoryLabel(cat.categoryId, lang, data.customCategories)}`,
      126,
      ry
    );
    ctx.fillText(
      `${formatTaka(cat.amount, { lang })} (${formatPercent(cat.percent, lang)})`,
      680,
      ry
    );
    ry += 62;
  });

  if (summary.unsettledLoanDebtsCarriedOver > 0) {
    ctx.fillStyle = '#DC2626';
    ctx.font = `600 24px ${fontFamily}`;
    ctx.fillText(
      isEn
        ? `Unsettled Loan Carried Over: ${formatTaka(summary.unsettledLoanDebtsCarriedOver, { lang })}`
        : `অপরিশোধিত ঋণের জের: ${formatTaka(summary.unsettledLoanDebtsCarriedOver, { lang })}`,
      92,
      912
    );
  }

  ctx.fillStyle = '#64748B';
  ctx.font = `500 22px ${fontFamily}`;
  ctx.fillText(isEn ? 'Generated by Hisab' : 'হিসাব অ্যাপ থেকে তৈরি', 64, 1018);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) return 'failed';

  const summaryText = isEn
    ? `Hisab (${formatBengaliMonthYear(monthKey, lang)})\nIncome: ${formatTaka(summary.totalIncome, { lang })}\nExpense: ${formatTaka(summary.totalExpense, { lang })}\nSavings: ${formatTaka(summary.netSavings, { lang })}\nNo-Spend Days: ${summary.noSpendDaysCount}`
    : `হিসাব (${formatBengaliMonthYear(monthKey, lang)})\nমোট আয়: ${formatTaka(summary.totalIncome, { lang })}\nমোট খরচ: ${formatTaka(summary.totalExpense, { lang })}\nসঞ্চয়: ${formatTaka(summary.netSavings, { lang })}\nখরচ ছাড়া দিন: ${formatDigits(summary.noSpendDaysCount, lang)}`;

  return downloadFile(blob, `hisab-summary-${monthKey}.png`, summaryText);
}
