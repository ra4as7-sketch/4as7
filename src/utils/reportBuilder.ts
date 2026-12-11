import { REPORT_MAX_URL_LENGTH } from '../config/reportViewer';
import {
  AccountId,
  BazarFinishedTrip,
  FamilyErrand,
  HisabData,
  Language,
} from '../types';
import {
  getBazarNodeName,
  getBazarUnitLabel,
  resolveBazarCatalog,
  ResolvedBazarCatalog,
} from './bazarCatalog';
import {
  ACCOUNT_COLORS,
  ALL_ACCOUNTS,
  computeMonthBudgetProgress,
  computeMonthSummary,
  formatBengaliDate,
  formatBengaliMonthYear,
  formatDigits,
  formatPercent,
  formatShortBengaliDate,
  formatTaka,
  getAccountLabel,
  getBazarExtraDebtSummary,
  getCategoryColor,
  getCategoryLabel,
  getDaysInMonth,
  getMonthKeyFromDate,
  getPrevMonthKey,
  getTodayISO,
  normalizeCategoryId,
} from './bengali';
import { computeMonthBalances } from './balanceCarryForward';
import { matchesExpenseCategoryFilter } from './exports';

import { buildInitialErrandCategories } from './errandCategories';
import {
  BazarReportPayload,
  CompactBazarItem,
  CompactBazarTrip,
  CompactErrandLine,
  CompactEstimatedItem,
  CompactEstimatedReportRow,
  CompactExpenseRow,
  CompactFamilyErrand,
  CompactReportPayload,
  CompactResolvedCategory,
  compressPayloadToBase64Url,
  DailyReportPayload,
  EstimatedReportPayload,
  FamilyReportPayload,
  MonthlyReportPayload,
} from './reportPayload';

export type ReportKind = 'daily' | 'monthly' | 'bazar' | 'estimated' | 'family';

export interface DailyReportOptions {
  mode: 'single' | 'range';
  fromDate: string;
  toDate: string;
  lang: Language;
  includeCharts: boolean;
  includeNotes: boolean;
  categoryFilter: string;
}

export interface MonthlyReportOptions {
  monthKey: string;
  lang: Language;
  includeCharts: boolean;
  includeNotes: boolean;
  categoryFilter: string;
}

export interface BazarReportOptions {
  mode: 'trip' | 'range' | 'month';
  tripId?: string;
  fromDate?: string;
  toDate?: string;
  monthKey?: string;
  lang: Language;
  includeCharts: boolean;
  includeNotes: boolean;
  categoryFilter: string;
}

export interface EstimatedReportOptions {
  monthKey: string;
  lang: Language;
  includeCharts: boolean;
  includeNotes: boolean;
  categoryFilter: string;
  status: 'all' | 'pending' | 'completed';
}

export interface FamilyReportOptions {
  mode: 'month' | 'range' | 'errand';
  scope?: 'all' | 'bazar' | 'errands';
  errandId?: string;
  fromDate?: string;
  toDate?: string;
  monthKey?: string;
  lang: Language;
  includeCharts: boolean;
  includeNotes: boolean;
  categoryFilter: string;
}

export type ReportOptions =
  | DailyReportOptions
  | MonthlyReportOptions
  | BazarReportOptions
  | EstimatedReportOptions
  | FamilyReportOptions;

export interface BuiltHtmlReport {
  hasData: boolean;
  title: string;
  periodLabel: string;
  documentTitle: string;
  filenameBase: string;
  bodyHtml: string;
  lang: Language;
}

export interface ReportLinkPart {
  index: number;
  total: number;
  label: string;
  url: string;
  charLength: number;
}

export interface BuiltReportLinksResult {
  hasData: boolean;
  report: BuiltHtmlReport;
  parts: ReportLinkPart[];
  wasSplit: boolean;
}

const CHART_PALETTE = [
  '#0F766E',
  '#0284C7',
  '#D97706',
  '#E11D48',
  '#7C3AED',
  '#059669',
  '#EA580C',
  '#2563EB',
  '#DB2777',
  '#475569',
];

const SAFE_URL_LIMIT = Math.min(REPORT_MAX_URL_LENGTH, 195_000);

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFileSlug(raw: string): string {
  return raw
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function formatCountUnit(
  count: number,
  singularEn: string,
  pluralEn: string,
  unitBn: string,
  lang: Language,
  bnCounterSuffix = 'টি'
): string {
  const numStr = formatDigits(count, lang);
  if (lang === 'en') {
    return `${numStr} ${count === 1 ? singularEn : pluralEn}`;
  }
  return bnCounterSuffix ? `${numStr}${bnCounterSuffix} ${unitBn}` : `${numStr} ${unitBn}`;
}

function resolveCatMapLabel(
  cid: string,
  lang: Language,
  cats: Record<string, CompactResolvedCategory>
): string {
  const entry = cats[cid];
  if (entry) return lang === 'en' ? entry.en : entry.bn;
  return getCategoryLabel(cid, lang, []);
}

function resolveCatMapColor(
  cid: string,
  cats: Record<string, CompactResolvedCategory>
): string {
  return cats[cid]?.color || getCategoryColor(cid, []);
}

function renderPieChartSvg(
  slices: { label: string; amount: number; color: string }[]
): string {
  const positive = slices.filter((s) => s.amount > 0);
  const total = positive.reduce((s, item) => s + item.amount, 0);
  if (total <= 0) return '';

  const cx = 90;
  const cy = 90;
  const r = 74;
  const innerR = 40;
  let paths = '';

  if (positive.length === 1) {
    paths = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${escapeHtml(positive[0].color)}" />`;
  } else {
    let angle = -Math.PI / 2;
    for (const s of positive) {
      const frac = s.amount / total;
      const sweep = frac * Math.PI * 2;
      if (frac >= 0.999) {
        paths += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${escapeHtml(s.color)}" />`;
        break;
      }
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      const x2 = cx + r * Math.cos(angle + sweep);
      const y2 = cy + r * Math.sin(angle + sweep);
      const largeArc = sweep > Math.PI ? 1 : 0;
      paths += `<path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${escapeHtml(s.color)}" stroke="#FFFFFF" stroke-width="1.5" />`;
      angle += sweep;
    }
  }

  return `<svg width="150" height="150" viewBox="0 0 180 180" xmlns="http://www.w3.org/2000/svg" role="img" style="display:block;flex-shrink:0;max-width:100%;">
    ${paths}
    <circle cx="${cx}" cy="${cy}" r="${innerR}" fill="#FFFFFF" />
  </svg>`;
}

function renderDailyBarChartSvg(
  dailyTotals: { day: number; amount: number }[],
  lang: Language
): string {
  const svgW = 680;
  const svgH = 172;
  const padL = 8;
  const padR = 8;
  const chartTop = 22;
  const chartBottom = 144;
  const chartH = chartBottom - chartTop;
  const innerW = svgW - padL - padR;
  const n = Math.max(1, dailyTotals.length);
  const slotW = innerW / n;
  const barW = Math.max(6, Math.min(17, slotW * 0.68));
  const maxAmt = Math.max(1, ...dailyTotals.map((d) => d.amount));

  let peakDay = 0;
  let peakAmt = 0;
  for (const d of dailyTotals) {
    if (d.amount > peakAmt) {
      peakAmt = d.amount;
      peakDay = d.day;
    }
  }

  let nodes = `<line x1="${padL}" y1="${chartBottom}" x2="${svgW - padR}" y2="${chartBottom}" stroke="#CBD5E1" stroke-width="1" />`;

  dailyTotals.forEach((d, idx) => {
    const x = padL + idx * slotW + (slotW - barW) / 2;
    const h = d.amount > 0 ? Math.max(4, (d.amount / maxAmt) * chartH) : 2;
    const y = chartBottom - h;
    const isPeak = d.day === peakDay && d.amount > 0;
    const fill = d.amount > 0 ? (isPeak ? '#0F766E' : '#14B8A6') : '#E2E8F0';
    nodes += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${fill}" />`;
    if (isPeak) {
      const lx = Math.min(svgW - 42, Math.max(42, x + barW / 2));
      nodes += `<text x="${lx.toFixed(1)}" y="${Math.max(12, y - 5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#0F766E" font-family="Noto Sans Bengali, system-ui, sans-serif" letter-spacing="0">${escapeHtml(formatTaka(d.amount, { lang }))}</text>`;
    }
    if (d.day === 1 || d.day % 5 === 0 || d.day === dailyTotals.length) {
      const cx = x + barW / 2;
      nodes += `<text x="${cx.toFixed(1)}" y="${svgH - 8}" text-anchor="middle" font-size="10" font-weight="600" fill="#475569" font-family="Noto Sans Bengali, system-ui, sans-serif" letter-spacing="0">${escapeHtml(formatDigits(d.day, lang))}</text>`;
    }
  });

  return `<svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg" role="img" style="display:block;width:100%;max-width:100%;height:auto;">
    ${nodes}
  </svg>`;
}

function renderEstimatedVsActualBarChartSvg(
  rows: { label: string; est: number; act: number; color: string }[],
  lang: Language
): string {
  if (rows.length === 0) return '';
  const visible = rows.slice(0, 10);
  const svgW = 680;
  const labelW = 152;
  const valW = 110;
  const barAreaW = svgW - labelW - valW - 12;
  const rowH = 34;
  const topPad = 24;
  const svgH = topPad + visible.length * rowH + 8;
  const maxVal = Math.max(1, ...visible.flatMap((r) => [r.est, r.act]));
  const isEn = lang === 'en';

  let nodes = `
    <rect x="${labelW}" y="4" width="10" height="10" rx="2" fill="#94A3B8" />
    <text x="${labelW + 14}" y="13" font-size="10.5" font-weight="600" fill="#334155" font-family="Noto Sans Bengali, system-ui, sans-serif" letter-spacing="0">${escapeHtml(isEn ? 'Estimated' : 'সম্ভাব্য')}</text>
    <rect x="${labelW + 84}" y="4" width="10" height="10" rx="2" fill="#0F766E" />
    <text x="${labelW + 98}" y="13" font-size="10.5" font-weight="600" fill="#0F766E" font-family="Noto Sans Bengali, system-ui, sans-serif" letter-spacing="0">${escapeHtml(isEn ? 'Actual' : 'আসল')}</text>
    <rect x="${labelW + 150}" y="4" width="10" height="10" rx="2" fill="#DC2626" />
    <text x="${labelW + 164}" y="13" font-size="10.5" font-weight="600" fill="#DC2626" font-family="Noto Sans Bengali, system-ui, sans-serif" letter-spacing="0">${escapeHtml(isEn ? 'Over Est.' : 'বেশি খরচ')}</text>
  `;

  visible.forEach((r, idx) => {
    const y0 = topPad + idx * rowH;
    const estW = r.est > 0 ? Math.max(3, (r.est / maxVal) * barAreaW) : 2;
    const actW = r.act > 0 ? Math.max(3, (r.act / maxVal) * barAreaW) : 0;
    const actColor = r.act > r.est && r.est > 0 ? '#DC2626' : '#0F766E';
    const shortLabel = r.label.length > 20 ? `${r.label.slice(0, 18)}…` : r.label;
    nodes += `
      <line x1="0" y1="${y0 + rowH - 2}" x2="${svgW}" y2="${y0 + rowH - 2}" stroke="#F1F5F9" stroke-width="1" />
      <circle cx="6" cy="${y0 + 14}" r="4" fill="${escapeHtml(r.color)}" />
      <text x="15" y="${y0 + 18}" font-size="11" font-weight="600" fill="#0F172A" font-family="Noto Sans Bengali, system-ui, sans-serif" letter-spacing="0">${escapeHtml(shortLabel)}</text>
      <rect x="${labelW}" y="${y0 + 4}" width="${estW.toFixed(1)}" height="9" rx="2" fill="#94A3B8" />
      ${actW > 0 ? `<rect x="${labelW}" y="${y0 + 16}" width="${actW.toFixed(1)}" height="9" rx="2" fill="${actColor}" />` : ''}
      <text x="${svgW - 2}" y="${y0 + 12}" text-anchor="end" font-size="10" font-weight="600" fill="#475569" font-family="Noto Sans Bengali, system-ui, sans-serif" letter-spacing="0">${escapeHtml(formatTaka(r.est, { lang }))}</text>
      <text x="${svgW - 2}" y="${y0 + 24}" text-anchor="end" font-size="10" font-weight="700" fill="${actColor}" font-family="Noto Sans Bengali, system-ui, sans-serif" letter-spacing="0">${escapeHtml(formatTaka(r.act, { lang }))}</text>
    `;
  });

  return `<svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg" role="img" style="display:block;width:100%;max-width:100%;height:auto;">
    ${nodes}
  </svg>`;
}

function renderHeaderHtml(
  title: string,
  periodLabel: string,
  generatedLabel: string
): string {
  return `
    <header class="report-doc-header">
      <div style="min-width:0;">
        <div class="report-brand-row">
          <div class="hisab-logo-badge"><span class="hisab-logo-text">হিসাব</span></div>
          <h1 class="report-main-title">${escapeHtml(title)}</h1>
        </div>
        <div class="report-period-label">${escapeHtml(periodLabel)}</div>
      </div>
      <div class="report-generated-meta">${escapeHtml(generatedLabel)}</div>
    </header>
  `;
}

function renderFooterHtml(generatedLabel: string, lang: Language): string {
  const appLine =
    lang === 'en'
      ? 'Hisab — Personal Budget & Expense Tracker'
      : 'হিসাব — ব্যক্তিগত বাজেট ও খরচ';
  return `
    <footer class="report-doc-footer">
      <span>${escapeHtml(appLine)}</span>
      <span>${escapeHtml(generatedLabel)}</span>
    </footer>
  `;
}

function renderSummaryCardsHtml(
  cards: { label: string; value: string; color?: string; highlight?: boolean; sub?: string }[]
): string {
  const cls =
    cards.length === 2
      ? 'report-summary-grid cols-2'
      : cards.length === 3
        ? 'report-summary-grid cols-3'
        : 'report-summary-grid';
  return `<div class="${cls}">
    ${cards
      .map(
        (c) => `
      <div class="card ${c.highlight ? 'highlight' : ''}">
        <div class="report-card-label">${escapeHtml(c.label)}</div>
        <div class="report-card-value" style="color:${c.color || '#0F172A'};">${escapeHtml(c.value)}</div>
        ${c.sub ? `<div class="report-card-sub">${escapeHtml(c.sub)}</div>` : ''}
      </div>
    `
      )
      .join('')}
  </div>`;
}

function renderCategoryBreakdownHtml(
  heading: string,
  items: { label: string; amount: number; percent: number; color: string }[],
  includeCharts: boolean,
  lang: Language
): string {
  if (items.length === 0) return '';
  if (items.length === 1) {
    const only = items[0];
    const singlePrefix = lang === 'en' ? 'Category' : 'ক্যাটাগরি';
    return `
      <div class="report-inline-summary-line">
        <span class="report-legend-dot" style="background:${escapeHtml(only.color)};margin-right:6px;vertical-align:middle;"></span>
        <span>${escapeHtml(singlePrefix)}: ${escapeHtml(only.label)} — ${escapeHtml(
      formatTaka(only.amount, { lang })
    )} (${escapeHtml(formatPercent(only.percent, lang))})</span>
      </div>
    `;
  }
  const svgHtml = includeCharts ? renderPieChartSvg(items.slice(0, 9)) : '';
  const legendCls = includeCharts ? 'report-legend-grid' : 'report-legend-grid two-col';
  return `
    <div class="chart">
      <div class="report-chart-title">${escapeHtml(heading)}</div>
      <div class="report-pie-wrap">
        ${svgHtml}
        <div class="${legendCls}">
          ${items
            .map(
              (item) => `
            <div class="report-legend-row">
              <div class="report-legend-left">
                <span class="report-legend-dot" style="background:${escapeHtml(item.color)}"></span>
                <span style="font-weight:600;color:#0F172A;">${escapeHtml(item.label)}</span>
              </div>
              <span class="num" style="font-weight:700;color:#0F172A;">${escapeHtml(
                formatTaka(item.amount, { lang })
              )} (${escapeHtml(formatPercent(item.percent, lang))})</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    </div>
  `;
}

/* ============================================================================
   COMPACT PAYLOAD BUILDERS (HisabData -> CompactReportPayload)
   ============================================================================ */

function buildCategoryDictionary(
  categoryIds: string[],
  customCategories: HisabData['customCategories']
): Record<string, CompactResolvedCategory> {
  const map: Record<string, CompactResolvedCategory> = {};
  for (const rawCid of categoryIds) {
    const cid = normalizeCategoryId(rawCid);
    if (!map[cid]) {
      map[cid] = {
        bn: getCategoryLabel(cid, 'bn', customCategories),
        en: getCategoryLabel(cid, 'en', customCategories),
        color: getCategoryColor(cid, customCategories),
      };
    }
  }
  return map;
}

function buildDailyPayload(
  data: HisabData,
  opts: DailyReportOptions
): DailyReportPayload | null {
  const lang = opts.lang;
  const isEn = lang === 'en';
  const from =
    opts.mode === 'single'
      ? opts.fromDate
      : opts.fromDate <= opts.toDate
        ? opts.fromDate
        : opts.toDate;
  const to =
    opts.mode === 'single'
      ? opts.fromDate
      : opts.fromDate <= opts.toDate
        ? opts.toDate
        : opts.fromDate;

  const filtered = data.expenses
    .filter(
      (e) =>
        e.date >= from &&
        e.date <= to &&
        matchesExpenseCategoryFilter(e.category, opts.categoryFilter, data.customCategories)
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  if (filtered.length === 0) return null;

  const title = isEn ? 'Daily Expense Report' : 'দৈনিক খরচের রিপোর্ট';
  const periodLabel =
    from === to
      ? formatBengaliDate(from, false, lang)
      : `${formatBengaliDate(from, false, lang)} — ${formatBengaliDate(to, false, lang)}`;

  const rows: CompactExpenseRow[] = filtered.map((e) => ({
    d: e.date,
    ts: e.createdAt,
    c: normalizeCategoryId(e.category),
    ...(opts.includeNotes && e.note ? { n: e.note } : {}),
    a: e.account || 'cash',
    amt: e.amount,
  }));

  const cats = buildCategoryDictionary(
    rows.map((r) => r.c),
    data.customCategories
  );

  return {
    v: 1,
    k: 'daily',
    l: lang,
    t: title,
    p: periodLabel,
    g: getTodayISO(),
    c: opts.includeCharts,
    n: opts.includeNotes,
    cf: opts.categoryFilter,
    mode: opts.mode,
    from,
    to,
    cats,
    rows,
  };
}

function buildMonthlyPayload(
  data: HisabData,
  opts: MonthlyReportOptions
): MonthlyReportPayload | null {
  const lang = opts.lang;
  const isEn = lang === 'en';
  const monthKey = opts.monthKey;
  const summary = computeMonthSummary(data, monthKey);
  const budgetProg = computeMonthBudgetProgress(data, monthKey);
  const monthBalances = computeMonthBalances(data, monthKey);

  const monthExpenses = data.expenses
    .filter(
      (e) =>
        getMonthKeyFromDate(e.date) === monthKey &&
        matchesExpenseCategoryFilter(e.category, opts.categoryFilter, data.customCategories)
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  const monthIncomes = data.incomes.filter(
    (i) => i.monthKey === monthKey || getMonthKeyFromDate(i.date) === monthKey
  );

  const monthEstItems = (data.estimatedExpenses || [])
    .filter(
      (item) =>
        item.monthKey === monthKey &&
        matchesExpenseCategoryFilter(item.category, opts.categoryFilter, data.customCategories)
    )
    .sort((a, b) => Number(a.completed) - Number(b.completed) || a.createdAt - b.createdAt);

  const hasAny =
    monthExpenses.length > 0 ||
    monthIncomes.length > 0 ||
    monthEstItems.length > 0 ||
    budgetProg.budget > 0;
  if (!hasAny) return null;

  const title = isEn ? 'Monthly Expense Report' : 'মাসিক খরচের রিপোর্ট';
  const periodLabel = formatBengaliMonthYear(monthKey, lang);

  const rows: CompactExpenseRow[] = monthExpenses.map((e) => ({
    d: e.date,
    ts: e.createdAt,
    c: normalizeCategoryId(e.category),
    ...(opts.includeNotes && e.note ? { n: e.note } : {}),
    a: e.account || 'cash',
    amt: e.amount,
  }));

  const estItems: CompactEstimatedItem[] = monthEstItems.map((it) => ({
    name: it.name,
    c: normalizeCategoryId(it.category),
    est: it.estimatedAmount,
    ...(it.completed ? { act: it.actualAmount ?? it.estimatedAmount } : {}),
    done: Boolean(it.completed),
  }));

  const cats = buildCategoryDictionary(
    [...rows.map((r) => r.c), ...estItems.map((e) => e.c)],
    data.customCategories
  );

  return {
    v: 1,
    k: 'monthly',
    l: lang,
    t: title,
    p: periodLabel,
    g: getTodayISO(),
    c: opts.includeCharts,
    n: opts.includeNotes,
    cf: opts.categoryFilter,
    m: monthKey,
    summary: {
      inc: summary.totalIncome,
      exp: summary.totalExpense,
      netChg: summary.netBalanceChange,
      sav: summary.netSavings,
      noSpend: summary.noSpendDaysCount,
      open: monthBalances.totalOpening,
      close: monthBalances.totalClosing,
    },

    budget: {
      b: budgetProg.budget,
      est: budgetProg.estimatedTotal,
      act: budgetProg.actualSpent,
      rem: budgetProg.remainingBudget,
      over: budgetProg.actualOverBudget,
      aPct: budgetProg.actualPercent,
      ePct: budgetProg.estimatedPercent,
      allExp: budgetProg.countAllExpenses,
    },
    estItems,
    cats,
    rows,
  };
}

function toCompactBazarTrip(
  data: HisabData,
  trip: BazarFinishedTrip,
  items: BazarFinishedTrip['items'],
  opts: { lang: Language; includeNotes: boolean }
): CompactBazarTrip {
  const isHome =
    (trip.sourceType || (trip.linkedExpenseIds.length === 0 ? 'home_budget' : 'own_money')) ===
    'home_budget';
  const linkedDebt = trip.linkedDebtTxId
    ? data.debtTransactions.find((d) => d.id === trip.linkedDebtTxId)
    : undefined;
  const debtSummary = linkedDebt ? getBazarExtraDebtSummary(linkedDebt) : null;
  const extraAmt = trip.extraAmount || debtSummary?.totalExtra || 0;

  const compactItems: CompactBazarItem[] = items.map((it) => {
    const qty = it.actualQty ?? it.plannedQty;
    const unit = it.actualUnit || it.unit;
    const amt = it.actualTotalPrice ?? it.estimatedPrice ?? 0;
    const rate =
      it.pricePerUnit ?? (qty > 0 ? Math.round((amt / qty) * 100) / 100 : amt);
    const titleName = opts.lang === 'en' ? it.nameEn || it.name : it.nameBn || it.name;
    return {
      name: titleName,
      ...(it.varietyNote ? { var: it.varietyNote } : {}),
      l1: it.l1Id,
      qty,
      unit,
      rate,
      amt,
      ...(it.shopName?.trim() ? { shop: it.shopName.trim() } : {}),
      ...(opts.includeNotes && it.note ? { n: it.note } : {}),
    };
  });

  const resolutions = [...(linkedDebt?.bazarResolutions || [])]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((r) => ({
      k: r.kind,
      d: r.date,
      ts: r.createdAt,
      amt: r.amount,
      ...(r.account ? { acc: r.account } : {}),
      ...(opts.includeNotes && r.note ? { n: r.note } : {}),
    }));

  return {
    id: trip.id,
    d: trip.date,
    ts: trip.createdAt,
    src: isHome ? 'home_budget' : 'own_money',
    ...(trip.fromWhom ? { fw: trip.fromWhom } : {}),
    ...(trip.account ? { acc: trip.account } : {}),
    b: trip.budget || 0,
    tot: trip.totalSpent,
    ...(trip.leftoverReturnedAmount ? { lRet: trip.leftoverReturnedAmount } : {}),
    ...(trip.leftoverKeptAmount ? { lKept: trip.leftoverKeptAmount } : {}),
    ...(trip.returnAccount ? { retAcc: trip.returnAccount } : {}),
    ...(extraAmt > 0 ? { exAmt: extraAmt } : {}),
    ...(trip.extraPaidAccount ? { exAcc: trip.extraPaidAccount } : {}),
    ...(opts.includeNotes && trip.note ? { n: trip.note } : {}),
    ...(debtSummary
      ? {
          debt: {
            tot: debtSummary.totalExtra,
            rec: debtSummary.received,
            wo: debtSummary.writtenOff,
            rem: debtSummary.remaining,
            st: debtSummary.status,
            ...(linkedDebt?.account ? { acc: linkedDebt.account } : {}),
            res: resolutions,
          },
        }
      : {}),
    items: compactItems,
  };
}

function buildBazarPayload(
  data: HisabData,
  opts: BazarReportOptions
): BazarReportPayload | null {
  const lang = opts.lang;
  const isEn = lang === 'en';
  const catalog: ResolvedBazarCatalog = resolveBazarCatalog(data.bazarCustomNodes);

  const history = [...(data.bazarHistory || [])].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt
  );

  const selectedTrips = history.filter((t) => {
    if (opts.mode === 'trip') return opts.tripId ? t.id === opts.tripId : false;
    if (opts.mode === 'month') {
      return opts.monthKey ? getMonthKeyFromDate(t.date) === opts.monthKey : true;
    }
    const f = opts.fromDate || '0000-00-00';
    const to = opts.toDate || '9999-12-31';
    const lo = f <= to ? f : to;
    const hi = f <= to ? to : f;
    return t.date >= lo && t.date <= hi;
  });

  const filteredByTrip = selectedTrips
    .map((trip) => ({
      trip,
      items: trip.items.filter(
        (it) => !opts.categoryFilter || opts.categoryFilter === 'all' || it.l1Id === opts.categoryFilter
      ),
    }))
    .filter((entry) => entry.items.length > 0);

  if (filteredByTrip.length === 0) return null;

  const title = isEn ? 'Bazar Expense Report' : 'বাজার খরচের রিপোর্ট';
  let periodLabel = isEn ? 'All Bazar Trips' : 'সব বাজার ট্রিপ';
  if (opts.mode === 'trip' && selectedTrips[0]) {
    periodLabel = `${formatBengaliDate(selectedTrips[0].date, false, lang)}${
      selectedTrips[0].fromWhom ? ` · ${selectedTrips[0].fromWhom}` : ''
    }`;
  } else if (opts.mode === 'month' && opts.monthKey) {
    periodLabel = formatBengaliMonthYear(opts.monthKey, lang);
  } else if (opts.mode === 'range' && opts.fromDate && opts.toDate) {
    periodLabel = `${formatBengaliDate(opts.fromDate, false, lang)} — ${formatBengaliDate(
      opts.toDate,
      false,
      lang
    )}`;
  }

  const refMonthKey =
    opts.mode === 'month' && opts.monthKey
      ? opts.monthKey
      : getMonthKeyFromDate(filteredByTrip[0].trip.date);

  const monthlyBazarTotal = history
    .filter((t) => getMonthKeyFromDate(t.date) === refMonthKey)
    .reduce((s, t) => s + t.totalSpent, 0);

  const l1Dict: Record<string, { bn: string; en: string }> = {};
  for (const { items } of filteredByTrip) {
    for (const it of items) {
      if (!l1Dict[it.l1Id]) {
        const node = catalog.l1Map.get(it.l1Id);
        l1Dict[it.l1Id] = {
          bn: node ? getBazarNodeName(node, 'bn') : it.l1Id,
          en: node ? getBazarNodeName(node, 'en') : it.l1Id,
        };
      }
    }
  }

  const trips = filteredByTrip.map(({ trip, items }) =>
    toCompactBazarTrip(data, trip, items, opts)
  );

  return {
    v: 1,
    k: 'bazar',
    l: lang,
    t: title,
    p: periodLabel,
    g: getTodayISO(),
    c: opts.includeCharts,
    n: opts.includeNotes,
    cf: opts.categoryFilter,
    bMode: opts.mode,
    ...(opts.fromDate ? { from: opts.fromDate } : {}),
    ...(opts.toDate ? { to: opts.toDate } : {}),
    ...(opts.monthKey ? { m: opts.monthKey } : {}),
    monthTotal: monthlyBazarTotal,
    l1: l1Dict,
    trips,
  };
}

function buildEstimatedPayload(
  data: HisabData,
  opts: EstimatedReportOptions
): EstimatedReportPayload | null {
  const lang = opts.lang;
  const isEn = lang === 'en';
  const monthKey = opts.monthKey;
  const todayIso = getTodayISO();
  const currentMonthKey = todayIso.slice(0, 7);
  const status = opts.status || 'all';

  const catFilteredAll = (data.estimatedExpenses || [])
    .filter(
      (item) =>
        item.monthKey === monthKey &&
        matchesExpenseCategoryFilter(item.category, opts.categoryFilter, data.customCategories)
    )
    .sort((a, b) => Number(a.completed) - Number(b.completed) || a.createdAt - b.createdAt);

  const statusFiltered = catFilteredAll.filter((item) => {
    if (status === 'pending') return !item.completed;
    if (status === 'completed') return item.completed;
    return true;
  });

  const monthRecord = data.months?.[monthKey];
  const budget = Math.max(0, monthRecord?.budget || 0);

  if (statusFiltered.length === 0) return null;

  let estAll = 0;
  let actAll = 0;
  let doneEstAll = 0;
  let pendingEstAll = 0;
  let doneCountAll = 0;
  for (const item of catFilteredAll) {
    estAll += item.estimatedAmount;
    if (item.completed) {
      doneCountAll += 1;
      doneEstAll += item.estimatedAmount;
      actAll += item.actualAmount ?? item.estimatedAmount;
    } else {
      pendingEstAll += item.estimatedAmount;
    }
  }
  estAll = Math.round(estAll * 100) / 100;
  actAll = Math.round(actAll * 100) / 100;
  doneEstAll = Math.round(doneEstAll * 100) / 100;
  pendingEstAll = Math.round(pendingEstAll * 100) / 100;

  // Previous month comparison (within same category filter)
  const prevKey = getPrevMonthKey(monthKey);
  const prevItems = (data.estimatedExpenses || []).filter(
    (item) =>
      item.monthKey === prevKey &&
      matchesExpenseCategoryFilter(item.category, opts.categoryFilter, data.customCategories)
  );
  let prevEst = 0;
  let prevAct = 0;
  for (const it of prevItems) {
    prevEst += it.estimatedAmount;
    if (it.completed) prevAct += it.actualAmount ?? it.estimatedAmount;
  }
  prevEst = Math.round(prevEst * 100) / 100;
  prevAct = Math.round(prevAct * 100) / 100;

  // Category budget limits for this month
  const catBudgets: Record<string, number> = {};
  for (const [rawCid, limitVal] of Object.entries(monthRecord?.categoryBudgets || {})) {
    if (limitVal > 0 && matchesExpenseCategoryFilter(rawCid, opts.categoryFilter, data.customCategories)) {
      const norm = normalizeCategoryId(rawCid);
      catBudgets[norm] = limitVal;
    }
  }

  const rows: CompactEstimatedReportRow[] = statusFiltered.map((it) => ({
    name: it.name,
    c: normalizeCategoryId(it.category),
    est: it.estimatedAmount,
    ...(it.completed ? { act: it.actualAmount ?? it.estimatedAmount } : {}),
    done: Boolean(it.completed),
    ...(it.completed && it.paidDate ? { d: it.paidDate } : {}),
    ...(it.completed && it.paidAccount ? { acc: it.paidAccount } : {}),
    ...(opts.includeNotes && it.note ? { n: it.note } : {}),
  }));

  const cats = buildCategoryDictionary(
    [...rows.map((r) => r.c), ...Object.keys(catBudgets)],
    data.customCategories
  );

  const title = isEn ? 'Estimated Expenses Plan Report' : 'সম্ভাব্য খরচের রিপোর্ট';
  const periodLabel = formatBengaliMonthYear(monthKey, lang);

  return {
    v: 1,
    k: 'estimated',
    l: lang,
    t: title,
    p: periodLabel,
    g: todayIso,
    c: opts.includeCharts,
    n: opts.includeNotes,
    cf: opts.categoryFilter,
    status,
    m: monthKey,
    budget,
    ...(Object.keys(catBudgets).length > 0 ? { catBudgets } : {}),
    summary: {
      est: estAll,
      act: actAll,
      doneEst: doneEstAll,
      pendingEst: pendingEstAll,
      done: doneCountAll,
      total: catFilteredAll.length,
      isFuture: monthKey > currentMonthKey,
    },
    prevMonth: {
      m: prevKey,
      est: prevEst,
      act: prevAct,
    },
    cats,
    rows,
  };
}

function toCompactFamilyErrand(
  data: HisabData,
  errand: FamilyErrand,
  lines: FamilyErrand['lines'],
  opts: { lang: Language; includeNotes: boolean }
): CompactFamilyErrand {
  const extraCashAdded = (errand.extraCashHistory || []).reduce((s, x) => s + x.amount, 0);
  const totalBudget = (errand.budgetReceived || 0) + extraCashAdded;
  const homeSpent = errand.lines
    .filter((l) => l.paidFrom === 'home_budget')
    .reduce((s, l) => s + l.amount, 0);
  const ownSpent = errand.lines
    .filter((l) => l.paidFrom === 'own_money')
    .reduce((s, l) => s + l.amount, 0);

  const linkedDebt = errand.linkedDebtTxId
    ? data.debtTransactions.find((d) => d.id === errand.linkedDebtTxId)
    : undefined;
  const debtSummary = linkedDebt ? getBazarExtraDebtSummary(linkedDebt) : null;

  const resolutions = [...(linkedDebt?.bazarResolutions || [])]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((r) => ({
      k: r.kind,
      d: r.date,
      ts: r.createdAt,
      amt: r.amount,
      ...(r.account ? { acc: r.account } : {}),
      ...(opts.includeNotes && r.note ? { n: r.note } : {}),
    }));

  const compactLines: CompactErrandLine[] = [...lines]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((l) => ({
      t: l.title,
      amt: l.amount,
      c: l.categoryId,
      d: l.date,
      pf: l.paidFrom,
      ...(l.ownAccount ? { acc: l.ownAccount } : {}),
      ...(opts.includeNotes && l.note ? { n: l.note } : {}),
    }));

  return {
    id: errand.id,
    t: errand.title,
    c: errand.categoryId,
    d: errand.date,
    ...(errand.fromWhom ? { fw: errand.fromWhom } : {}),
    st: errand.status,
    b: totalBudget,
    hs: homeSpent,
    os: ownSpent,
    ...(errand.leftoverReturnedAmount ? { lRet: errand.leftoverReturnedAmount } : {}),
    ...(errand.leftoverKeptAmount ? { lKept: errand.leftoverKeptAmount } : {}),
    ...(errand.extraPaidByOwn ? { exOwn: errand.extraPaidByOwn } : {}),
    ...(errand.extraPaidAccount ? { exAcc: errand.extraPaidAccount } : {}),
    ...(errand.extraResolution ? { exRes: errand.extraResolution } : {}),
    ...(debtSummary
      ? {
          debt: {
            tot: debtSummary.totalExtra,
            rec: debtSummary.received,
            wo: debtSummary.writtenOff,
            rem: debtSummary.remaining,
            st: debtSummary.status,
            ...(linkedDebt?.account ? { acc: linkedDebt.account } : {}),
            res: resolutions,
          },
        }
      : {}),
    ...(opts.includeNotes && errand.note ? { n: errand.note } : {}),
    lines: compactLines,
  };
}

function buildFamilyPayload(
  data: HisabData,
  opts: FamilyReportOptions
): FamilyReportPayload | null {
  const lang = opts.lang;
  const isEn = lang === 'en';
  const scope = opts.mode === 'errand' ? 'errands' : opts.scope || 'all';
  const cf = opts.categoryFilter || 'all';
  const isBazarCatFilter = cf.startsWith('bazar:');
  const isErrandCatFilter = cf.startsWith('errand:');
  const bazarTargetL1 = isBazarCatFilter ? cf.slice(6) : null;
  const errandTargetCat = isErrandCatFilter ? cf.slice(7) : null;

  const catalog: ResolvedBazarCatalog = resolveBazarCatalog(data.bazarCustomNodes);
  const allErrandCats =
    data.errandCategories && data.errandCategories.length > 0
      ? data.errandCategories
      : buildInitialErrandCategories(data.customCategories);
  const errandCatMap = new Map(allErrandCats.map((c) => [c.id, c]));

  const lo =
    opts.fromDate && opts.toDate
      ? opts.fromDate <= opts.toDate
        ? opts.fromDate
        : opts.toDate
      : opts.fromDate || '0000-00-00';
  const hi =
    opts.fromDate && opts.toDate
      ? opts.fromDate <= opts.toDate
        ? opts.toDate
        : opts.fromDate
      : opts.toDate || '9999-12-31';

  // 1. Filter Bazar trips
  const history = [...(data.bazarHistory || [])].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt
  );
  const selectedTrips =
    scope === 'errands' || isErrandCatFilter
      ? []
      : history.filter((t) => {
          if (opts.mode === 'month') {
            return opts.monthKey ? getMonthKeyFromDate(t.date) === opts.monthKey : true;
          }
          if (opts.mode === 'range') {
            return t.date >= lo && t.date <= hi;
          }
          return false;
        });

  const filteredByTrip = selectedTrips
    .map((trip) => ({
      trip,
      items: trip.items.filter((it) => !bazarTargetL1 || it.l1Id === bazarTargetL1),
    }))
    .filter((entry) => entry.items.length > 0);

  // 2. Filter Family errands
  const errandsList = [...(data.errands || [])].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt
  );
  const selectedErrands =
    scope === 'bazar' || isBazarCatFilter
      ? []
      : errandsList.filter((err) => {
          if (opts.mode === 'errand') {
            return opts.errandId ? err.id === opts.errandId : false;
          }
          if (opts.mode === 'month' && opts.monthKey) {
            return (
              getMonthKeyFromDate(err.date) === opts.monthKey ||
              err.lines.some((l) => getMonthKeyFromDate(l.date) === opts.monthKey)
            );
          }
          if (opts.mode === 'range') {
            return (
              (err.date >= lo && err.date <= hi) ||
              err.lines.some((l) => l.date >= lo && l.date <= hi)
            );
          }
          return true;
        });

  const filteredByErrand = selectedErrands
    .map((err) => {
      const catLines = errandTargetCat
        ? err.lines.filter((l) => l.categoryId === errandTargetCat)
        : err.lines;
      return { err, lines: catLines };
    })
    .filter(({ err, lines }) => {
      if (!errandTargetCat) return true;
      return lines.length > 0 || (err.lines.length === 0 && err.categoryId === errandTargetCat);
    });

  if (filteredByTrip.length === 0 && filteredByErrand.length === 0) return null;

  const l1Dict: Record<string, { bn: string; en: string }> = {};
  for (const { items } of filteredByTrip) {
    for (const it of items) {
      if (!l1Dict[it.l1Id]) {
        const node = catalog.l1Map.get(it.l1Id);
        l1Dict[it.l1Id] = {
          bn: node ? getBazarNodeName(node, 'bn') : it.l1Id,
          en: node ? getBazarNodeName(node, 'en') : it.l1Id,
        };
      }
    }
  }

  const eCatsDict: FamilyReportPayload['eCats'] = {};
  const addErrCat = (cid: string) => {
    if (!cid || eCatsDict[cid]) return;
    const found = errandCatMap.get(cid);
    if (found) {
      eCatsDict[cid] = {
        bn: found.nameBn,
        en: found.nameEn,
        color: found.color,
        emoji: found.emoji,
      };
    } else {
      eCatsDict[cid] = {
        bn: getCategoryLabel(cid, 'bn', data.customCategories),
        en: getCategoryLabel(cid, 'en', data.customCategories),
        color: getCategoryColor(cid, data.customCategories),
      };
    }
  };
  for (const { err, lines } of filteredByErrand) {
    addErrCat(err.categoryId);
    for (const l of lines) addErrCat(l.categoryId);
  }

  const title = isEn ? 'Family Expense Report' : 'ফ্যামিলি খরচের রিপোর্ট';
  let periodLabel = isEn ? 'Family Expenses' : 'ফ্যামিলি খরচ';
  if (opts.mode === 'errand' && filteredByErrand[0]) {
    const firstErr = filteredByErrand[0].err;
    periodLabel = `${firstErr.title} · ${formatBengaliDate(firstErr.date, false, lang)}`;
  } else if (opts.mode === 'month' && opts.monthKey) {
    periodLabel = formatBengaliMonthYear(opts.monthKey, lang);
  } else if (opts.mode === 'range' && opts.fromDate && opts.toDate) {
    periodLabel = `${formatBengaliDate(lo, false, lang)} — ${formatBengaliDate(hi, false, lang)}`;
  }

  const trips = filteredByTrip.map(({ trip, items }) =>
    toCompactBazarTrip(data, trip, items, opts)
  );
  const errands = filteredByErrand.map(({ err, lines }) =>
    toCompactFamilyErrand(data, err, lines, opts)
  );

  return {
    v: 1,
    k: 'family',
    l: lang,
    t: title,
    p: periodLabel,
    g: getTodayISO(),
    c: opts.includeCharts,
    n: opts.includeNotes,
    cf,
    fMode: opts.mode,
    fScope: scope,
    ...(opts.fromDate ? { from: lo } : {}),
    ...(opts.toDate ? { to: hi } : {}),
    ...(opts.monthKey ? { m: opts.monthKey } : {}),
    l1: l1Dict,
    eCats: eCatsDict,
    trips,
    errands,
  };
}

export function buildCompactReportPayload(
  data: HisabData,
  kind: ReportKind,
  options: ReportOptions
): CompactReportPayload | null {
  if (kind === 'daily') return buildDailyPayload(data, options as DailyReportOptions);
  if (kind === 'monthly') return buildMonthlyPayload(data, options as MonthlyReportOptions);
  if (kind === 'estimated') return buildEstimatedPayload(data, options as EstimatedReportOptions);
  if (kind === 'family') return buildFamilyPayload(data, options as FamilyReportOptions);
  return buildBazarPayload(data, options as BazarReportOptions);
}

/* ============================================================================
   PAYLOAD RENDERERS (CompactReportPayload -> BuiltHtmlReport)
   Shared payload renderer for report.html image generation
   ============================================================================ */

function renderDailyFromPayload(
  payload: DailyReportPayload
): BuiltHtmlReport {
  const lang = payload.l;
  const isEn = lang === 'en';
  const generatedLabel = isEn
    ? `Generated: ${formatBengaliDate(payload.g, false, 'en')}`
    : `তৈরির তারিখ: ${formatBengaliDate(payload.g, false, 'bn')}`;
  const partBadge = payload.part
    ? ` (${isEn ? `Part ${payload.part.i}/${payload.part.n}` : `অংশ ${formatDigits(payload.part.i, lang)}/${formatDigits(payload.part.n, lang)}`})`
    : '';
  const effectivePeriod = `${payload.p}${partBadge}`;
  const docTitle = sanitizeFileSlug(
    isEn
      ? `Hisab-Daily-Expenses-${payload.from}${payload.from === payload.to ? '' : `-to-${payload.to}`}${payload.part ? `-part${payload.part.i}` : ''}`
      : `হিসাব-দৈনিক-খরচ-${effectivePeriod}`
  );
  const filenameBase = `${
    payload.from === payload.to
      ? `hisab-daily-${payload.from}`
      : `hisab-daily-${payload.from}_to_${payload.to}`
  }${payload.part ? `-part${payload.part.i}` : ''}`;

  if (payload.rows.length === 0) {
    return {
      hasData: false,
      title: payload.t,
      periodLabel: effectivePeriod,
      documentTitle: docTitle,
      filenameBase,
      bodyHtml: '',
      lang,
    };
  }

  const grandTotal = payload.rows.reduce((s, e) => s + e.amt, 0);
  const byDay = new Map<string, CompactExpenseRow[]>();
  const byCat = new Map<string, number>();

  for (const e of payload.rows) {
    const arr = byDay.get(e.d) || [];
    arr.push(e);
    byDay.set(e.d, arr);
    byCat.set(e.c, (byCat.get(e.c) || 0) + e.amt);
  }

  const catBreakdown = Array.from(byCat.entries())
    .map(([cid, amt]) => ({
      label: resolveCatMapLabel(cid, lang, payload.cats),
      amount: amt,
      percent: grandTotal > 0 ? (amt / grandTotal) * 100 : 0,
      color: resolveCatMapColor(cid, payload.cats),
    }))
    .sort((a, b) => b.amount - a.amount);

  const activeDays = byDay.size;
  const avgPerDay = activeDays > 0 ? grandTotal / activeDays : 0;
  const topCat = catBreakdown[0];

  const summaryHtml = renderSummaryCardsHtml([
    {
      label: isEn ? 'Total Expense' : 'মোট খরচ',
      value: formatTaka(grandTotal, { lang }),
      color: '#0F766E',
      highlight: true,
    },
    {
      label: isEn ? 'Entries' : 'মোট এন্ট্রি',
      value: formatDigits(payload.rows.length, lang),
      sub:
        activeDays > 1
          ? formatCountUnit(activeDays, 'day', 'days', 'দিন', lang, '')
          : undefined,
    },
    {
      label: isEn ? 'Daily Average' : 'দৈনিক গড়',
      value: formatTaka(avgPerDay, { lang }),
    },
    {
      label: isEn ? 'Top Category' : 'সর্বোচ্চ খাত',
      value: topCat ? topCat.label : '—',
      sub: topCat ? formatTaka(topCat.amount, { lang }) : undefined,
    },
  ]);

  const catCardHtml = renderCategoryBreakdownHtml(
    isEn ? 'Spending by Category' : 'ক্যাটাগরি অনুযায়ী খরচ',
    catBreakdown,
    payload.c,
    lang
  );

  const daySectionsHtml = Array.from(byDay.entries())
    .map(([dateIso, dayEntries]) => {
      const daySum = dayEntries.reduce((s, e) => s + e.amt, 0);
      const rowsHtml = dayEntries
        .map((e) => {
          const dt = new Date(e.ts);
          const hhmm = Number.isFinite(dt.getTime())
            ? `${formatDigits(String(dt.getHours()).padStart(2, '0'), lang)}:${formatDigits(
                String(dt.getMinutes()).padStart(2, '0'),
                lang
              )}`
            : '—';
          return `
            <tr>
              <td style="white-space:nowrap;">${escapeHtml(hhmm)}</td>
              <td>${escapeHtml(resolveCatMapLabel(e.c, lang, payload.cats))}</td>
              ${payload.n ? `<td>${escapeHtml(e.n || '—')}</td>` : ''}
              <td style="white-space:nowrap;">${escapeHtml(getAccountLabel(e.a || 'cash', lang))}</td>
              <td class="num" style="font-weight:700;">${escapeHtml(formatTaka(e.amt, { lang }))}</td>
            </tr>
          `;
        })
        .join('');

      const colspan = payload.n ? 4 : 3;
      const entryCountText = formatCountUnit(
        dayEntries.length,
        'entry',
        'entries',
        'এন্ট্রি',
        lang
      );

      return `
        <h2 class="report-section-heading">
          <span>${escapeHtml(formatBengaliDate(dateIso, false, lang))}</span>
          <span class="report-section-sub">${escapeHtml(isEn ? 'Day Total: ' : 'দিনের মোট: ')}${escapeHtml(
            formatTaka(daySum, { lang })
          )}</span>
        </h2>
        <table>
          <thead>
            <tr>
              <th style="width:12%;">${escapeHtml(isEn ? 'Time' : 'সময়')}</th>
              <th style="width:${payload.n ? '25%' : '42%'};">${escapeHtml(
                isEn ? 'Category' : 'ক্যাটাগরি'
              )}</th>
              ${payload.n ? `<th style="width:31%;">${escapeHtml(isEn ? 'Note' : 'নোট')}</th>` : ''}
              <th style="width:${payload.n ? '14%' : '22%'};">${escapeHtml(
                isEn ? 'Account' : 'অ্যাকাউন্ট'
              )}</th>
              <th class="num" style="width:${payload.n ? '18%' : '24%'};">${escapeHtml(
                isEn ? 'Amount' : 'পরিমাণ'
              )}</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr class="totals">
              <td colspan="${colspan}">${escapeHtml(
                isEn ? `Day Subtotal (${entryCountText})` : `দিনের উপমোট (${entryCountText})`
              )}</td>
              <td class="num" style="color:#0F766E;">${escapeHtml(formatTaka(daySum, { lang }))}</td>
            </tr>
          </tbody>
        </table>
      `;
    })
    .join('');

  const grandCountText = formatCountUnit(payload.rows.length, 'entry', 'entries', 'এন্ট্রি', lang);
  const grandBannerHtml = `
    <div class="report-grand-banner totals">
      <span>${escapeHtml(
        isEn ? `Grand Total (${grandCountText})` : `সর্বমোট খরচ (${grandCountText})`
      )}</span>
      <span class="num">${escapeHtml(formatTaka(grandTotal, { lang }))}</span>
    </div>
  `;

  const bodyHtml = `
    <div class="report-document">
      ${renderHeaderHtml(payload.t, effectivePeriod, generatedLabel)}
      ${summaryHtml}
      ${catCardHtml}
      ${daySectionsHtml}
      ${grandBannerHtml}
      ${renderFooterHtml(generatedLabel, lang)}
    </div>
  `;

  return {
    hasData: true,
    title: payload.t,
    periodLabel: effectivePeriod,
    documentTitle: docTitle,
    filenameBase,
    bodyHtml,
    lang,
  };
}

function renderMonthlyFromPayload(
  payload: MonthlyReportPayload
): BuiltHtmlReport {
  const lang = payload.l;
  const isEn = lang === 'en';
  const generatedLabel = isEn
    ? `Generated: ${formatBengaliDate(payload.g, false, 'en')}`
    : `তৈরির তারিখ: ${formatBengaliDate(payload.g, false, 'bn')}`;
  const partSuffix = payload.part
    ? ` (${isEn ? `Part ${payload.part.i}/${payload.part.n}: ${payload.part.label}` : `অংশ ${formatDigits(payload.part.i, lang)}/${formatDigits(payload.part.n, lang)}: ${payload.part.label}`})`
    : '';
  const effectivePeriod = `${payload.p}${partSuffix}`;
  const docTitle = sanitizeFileSlug(
    isEn
      ? `Hisab-Monthly-Report-${payload.p}${payload.part ? `-part${payload.part.i}` : ''}`
      : `হিসাব-মাসিক-খরচ-${effectivePeriod}`
  );
  const filenameBase = `hisab-monthly-${payload.m}${payload.part ? `-part${payload.part.i}` : ''}`;

  const monthExpenses = payload.rows;
  const monthEstItems = payload.estItems;
  const budgetProg = payload.budget;
  const summary = payload.summary;
  const filteredSpent = monthExpenses.reduce((s, e) => s + e.amt, 0);
  const balanceChange = summary.netChg;

  const summaryCards = [];
  if (summary.open !== undefined && summary.close !== undefined) {
    summaryCards.push(
      {
        label: isEn ? 'Opening Balance' : 'মাসের শুরুর ব্যালেন্স',
        value: formatTaka(summary.open, { lang }),
        color: '#6366F1',
      },
      {
        label: isEn ? 'Total Income' : 'মোট আয়',
        value: formatTaka(summary.inc, { lang }),
        color: '#0F766E',
      },
      {
        label:
          payload.cf && payload.cf !== 'all'
            ? isEn
              ? 'Filtered Expense'
              : 'ফিল্টারকৃত খরচ'
            : payload.part
              ? isEn
                ? 'Part Expense'
                : 'এই অংশের খরচ'
              : isEn
                ? 'Total Expense'
                : 'মোট খরচ',
        value: formatTaka(filteredSpent, { lang }),
        color: '#DC2626',
        sub:
          (payload.cf && payload.cf !== 'all') || payload.part
            ? `${isEn ? 'Month Total: ' : 'মাসের মোট: '}${formatTaka(summary.exp, { lang })}`
            : undefined,
      },
      {
        label: isEn ? 'Closing Balance' : 'মাসের শেষ ব্যালেন্স',
        value: formatTaka(summary.close, { lang }),
        color: summary.close >= 0 ? '#059669' : '#DC2626',
        highlight: true,
        sub: `${isEn ? 'Net Change: ' : 'নিট পরিবর্তন: '}${formatTaka(balanceChange, { showSign: true, lang })}`,
      },
      {
        label: isEn ? 'No-Spend Days' : 'খরচ ছাড়া দিন',
        value: formatDigits(summary.noSpend, lang),
        sub: `${isEn ? 'Net Savings: ' : 'নিট সঞ্চয়: '}${formatTaka(summary.sav, { lang })}`,
      }
    );
  } else {
    summaryCards.push(
      {
        label: isEn ? 'Total Income' : 'মোট আয়',
        value: formatTaka(summary.inc, { lang }),
        color: '#0F766E',
        highlight: true,
      },
      {
        label:
          payload.cf && payload.cf !== 'all'
            ? isEn
              ? 'Filtered Expense'
              : 'ফিল্টারকৃত খরচ'
            : payload.part
              ? isEn
                ? 'Part Expense'
                : 'এই অংশের খরচ'
              : isEn
                ? 'Total Expense'
                : 'মোট খরচ',
        value: formatTaka(filteredSpent, { lang }),
        sub:
          (payload.cf && payload.cf !== 'all') || payload.part
            ? `${isEn ? 'Month Total: ' : 'মাসের মোট: '}${formatTaka(summary.exp, { lang })}`
            : undefined,
      },
      {
        label: isEn ? 'Balance Change' : 'ব্যালেন্স পরিবর্তন',
        value: formatTaka(balanceChange, { showSign: true, lang }),
        color: balanceChange >= 0 ? '#059669' : '#DC2626',
        sub: `${isEn ? 'Net Savings: ' : 'নিট সঞ্চয়: '}${formatTaka(summary.sav, { lang })}`,
      },
      {
        label: isEn ? 'No-Spend Days' : 'খরচ ছাড়া দিন',
        value: formatDigits(summary.noSpend, lang),
      }
    );
  }

  const summaryHtml = renderSummaryCardsHtml(summaryCards);


  let budgetHtml = '';
  if (budgetProg.b > 0 || budgetProg.est > 0 || budgetProg.act > 0) {
    const barColor =
      budgetProg.aPct >= 100
        ? '#DC2626'
        : budgetProg.aPct >= 80
          ? '#D97706'
          : '#0F766E';
    const barW = Math.min(100, Math.max(0, budgetProg.aPct)).toFixed(1);
    const markerLeft = Math.min(98.5, Math.max(1.5, budgetProg.ePct)).toFixed(1);

    budgetHtml = `
      <div class="card" style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <span style="font-size:14px;font-weight:700;color:#0F172A;">${escapeHtml(
            isEn ? 'Monthly Budget · Estimated vs Actual' : 'মাসিক বাজেট · সম্ভাব্য বনাম আসল'
          )}</span>
          <span style="font-size:11px;font-weight:600;color:#475569;">${escapeHtml(
            budgetProg.allExp
              ? isEn
                ? 'Mode: All daily expenses'
                : 'হিসাব: সব দৈনিক খরচ'
              : isEn
                ? 'Mode: Ticked estimated only'
                : 'হিসাব: সম্পন্ন সম্ভাব্য খরচ'
          )}</span>
        </div>
        <div class="report-summary-grid" style="margin-bottom:4px;">
          <div class="card" style="background:#FFFFFF;">
            <div class="report-card-label">${escapeHtml(isEn ? 'Monthly Budget' : 'বাজেট')}</div>
            <div class="report-card-value">${escapeHtml(formatTaka(budgetProg.b, { lang }))}</div>
          </div>
          <div class="card" style="background:#FFFFFF;">
            <div class="report-card-label">${escapeHtml(isEn ? 'Estimated Total' : 'মোট সম্ভাব্য')}</div>
            <div class="report-card-value" style="color:#D97706;">${escapeHtml(
              formatTaka(budgetProg.est, { lang })
            )}</div>
          </div>
          <div class="card" style="background:#FFFFFF;">
            <div class="report-card-label">${escapeHtml(isEn ? 'Actual Spent' : 'আসল খরচ')}</div>
            <div class="report-card-value" style="color:${
              budgetProg.over > 0 ? '#DC2626' : '#0F766E'
            };">${escapeHtml(formatTaka(budgetProg.act, { lang }))}</div>
          </div>
          <div class="card" style="background:#FFFFFF;">
            <div class="report-card-label">${escapeHtml(
              budgetProg.rem >= 0
                ? isEn
                  ? 'Remaining'
                  : 'বাকি বাজেট'
                : isEn
                  ? 'Over Budget'
                  : 'বাজেট অতিক্রম'
            )}</div>
            <div class="report-card-value" style="color:${
              budgetProg.rem >= 0 ? '#059669' : '#DC2626'
            };">${escapeHtml(formatTaka(Math.abs(budgetProg.rem), { lang }))}</div>
          </div>
        </div>
        ${
          budgetProg.b > 0
            ? `<div class="report-budget-track">
                 <div class="report-budget-fill" style="width:${barW}%;background:${barColor};"></div>
                 ${
                   budgetProg.est > 0
                     ? `<div class="report-budget-marker" style="left:${markerLeft}%;"></div>`
                     : ''
                 }
               </div>`
            : ''
        }
      </div>
    `;
  }

  let estTableHtml = '';
  if (monthEstItems.length > 0) {
    let estSum = 0;
    let actSum = 0;
    const estRowsHtml = monthEstItems
      .map((it) => {
        estSum += it.est;
        const act = it.done ? it.act ?? it.est : 0;
        actSum += act;
        const diff = it.done ? it.est - act : 0;
        const diffHtml = !it.done
          ? '—'
          : diff >= 0
            ? `<span style="color:#059669;font-weight:700;">${escapeHtml(
                `${isEn ? 'Saved ' : 'সাশ্রয় '}${formatTaka(diff, { lang })}`
              )}</span>`
            : `<span style="color:#DC2626;font-weight:700;">${escapeHtml(
                `${isEn ? 'Over ' : 'বেশি '}${formatTaka(Math.abs(diff), { lang })}`
              )}</span>`;
        return `
          <tr>
            <td>${escapeHtml(it.name)}</td>
            <td>${escapeHtml(resolveCatMapLabel(it.c, lang, payload.cats))}</td>
            <td class="num">${escapeHtml(formatTaka(it.est, { lang }))}</td>
            <td class="num">${escapeHtml(
              it.done ? formatTaka(act, { lang }) : isEn ? 'Pending' : 'বাকি'
            )}</td>
            <td class="num">${diffHtml}</td>
          </tr>
        `;
      })
      .join('');
    const totDiff = estSum - actSum;
    estTableHtml = `
      <h2 class="report-section-heading">
        <span>${escapeHtml(isEn ? 'Estimated vs Actual Items' : 'সম্ভাব্য বনাম আসল খরচের তালিকা')}</span>
        <span class="report-section-sub">${escapeHtml(
          `${formatDigits(monthEstItems.filter((i) => i.done).length, lang)}/${formatDigits(
            monthEstItems.length,
            lang
          )} ${isEn ? 'completed' : 'সম্পন্ন'}`
        )}</span>
      </h2>
      <table>
        <thead>
          <tr>
            <th style="width:32%;">${escapeHtml(isEn ? 'Estimated Item' : 'সম্ভাব্য খরচের খাত')}</th>
            <th style="width:20%;">${escapeHtml(isEn ? 'Category' : 'ক্যাটাগরি')}</th>
            <th class="num" style="width:16%;">${escapeHtml(isEn ? 'Estimated' : 'সম্ভাব্য')}</th>
            <th class="num" style="width:16%;">${escapeHtml(isEn ? 'Actual' : 'আসল')}</th>
            <th class="num" style="width:16%;">${escapeHtml(isEn ? 'Difference' : 'পার্থক্য')}</th>
          </tr>
        </thead>
        <tbody>
          ${estRowsHtml}
          <tr class="totals">
            <td colspan="2">${escapeHtml(isEn ? 'Estimated Items Total' : 'সম্ভাব্য খরচের মোট')}</td>
            <td class="num">${escapeHtml(formatTaka(estSum, { lang }))}</td>
            <td class="num">${escapeHtml(formatTaka(actSum, { lang }))}</td>
            <td class="num" style="color:${totDiff >= 0 ? '#059669' : '#DC2626'};">${escapeHtml(
              totDiff >= 0
                ? `${isEn ? 'Saved ' : 'সাশ্রয় '}${formatTaka(totDiff, { lang })}`
                : `${isEn ? 'Over ' : 'বেশি '}${formatTaka(Math.abs(totDiff), { lang })}`
            )}</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  const catMap = new Map<string, number>();
  const accMap = new Map<AccountId, number>();
  const dayMap = new Map<string, { count: number; total: number }>();

  for (const e of monthExpenses) {
    catMap.set(e.c, (catMap.get(e.c) || 0) + e.amt);
    const acc = e.a || 'cash';
    accMap.set(acc, (accMap.get(acc) || 0) + e.amt);
    const curD = dayMap.get(e.d) || { count: 0, total: 0 };
    curD.count += 1;
    curD.total += e.amt;
    dayMap.set(e.d, curD);
  }

  const catItems = Array.from(catMap.entries())
    .map(([cid, amount]) => ({
      label: resolveCatMapLabel(cid, lang, payload.cats),
      amount,
      percent: filteredSpent > 0 ? (amount / filteredSpent) * 100 : 0,
      color: resolveCatMapColor(cid, payload.cats),
    }))
    .sort((a, b) => b.amount - a.amount);

  const catSectionHtml = renderCategoryBreakdownHtml(
    isEn ? 'Category Totals' : 'ক্যাটাগরি অনুযায়ী মোট খরচ',
    catItems,
    payload.c,
    lang
  );

  const days = getDaysInMonth(payload.m);
  const dayTotals = Array.from({ length: days }, (_, idx) => ({ day: idx + 1, amount: 0 }));
  for (const e of monthExpenses) {
    const dNum = Number(e.d.slice(8, 10));
    if (dNum >= 1 && dNum <= days) dayTotals[dNum - 1].amount += e.amt;
  }

  let dayWiseHtml = '';
  if (monthExpenses.length > 0) {
    const barChartCard = payload.c
      ? `<div class="chart">
           <div class="report-chart-title">${escapeHtml(
             isEn ? 'Day-wise Spending Bar Chart' : 'দৈনিক খরচের বার চার্ট'
           )}</div>
           ${renderDailyBarChartSvg(dayTotals, lang)}
         </div>`
      : '';
    const activeDayRows = Array.from(dayMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(
        ([dateIso, st]) => `
        <tr>
          <td>${escapeHtml(formatBengaliDate(dateIso, false, lang))}</td>
          <td class="num">${escapeHtml(formatDigits(st.count, lang))}</td>
          <td class="num" style="font-weight:700;">${escapeHtml(formatTaka(st.total, { lang }))}</td>
        </tr>
      `
      )
      .join('');

    dayWiseHtml = `
      ${barChartCard}
      <h2 class="report-section-heading">
        <span>${escapeHtml(isEn ? 'Day-wise Totals' : 'তারিখ অনুযায়ী দৈনিক মোট খরচ')}</span>
        <span class="report-section-sub">${escapeHtml(
          formatCountUnit(dayMap.size, 'day', 'days', 'দিন', lang, '')
        )}</span>
      </h2>
      <table>
        <thead>
          <tr>
            <th style="width:52%;">${escapeHtml(isEn ? 'Date' : 'তারিখ')}</th>
            <th class="num" style="width:20%;">${escapeHtml(isEn ? 'Entries' : 'এন্ট্রি')}</th>
            <th class="num" style="width:28%;">${escapeHtml(isEn ? 'Day Total' : 'মোট খরচ')}</th>
          </tr>
        </thead>
        <tbody>
          ${activeDayRows}
          <tr class="totals">
            <td>${escapeHtml(isEn ? 'Total' : 'সর্বমোট')}</td>
            <td class="num">${escapeHtml(formatDigits(monthExpenses.length, lang))}</td>
            <td class="num" style="color:#0F766E;">${escapeHtml(formatTaka(filteredSpent, { lang }))}</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  const accRows = ALL_ACCOUNTS.map((acc) => ({
    acc,
    amount: accMap.get(acc) || 0,
  })).filter((x) => x.amount > 0);

  let accountHtml = '';
  if (accRows.length >= 2) {
    accountHtml = `
      <h2 class="report-section-heading">
        <span>${escapeHtml(isEn ? 'Account-wise Spending' : 'অ্যাকাউন্ট অনুযায়ী খরচ')}</span>
      </h2>
      <table>
        <thead>
          <tr>
            <th style="width:50%;">${escapeHtml(isEn ? 'Account' : 'অ্যাকাউন্ট')}</th>
            <th class="num" style="width:22%;">${escapeHtml(isEn ? 'Share' : 'শতাংশ')}</th>
            <th class="num" style="width:28%;">${escapeHtml(isEn ? 'Amount' : 'পরিমাণ')}</th>
          </tr>
        </thead>
        <tbody>
          ${accRows
            .map(
              (ar) => `
            <tr>
              <td><span class="report-legend-dot" style="background:${ACCOUNT_COLORS[ar.acc]};margin-right:6px;vertical-align:middle;"></span>${escapeHtml(
                getAccountLabel(ar.acc, lang)
              )}</td>
              <td class="num">${escapeHtml(
                filteredSpent > 0 ? formatPercent((ar.amount / filteredSpent) * 100, lang) : formatPercent(0, lang)
              )}</td>
              <td class="num" style="font-weight:700;">${escapeHtml(formatTaka(ar.amount, { lang }))}</td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
    `;
  } else if (accRows.length === 1) {
    accountHtml = `
      <div class="report-inline-summary-line">
        <span class="report-legend-dot" style="background:${ACCOUNT_COLORS[accRows[0].acc]};margin-right:6px;vertical-align:middle;"></span>
        <span>${escapeHtml(isEn ? 'Account' : 'অ্যাকাউন্ট')}: ${escapeHtml(
      getAccountLabel(accRows[0].acc, lang)
    )} — ${escapeHtml(formatTaka(accRows[0].amount, { lang }))}</span>
      </div>
    `;
  }

  let expenseTableHtml = '';
  if (monthExpenses.length > 0) {
    const colspan = payload.n ? 4 : 3;
    const rowsHtml = monthExpenses
      .map(
        (e) => `
      <tr>
        <td style="white-space:nowrap;">${escapeHtml(formatBengaliDate(e.d, false, lang))}</td>
        <td>${escapeHtml(resolveCatMapLabel(e.c, lang, payload.cats))}</td>
        ${payload.n ? `<td>${escapeHtml(e.n || '—')}</td>` : ''}
        <td style="white-space:nowrap;">${escapeHtml(getAccountLabel(e.a || 'cash', lang))}</td>
        <td class="num" style="font-weight:700;">${escapeHtml(formatTaka(e.amt, { lang }))}</td>
      </tr>
    `
      )
      .join('');
    const expCountText = formatCountUnit(
      monthExpenses.length,
      'entry',
      'entries',
      'এন্ট্রি',
      lang
    );

    expenseTableHtml = `
      <h2 class="report-section-heading">
        <span>${escapeHtml(isEn ? 'Full Expense List' : 'সকল খরচের বিস্তারিত তালিকা')}</span>
        <span class="report-section-sub">${escapeHtml(expCountText)}</span>
      </h2>
      <table>
        <thead>
          <tr>
            <th style="width:${payload.n ? '18%' : '24%'};">${escapeHtml(
              isEn ? 'Date' : 'তারিখ'
            )}</th>
            <th style="width:${payload.n ? '21%' : '36%'};">${escapeHtml(
              isEn ? 'Category' : 'ক্যাটাগরি'
            )}</th>
            ${payload.n ? `<th style="width:30%;">${escapeHtml(isEn ? 'Note' : 'নোট')}</th>` : ''}
            <th style="width:${payload.n ? '14%' : '18%'};">${escapeHtml(
              isEn ? 'Account' : 'অ্যাকাউন্ট'
            )}</th>
            <th class="num" style="width:${payload.n ? '17%' : '22%'};">${escapeHtml(
              isEn ? 'Amount' : 'পরিমাণ'
            )}</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr class="totals">
            <td colspan="${colspan}">${escapeHtml(
              isEn ? `Grand Total (${expCountText})` : `সর্বমোট খরচ (${expCountText})`
            )}</td>
            <td class="num" style="color:#0F766E;">${escapeHtml(formatTaka(filteredSpent, { lang }))}</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  const bodyHtml = `
    <div class="report-document">
      ${renderHeaderHtml(payload.t, effectivePeriod, generatedLabel)}
      ${summaryHtml}
      ${budgetHtml}
      ${estTableHtml}
      ${catSectionHtml}
      ${dayWiseHtml}
      ${accountHtml}
      ${expenseTableHtml}
      ${renderFooterHtml(generatedLabel, lang)}
    </div>
  `;

  return {
    hasData: true,
    title: payload.t,
    periodLabel: effectivePeriod,
    documentTitle: docTitle,
    filenameBase,
    bodyHtml,
    lang,
  };
}

function getBazarDebtStatusMeta(
  status: 'pending' | 'partial' | 'received' | 'written_off' | 'settled_mixed',
  lang: Language
): { text: string; color: string } {
  const isEn = lang === 'en';
  if (status === 'received') return { text: isEn ? 'Received Back' : 'আদায় হয়েছে', color: '#059669' };
  if (status === 'written_off') return { text: isEn ? 'Written Off (My Cost)' : 'ছেড়ে দিয়েছি (আমার খরচ)', color: '#B45309' };
  if (status === 'settled_mixed') return { text: isEn ? 'Settled (Received & Written Off)' : 'আদায় ও ছেড়ে দেওয়া সমন্বিত', color: '#0F766E' };
  if (status === 'partial') return { text: isEn ? 'Partially Resolved' : 'আংশিক আদায়', color: '#0284C7' };
  return { text: isEn ? 'Pending Receivable' : 'পাওনা বাকি', color: '#DC2626' };
}

function getCompactTripHomeCostStats(trip: CompactBazarTrip) {
  const isHome = trip.src === 'home_budget';
  const extraAmt = trip.exAmt || trip.debt?.tot || 0;
  const homeBudgetSpent = isHome
    ? trip.b > 0
      ? Math.min(trip.tot, trip.b)
      : Math.max(0, trip.tot - extraAmt)
    : 0;
  const receivedBack = trip.debt ? trip.debt.rec : 0;
  const writtenOff = trip.debt ? trip.debt.wo : 0;
  const pendingDue = trip.debt ? trip.debt.rem : 0;

  return {
    isHome,
    extraAmt,
    homeBudgetSpent,
    receivedBack,
    writtenOff,
    pendingDue,
  };
}

function renderMyCostLineHtml(
  stats: {
    homeBudgetSpent: number;
    receivedBack: number;
    writtenOff: number;
    pendingDue: number;
  },
  lang: Language,
  prefixLabel?: string
): string {
  const isEn = lang === 'en';
  const parts = isEn
    ? [
        `${prefixLabel ? `${escapeHtml(prefixLabel)}: ` : ''}Home budget spent ${escapeHtml(
          formatTaka(stats.homeBudgetSpent, { lang })
        )}`,
        `Received back ${escapeHtml(formatTaka(stats.receivedBack, { lang }))}`,
        `<span class="report-written-off-chip">Written off (my cost) ${escapeHtml(
          formatTaka(stats.writtenOff, { lang })
        )}</span>`,
      ]
    : [
        `${prefixLabel ? `${escapeHtml(prefixLabel)}: ` : ''}বাড়ির বাজেটে খরচ ${escapeHtml(
          formatTaka(stats.homeBudgetSpent, { lang })
        )}`,
        `ফেরত পেয়েছি ${escapeHtml(formatTaka(stats.receivedBack, { lang }))}`,
        `<span class="report-written-off-chip">ছেড়ে দিয়েছি (আমার খরচ) ${escapeHtml(
          formatTaka(stats.writtenOff, { lang })
        )}</span>`,
      ];

  if (stats.pendingDue > 0) {
    parts.push(
      isEn
        ? `Pending due ${escapeHtml(formatTaka(stats.pendingDue, { lang }))}`
        : `বাকি পাওনা ${escapeHtml(formatTaka(stats.pendingDue, { lang }))}`
    );
  }
  return parts.join(' · ');
}

function renderCompactTripCardAndTableHtml(
  trip: CompactBazarTrip,
  includeNotes: boolean,
  lang: Language
): string {
  const isEn = lang === 'en';
  const stats = getCompactTripHomeCostStats(trip);
  const noShopLabel = isEn ? 'No shop entered' : 'দোকান লেখা নেই';

  const sourceLabel = stats.isHome
    ? `${isEn ? 'Home Budget' : 'বাড়ির বাজেট'}${trip.fw ? ` (${trip.fw})` : ''}`
    : `${isEn ? 'Own Money' : 'নিজের টাকা'} (${getAccountLabel(trip.acc || 'cash', lang)})`;

  const infoParts: string[] = [];
  if (trip.b > 0) {
    infoParts.push(`${isEn ? 'Budget: ' : 'বাজেট: '}${formatTaka(trip.b, { lang })}`);
    const diff = trip.b - trip.tot;
    if (diff > 0) {
      infoParts.push(`${isEn ? 'Leftover: ' : 'বাঁচা টাকা: '}${formatTaka(diff, { lang })}`);
    } else if (diff < 0) {
      infoParts.push(
        `${isEn ? 'Extra Paid: ' : 'অতিরিক্ত খরচ: '}${formatTaka(Math.abs(diff), { lang })}`
      );
    }
  }
  if ((trip.lRet || 0) > 0) {
    infoParts.push(
      `${isEn ? 'Returned Home: ' : 'বাড়িতে ফেরত: '}${formatTaka(trip.lRet || 0, { lang })}`
    );
  }
  if ((trip.lKept || 0) > 0) {
    infoParts.push(
      `${isEn ? 'Added to Balance: ' : 'ব্যালেন্সে যোগ: '}${formatTaka(trip.lKept || 0, { lang })}`
    );
  }

  const shopGroups = new Map<string, CompactBazarItem[]>();
  for (const it of trip.items) {
    const shop = it.shop?.trim() || noShopLabel;
    const list = shopGroups.get(shop) || [];
    list.push(it);
    shopGroups.set(shop, list);
  }
  const singleShopNameInTrip =
    shopGroups.size === 1 ? Array.from(shopGroups.keys())[0] : null;

  const homeCostHtml = stats.isHome
    ? `<div class="report-trip-summary-line" style="margin-top:6px;font-size:12px;color:#0F172A;line-height:1.5;">
         ${renderMyCostLineHtml(stats, lang)}
       </div>`
    : '';

  let extraDetailsHtml = '';
  if (stats.extraAmt > 0 || trip.debt) {
    const extraAcc = trip.exAcc || trip.debt?.acc || trip.acc || 'cash';
    const extraAccName = getAccountLabel(extraAcc, lang);
    const st = trip.debt ? getBazarDebtStatusMeta(trip.debt.st, lang) : null;
    const resolutions = [...(trip.debt?.res || [])].sort(
      (a, b) => a.d.localeCompare(b.d) || a.ts - b.ts
    );

    const resolutionLis = resolutions
      .map((r) => {
        const dStr = formatShortBengaliDate(r.d, lang);
        const noteSuffix = includeNotes && r.n ? ` — ${r.n}` : '';
        if (r.k === 'receive') {
          const toAcc = getAccountLabel(r.acc || 'cash', lang);
          const line = isEn
            ? `${dStr}: received ${formatTaka(r.amt, { lang })} → ${toAcc}${noteSuffix}`
            : `${dStr}: ফেরত আদায় ${formatTaka(r.amt, { lang })} → ${toAcc}${noteSuffix}`;
          return `<li style="color:#065F46;">• ${escapeHtml(line)}</li>`;
        }
        const line = isEn
          ? `${dStr}: written off ${formatTaka(r.amt, { lang })} (my cost)${noteSuffix}`
          : `${dStr}: ছেড়ে দেওয়া হয়েছে ${formatTaka(r.amt, { lang })} (আমার খরচ)${noteSuffix}`;
        return `<li style="color:#92400E;">• ${escapeHtml(line)}</li>`;
      })
      .join('');

    const paidFromLine = isEn
      ? `Extra ${formatTaka(stats.extraAmt, { lang })} paid from ${extraAccName}${
          st ? ` · Status: ${st.text}` : ''
        }`
      : `অতিরিক্ত ${formatTaka(stats.extraAmt, { lang })} দেওয়া হয়েছে ${extraAccName} থেকে${
          st ? ` · অবস্থা: ${st.text}` : ''
        }`;

    extraDetailsHtml = `
      <div class="report-trip-debt-box" style="margin-top:6px;">
        <div style="font-size:11.5px;font-weight:700;color:${st ? st.color : '#334155'};">
          ${escapeHtml(paidFromLine)}
        </div>
        ${
          resolutions.length > 0
            ? `<ul class="report-action-list">${resolutionLis}</ul>`
            : ''
        }
      </div>
    `;
  }

  const tripFilteredTotal = trip.items.reduce((s, it) => s + it.amt, 0);
  let groupedRowsHtml = '';
  for (const [shopName, shopItems] of shopGroups.entries()) {
    if (shopGroups.size >= 2) {
      const shopSubtotal = shopItems.reduce((s, it) => s + it.amt, 0);
      const shopCountTxt = formatCountUnit(shopItems.length, 'item', 'items', 'আইটেম', lang);
      groupedRowsHtml += `
        <tr class="shop-group-row">
          <td colspan="4">${escapeHtml(shopName)} (${escapeHtml(shopCountTxt)})</td>
          <td class="num" style="color:#0F766E;">${escapeHtml(formatTaka(shopSubtotal, { lang }))}</td>
        </tr>
      `;
    }
    for (const it of shopItems) {
      const fullName = `${it.name}${it.var ? ` (${it.var})` : ''}`;
      const unitPrice =
        it.rate ?? (it.qty > 0 ? Math.round((it.amt / it.qty) * 100) / 100 : it.amt);
      groupedRowsHtml += `
        <tr>
          <td style="padding-left:${shopGroups.size >= 2 ? '14px' : '8px'};">${escapeHtml(fullName)}${
            includeNotes && it.n
              ? `<div style="font-size:10.5px;color:#64748B;">${escapeHtml(it.n)}</div>`
              : ''
          }</td>
          <td class="num">${escapeHtml(formatDigits(it.qty, lang))}</td>
          <td>${escapeHtml(getBazarUnitLabel(it.unit, lang, true))}</td>
          <td class="num">${escapeHtml(formatTaka(unitPrice, { decimals: true, lang }))}</td>
          <td class="num" style="font-weight:700;">${escapeHtml(formatTaka(it.amt, { lang }))}</td>
        </tr>
      `;
    }
  }

  const tripItemCountTxt = formatCountUnit(trip.items.length, 'item', 'items', 'আইটেম', lang);
  const itemColHeader =
    shopGroups.size >= 2
      ? isEn
        ? 'Shop / Item'
        : 'দোকান / আইটেম'
      : isEn
        ? 'Item'
        : 'আইটেম';

  return `
    <div class="report-trip-meta">
      <div class="report-trip-meta-top" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
        <span style="font-size:13.5px;font-weight:700;color:#0F172A;">${escapeHtml(
          `${formatBengaliDate(trip.d, false, lang)} · ${sourceLabel}`
        )}</span>
        <span class="num" style="font-size:13.5px;font-weight:700;color:#0F766E;">${escapeHtml(
          `${isEn ? 'Spent: ' : 'মোট খরচ: '}${formatTaka(trip.tot, { lang })}`
        )}</span>
      </div>
      ${
        singleShopNameInTrip
          ? `<div class="report-trip-summary-line" style="font-size:11.5px;font-weight:600;color:#0F766E;margin-bottom:2px;">${escapeHtml(
              `${isEn ? 'Shop' : 'দোকান'}: ${singleShopNameInTrip}`
            )}</div>`
          : ''
      }
      ${
        infoParts.length > 0
          ? `<div class="report-trip-summary-line" style="font-size:11.5px;font-weight:600;color:#334155;">${escapeHtml(
              infoParts.join(' · ')
            )}</div>`
          : ''
      }
      ${homeCostHtml}
      ${extraDetailsHtml}
      ${
        includeNotes && trip.n
          ? `<div style="font-size:11px;color:#475569;margin-top:4px;">${escapeHtml(
              `${isEn ? 'Note: ' : 'নোট: '}${trip.n}`
            )}</div>`
          : ''
      }
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:42%;">${escapeHtml(itemColHeader)}</th>
          <th class="num" style="width:12%;">${escapeHtml(isEn ? 'Qty' : 'পরিমাণ')}</th>
          <th style="width:13%;">${escapeHtml(isEn ? 'Unit' : 'একক')}</th>
          <th class="num" style="width:15%;">${escapeHtml(isEn ? 'Rate' : 'দর')}</th>
          <th class="num" style="width:18%;">${escapeHtml(isEn ? 'Total' : 'মোট')}</th>
        </tr>
      </thead>
      <tbody>
        ${groupedRowsHtml}
        <tr class="totals">
          <td colspan="4">${escapeHtml(
            isEn ? `Trip Total (${tripItemCountTxt})` : `এই বাজারের মোট (${tripItemCountTxt})`
          )}</td>
          <td class="num" style="color:#0F766E;">${escapeHtml(formatTaka(tripFilteredTotal, { lang }))}</td>
        </tr>
      </tbody>
    </table>
  `;
}

function renderBazarFromPayload(
  payload: BazarReportPayload
): BuiltHtmlReport {
  const lang = payload.l;
  const isEn = lang === 'en';
  const noShopLabel = isEn ? 'No shop entered' : 'দোকান লেখা নেই';
  const generatedLabel = isEn
    ? `Generated: ${formatBengaliDate(payload.g, false, 'en')}`
    : `তৈরির তারিখ: ${formatBengaliDate(payload.g, false, 'bn')}`;
  const partSuffix = payload.part
    ? ` (${isEn ? `Part ${payload.part.i}/${payload.part.n}: ${payload.part.label}` : `অংশ ${formatDigits(payload.part.i, lang)}/${formatDigits(payload.part.n, lang)}: ${payload.part.label}`})`
    : '';
  const effectivePeriod = `${payload.p}${partSuffix}`;
  const docTitle = sanitizeFileSlug(
    isEn
      ? `Hisab-Bazar-Expenses-${effectivePeriod}`
      : `হিসাব-বাজারের-খরচ-${effectivePeriod}`
  );
  let baseFilename = 'hisab-bazar-report';
  if (payload.bMode === 'trip' && payload.trips[0]) {
    baseFilename = `hisab-bazar-${payload.trips[0].d}`;
  } else if (payload.bMode === 'month' && payload.m) {
    baseFilename = `hisab-bazar-${payload.m}`;
  } else if (payload.bMode === 'range' && payload.from && payload.to) {
    baseFilename = `hisab-bazar-${payload.from}_to_${payload.to}`;
  }
  const filenameBase = `${baseFilename}${payload.part ? `-part${payload.part.i}` : ''}`;

  if (payload.trips.length === 0) {
    return {
      hasData: false,
      title: payload.t,
      periodLabel: effectivePeriod,
      documentTitle: docTitle,
      filenameBase,
      bodyHtml: '',
      lang,
    };
  }

  const refMonthKey =
    payload.bMode === 'month' && payload.m
      ? payload.m
      : getMonthKeyFromDate(payload.trips[0].d);

  let totalBudget = 0;
  let totalSpent = 0;
  let totalItemsCount = 0;
  let pendingReceivable = 0;
  let homeTripsCount = 0;
  let totalHomeBudgetSpent = 0;
  let totalReceivedBack = 0;
  let totalWrittenOff = 0;
  const shopMap = new Map<string, { items: number; total: number }>();
  const l1Map = new Map<string, { name: string; total: number }>();

  for (const trip of payload.trips) {
    totalBudget += trip.b || 0;
    const tripFilteredSum = trip.items.reduce((s, it) => s + it.amt, 0);
    totalSpent += payload.cf && payload.cf !== 'all' ? tripFilteredSum : trip.tot;
    totalItemsCount += trip.items.length;

    const stats = getCompactTripHomeCostStats(trip);
    if (stats.isHome) {
      homeTripsCount += 1;
      totalHomeBudgetSpent += stats.homeBudgetSpent;
      totalReceivedBack += stats.receivedBack;
      totalWrittenOff += stats.writtenOff;
    }
    pendingReceivable += stats.pendingDue;

    for (const it of trip.items) {
      const shop = it.shop?.trim() || noShopLabel;
      const curShop = shopMap.get(shop) || { items: 0, total: 0 };
      curShop.items += 1;
      curShop.total += it.amt;
      shopMap.set(shop, curShop);

      const l1Entry = payload.l1[it.l1];
      const l1Name = l1Entry ? (isEn ? l1Entry.en : l1Entry.bn) : it.l1;
      const curL1 = l1Map.get(it.l1) || { name: l1Name, total: 0 };
      curL1.total += it.amt;
      l1Map.set(it.l1, curL1);
    }
  }

  const diffNet = totalBudget > 0 ? totalBudget - totalSpent : 0;
  const tripsCountStr = formatCountUnit(
    payload.trips.length,
    'trip',
    'trips',
    'ট্রিপ',
    lang
  );
  const itemsCountStr = formatCountUnit(
    totalItemsCount,
    'item',
    'items',
    'আইটেম',
    lang
  );

  const showSeparateMonthlyTotal =
    payload.bMode !== 'month' ||
    Boolean(payload.part) ||
    Math.abs(payload.monthTotal - totalSpent) > 0.01;

  const summaryCards: Parameters<typeof renderSummaryCardsHtml>[0] = [
    {
      label: isEn ? 'Total Bazar Spent' : 'মোট বাজার খরচ',
      value: formatTaka(totalSpent, { lang }),
      color: '#0F766E',
      highlight: true,
      sub: `${tripsCountStr} · ${itemsCountStr}`,
    },
    {
      label:
        totalBudget > 0
          ? isEn
            ? 'Planned Budget'
            : 'পরিকল্পিত বাজেট'
          : isEn
            ? 'Shops'
            : 'দোকান সংখ্যা',
      value:
        totalBudget > 0 ? formatTaka(totalBudget, { lang }) : formatDigits(shopMap.size, lang),
      sub:
        totalBudget > 0
          ? diffNet >= 0
            ? `${isEn ? 'Leftover: ' : 'সাশ্রয়: '}${formatTaka(diffNet, { lang })}`
            : `${isEn ? 'Extra: ' : 'অতিরিক্ত: '}${formatTaka(Math.abs(diffNet), { lang })}`
          : undefined,
    },
  ];

  if (showSeparateMonthlyTotal) {
    summaryCards.push({
      label: isEn
        ? `${formatBengaliMonthYear(refMonthKey, 'en')} Bazar Total`
        : `${formatBengaliMonthYear(refMonthKey, 'bn')} মোট বাজার`,
      value: formatTaka(payload.monthTotal, { lang }),
    });
  }

  summaryCards.push({
    label: isEn ? 'Pending Extra Due' : 'বাকি পাওনা (নিজের)',
    value: formatTaka(pendingReceivable, { lang }),
    color: pendingReceivable > 0 ? '#DC2626' : '#059669',
  });

  const summaryHtml = renderSummaryCardsHtml(summaryCards);

  const topMyCostHtml =
    homeTripsCount > 0
      ? `<div class="report-my-cost-banner">
           ${renderMyCostLineHtml(
             {
               homeBudgetSpent: totalHomeBudgetSpent,
               receivedBack: totalReceivedBack,
               writtenOff: totalWrittenOff,
               pendingDue: pendingReceivable,
             },
             lang,
             isEn ? 'My Real Cost Summary' : 'আমার প্রকৃত খরচের সারাংশ'
           )}
         </div>`
      : '';

  const l1Breakdown = Array.from(l1Map.values())
    .map((entry, idx) => ({
      label: entry.name,
      amount: entry.total,
      percent: totalSpent > 0 ? (entry.total / totalSpent) * 100 : 0,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
    }))
    .sort((a, b) => b.amount - a.amount);

  const catCardHtml = renderCategoryBreakdownHtml(
    isEn ? 'Spending by Category' : 'ক্যাটাগরি অনুযায়ী বাজার খরচ',
    l1Breakdown,
    payload.c,
    lang
  );

  let shopTotalsHtml = '';
  if (shopMap.size >= 2) {
    const shopTotalsRows = Array.from(shopMap.entries())
      .sort((a, b) => b[1].total - a[1].total)
      .map(
        ([shop, st]) => `
        <tr>
          <td>${escapeHtml(shop)}</td>
          <td class="num">${escapeHtml(formatDigits(st.items, lang))}</td>
          <td class="num" style="font-weight:700;">${escapeHtml(formatTaka(st.total, { lang }))}</td>
        </tr>
      `
      )
      .join('');

    shopTotalsHtml = `
      <h2 class="report-section-heading">
        <span>${escapeHtml(isEn ? 'Totals by Shop' : 'দোকান অনুযায়ী মোট খরচ')}</span>
      </h2>
      <table>
        <thead>
          <tr>
            <th style="width:54%;">${escapeHtml(isEn ? 'Shop Name' : 'দোকানের নাম')}</th>
            <th class="num" style="width:20%;">${escapeHtml(isEn ? 'Items' : 'আইটেম')}</th>
            <th class="num" style="width:26%;">${escapeHtml(isEn ? 'Total Spent' : 'মোট খরচ')}</th>
          </tr>
        </thead>
        <tbody>
          ${shopTotalsRows}
          <tr class="totals">
            <td>${escapeHtml(isEn ? 'All Shops Total' : 'সব দোকানের মোট')}</td>
            <td class="num">${escapeHtml(formatDigits(totalItemsCount, lang))}</td>
            <td class="num" style="color:#0F766E;">${escapeHtml(formatTaka(totalSpent, { lang }))}</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  const tripsHtml = payload.trips
    .map((trip) => renderCompactTripCardAndTableHtml(trip, payload.n, lang))
    .join('');

  const bodyHtml = `
    <div class="report-document">
      ${renderHeaderHtml(payload.t, effectivePeriod, generatedLabel)}
      ${summaryHtml}
      ${topMyCostHtml}
      ${catCardHtml}
      ${shopTotalsHtml}
      <h2 class="report-section-heading">
        <span>${escapeHtml(
          isEn ? 'Bazar Trips & Item Details' : 'বাজারের ট্রিপ ও বিস্তারিত তালিকা'
        )}</span>
        <span class="report-section-sub">${escapeHtml(tripsCountStr)}</span>
      </h2>
      ${tripsHtml}
      ${renderFooterHtml(generatedLabel, lang)}
    </div>
  `;

  return {
    hasData: true,
    title: payload.t,
    periodLabel: effectivePeriod,
    documentTitle: docTitle,
    filenameBase,
    bodyHtml,
    lang,
  };
}

function renderEstimatedFromPayload(
  payload: EstimatedReportPayload
): BuiltHtmlReport {
  const lang = payload.l;
  const isEn = lang === 'en';
  const generatedLabel = isEn
    ? `Generated: ${formatBengaliDate(payload.g, false, 'en')}`
    : `তৈরির তারিখ: ${formatBengaliDate(payload.g, false, 'bn')}`;

  const statusTag =
    payload.status === 'pending'
      ? isEn
        ? 'Pending Only'
        : 'শুধু বাকি আইটেম'
      : payload.status === 'completed'
        ? isEn
          ? 'Done Only'
          : 'শুধু হয়ে যাওয়া আইটেম'
        : '';

  const partSuffix = payload.part
    ? ` (${isEn ? `Part ${payload.part.i}/${payload.part.n}: ${payload.part.label}` : `অংশ ${formatDigits(payload.part.i, lang)}/${formatDigits(payload.part.n, lang)}: ${payload.part.label}`})`
    : '';
  const effectivePeriod = `${payload.p}${statusTag ? ` · ${statusTag}` : ''}${partSuffix}`;

  const docTitle = sanitizeFileSlug(
    isEn
      ? `Hisab-Estimated-Plan-${payload.m}${payload.part ? `-part${payload.part.i}` : ''}`
      : `হিসাব-সম্ভাব্য-খরচ-${effectivePeriod}`
  );
  const filenameBase = `hisab-estimated-${payload.m}${payload.part ? `-part${payload.part.i}` : ''}`;

  if (payload.rows.length === 0) {
    return {
      hasData: false,
      title: payload.t,
      periodLabel: effectivePeriod,
      documentTitle: docTitle,
      filenameBase,
      bodyHtml: '',
      lang,
    };
  }

  // Compute totals from payload.summary if available (keeps full month accuracy even when status-filtered or split), fallback to rows
  let rowEst = 0;
  let rowAct = 0;
  let rowDoneEst = 0;
  let rowPendingEst = 0;
  let rowDoneCount = 0;
  for (const r of payload.rows) {
    rowEst += r.est;
    if (r.done) {
      rowDoneCount += 1;
      rowDoneEst += r.est;
      rowAct += r.act ?? r.est;
    } else {
      rowPendingEst += r.est;
    }
  }
  rowEst = Math.round(rowEst * 100) / 100;
  rowAct = Math.round(rowAct * 100) / 100;
  rowDoneEst = Math.round(rowDoneEst * 100) / 100;
  rowPendingEst = Math.round(rowPendingEst * 100) / 100;

  const totalEst = payload.summary ? payload.summary.est : rowEst;
  const actualSoFar = payload.summary ? payload.summary.act : rowAct;
  const doneEst = payload.summary ? payload.summary.doneEst : rowDoneEst;
  const pendingEst = payload.summary ? payload.summary.pendingEst : rowPendingEst;
  const doneCount = payload.summary ? payload.summary.done : rowDoneCount;
  const totalCount = payload.summary ? payload.summary.total : payload.rows.length;
  const isFutureMonth =
    payload.summary?.isFuture !== undefined
      ? payload.summary.isFuture
      : payload.m > payload.g.slice(0, 7);
  const isPlanOnly = isFutureMonth || doneCount === 0;

  const budget = Math.max(0, payload.budget || 0);
  const remainingBudget = Math.round((budget - actualSoFar) * 100) / 100;
  const expectedTotal = Math.round((actualSoFar + pendingEst) * 100) / 100;
  const diffDone = Math.round((doneEst - actualSoFar) * 100) / 100; // + = saved, - = over
  const projectedOverBudget = budget > 0 ? Math.round((expectedTotal - budget) * 100) / 100 : 0;

  const itemsDoneLabel = isEn
    ? `${doneCount} of ${totalCount} done`
    : `${formatDigits(totalCount, lang)}টির মধ্যে ${formatDigits(doneCount, lang)}টি হয়েছে`;

  // 2. Summary cards (2 clean grids: Row 1 = 4 core budget/plan KPIs, Row 2 = 3 progress & expected KPIs)
  const summaryRow1Html = renderSummaryCardsHtml([
    {
      label: isEn ? 'Month Budget' : 'মাসিক বাজেট',
      value: budget > 0 ? formatTaka(budget, { lang }) : isEn ? 'Not set' : 'নির্ধারিত নয়',
      highlight: true,
      color: '#0F766E',
      sub:
        budget > 0
          ? remainingBudget >= 0
            ? `${isEn ? 'Remaining: ' : 'বাকি বাজেট: '}${formatTaka(remainingBudget, { lang })}`
            : `${isEn ? 'Over budget: ' : 'বাজেট অতিক্রম: '}${formatTaka(Math.abs(remainingBudget), { lang })}`
          : undefined,
    },
    {
      label: isEn ? 'Total Estimated' : 'সম্ভাব্য মোট',
      value: formatTaka(totalEst, { lang }),
      sub: itemsDoneLabel,
    },
    {
      label: isEn ? 'Actual Spent So Far' : 'এখন পর্যন্ত আসল খরচ',
      value: isPlanOnly && actualSoFar === 0
        ? `${formatTaka(0, { lang })}`
        : formatTaka(actualSoFar, { lang }),
      color: actualSoFar > 0 ? '#0F766E' : '#475569',
      sub: isPlanOnly
        ? isEn
          ? 'Plan — no actuals yet'
          : 'পরিকল্পনা — এখনো খরচ হয়নি'
        : isEn
          ? 'Ticked items only'
          : 'শুধু হয়ে যাওয়া আইটেম',
    },
    {
      label:
        doneCount === 0
          ? isEn
            ? 'Difference'
            : 'পার্থক্য'
          : diffDone >= 0
            ? isEn
              ? 'Saved vs Est.'
              : 'পার্থক্য (সাশ্রয়)'
            : isEn
              ? 'Over vs Est.'
              : 'পার্থক্য (বেশি)',
      value:
        doneCount === 0
          ? isEn
            ? 'Plan'
            : 'পরিকল্পনা'
          : `${diffDone >= 0 ? '↓ ' : '↑ '}${formatTaka(Math.abs(diffDone), { lang })}`,
      color: doneCount === 0 ? '#0284C7' : diffDone >= 0 ? '#059669' : '#DC2626',
      sub:
        doneCount > 0
          ? isEn
            ? `Est. ${formatTaka(doneEst, { lang })} → Act. ${formatTaka(actualSoFar, { lang })}`
            : `সম্ভাব্য ${formatTaka(doneEst, { lang })} → আসল ${formatTaka(actualSoFar, { lang })}`
          : undefined,
    },
  ]);

  const summaryRow2Html = renderSummaryCardsHtml([
    {
      label: isEn ? 'Items Done' : 'হয়ে যাওয়া আইটেম',
      value: itemsDoneLabel,
      sub: isEn
        ? `${totalCount - doneCount} pending`
        : `বাকি ${formatDigits(Math.max(0, totalCount - doneCount), lang)}টি`,
    },
    {
      label: isEn ? 'Remaining Budget' : 'বাকি বাজেট (বাজেট − আসল)',
      value:
        budget > 0
          ? remainingBudget >= 0
            ? formatTaka(remainingBudget, { lang })
            : `-${formatTaka(Math.abs(remainingBudget), { lang })}`
          : '—',
      color: budget <= 0 ? '#475569' : remainingBudget >= 0 ? '#059669' : '#DC2626',
      sub: budget > 0 && remainingBudget < 0
        ? isEn
          ? 'Budget already exceeded'
          : 'বাজেট ইতোমধ্যে ছাড়িয়েছে'
        : undefined,
    },
    {
      label: isEn ? 'Expected Final Total' : 'সম্ভাব্য চূড়ান্ত মোট',
      value: formatTaka(expectedTotal, { lang }),
      color: projectedOverBudget > 0 ? '#DC2626' : '#0F766E',
      sub:
        projectedOverBudget > 0
          ? isEn
            ? `⚠ Over budget by ${formatTaka(projectedOverBudget, { lang })}`
            : `⚠ বাজেটের চেয়ে ${formatTaka(projectedOverBudget, { lang })} বেশি হবে`
          : isEn
            ? `Actual + Pending (${formatTaka(pendingEst, { lang })})`
            : `আসল + বাকি সম্ভাব্য (${formatTaka(pendingEst, { lang })})`,
    },
  ]);

  // Plan-only notice and Over-budget warning banner
  const planBannerHtml = isPlanOnly
    ? `<div class="report-inline-summary-line" style="border-left:4px solid #0284C7;background:#F0F9FF;color:#0C4A6E;">
         ${escapeHtml(
           isEn
             ? 'Planning Month (পরিকল্পনা): No expenses have been ticked as spent yet. Estimated figures represent your budget plan.'
             : 'পরিকল্পনা (Plan): এই মাসের কোনো আইটেম এখনো আসল খরচ হিসেবে টিক দেওয়া হয়নি। সব হিসাব সম্ভাব্য পরিকল্পনার ভিত্তিতে দেখানো হয়েছে।'
         )}
       </div>`
    : '';

  const overBudgetBannerHtml =
    projectedOverBudget > 0
      ? `<div class="report-my-cost-banner" style="border-left-color:#DC2626;background:#FEF2F2;border-color:#FECACA;color:#7F1D1D;">
           <strong>${escapeHtml(isEn ? '⚠ Budget Warning: ' : '⚠ বাজেট সতর্কতা: ')}</strong>
           ${escapeHtml(
             isEn
               ? `If all pending items cost their estimate, total spending (${formatTaka(expectedTotal, { lang })}) will exceed your month budget (${formatTaka(budget, { lang })}) by ${formatTaka(projectedOverBudget, { lang })}.`
               : `বাকি সব আইটেমে সম্ভাব্য টাকা খরচ হলে মোট খরচ হবে ${formatTaka(expectedTotal, { lang })}, যা মাসিক বাজেট (${formatTaka(budget, { lang })}) থেকে ${formatTaka(projectedOverBudget, { lang })} বেশি।`
           )}
         </div>`
      : '';

  // Category aggregation from rows
  const catStatsMap = new Map<
    string,
    {
      cid: string;
      est: number;
      act: number;
      doneEst: number;
      pendingEst: number;
      doneCount: number;
      items: CompactEstimatedReportRow[];
    }
  >();

  for (const r of payload.rows) {
    let g = catStatsMap.get(r.c);
    if (!g) {
      g = {
        cid: r.c,
        est: 0,
        act: 0,
        doneEst: 0,
        pendingEst: 0,
        doneCount: 0,
        items: [],
      };
      catStatsMap.set(r.c, g);
    }
    g.est += r.est;
    if (r.done) {
      g.doneCount += 1;
      g.doneEst += r.est;
      g.act += r.act ?? r.est;
    } else {
      g.pendingEst += r.est;
    }
    g.items.push(r);
  }

  // Include any category with a budget limit even if 0 items when cf === 'all' and status === 'all'
  const catBudgets = payload.catBudgets || {};
  if (payload.status === 'all') {
    for (const cid of Object.keys(catBudgets)) {
      if (!catStatsMap.has(cid) && catBudgets[cid] > 0) {
        catStatsMap.set(cid, {
          cid,
          est: 0,
          act: 0,
          doneEst: 0,
          pendingEst: 0,
          doneCount: 0,
          items: [],
        });
      }
    }
  }

  const catGroups = Array.from(catStatsMap.values()).sort(
    (a, b) => b.est - a.est || b.act - a.act
  );

  // 6. Charts (Budget Progress Bar + Estimated vs Actual Category Chart)
  let chartsHtml = '';
  if (payload.c) {
    let budgetBarCard = '';
    if (budget > 0) {
      const actualPct = Math.min(100, Math.max(0, (actualSoFar / budget) * 100));
      const expectedPct = Math.min(99, Math.max(1, (expectedTotal / budget) * 100));
      const barColor =
        actualSoFar > budget
          ? '#DC2626'
          : actualPct >= 80
            ? '#D97706'
            : '#0F766E';
      budgetBarCard = `
        <div class="card" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span style="font-size:13.5px;font-weight:700;color:#0F172A;">${escapeHtml(
              isEn ? 'Monthly Budget Progress' : 'মাসিক বাজেট অগ্রগতি'
            )}</span>
            <span style="font-size:11.5px;font-weight:700;color:${barColor};">${escapeHtml(
              isEn
                ? `Actual: ${formatPercent((actualSoFar / budget) * 100, lang)} · Expected: ${formatPercent((expectedTotal / budget) * 100, lang)}`
                : `আসল: ${formatPercent((actualSoFar / budget) * 100, lang)} · সম্ভাব্য চূড়ান্ত: ${formatPercent((expectedTotal / budget) * 100, lang)}`
            )}</span>
          </div>
          <div class="report-budget-track">
            <div class="report-budget-fill" style="width:${actualPct.toFixed(1)}%;background:${barColor};"></div>
            <div class="report-budget-marker" style="left:${expectedPct.toFixed(1)}%;"></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:10.5px;color:#475569;margin-top:5px;">
            <span>${escapeHtml(isEn ? 'Fill = Actual spent' : 'রঙিন অংশ = আসল খরচ')}</span>
            <span>${escapeHtml(isEn ? 'Line = Expected final total' : 'দাগ = সম্ভাব্য চূড়ান্ত মোট')}</span>
          </div>
        </div>
      `;
    }

    const chartRows = catGroups
      .filter((g) => g.est > 0 || g.act > 0)
      .map((g) => ({
        label: resolveCatMapLabel(g.cid, lang, payload.cats),
        est: Math.round(g.est * 100) / 100,
        act: Math.round(g.act * 100) / 100,
        color: resolveCatMapColor(g.cid, payload.cats),
      }));

    const barChartCard =
      chartRows.length > 0
        ? `<div class="chart">
             <div class="report-chart-title">${escapeHtml(
               isEn ? 'Estimated vs Actual by Category' : 'ক্যাটাগরি অনুযায়ী সম্ভাব্য বনাম আসল খরচ'
             )}</div>
             ${renderEstimatedVsActualBarChartSvg(chartRows, lang)}
           </div>`
        : '';

    chartsHtml = `${budgetBarCard}${barChartCard}`;
  }

  // 3. Category-wise table with budget limit status
  let totalCatLimit = 0;
  const catTableRowsHtml = catGroups
    .map((g) => {
      const limit = catBudgets[g.cid] || 0;
      totalCatLimit += limit;
      const gEst = Math.round(g.est * 100) / 100;
      const gAct = Math.round(g.act * 100) / 100;
      const gDiff = Math.round((g.doneEst - gAct) * 100) / 100;

      let diffHtml = '<span style="color:#64748B;">—</span>';
      if (g.doneCount > 0) {
        if (gDiff > 0) {
          diffHtml = `<span style="color:#059669;font-weight:700;">↓ ${escapeHtml(
            `${isEn ? 'Saved ' : 'সাশ্রয় '}${formatTaka(gDiff, { lang })}`
          )}</span>`;
        } else if (gDiff < 0) {
          diffHtml = `<span style="color:#DC2626;font-weight:700;">↑ ${escapeHtml(
            `${isEn ? 'Over ' : 'বেশি '}${formatTaka(Math.abs(gDiff), { lang })}`
          )}</span>`;
        } else {
          diffHtml = `<span style="color:#475569;font-weight:600;">${escapeHtml(
            isEn ? 'Exact' : 'সমান'
          )}</span>`;
        }
      }

      let limitStatusHtml = '<span style="color:#64748B;">—</span>';
      if (limit > 0) {
        const refAmt = g.doneCount > 0 ? gAct : gEst;
        const ratio = refAmt / limit;
        if (refAmt > limit) {
          limitStatusHtml = `<span style="display:inline-block;padding:1px 6px;border-radius:4px;background:#FEE2E2;color:#B91C1C;font-weight:700;font-size:11px;">${escapeHtml(
            isEn ? 'Over Limit' : 'সীমা ছাড়িয়েছে'
          )}</span>`;
        } else if (ratio >= 0.8) {
          limitStatusHtml = `<span style="display:inline-block;padding:1px 6px;border-radius:4px;background:#FEF3C7;color:#B45309;font-weight:700;font-size:11px;">${escapeHtml(
            isEn ? 'Over 80%' : '৮০% ছাড়িয়েছে'
          )}</span>`;
        } else {
          limitStatusHtml = `<span style="display:inline-block;padding:1px 6px;border-radius:4px;background:#DCFCE7;color:#15803D;font-weight:700;font-size:11px;">${escapeHtml(
            isEn ? 'OK' : 'ঠিক আছে'
          )}</span>`;
        }
      }

      return `
        <tr>
          <td>
            <span class="report-legend-dot" style="background:${escapeHtml(resolveCatMapColor(g.cid, payload.cats))};margin-right:6px;vertical-align:middle;"></span>
            <span style="font-weight:600;">${escapeHtml(resolveCatMapLabel(g.cid, lang, payload.cats))}</span>
          </td>
          <td class="num">${limit > 0 ? escapeHtml(formatTaka(limit, { lang })) : '—'}</td>
          <td class="num">${escapeHtml(formatTaka(gEst, { lang }))}</td>
          <td class="num" style="font-weight:700;">${g.doneCount > 0 ? escapeHtml(formatTaka(gAct, { lang })) : escapeHtml(isPlanOnly ? (isEn ? 'Plan' : 'পরিকল্পনা') : formatTaka(0, { lang }))}</td>
          <td class="num">${diffHtml}</td>
          <td style="text-align:right;white-space:nowrap;">${limitStatusHtml}</td>
        </tr>
      `;
    })
    .join('');

  const catTableHtml = `
    <h2 class="report-section-heading">
      <span>${escapeHtml(isEn ? 'Category-wise Plan & Budget Status' : 'ক্যাটাগরি অনুযায়ী সম্ভাব্য খরচ ও বাজেট সীমা')}</span>
      <span class="report-section-sub">${escapeHtml(
        formatCountUnit(catGroups.length, 'category', 'categories', 'টি খাত', lang, '')
      )}</span>
    </h2>
    <table>
      <thead>
        <tr>
          <th style="width:26%;">${escapeHtml(isEn ? 'Category' : 'ক্যাটাগরি')}</th>
          <th class="num" style="width:14%;">${escapeHtml(isEn ? 'Limit' : 'বাজেট সীমা')}</th>
          <th class="num" style="width:15%;">${escapeHtml(isEn ? 'Estimated' : 'সম্ভাব্য')}</th>
          <th class="num" style="width:15%;">${escapeHtml(isEn ? 'Actual' : 'আসল')}</th>
          <th class="num" style="width:15%;">${escapeHtml(isEn ? 'Diff' : 'পার্থক্য')}</th>
          <th style="width:15%;text-align:right;">${escapeHtml(isEn ? 'Status' : 'অবস্থা')}</th>
        </tr>
      </thead>
      <tbody>
        ${catTableRowsHtml}
        <tr class="totals">
          <td>${escapeHtml(isEn ? 'Total' : 'সর্বমোট')}</td>
          <td class="num">${totalCatLimit > 0 ? escapeHtml(formatTaka(totalCatLimit, { lang })) : '—'}</td>
          <td class="num">${escapeHtml(formatTaka(rowEst, { lang }))}</td>
          <td class="num" style="color:#0F766E;">${escapeHtml(formatTaka(rowAct, { lang }))}</td>
          <td class="num" style="color:${rowDoneEst - rowAct >= 0 ? '#059669' : '#DC2626'};">${
            rowDoneCount > 0
              ? escapeHtml(
                  rowDoneEst - rowAct >= 0
                    ? `↓ ${formatTaka(rowDoneEst - rowAct, { lang })}`
                    : `↑ ${formatTaka(Math.abs(rowDoneEst - rowAct), { lang })}`
                )
              : '—'
          }</td>
          <td></td>
        </tr>
      </tbody>
    </table>
  `;

  // 4. Item list grouped by category with difference marks and status
  let groupedItemsRowsHtml = '';
  for (const g of catGroups) {
    if (g.items.length === 0) continue;
    const gLabel = resolveCatMapLabel(g.cid, lang, payload.cats);
    const gDoneTxt = isEn
      ? `${g.doneCount}/${g.items.length} done`
      : `${formatDigits(g.items.length, lang)}টির মধ্যে ${formatDigits(g.doneCount, lang)}টি`;
    groupedItemsRowsHtml += `
      <tr class="shop-group-row">
        <td colspan="2">
          <span class="report-legend-dot" style="background:${escapeHtml(resolveCatMapColor(g.cid, payload.cats))};margin-right:6px;vertical-align:middle;"></span>
          ${escapeHtml(gLabel)} (${escapeHtml(gDoneTxt)})
        </td>
        <td class="num">${escapeHtml(formatTaka(Math.round(g.est * 100) / 100, { lang }))}</td>
        <td class="num" style="color:#0F766E;">${g.doneCount > 0 ? escapeHtml(formatTaka(Math.round(g.act * 100) / 100, { lang })) : '—'}</td>
        <td class="num">${
          g.doneCount > 0
            ? g.doneEst - g.act >= 0
              ? `<span style="color:#059669;">↓ ${escapeHtml(formatTaka(Math.abs(g.doneEst - g.act), { lang }))}</span>`
              : `<span style="color:#DC2626;">↑ ${escapeHtml(formatTaka(Math.abs(g.doneEst - g.act), { lang }))}</span>`
            : '—'
        }</td>
      </tr>
    `;

    for (const it of g.items) {
      const act = it.done ? it.act ?? it.est : 0;
      const diff = it.done ? Math.round((it.est - act) * 100) / 100 : 0;

      const statusBadge = it.done
        ? `<span style="display:inline-block;padding:1px 6px;border-radius:4px;background:#DCFCE7;color:#15803D;font-weight:700;font-size:10.5px;">${escapeHtml(
            isEn ? 'Done' : 'হয়েছে'
          )}</span>`
        : `<span style="display:inline-block;padding:1px 6px;border-radius:4px;background:#FEF3C7;color:#B45309;font-weight:700;font-size:10.5px;">${escapeHtml(
            isFutureMonth ? (isEn ? 'Plan' : 'পরিকল্পনা') : isEn ? 'Pending' : 'বাকি'
          )}</span>`;

      const diffMark = !it.done
        ? '<span style="color:#64748B;">—</span>'
        : diff > 0
          ? `<span style="color:#059669;font-weight:700;">↓ ${escapeHtml(
              `${isEn ? 'Saved ' : 'সাশ্রয় '}${formatTaka(diff, { lang })}`
            )}</span>`
          : diff < 0
            ? `<span style="color:#DC2626;font-weight:700;">↑ ${escapeHtml(
                `${isEn ? 'Over ' : 'বেশি '}${formatTaka(Math.abs(diff), { lang })}`
              )}</span>`
            : `<span style="color:#475569;font-weight:600;">${escapeHtml(
                isEn ? 'Exact' : 'সমান'
              )}</span>`;

      const metaParts: string[] = [];
      if (it.done && it.d) metaParts.push(formatShortBengaliDate(it.d, lang));
      if (it.done && it.acc) metaParts.push(getAccountLabel(it.acc, lang));
      if (payload.n && it.n) metaParts.push(it.n);

      groupedItemsRowsHtml += `
        <tr>
          <td style="padding-left:14px;">
            <div style="font-weight:600;color:#0F172A;">${escapeHtml(it.name)}</div>
            ${
              metaParts.length > 0
                ? `<div style="font-size:10.5px;color:#64748B;">${escapeHtml(metaParts.join(' · '))}</div>`
                : ''
            }
          </td>
          <td style="white-space:nowrap;">${statusBadge}</td>
          <td class="num">${escapeHtml(formatTaka(it.est, { lang }))}</td>
          <td class="num" style="font-weight:700;">${it.done ? escapeHtml(formatTaka(act, { lang })) : '—'}</td>
          <td class="num">${diffMark}</td>
        </tr>
      `;
    }
  }

  const itemCountStr = formatCountUnit(payload.rows.length, 'item', 'items', 'আইটেম', lang);
  const groupedItemsTableHtml = `
    <h2 class="report-section-heading">
      <span>${escapeHtml(isEn ? 'Estimated Items by Category' : 'ক্যাটাগরি অনুযায়ী সম্ভাব্য খরচের তালিকা')}</span>
      <span class="report-section-sub">${escapeHtml(itemCountStr)}</span>
    </h2>
    <table>
      <thead>
        <tr>
          <th style="width:35%;">${escapeHtml(isEn ? 'Item' : 'আইটেম')}</th>
          <th style="width:14%;">${escapeHtml(isEn ? 'Status' : 'অবস্থা')}</th>
          <th class="num" style="width:16%;">${escapeHtml(isEn ? 'Estimated' : 'সম্ভাব্য')}</th>
          <th class="num" style="width:16%;">${escapeHtml(isEn ? 'Actual' : 'আসল')}</th>
          <th class="num" style="width:19%;">${escapeHtml(isEn ? 'Difference' : 'পার্থক্য')}</th>
        </tr>
      </thead>
      <tbody>
        ${groupedItemsRowsHtml}
        <tr class="totals">
          <td colspan="2">${escapeHtml(isEn ? `Items Total (${itemCountStr})` : `সর্বমোট (${itemCountStr})`)}</td>
          <td class="num">${escapeHtml(formatTaka(rowEst, { lang }))}</td>
          <td class="num" style="color:#0F766E;">${escapeHtml(formatTaka(rowAct, { lang }))}</td>
          <td class="num" style="color:${rowDoneEst - rowAct >= 0 ? '#059669' : '#DC2626'};">${
            rowDoneCount > 0
              ? escapeHtml(
                  rowDoneEst - rowAct >= 0
                    ? `↓ ${formatTaka(rowDoneEst - rowAct, { lang })}`
                    : `↑ ${formatTaka(Math.abs(rowDoneEst - rowAct), { lang })}`
                )
              : '—'
          }</td>
        </tr>
      </tbody>
    </table>
  `;

  // 5. Pending items section
  const pendingRows = payload.rows.filter((r) => !r.done);
  let pendingSectionHtml = '';
  if (pendingRows.length > 0 && payload.status !== 'completed') {
    const pendingSum = Math.round(pendingRows.reduce((s, r) => s + r.est, 0) * 100) / 100;
    const pendingCountTxt = formatCountUnit(pendingRows.length, 'item', 'items', 'আইটেম', lang);
    const pendingTrs = pendingRows
      .map(
        (r) => `
        <tr>
          <td>
            <div style="font-weight:600;color:#0F172A;">${escapeHtml(r.name)}</div>
            ${payload.n && r.n ? `<div style="font-size:10.5px;color:#64748B;">${escapeHtml(r.n)}</div>` : ''}
          </td>
          <td>${escapeHtml(resolveCatMapLabel(r.c, lang, payload.cats))}</td>
          <td class="num" style="font-weight:700;color:#B45309;">${escapeHtml(formatTaka(r.est, { lang }))}</td>
        </tr>
      `
      )
      .join('');

    pendingSectionHtml = `
      <h2 class="report-section-heading">
        <span>${escapeHtml(isEn ? 'Pending Items' : 'বাকি আইটেম (এখনো খরচ হয়নি)')}</span>
        <span class="report-section-sub">${escapeHtml(pendingCountTxt)} · ${escapeHtml(formatTaka(pendingSum, { lang }))}</span>
      </h2>
      <table>
        <thead>
          <tr>
            <th style="width:48%;">${escapeHtml(isEn ? 'Pending Item' : 'বাকি আইটেম')}</th>
            <th style="width:30%;">${escapeHtml(isEn ? 'Category' : 'ক্যাটাগরি')}</th>
            <th class="num" style="width:22%;">${escapeHtml(isEn ? 'Estimated' : 'সম্ভাব্য খরচ')}</th>
          </tr>
        </thead>
        <tbody>
          ${pendingTrs}
          <tr class="totals">
            <td colspan="2">${escapeHtml(isEn ? `Pending Subtotal (${pendingCountTxt})` : `বাকি আইটেমের সম্ভাব্য মোট (${pendingCountTxt})`)}</td>
            <td class="num" style="color:#B45309;">${escapeHtml(formatTaka(pendingSum, { lang }))}</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  // 8. Previous month comparison
  let prevComparisonHtml = '';
  if (payload.prevMonth) {
    const prevKey = payload.prevMonth.m || getPrevMonthKey(payload.m);
    const prevLabel = formatBengaliMonthYear(prevKey, lang);
    const prevEst = payload.prevMonth.est;
    const prevAct = payload.prevMonth.act;
    if (prevEst > 0 || prevAct > 0) {
      const estDelta = Math.round((totalEst - prevEst) * 100) / 100;
      const actDelta = Math.round((actualSoFar - prevAct) * 100) / 100;
      const estDeltaPct = prevEst > 0 ? Math.round((estDelta / prevEst) * 100) : null;
      const actDeltaPct = prevAct > 0 ? Math.round((actDelta / prevAct) * 100) : null;

      const formatDeltaStr = (d: number, pct: number | null) => {
        const sign = d > 0 ? '+' : d < 0 ? '-' : '';
        const amt = formatTaka(Math.abs(d), { lang });
        const pctStr = pct !== null ? ` (${pct > 0 ? '+' : ''}${formatDigits(pct, lang)}%)` : '';
        return `${sign}${amt}${pctStr}`;
      };

      prevComparisonHtml = `
        <h2 class="report-section-heading">
          <span>${escapeHtml(isEn ? 'Previous Month Comparison' : 'আগের মাসের সাথে তুলনা')}</span>
          <span class="report-section-sub">${escapeHtml(prevLabel)}</span>
        </h2>
        <table>
          <thead>
            <tr>
              <th style="width:34%;">${escapeHtml(isEn ? 'Metric' : 'হিসাব')}</th>
              <th class="num" style="width:22%;">${escapeHtml(prevLabel)}</th>
              <th class="num" style="width:22%;">${escapeHtml(payload.p)}</th>
              <th class="num" style="width:22%;">${escapeHtml(isEn ? 'Change' : 'পার্থক্য')}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="font-weight:600;">${escapeHtml(isEn ? 'Total Estimated' : 'মোট সম্ভাব্য')}</td>
              <td class="num">${escapeHtml(formatTaka(prevEst, { lang }))}</td>
              <td class="num" style="font-weight:700;">${escapeHtml(formatTaka(totalEst, { lang }))}</td>
              <td class="num" style="font-weight:700;color:${estDelta <= 0 ? '#059669' : '#DC2626'};">${escapeHtml(formatDeltaStr(estDelta, estDeltaPct))}</td>
            </tr>
            <tr>
              <td style="font-weight:600;">${escapeHtml(isEn ? 'Actual Spent' : 'আসল খরচ')}</td>
              <td class="num">${escapeHtml(formatTaka(prevAct, { lang }))}</td>
              <td class="num" style="font-weight:700;">${escapeHtml(formatTaka(actualSoFar, { lang }))}</td>
              <td class="num" style="font-weight:700;color:${actDelta <= 0 ? '#059669' : '#DC2626'};">${escapeHtml(formatDeltaStr(actDelta, actDeltaPct))}</td>
            </tr>
          </tbody>
        </table>
      `;
    } else {
      prevComparisonHtml = `
        <div class="report-inline-summary-line">
          ${escapeHtml(
            isEn
              ? `Previous Month (${prevLabel}): No estimated expenses recorded for comparison.`
              : `আগের মাসের তুলনা (${prevLabel}): কোনো সম্ভাব্য খরচের তালিকা ছিল না।`
          )}
        </div>
      `;
    }
  }

  // 9. Bottom summary / "my total" line
  const bottomLeftParts = isEn
    ? [
        `Est. Total ${formatTaka(totalEst, { lang })}`,
        `Actual ${formatTaka(actualSoFar, { lang })}`,
        doneCount > 0
          ? diffDone >= 0
            ? `Saved ${formatTaka(diffDone, { lang })}`
            : `Over ${formatTaka(Math.abs(diffDone), { lang })}`
          : 'Plan Only',
      ]
    : [
        `সম্ভাব্য মোট ${formatTaka(totalEst, { lang })}`,
        `আসল খরচ ${formatTaka(actualSoFar, { lang })}`,
        doneCount > 0
          ? diffDone >= 0
            ? `সাশ্রয় ${formatTaka(diffDone, { lang })}`
            : `বেশি ${formatTaka(Math.abs(diffDone), { lang })}`
          : 'পরিকল্পনা',
      ];
  if (budget > 0) {
    bottomLeftParts.push(
      remainingBudget >= 0
        ? `${isEn ? 'Budget left ' : 'বাকি বাজেট '}${formatTaka(remainingBudget, { lang })}`
        : `${isEn ? 'Over budget ' : 'বাজেট অতিক্রম '}${formatTaka(Math.abs(remainingBudget), { lang })}`
    );
  }

  const bottomBannerHtml = `
    <div class="report-grand-banner totals" ${projectedOverBudget > 0 ? 'style="background:#B91C1C;"' : ''}>
      <span style="font-size:12.5px;">${escapeHtml(bottomLeftParts.join(' · '))}</span>
      <span class="num" style="white-space:nowrap;margin-left:10px;">${escapeHtml(
        isEn
          ? `Expected Total: ${formatTaka(expectedTotal, { lang })}`
          : `আমার সম্ভাব্য চূড়ান্ত মোট: ${formatTaka(expectedTotal, { lang })}`
      )}</span>
    </div>
  `;

  const bodyHtml = `
    <div class="report-document">
      ${renderHeaderHtml(payload.t, effectivePeriod, generatedLabel)}
      ${planBannerHtml}
      ${summaryRow1Html}
      ${summaryRow2Html}
      ${overBudgetBannerHtml}
      ${chartsHtml}
      ${catTableHtml}
      ${groupedItemsTableHtml}
      ${pendingSectionHtml}
      ${prevComparisonHtml}
      ${bottomBannerHtml}
      ${renderFooterHtml(generatedLabel, lang)}
    </div>
  `;

  return {
    hasData: true,
    title: payload.t,
    periodLabel: effectivePeriod,
    documentTitle: docTitle,
    filenameBase,
    bodyHtml,
    lang,
  };
}

function renderCompactErrandCardAndTableHtml(
  errand: CompactFamilyErrand,
  eCats: FamilyReportPayload['eCats'],
  includeNotes: boolean,
  lang: Language
): string {
  const isEn = lang === 'en';
  const catInfo = eCats[errand.c];
  const catName = catInfo ? `${catInfo.emoji ? `${catInfo.emoji} ` : ''}${isEn ? catInfo.en : catInfo.bn}` : errand.c;
  const statusBadge =
    errand.st === 'completed'
      ? `<span style="display:inline-block;padding:1px 6px;border-radius:4px;background:#DCFCE7;color:#15803D;font-weight:700;font-size:10.5px;">${escapeHtml(
          isEn ? 'Completed' : 'সম্পন্ন'
        )}</span>`
      : `<span style="display:inline-block;padding:1px 6px;border-radius:4px;background:#FEF3C7;color:#B45309;font-weight:700;font-size:10.5px;">${escapeHtml(
          isEn ? 'Active' : 'চলমান'
        )}</span>`;

  const totalSpent = errand.hs + errand.os;
  const infoParts: string[] = [catName];
  if (errand.fw) {
    infoParts.push(`${isEn ? 'From: ' : 'দিয়েছেন: '}${errand.fw}`);
  }
  if (errand.b > 0) {
    infoParts.push(`${isEn ? 'Home Budget: ' : 'বাড়ির বাজেট: '}${formatTaka(errand.b, { lang })}`);
  }
  if (errand.hs > 0) {
    infoParts.push(`${isEn ? 'From Budget: ' : 'বাজেট থেকে: '}${formatTaka(errand.hs, { lang })}`);
  }
  if (errand.os > 0) {
    infoParts.push(`${isEn ? 'Own Pocket: ' : 'নিজের পকেট: '}${formatTaka(errand.os, { lang })}`);
  }
  if ((errand.lRet || 0) > 0) {
    infoParts.push(`${isEn ? 'Returned Home: ' : 'বাড়িতে ফেরত: '}${formatTaka(errand.lRet || 0, { lang })}`);
  }
  if ((errand.lKept || 0) > 0) {
    infoParts.push(`${isEn ? 'Kept in Balance: ' : 'নিজের ব্যালেন্সে যোগ: '}${formatTaka(errand.lKept || 0, { lang })}`);
  }

  let extraDetailsHtml = '';
  const extraOwnAmt = errand.exOwn || errand.debt?.tot || 0;
  if (extraOwnAmt > 0 || errand.debt) {
    const accName = getAccountLabel(errand.exAcc || errand.debt?.acc || 'cash', lang);
    const st = errand.debt
      ? getBazarDebtStatusMeta(errand.debt.st, lang)
      : errand.exRes === 'writeoff'
        ? { text: isEn ? 'Written Off (My Cost)' : 'ছেড়ে দিয়েছি (আমার খরচ)', color: '#B45309' }
        : null;
    const resolutions = [...(errand.debt?.res || [])].sort(
      (a, b) => a.d.localeCompare(b.d) || a.ts - b.ts
    );

    const resolutionLis = resolutions
      .map((r) => {
        const dStr = formatShortBengaliDate(r.d, lang);
        const noteSuffix = includeNotes && r.n ? ` — ${r.n}` : '';
        if (r.k === 'receive') {
          const toAcc = getAccountLabel(r.acc || 'cash', lang);
          const line = isEn
            ? `${dStr}: received ${formatTaka(r.amt, { lang })} → ${toAcc}${noteSuffix}`
            : `${dStr}: ফেরত আদায় ${formatTaka(r.amt, { lang })} → ${toAcc}${noteSuffix}`;
          return `<li style="color:#065F46;">• ${escapeHtml(line)}</li>`;
        }
        const line = isEn
          ? `${dStr}: written off ${formatTaka(r.amt, { lang })} (my cost)${noteSuffix}`
          : `${dStr}: ছেড়ে দেওয়া হয়েছে ${formatTaka(r.amt, { lang })} (আমার খরচ)${noteSuffix}`;
        return `<li style="color:#92400E;">• ${escapeHtml(line)}</li>`;
      })
      .join('');

    const paidFromLine = isEn
      ? `Extra ${formatTaka(extraOwnAmt, { lang })} paid from ${accName}${st ? ` · Status: ${st.text}` : ''}`
      : `নিজের পকেট থেকে অতিরিক্ত ${formatTaka(extraOwnAmt, { lang })} (${accName})${st ? ` · অবস্থা: ${st.text}` : ''}`;

    extraDetailsHtml = `
      <div class="report-trip-debt-box" style="margin-top:6px;">
        <div style="font-size:11.5px;font-weight:700;color:${st ? st.color : '#334155'};">
          ${escapeHtml(paidFromLine)}
        </div>
        ${resolutions.length > 0 ? `<ul class="report-action-list">${resolutionLis}</ul>` : ''}
      </div>
    `;
  }

  const linesFilteredTotal = errand.lines.reduce((s, l) => s + l.amt, 0);
  const lineRowsHtml = errand.lines
    .map((l) => {
      const lc = eCats[l.c];
      const lcLabel = lc ? `${lc.emoji ? `${lc.emoji} ` : ''}${isEn ? lc.en : lc.bn}` : l.c;
      const paidLabel =
        l.pf === 'home_budget'
          ? isEn
            ? 'Home Budget'
            : 'বাড়ির বাজেট'
          : `${isEn ? 'Own' : 'নিজের'} (${getAccountLabel(l.acc || 'cash', lang)})`;
      return `
        <tr>
          <td style="white-space:nowrap;">${escapeHtml(formatShortBengaliDate(l.d, lang))}</td>
          <td>
            <div style="font-weight:600;color:#0F172A;">${escapeHtml(l.t)}</div>
            ${includeNotes && l.n ? `<div style="font-size:10.5px;color:#64748B;">${escapeHtml(l.n)}</div>` : ''}
          </td>
          <td>${escapeHtml(lcLabel)}</td>
          <td>${escapeHtml(paidLabel)}</td>
          <td class="num" style="font-weight:700;">${escapeHtml(formatTaka(l.amt, { lang }))}</td>
        </tr>
      `;
    })
    .join('');

  const lineCountTxt = formatCountUnit(errand.lines.length, 'entry', 'entries', 'খরচ', lang);

  return `
    <div class="report-trip-meta">
      <div class="report-trip-meta-top" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
        <span style="font-size:13.5px;font-weight:700;color:#0F172A;">
          ${escapeHtml(errand.t)} · ${escapeHtml(formatBengaliDate(errand.d, false, lang))} ${statusBadge}
        </span>
        <span class="num" style="font-size:13.5px;font-weight:700;color:#0F766E;">${escapeHtml(
          `${isEn ? 'Spent: ' : 'মোট খরচ: '}${formatTaka(totalSpent, { lang })}`
        )}</span>
      </div>
      <div class="report-trip-summary-line" style="font-size:11.5px;font-weight:600;color:#334155;">
        ${escapeHtml(infoParts.join(' · '))}
      </div>
      ${extraDetailsHtml}
      ${
        includeNotes && errand.n
          ? `<div style="font-size:11px;color:#475569;margin-top:4px;">${escapeHtml(
              `${isEn ? 'Note: ' : 'নোট: '}${errand.n}`
            )}</div>`
          : ''
      }
    </div>
    ${
      errand.lines.length > 0
        ? `<table>
            <thead>
              <tr>
                <th style="width:15%;">${escapeHtml(isEn ? 'Date' : 'তারিখ')}</th>
                <th style="width:33%;">${escapeHtml(isEn ? 'Item / Task' : 'খরচের বিবরণ')}</th>
                <th style="width:20%;">${escapeHtml(isEn ? 'Category' : 'ক্যাটাগরি')}</th>
                <th style="width:16%;">${escapeHtml(isEn ? 'Source' : 'উৎস')}</th>
                <th class="num" style="width:16%;">${escapeHtml(isEn ? 'Amount' : 'পরিমাণ')}</th>
              </tr>
            </thead>
            <tbody>
              ${lineRowsHtml}
              <tr class="totals">
                <td colspan="4">${escapeHtml(
                  isEn ? `Errand Total (${lineCountTxt})` : `কাজের মোট (${lineCountTxt})`
                )}</td>
                <td class="num" style="color:#0F766E;">${escapeHtml(formatTaka(linesFilteredTotal, { lang }))}</td>
              </tr>
            </tbody>
          </table>`
        : `<div class="report-inline-summary-line">${escapeHtml(
            isEn ? 'No spending lines recorded for this errand.' : 'এই কাজে এখনো কোনো খরচের লাইন লেখা হয়নি।'
          )}</div>`
    }
  `;
}

function renderFamilyFromPayload(
  payload: FamilyReportPayload
): BuiltHtmlReport {
  const lang = payload.l;
  const isEn = lang === 'en';
  const generatedLabel = isEn
    ? `Generated: ${formatBengaliDate(payload.g, false, 'en')}`
    : `তৈরির তারিখ: ${formatBengaliDate(payload.g, false, 'bn')}`;
  const partSuffix = payload.part
    ? ` (${isEn ? `Part ${payload.part.i}/${payload.part.n}: ${payload.part.label}` : `অংশ ${formatDigits(payload.part.i, lang)}/${formatDigits(payload.part.n, lang)}: ${payload.part.label}`})`
    : '';
  const effectivePeriod = `${payload.p}${partSuffix}`;
  const docTitle = sanitizeFileSlug(
    isEn
      ? `Hisab-Family-Expenses-${effectivePeriod}`
      : `হিসাব-ফ্যামিলি-খরচ-${effectivePeriod}`
  );
  let baseFilename = 'hisab-family-report';
  if (payload.fMode === 'month' && payload.m) {
    baseFilename = `hisab-family-${payload.m}`;
  } else if (payload.fMode === 'range' && payload.from && payload.to) {
    baseFilename = `hisab-family-${payload.from}_to_${payload.to}`;
  } else if (payload.fMode === 'errand' && payload.errands[0]) {
    baseFilename = `hisab-errand-${payload.errands[0].d}`;
  }
  const filenameBase = `${baseFilename}${payload.part ? `-part${payload.part.i}` : ''}`;

  if (payload.trips.length === 0 && payload.errands.length === 0) {
    return {
      hasData: false,
      title: payload.t,
      periodLabel: effectivePeriod,
      documentTitle: docTitle,
      filenameBase,
      bodyHtml: '',
      lang,
    };
  }

  let bazarTotal = 0;
  let errandsTotal = 0;
  let homeBudgetSpent = 0;
  let ownPocketSpent = 0;
  let receivedBack = 0;
  let writtenOff = 0;
  let pendingDue = 0;

  const catTotals = new Map<string, { label: string; amount: number; color: string }>();
  const isFilteredByCat = Boolean(payload.cf && payload.cf !== 'all');

  for (const trip of payload.trips) {
    const tripFilteredSum = trip.items.reduce((s, it) => s + it.amt, 0);
    const tSpent = isFilteredByCat ? tripFilteredSum : trip.tot;
    bazarTotal += tSpent;

    const stats = getCompactTripHomeCostStats(trip);
    if (stats.isHome) {
      homeBudgetSpent += stats.homeBudgetSpent;
      ownPocketSpent += stats.extraAmt;
      receivedBack += stats.receivedBack;
      writtenOff += stats.writtenOff;
    } else {
      ownPocketSpent += trip.tot;
    }
    pendingDue += stats.pendingDue;

    for (const it of trip.items) {
      const l1 = payload.l1[it.l1];
      const name = l1 ? (isEn ? l1.en : l1.bn) : it.l1;
      const key = `bazar:${it.l1}`;
      const existing = catTotals.get(key) || {
        label: isEn ? `${name} (Bazar)` : `${name} (বাজার)`,
        amount: 0,
        color: CHART_PALETTE[catTotals.size % CHART_PALETTE.length],
      };
      existing.amount += it.amt;
      catTotals.set(key, existing);
    }
  }

  for (const err of payload.errands) {
    const linesFilteredSum = err.lines.reduce((s, l) => s + l.amt, 0);
    const eSpent = isFilteredByCat ? linesFilteredSum : err.hs + err.os;
    errandsTotal += eSpent;
    homeBudgetSpent += err.hs;
    ownPocketSpent += err.os;
    if (err.debt) {
      receivedBack += err.debt.rec;
      writtenOff += err.debt.wo;
      pendingDue += err.debt.rem;
    } else if (err.exRes === 'writeoff' && err.exOwn) {
      writtenOff += err.exOwn;
    }

    for (const l of err.lines) {
      const cInfo = payload.eCats[l.c];
      const label = cInfo ? (isEn ? cInfo.en : cInfo.bn) : l.c;
      const color = cInfo?.color || CHART_PALETTE[catTotals.size % CHART_PALETTE.length];
      const key = `errand:${l.c}`;
      const existing = catTotals.get(key) || { label, amount: 0, color };
      existing.amount += l.amt;
      catTotals.set(key, existing);
    }
  }

  const totalFamily = bazarTotal + errandsTotal;
  const tripsCountStr = formatCountUnit(payload.trips.length, 'trip', 'trips', 'বাজার', lang, 'টি');
  const errandsCountStr = formatCountUnit(payload.errands.length, 'errand', 'errands', 'কাজ', lang, 'টি');

  const summaryHtml = renderSummaryCardsHtml([
    {
      label: isEn ? 'Total Family Expense' : 'মোট ফ্যামিলি খরচ',
      value: formatTaka(totalFamily, { lang }),
      color: '#E2136E',
      highlight: true,
      sub: `${tripsCountStr} · ${errandsCountStr}`,
    },
    {
      label: isEn ? 'Bazar / Errands' : 'বাজার / ফ্যামিলি কাজ',
      value: `${formatTaka(bazarTotal, { lang })} / ${formatTaka(errandsTotal, { lang })}`,
      sub: isEn ? 'Split by type' : 'ধরন অনুযায়ী',
    },
    {
      label: isEn ? 'Home Budget / Own' : 'বাড়ির বাজেট / নিজের',
      value: `${formatTaka(homeBudgetSpent, { lang })} / ${formatTaka(ownPocketSpent, { lang })}`,
      color: '#0F766E',
    },
    {
      label: isEn ? 'Pending Extra Due' : 'বাকি পাওনা (নিজের)',
      value: formatTaka(pendingDue, { lang }),
      color: pendingDue > 0 ? '#DC2626' : '#059669',
    },
  ]);

  const showMyCostBanner =
    homeBudgetSpent > 0 || receivedBack > 0 || writtenOff > 0 || pendingDue > 0;
  const myCostBannerHtml = showMyCostBanner
    ? `<div class="report-my-cost-banner">
         ${renderMyCostLineHtml(
           {
             homeBudgetSpent,
             receivedBack,
             writtenOff,
             pendingDue,
           },
           lang,
           isEn ? 'Family & Own Cost Summary' : 'বাড়ির ও আমার খরচের সারাংশ'
         )}
       </div>`
    : '';

  const catBreakdown = Array.from(catTotals.values())
    .map((c) => ({
      label: c.label,
      amount: c.amount,
      percent: totalFamily > 0 ? (c.amount / totalFamily) * 100 : 0,
      color: c.color,
    }))
    .sort((a, b) => b.amount - a.amount);

  const catCardHtml = renderCategoryBreakdownHtml(
    isEn ? 'Spending by Category' : 'ক্যাটাগরি অনুযায়ী ফ্যামিলি খরচ',
    catBreakdown,
    payload.c,
    lang
  );

  const errandsSectionHtml =
    payload.errands.length > 0
      ? `
        <h2 class="report-section-heading">
          <span>${escapeHtml(isEn ? 'Family Errands & Tasks' : 'ফ্যামিলি কাজ ও খরচের বিবরণ')}</span>
          <span class="report-section-sub">${escapeHtml(errandsCountStr)}</span>
        </h2>
        ${payload.errands
          .map((err) => renderCompactErrandCardAndTableHtml(err, payload.eCats, payload.n, lang))
          .join('')}
      `
      : '';

  const bazarSectionHtml =
    payload.trips.length > 0
      ? `
        <h2 class="report-section-heading">
          <span>${escapeHtml(isEn ? 'Bazar Trips & Item Details' : 'বাজারের ট্রিপ ও বিস্তারিত তালিকা')}</span>
          <span class="report-section-sub">${escapeHtml(tripsCountStr)}</span>
        </h2>
        ${payload.trips
          .map((trip) => renderCompactTripCardAndTableHtml(trip, payload.n, lang))
          .join('')}
      `
      : '';

  const bodyHtml = `
    <div class="report-document">
      ${renderHeaderHtml(payload.t, effectivePeriod, generatedLabel)}
      ${summaryHtml}
      ${myCostBannerHtml}
      ${catCardHtml}
      ${errandsSectionHtml}
      ${bazarSectionHtml}
      ${renderFooterHtml(generatedLabel, lang)}
    </div>
  `;

  return {
    hasData: true,
    title: payload.t,
    periodLabel: effectivePeriod,
    documentTitle: docTitle,
    filenameBase,
    bodyHtml,
    lang,
  };
}

export function buildReportDocumentFromPayload(
  payload: CompactReportPayload
): BuiltHtmlReport {
  if (payload.k === 'daily') return renderDailyFromPayload(payload);
  if (payload.k === 'monthly') return renderMonthlyFromPayload(payload);
  if (payload.k === 'estimated') return renderEstimatedFromPayload(payload);
  if (payload.k === 'family') return renderFamilyFromPayload(payload);
  return renderBazarFromPayload(payload);
}

export function buildReportDocument(
  data: HisabData,
  kind: ReportKind,
  options: ReportOptions
): BuiltHtmlReport {
  const lang = options.lang;
  const isEn = lang === 'en';
  const payload = buildCompactReportPayload(data, kind, options);
  if (!payload) {
    return {
      hasData: false,
      title:
        kind === 'daily'
          ? isEn
            ? 'Daily Expense Report'
            : 'দৈনিক খরচের রিপোর্ট'
          : kind === 'monthly'
            ? isEn
              ? 'Monthly Expense Report'
              : 'মাসিক খরচের রিপোর্ট'
            : kind === 'estimated'
              ? isEn
                ? 'Estimated Expenses Plan Report'
                : 'সম্ভাব্য খরচের রিপোর্ট'
              : kind === 'family'
                ? isEn
                  ? 'Family Expense Report'
                  : 'ফ্যামিলি খরচের রিপোর্ট'
                : isEn
                  ? 'Bazar Expense Report'
                  : 'বাজার খরচের রিপোর্ট',
      periodLabel: '',
      documentTitle: 'hisab-report',
      filenameBase: 'hisab-report',
      bodyHtml: '',
      lang,
    };
  }
  return buildReportDocumentFromPayload(payload);
}

/* ============================================================================
   LINK BUILDING & AUTOMATIC SPLITTING (> 200,000 chars)
   ============================================================================ */

async function encodePayloadUrl(
  baseUrl: string,
  payload: CompactReportPayload
): Promise<string> {
  const token = await compressPayloadToBase64Url(payload);
  return `${baseUrl}#d=${token}`;
}

function getIsoWeekKey(dateIso: string): string {
  const day = Number(dateIso.slice(8, 10)) || 1;
  const weekIdx = Math.ceil(day / 7);
  return `${dateIso.slice(0, 7)}-w${weekIdx}`;
}

function formatDateSpanLabel(dates: string[], lang: Language): string {
  if (dates.length === 0) return '';
  const first = dates[0];
  const last = dates[dates.length - 1];
  return first === last
    ? formatShortBengaliDate(first, lang)
    : `${formatShortBengaliDate(first, lang)} – ${formatShortBengaliDate(last, lang)}`;
}

async function packBucketsWithBisect<T>(
  initialBuckets: { label: string; items: T[] }[],
  buildPayload: (items: T[], idx: number, total: number, label: string) => CompactReportPayload,
  makeLabel: (items: T[]) => string,
  baseUrl: string
): Promise<{ payload: CompactReportPayload; url: string; label: string }[]> {
  const fittedBuckets: { label: string; items: T[] }[] = [];

  async function ensureBucketFits(items: T[], label: string): Promise<void> {
    if (items.length === 0) return;
    const probeUrl = await encodePayloadUrl(baseUrl, buildPayload(items, 1, 1, label));
    if (probeUrl.length <= SAFE_URL_LIMIT || items.length === 1) {
      fittedBuckets.push({ label, items });
      return;
    }
    const mid = Math.ceil(items.length / 2);
    const left = items.slice(0, mid);
    const right = items.slice(mid);
    await ensureBucketFits(left, makeLabel(left));
    await ensureBucketFits(right, makeLabel(right));
  }

  for (const b of initialBuckets) {
    await ensureBucketFits(b.items, b.label);
  }

  const merged: { label: string; items: T[] }[] = [];
  for (const bucket of fittedBuckets) {
    if (merged.length === 0) {
      merged.push({ ...bucket, items: [...bucket.items] });
      continue;
    }
    const last = merged[merged.length - 1];
    const combinedItems = [...last.items, ...bucket.items];
    const combinedLabel = makeLabel(combinedItems);
    const testUrl = await encodePayloadUrl(
      baseUrl,
      buildPayload(combinedItems, 1, 1, combinedLabel)
    );
    if (testUrl.length <= SAFE_URL_LIMIT) {
      last.items = combinedItems;
      last.label = combinedLabel;
    } else {
      merged.push({ ...bucket, items: [...bucket.items] });
    }
  }

  const total = merged.length;
  const results: { payload: CompactReportPayload; url: string; label: string }[] = [];
  for (let i = 0; i < total; i++) {
    const partPayload = buildPayload(merged[i].items, i + 1, total, merged[i].label);
    const url = await encodePayloadUrl(baseUrl, partPayload);
    results.push({ payload: partPayload, url, label: merged[i].label });
  }
  return results;
}

export async function buildReportLinks(
  data: HisabData,
  kind: ReportKind,
  options: ReportOptions,
  baseUrl: string
): Promise<BuiltReportLinksResult> {
  const report = buildReportDocument(data, kind, options);
  if (!report.hasData) {
    return { hasData: false, report, parts: [], wasSplit: false };
  }

  const fullPayload = buildCompactReportPayload(data, kind, options);
  if (!fullPayload) {
    return { hasData: false, report, parts: [], wasSplit: false };
  }

  const fullUrl = await encodePayloadUrl(baseUrl, fullPayload);
  if (fullUrl.length <= SAFE_URL_LIMIT) {
    return {
      hasData: true,
      report,
      parts: [
        {
          index: 1,
          total: 1,
          label: report.periodLabel,
          url: fullUrl,
          charLength: fullUrl.length,
        },
      ],
      wasSplit: false,
    };
  }

  const lang = options.lang;

  if (fullPayload.k === 'daily') {
    const weekMap = new Map<string, CompactExpenseRow[]>();
    for (const r of fullPayload.rows) {
      const wk = getIsoWeekKey(r.d);
      const list = weekMap.get(wk) || [];
      list.push(r);
      weekMap.set(wk, list);
    }
    const makeDailyLabel = (items: CompactExpenseRow[]) =>
      formatDateSpanLabel(
        items.map((x) => x.d),
        lang
      );
    const initial = Array.from(weekMap.values()).map((items) => ({
      label: makeDailyLabel(items),
      items,
    }));
    const packed = await packBucketsWithBisect(
      initial,
      (items, idx, total, label) => ({
        ...fullPayload,
        part: { i: idx, n: total, label },
        rows: items,
      }),
      makeDailyLabel,
      baseUrl
    );
    return {
      hasData: true,
      report,
      wasSplit: packed.length > 1,
      parts: packed.map((p, idx) => ({
        index: idx + 1,
        total: packed.length,
        label: p.label,
        url: p.url,
        charLength: p.url.length,
      })),
    };
  }

  if (fullPayload.k === 'monthly') {
    const weekMap = new Map<string, CompactExpenseRow[]>();
    for (const r of fullPayload.rows) {
      const wk = getIsoWeekKey(r.d);
      const list = weekMap.get(wk) || [];
      list.push(r);
      weekMap.set(wk, list);
    }
    const makeMonthLabel = (items: CompactExpenseRow[]) =>
      items.length > 0
        ? formatDateSpanLabel(
            items.map((x) => x.d),
            lang
          )
        : fullPayload.p;
    const initial =
      weekMap.size > 0
        ? Array.from(weekMap.values()).map((items) => ({
            label: makeMonthLabel(items),
            items,
          }))
        : [{ label: fullPayload.p, items: [] as CompactExpenseRow[] }];

    const packed = await packBucketsWithBisect(
      initial,
      (items, idx, total, label) => ({
        ...fullPayload,
        part: { i: idx, n: total, label },
        estItems: idx === 1 ? fullPayload.estItems : [],
        rows: items,
      }),
      makeMonthLabel,
      baseUrl
    );
    return {
      hasData: true,
      report,
      wasSplit: packed.length > 1,
      parts: packed.map((p, idx) => ({
        index: idx + 1,
        total: packed.length,
        label: p.label,
        url: p.url,
        charLength: p.url.length,
      })),
    };
  }

  if (fullPayload.k === 'estimated') {
    const catMap = new Map<string, CompactEstimatedReportRow[]>();
    for (const r of fullPayload.rows) {
      const list = catMap.get(r.c) || [];
      list.push(r);
      catMap.set(r.c, list);
    }
    const makeEstLabel = (items: CompactEstimatedReportRow[]) =>
      formatCountUnit(items.length, 'item', 'items', 'আইটেম', lang);
    const initial = Array.from(catMap.values()).map((items) => ({
      label: makeEstLabel(items),
      items,
    }));
    const packed = await packBucketsWithBisect(
      initial,
      (items, idx, total, label) => ({
        ...fullPayload,
        part: { i: idx, n: total, label },
        rows: items,
      }),
      makeEstLabel,
      baseUrl
    );
    return {
      hasData: true,
      report,
      wasSplit: packed.length > 1,
      parts: packed.map((p, idx) => ({
        index: idx + 1,
        total: packed.length,
        label: p.label,
        url: p.url,
        charLength: p.url.length,
      })),
    };
  }

  if (fullPayload.k === 'family') {
    type FamilyBucketEntry =
      | { entryKind: 'trip'; trip: CompactBazarTrip; d: string }
      | { entryKind: 'errand'; errand: CompactFamilyErrand; d: string };

    const entries: FamilyBucketEntry[] = [
      ...fullPayload.trips.map((trip) => ({ entryKind: 'trip' as const, trip, d: trip.d })),
      ...fullPayload.errands.map((errand) => ({ entryKind: 'errand' as const, errand, d: errand.d })),
    ].sort((a, b) => a.d.localeCompare(b.d));

    const makeFamilyLabel = (list: FamilyBucketEntry[]) => {
      const span = formatDateSpanLabel(
        list.map((x) => x.d),
        lang
      );
      const countTxt = formatCountUnit(list.length, 'item', 'items', 'টি', lang, '');
      return span ? `${span} (${countTxt})` : countTxt;
    };

    const packed = await packBucketsWithBisect(
      entries.map((entry) => ({ label: makeFamilyLabel([entry]), items: [entry] })),
      (items, idx, total, label) => ({
        ...fullPayload,
        part: { i: idx, n: total, label },
        trips: items.filter((x): x is { entryKind: 'trip'; trip: CompactBazarTrip; d: string } => x.entryKind === 'trip').map((x) => x.trip),
        errands: items.filter((x): x is { entryKind: 'errand'; errand: CompactFamilyErrand; d: string } => x.entryKind === 'errand').map((x) => x.errand),
      }),
      makeFamilyLabel,
      baseUrl
    );

    return {
      hasData: true,
      report,
      wasSplit: packed.length > 1,
      parts: packed.map((p, idx) => ({
        index: idx + 1,
        total: packed.length,
        label: p.label,
        url: p.url,
        charLength: p.url.length,
      })),
    };
  }

  // Bazar: split by trip, and if any single trip exceeds SAFE_URL_LIMIT, split its items
  const expandedTrips: CompactBazarTrip[] = [];
  for (const trip of fullPayload.trips) {
    const singleProbeUrl = await encodePayloadUrl(baseUrl, {
      ...fullPayload,
      trips: [trip],
    });
    if (singleProbeUrl.length <= SAFE_URL_LIMIT || trip.items.length <= 1) {
      expandedTrips.push(trip);
      continue;
    }
    const chunkCount = Math.ceil(singleProbeUrl.length / (SAFE_URL_LIMIT * 0.75));
    const chunkSize = Math.max(1, Math.ceil(trip.items.length / chunkCount));
    for (let s = 0; s < trip.items.length; s += chunkSize) {
      const chunkItems = trip.items.slice(s, s + chunkSize);
      expandedTrips.push({
        ...trip,
        items: chunkItems,
      });
    }
  }

  const makeBazarLabel = (trips: CompactBazarTrip[]) => {
    const dateSpan = formatDateSpanLabel(
      trips.map((t) => t.d),
      lang
    );
    const countTxt = formatCountUnit(trips.length, 'trip', 'trips', 'ট্রিপ', lang);
    return dateSpan ? `${dateSpan} (${countTxt})` : countTxt;
  };

  const packed = await packBucketsWithBisect(
    expandedTrips.map((t) => ({ label: makeBazarLabel([t]), items: [t] })),
    (trips, idx, total, label) => ({
      ...fullPayload,
      part: { i: idx, n: total, label },
      trips,
    }),
    makeBazarLabel,
    baseUrl
  );

  return {
    hasData: true,
    report,
    wasSplit: packed.length > 1,
    parts: packed.map((p, idx) => ({
      index: idx + 1,
      total: packed.length,
      label: p.label,
      url: p.url,
      charLength: p.url.length,
    })),
  };
}
