import {
  AccountId,
  BazarFinishedTrip,
  ExpenseEntry,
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
  getTodayISO,
  normalizeCategoryId,
} from './bengali';
import {
  buildBazarCsvContent,
  buildDailyCsvContent,
  buildMonthlyCsvContent,
  downloadFile,
  matchesExpenseCategoryFilter,
} from './exports';

export type PdfReportKind = 'daily' | 'monthly' | 'bazar';

export interface DailyPdfOptions {
  mode: 'single' | 'range';
  fromDate: string;
  toDate: string;
  lang: Language;
  includeCharts: boolean;
  includeNotes: boolean;
  categoryFilter: string;
}

export interface MonthlyPdfOptions {
  monthKey: string;
  lang: Language;
  includeCharts: boolean;
  includeNotes: boolean;
  categoryFilter: string;
}

export interface BazarPdfOptions {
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

export type PdfReportOptions = DailyPdfOptions | MonthlyPdfOptions | BazarPdfOptions;

export interface BuiltHtmlReport {
  hasData: boolean;
  title: string;
  periodLabel: string;
  documentTitle: string;
  filenameBase: string;
  bodyHtml: string;
  csvFallback: string;
  lang: Language;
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
  cards: {
    label: string;
    value: string;
    sub?: string;
    color?: string;
    highlight?: boolean;
  }[]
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
      <div class="card${c.highlight ? ' highlight' : ''}">
        <div class="report-card-label">${escapeHtml(c.label)}</div>
        <div class="report-card-value"${c.color ? ` style="color:${escapeHtml(c.color)}"` : ''}>${escapeHtml(c.value)}</div>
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

function buildDailyReportHtml(
  data: HisabData,
  opts: DailyPdfOptions,
  generatedLabel: string
): BuiltHtmlReport {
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

  const title = isEn ? 'Daily Expense Report' : 'দৈনিক খরচের রিপোর্ট';
  const periodLabel =
    from === to
      ? formatBengaliDate(from, false, lang)
      : `${formatBengaliDate(from, false, lang)} — ${formatBengaliDate(to, false, lang)}`;
  const docTitle = sanitizeFileSlug(
    isEn ? `Hisab-Daily-Expenses-${from}${from === to ? '' : `-to-${to}`}` : `হিসাব-দৈনিক-খরচ-${periodLabel}`
  );
  const filenameBase = from === to ? `hisab-daily-${from}` : `hisab-daily-${from}_to_${to}`;
  const csvFallback = buildDailyCsvContent(data, opts);

  if (filtered.length === 0) {
    return {
      hasData: false,
      title,
      periodLabel,
      documentTitle: docTitle,
      filenameBase,
      bodyHtml: '',
      csvFallback,
      lang,
    };
  }

  const grandTotal = filtered.reduce((s, e) => s + e.amount, 0);
  const byDay = new Map<string, ExpenseEntry[]>();
  const byCat = new Map<string, number>();

  for (const e of filtered) {
    const arr = byDay.get(e.date) || [];
    arr.push(e);
    byDay.set(e.date, arr);
    const cid = normalizeCategoryId(e.category);
    byCat.set(cid, (byCat.get(cid) || 0) + e.amount);
  }

  const catBreakdown = Array.from(byCat.entries())
    .map(([cid, amt]) => ({
      label: getCategoryLabel(cid, lang, data.customCategories),
      amount: amt,
      percent: grandTotal > 0 ? (amt / grandTotal) * 100 : 0,
      color: getCategoryColor(cid, data.customCategories),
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
      value: formatDigits(filtered.length, lang),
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
    opts.includeCharts,
    lang
  );

  const daySectionsHtml = Array.from(byDay.entries())
    .map(([dateIso, dayEntries]) => {
      const daySum = dayEntries.reduce((s, e) => s + e.amount, 0);
      const rowsHtml = dayEntries
        .map((e) => {
          const dt = new Date(e.createdAt);
          const hhmm = Number.isFinite(dt.getTime())
            ? `${formatDigits(String(dt.getHours()).padStart(2, '0'), lang)}:${formatDigits(
                String(dt.getMinutes()).padStart(2, '0'),
                lang
              )}`
            : '—';
          return `
            <tr>
              <td style="white-space:nowrap;">${escapeHtml(hhmm)}</td>
              <td>${escapeHtml(getCategoryLabel(e.category, lang, data.customCategories))}</td>
              ${opts.includeNotes ? `<td>${escapeHtml(e.note || '—')}</td>` : ''}
              <td style="white-space:nowrap;">${escapeHtml(getAccountLabel(e.account || 'cash', lang))}</td>
              <td class="num" style="font-weight:700;">${escapeHtml(formatTaka(e.amount, { lang }))}</td>
            </tr>
          `;
        })
        .join('');

      const colspan = opts.includeNotes ? 4 : 3;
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
              <th style="width:${opts.includeNotes ? '25%' : '42%'};">${escapeHtml(
                isEn ? 'Category' : 'ক্যাটাগরি'
              )}</th>
              ${opts.includeNotes ? `<th style="width:31%;">${escapeHtml(isEn ? 'Note' : 'নোট')}</th>` : ''}
              <th style="width:${opts.includeNotes ? '14%' : '22%'};">${escapeHtml(
                isEn ? 'Account' : 'অ্যাকাউন্ট'
              )}</th>
              <th class="num" style="width:${opts.includeNotes ? '18%' : '24%'};">${escapeHtml(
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

  const grandCountText = formatCountUnit(filtered.length, 'entry', 'entries', 'এন্ট্রি', lang);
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
      ${renderHeaderHtml(title, periodLabel, generatedLabel)}
      ${summaryHtml}
      ${catCardHtml}
      ${daySectionsHtml}
      ${grandBannerHtml}
      ${renderFooterHtml(generatedLabel, lang)}
    </div>
  `;

  return {
    hasData: true,
    title,
    periodLabel,
    documentTitle: docTitle,
    filenameBase,
    bodyHtml,
    csvFallback,
    lang,
  };
}

function buildMonthlyReportHtml(
  data: HisabData,
  opts: MonthlyPdfOptions,
  generatedLabel: string
): BuiltHtmlReport {
  const lang = opts.lang;
  const isEn = lang === 'en';
  const monthKey = opts.monthKey;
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

  const monthEstItems = (data.estimatedExpenses || [])
    .filter(
      (item) =>
        item.monthKey === monthKey &&
        matchesExpenseCategoryFilter(item.category, opts.categoryFilter, data.customCategories)
    )
    .sort((a, b) => Number(a.completed) - Number(b.completed) || a.createdAt - b.createdAt);

  const title = isEn ? 'Monthly Expense Report' : 'মাসিক খরচের রিপোর্ট';
  const periodLabel = formatBengaliMonthYear(monthKey, lang);
  const docTitle = sanitizeFileSlug(
    isEn ? `Hisab-Monthly-Report-${periodLabel}` : `হিসাব-মাসিক-খরচ-${periodLabel}`
  );
  const filenameBase = `hisab-monthly-${monthKey}`;
  const csvFallback = buildMonthlyCsvContent(data, opts);

  const hasAny =
    monthExpenses.length > 0 ||
    monthIncomes.length > 0 ||
    monthEstItems.length > 0 ||
    budgetProg.budget > 0;

  if (!hasAny) {
    return {
      hasData: false,
      title,
      periodLabel,
      documentTitle: docTitle,
      filenameBase,
      bodyHtml: '',
      csvFallback,
      lang,
    };
  }

  const filteredSpent = monthExpenses.reduce((s, e) => s + e.amount, 0);
  const balanceChange = summary.netBalanceChange;

  const summaryHtml = renderSummaryCardsHtml([
    {
      label: isEn ? 'Total Income' : 'মোট আয়',
      value: formatTaka(summary.totalIncome, { lang }),
      color: '#0F766E',
      highlight: true,
    },
    {
      label:
        opts.categoryFilter && opts.categoryFilter !== 'all'
          ? isEn
            ? 'Filtered Expense'
            : 'ফিল্টারকৃত খরচ'
          : isEn
            ? 'Total Expense'
            : 'মোট খরচ',
      value: formatTaka(filteredSpent, { lang }),
      sub:
        opts.categoryFilter && opts.categoryFilter !== 'all'
          ? `${isEn ? 'Month Total: ' : 'মাসের মোট: '}${formatTaka(summary.totalExpense, { lang })}`
          : undefined,
    },
    {
      label: isEn ? 'Balance Change' : 'ব্যালেন্স পরিবর্তন',
      value: formatTaka(balanceChange, { showSign: true, lang }),
      color: balanceChange >= 0 ? '#059669' : '#DC2626',
      sub: `${isEn ? 'Net Savings: ' : 'নিট সঞ্চয়: '}${formatTaka(summary.netSavings, { lang })}`,
    },
    {
      label: isEn ? 'No-Spend Days' : 'খরচ ছাড়া দিন',
      value: formatDigits(summary.noSpendDaysCount, lang),
    },
  ]);

  let budgetHtml = '';
  if (budgetProg.budget > 0 || budgetProg.estimatedTotal > 0 || budgetProg.actualSpent > 0) {
    const barColor =
      budgetProg.actualPercent >= 100
        ? '#DC2626'
        : budgetProg.actualPercent >= 80
          ? '#D97706'
          : '#0F766E';
    const barW = Math.min(100, Math.max(0, budgetProg.actualPercent)).toFixed(1);
    const markerLeft = Math.min(98.5, Math.max(1.5, budgetProg.estimatedPercent)).toFixed(1);
    budgetHtml = `
      <div class="card" style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <span style="font-size:14px;font-weight:700;color:#0F172A;">${escapeHtml(
            isEn ? 'Monthly Budget · Estimated vs Actual' : 'মাসিক বাজেট · সম্ভাব্য বনাম আসল'
          )}</span>
          <span style="font-size:11px;font-weight:600;color:#475569;">${escapeHtml(
            budgetProg.countAllExpenses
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
            <div class="report-card-value">${escapeHtml(formatTaka(budgetProg.budget, { lang }))}</div>
          </div>
          <div class="card" style="background:#FFFFFF;">
            <div class="report-card-label">${escapeHtml(isEn ? 'Estimated Total' : 'মোট সম্ভাব্য')}</div>
            <div class="report-card-value" style="color:#D97706;">${escapeHtml(
              formatTaka(budgetProg.estimatedTotal, { lang })
            )}</div>
          </div>
          <div class="card" style="background:#FFFFFF;">
            <div class="report-card-label">${escapeHtml(isEn ? 'Actual Spent' : 'আসল খরচ')}</div>
            <div class="report-card-value" style="color:${
              budgetProg.actualOverBudget > 0 ? '#DC2626' : '#0F766E'
            };">${escapeHtml(formatTaka(budgetProg.actualSpent, { lang }))}</div>
          </div>
          <div class="card" style="background:#FFFFFF;">
            <div class="report-card-label">${escapeHtml(
              budgetProg.remainingBudget >= 0
                ? isEn
                  ? 'Remaining'
                  : 'বাকি বাজেট'
                : isEn
                  ? 'Over Budget'
                  : 'বাজেট অতিক্রম'
            )}</div>
            <div class="report-card-value" style="color:${
              budgetProg.remainingBudget >= 0 ? '#059669' : '#DC2626'
            };">${escapeHtml(formatTaka(Math.abs(budgetProg.remainingBudget), { lang }))}</div>
          </div>
        </div>
        ${
          budgetProg.budget > 0
            ? `<div class="report-budget-track">
                 <div class="report-budget-fill" style="width:${barW}%;background:${barColor};"></div>
                 ${
                   budgetProg.estimatedTotal > 0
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
        estSum += it.estimatedAmount;
        const act = it.completed ? it.actualAmount ?? it.estimatedAmount : 0;
        actSum += act;
        const diff = it.completed ? it.estimatedAmount - act : 0;
        const diffHtml = !it.completed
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
            <td>${escapeHtml(getCategoryLabel(it.category, lang, data.customCategories))}</td>
            <td class="num">${escapeHtml(formatTaka(it.estimatedAmount, { lang }))}</td>
            <td class="num">${escapeHtml(
              it.completed ? formatTaka(act, { lang }) : isEn ? 'Pending' : 'বাকি'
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
          `${formatDigits(monthEstItems.filter((i) => i.completed).length, lang)}/${formatDigits(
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
    const cid = normalizeCategoryId(e.category);
    catMap.set(cid, (catMap.get(cid) || 0) + e.amount);
    const acc = e.account || 'cash';
    accMap.set(acc, (accMap.get(acc) || 0) + e.amount);
    const curD = dayMap.get(e.date) || { count: 0, total: 0 };
    curD.count += 1;
    curD.total += e.amount;
    dayMap.set(e.date, curD);
  }

  const catItems = Array.from(catMap.entries())
    .map(([cid, amount]) => ({
      label: getCategoryLabel(cid, lang, data.customCategories),
      amount,
      percent: filteredSpent > 0 ? (amount / filteredSpent) * 100 : 0,
      color: getCategoryColor(cid, data.customCategories),
    }))
    .sort((a, b) => b.amount - a.amount);

  const catSectionHtml = renderCategoryBreakdownHtml(
    isEn ? 'Category Totals' : 'ক্যাটাগরি অনুযায়ী মোট খরচ',
    catItems,
    opts.includeCharts,
    lang
  );

  const days = getDaysInMonth(monthKey);
  const dayTotals = Array.from({ length: days }, (_, idx) => ({ day: idx + 1, amount: 0 }));
  for (const e of monthExpenses) {
    const dNum = Number(e.date.slice(8, 10));
    if (dNum >= 1 && dNum <= days) dayTotals[dNum - 1].amount += e.amount;
  }

  let dayWiseHtml = '';
  if (monthExpenses.length > 0) {
    const barChartCard = opts.includeCharts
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
    const colspan = opts.includeNotes ? 4 : 3;
    const rowsHtml = monthExpenses
      .map(
        (e) => `
      <tr>
        <td style="white-space:nowrap;">${escapeHtml(formatBengaliDate(e.date, false, lang))}</td>
        <td>${escapeHtml(getCategoryLabel(e.category, lang, data.customCategories))}</td>
        ${opts.includeNotes ? `<td>${escapeHtml(e.note || '—')}</td>` : ''}
        <td style="white-space:nowrap;">${escapeHtml(getAccountLabel(e.account || 'cash', lang))}</td>
        <td class="num" style="font-weight:700;">${escapeHtml(formatTaka(e.amount, { lang }))}</td>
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
            <th style="width:${opts.includeNotes ? '18%' : '24%'};">${escapeHtml(
              isEn ? 'Date' : 'তারিখ'
            )}</th>
            <th style="width:${opts.includeNotes ? '21%' : '36%'};">${escapeHtml(
              isEn ? 'Category' : 'ক্যাটাগরি'
            )}</th>
            ${opts.includeNotes ? `<th style="width:30%;">${escapeHtml(isEn ? 'Note' : 'নোট')}</th>` : ''}
            <th style="width:${opts.includeNotes ? '14%' : '18%'};">${escapeHtml(
              isEn ? 'Account' : 'অ্যাকাউন্ট'
            )}</th>
            <th class="num" style="width:${opts.includeNotes ? '17%' : '22%'};">${escapeHtml(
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
      ${renderHeaderHtml(title, periodLabel, generatedLabel)}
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
    title,
    periodLabel,
    documentTitle: docTitle,
    filenameBase,
    bodyHtml,
    csvFallback,
    lang,
  };
}

function getBazarDebtStatusMeta(
  status: ReturnType<typeof getBazarExtraDebtSummary>['status'],
  lang: Language
): { text: string; color: string } {
  const isEn = lang === 'en';
  if (status === 'received') return { text: isEn ? 'Received Back' : 'আদায় হয়েছে', color: '#059669' };
  if (status === 'written_off') return { text: isEn ? 'Written Off (My Cost)' : 'ছেড়ে দিয়েছি (আমার খরচ)', color: '#B45309' };
  if (status === 'settled_mixed') return { text: isEn ? 'Settled (Received & Written Off)' : 'আদায় ও ছেড়ে দেওয়া সমন্বিত', color: '#0F766E' };
  if (status === 'partial') return { text: isEn ? 'Partially Resolved' : 'আংশিক আদায়', color: '#0284C7' };
  return { text: isEn ? 'Pending Receivable' : 'পাওনা বাকি', color: '#DC2626' };
}

function getTripHomeCostStats(data: HisabData, trip: BazarFinishedTrip) {
  const isHome =
    (trip.sourceType || (trip.linkedExpenseIds.length === 0 ? 'home_budget' : 'own_money')) ===
    'home_budget';
  const linkedDebt = trip.linkedDebtTxId
    ? data.debtTransactions.find((d) => d.id === trip.linkedDebtTxId)
    : undefined;
  const debtSummary = linkedDebt ? getBazarExtraDebtSummary(linkedDebt) : null;

  const extraAmt = trip.extraAmount || debtSummary?.totalExtra || 0;
  const homeBudgetSpent = isHome
    ? trip.budget > 0
      ? Math.min(trip.totalSpent, trip.budget)
      : Math.max(0, trip.totalSpent - extraAmt)
    : 0;
  const receivedBack = debtSummary ? debtSummary.received : 0;
  const writtenOff = debtSummary ? debtSummary.writtenOff : 0;
  const pendingDue = debtSummary ? debtSummary.remaining : 0;

  return {
    isHome,
    linkedDebt,
    debtSummary,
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

function renderTripCardAndTableHtml(
  data: HisabData,
  trip: BazarFinishedTrip,
  items: BazarFinishedTrip['items'],
  includeNotes: boolean,
  lang: Language
): string {
  const isEn = lang === 'en';
  const stats = getTripHomeCostStats(data, trip);
  const noShopLabel = isEn ? 'No shop entered' : 'দোকান লেখা নেই';

  const sourceLabel = stats.isHome
    ? `${isEn ? 'Home Budget' : 'বাড়ির বাজেট'}${trip.fromWhom ? ` (${trip.fromWhom})` : ''}`
    : `${isEn ? 'Own Money' : 'নিজের টাকা'} (${getAccountLabel(trip.account || 'cash', lang)})`;

  const infoParts: string[] = [];
  if (trip.budget > 0) {
    infoParts.push(`${isEn ? 'Budget: ' : 'বাজেট: '}${formatTaka(trip.budget, { lang })}`);
    const diff = trip.budget - trip.totalSpent;
    if (diff > 0) {
      infoParts.push(`${isEn ? 'Leftover: ' : 'বাঁচা টাকা: '}${formatTaka(diff, { lang })}`);
    } else if (diff < 0) {
      infoParts.push(
        `${isEn ? 'Extra Paid: ' : 'অতিরিক্ত খরচ: '}${formatTaka(Math.abs(diff), { lang })}`
      );
    }
  }
  if ((trip.leftoverReturnedAmount || 0) > 0) {
    infoParts.push(
      `${isEn ? 'Returned Home: ' : 'বাড়িতে ফেরত: '}${formatTaka(
        trip.leftoverReturnedAmount || 0,
        { lang }
      )}`
    );
  }
  if ((trip.leftoverKeptAmount || 0) > 0) {
    infoParts.push(
      `${isEn ? 'Added to Balance: ' : 'ব্যালেন্সে যোগ: '}${formatTaka(
        trip.leftoverKeptAmount || 0,
        { lang }
      )}`
    );
  }

  // Group items by shop within the trip
  const shopGroups = new Map<string, typeof items>();
  for (const it of items) {
    const shop = it.shopName?.trim() || noShopLabel;
    const list = shopGroups.get(shop) || [];
    list.push(it);
    shopGroups.set(shop, list);
  }

  const singleShopNameInTrip =
    shopGroups.size === 1 ? Array.from(shopGroups.keys())[0] : null;

  // Home budget "my cost" line inside trip card
  const homeCostHtml = stats.isHome
    ? `<div class="report-trip-summary-line" style="margin-top:6px;font-size:12px;color:#0F172A;line-height:1.5;">
         ${renderMyCostLineHtml(stats, lang)}
       </div>`
    : '';

  // Extra spending details (which account + chronological list of receive/write-off actions)
  let extraDetailsHtml = '';
  if (stats.extraAmt > 0 || stats.linkedDebt) {
    const extraAcc =
      trip.extraPaidAccount || stats.linkedDebt?.account || trip.account || 'cash';
    const extraAccName = getAccountLabel(extraAcc, lang);
    const st = stats.debtSummary
      ? getBazarDebtStatusMeta(stats.debtSummary.status, lang)
      : null;

    const resolutions = [...(stats.linkedDebt?.bazarResolutions || [])].sort(
      (a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt
    );

    const resolutionLis = resolutions
      .map((r) => {
        const dStr = formatShortBengaliDate(r.date, lang);
        const noteSuffix = includeNotes && r.note ? ` — ${r.note}` : '';
        if (r.kind === 'receive') {
          const toAcc = getAccountLabel(r.account || 'cash', lang);
          const line = isEn
            ? `${dStr}: received ${formatTaka(r.amount, { lang })} → ${toAcc}${noteSuffix}`
            : `${dStr}: ফেরত আদায় ${formatTaka(r.amount, { lang })} → ${toAcc}${noteSuffix}`;
          return `<li style="color:#065F46;">• ${escapeHtml(line)}</li>`;
        }
        const line = isEn
          ? `${dStr}: written off ${formatTaka(r.amount, { lang })} (my cost)${noteSuffix}`
          : `${dStr}: ছেড়ে দেওয়া হয়েছে ${formatTaka(r.amount, { lang })} (আমার খরচ)${noteSuffix}`;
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

  const tripFilteredTotal = items.reduce(
    (s, it) => s + (it.actualTotalPrice ?? it.estimatedPrice ?? 0),
    0
  );

  let groupedRowsHtml = '';
  for (const [shopName, shopItems] of shopGroups.entries()) {
    // Only add group header rows inside table when there are 2+ shops in this trip
    if (shopGroups.size >= 2) {
      const shopSubtotal = shopItems.reduce(
        (s, it) => s + (it.actualTotalPrice ?? it.estimatedPrice ?? 0),
        0
      );
      const shopCountTxt = formatCountUnit(shopItems.length, 'item', 'items', 'আইটেম', lang);
      groupedRowsHtml += `
        <tr class="shop-group-row">
          <td colspan="4">${escapeHtml(shopName)} (${escapeHtml(shopCountTxt)})</td>
          <td class="num" style="color:#0F766E;">${escapeHtml(formatTaka(shopSubtotal, { lang }))}</td>
        </tr>
      `;
    }

    for (const it of shopItems) {
      const titleName = lang === 'en' ? it.nameEn || it.name : it.nameBn || it.name;
      const fullName = `${titleName}${it.varietyNote ? ` (${it.varietyNote})` : ''}`;
      const qty = it.actualQty ?? it.plannedQty;
      const unit = it.actualUnit || it.unit;
      const lineTotal = it.actualTotalPrice ?? it.estimatedPrice ?? 0;
      const unitPrice =
        it.pricePerUnit ?? (qty > 0 ? Math.round((lineTotal / qty) * 100) / 100 : lineTotal);
      groupedRowsHtml += `
        <tr>
          <td style="padding-left:${shopGroups.size >= 2 ? '14px' : '8px'};">${escapeHtml(fullName)}${
            includeNotes && it.note
              ? `<div style="font-size:10.5px;color:#64748B;">${escapeHtml(it.note)}</div>`
              : ''
          }</td>
          <td class="num">${escapeHtml(formatDigits(qty, lang))}</td>
          <td>${escapeHtml(getBazarUnitLabel(unit, lang, true))}</td>
          <td class="num">${escapeHtml(formatTaka(unitPrice, { decimals: true, lang }))}</td>
          <td class="num" style="font-weight:700;">${escapeHtml(formatTaka(lineTotal, { lang }))}</td>
        </tr>
      `;
    }
  }

  const tripItemCountTxt = formatCountUnit(items.length, 'item', 'items', 'আইটেম', lang);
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
          `${formatBengaliDate(trip.date, false, lang)} · ${sourceLabel}`
        )}</span>
        <span class="num" style="font-size:13.5px;font-weight:700;color:#0F766E;">${escapeHtml(
          `${isEn ? 'Spent: ' : 'মোট খরচ: '}${formatTaka(trip.totalSpent, { lang })}`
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
        includeNotes && trip.note
          ? `<div style="font-size:11px;color:#475569;margin-top:4px;">${escapeHtml(
              `${isEn ? 'Note: ' : 'নোট: '}${trip.note}`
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

function buildBazarReportHtml(
  data: HisabData,
  opts: BazarPdfOptions,
  generatedLabel: string
): BuiltHtmlReport {
  const lang = opts.lang;
  const isEn = lang === 'en';
  const noShopLabel = isEn ? 'No shop entered' : 'দোকান লেখা নেই';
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

  const title = isEn ? 'Bazar Expense Report' : 'বাজার খরচের রিপোর্ট';
  let periodLabel = isEn ? 'All Bazar Trips' : 'সব বাজার ট্রিপ';
  let filenameBase = 'hisab-bazar-report';
  if (opts.mode === 'trip' && selectedTrips[0]) {
    periodLabel = `${formatBengaliDate(selectedTrips[0].date, false, lang)}${
      selectedTrips[0].fromWhom ? ` · ${selectedTrips[0].fromWhom}` : ''
    }`;
    filenameBase = `hisab-bazar-${selectedTrips[0].date}`;
  } else if (opts.mode === 'month' && opts.monthKey) {
    periodLabel = formatBengaliMonthYear(opts.monthKey, lang);
    filenameBase = `hisab-bazar-${opts.monthKey}`;
  } else if (opts.mode === 'range' && opts.fromDate && opts.toDate) {
    periodLabel = `${formatBengaliDate(opts.fromDate, false, lang)} — ${formatBengaliDate(
      opts.toDate,
      false,
      lang
    )}`;
    filenameBase = `hisab-bazar-${opts.fromDate}_to_${opts.toDate}`;
  }

  const docTitle = sanitizeFileSlug(
    isEn ? `Hisab-Bazar-Expenses-${periodLabel}` : `হিসাব-বাজারের-খরচ-${periodLabel}`
  );
  const csvFallback = buildBazarCsvContent(data, opts);

  const filteredByTrip = selectedTrips
    .map((trip) => ({
      trip,
      items: trip.items.filter(
        (it) => !opts.categoryFilter || opts.categoryFilter === 'all' || it.l1Id === opts.categoryFilter
      ),
    }))
    .filter((entry) => entry.items.length > 0);

  if (filteredByTrip.length === 0) {
    return {
      hasData: false,
      title,
      periodLabel,
      documentTitle: docTitle,
      filenameBase,
      bodyHtml: '',
      csvFallback,
      lang,
    };
  }

  const refMonthKey =
    opts.mode === 'month' && opts.monthKey
      ? opts.monthKey
      : getMonthKeyFromDate(filteredByTrip[0].trip.date);
  const monthlyBazarTotal = history
    .filter((t) => getMonthKeyFromDate(t.date) === refMonthKey)
    .reduce((s, t) => s + t.totalSpent, 0);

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

  for (const { trip, items } of filteredByTrip) {
    totalBudget += trip.budget || 0;
    const tripFilteredSum = items.reduce(
      (s, it) => s + (it.actualTotalPrice ?? it.estimatedPrice ?? 0),
      0
    );
    totalSpent +=
      opts.categoryFilter && opts.categoryFilter !== 'all' ? tripFilteredSum : trip.totalSpent;
    totalItemsCount += items.length;

    const stats = getTripHomeCostStats(data, trip);
    if (stats.isHome) {
      homeTripsCount += 1;
      totalHomeBudgetSpent += stats.homeBudgetSpent;
      totalReceivedBack += stats.receivedBack;
      totalWrittenOff += stats.writtenOff;
    }
    pendingReceivable += stats.pendingDue;

    for (const it of items) {
      const amt = it.actualTotalPrice ?? it.estimatedPrice ?? 0;
      const shop = it.shopName?.trim() || noShopLabel;
      const curShop = shopMap.get(shop) || { items: 0, total: 0 };
      curShop.items += 1;
      curShop.total += amt;
      shopMap.set(shop, curShop);

      const l1Node = catalog.l1Map.get(it.l1Id);
      const l1Name = l1Node ? getBazarNodeName(l1Node, lang) : it.l1Id;
      const curL1 = l1Map.get(it.l1Id) || { name: l1Name, total: 0 };
      curL1.total += amt;
      l1Map.set(it.l1Id, curL1);
    }
  }

  const diffNet = totalBudget > 0 ? totalBudget - totalSpent : 0;
  const tripsCountStr = formatCountUnit(
    filteredByTrip.length,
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

  // Avoid repeating Monthly Bazar Total when single-month report already equals totalSpent
  const showSeparateMonthlyTotal =
    opts.mode !== 'month' || Math.abs(monthlyBazarTotal - totalSpent) > 0.01;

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
      value: formatTaka(monthlyBazarTotal, { lang }),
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
    opts.includeCharts,
    lang
  );

  // Only show Totals by Shop table when there are 2 or more shops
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

  const tripsHtml = filteredByTrip
    .map(({ trip, items }) =>
      renderTripCardAndTableHtml(data, trip, items, opts.includeNotes, lang)
    )
    .join('');

  const bodyHtml = `
    <div class="report-document">
      ${renderHeaderHtml(title, periodLabel, generatedLabel)}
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
    title,
    periodLabel,
    documentTitle: docTitle,
    filenameBase,
    bodyHtml,
    csvFallback,
    lang,
  };
}

export function buildReportDocument(
  data: HisabData,
  kind: PdfReportKind,
  options: PdfReportOptions
): BuiltHtmlReport {
  const todayIso = getTodayISO();
  const generatedLabel =
    options.lang === 'en'
      ? `Generated: ${formatBengaliDate(todayIso, false, 'en')}`
      : `তৈরির তারিখ: ${formatBengaliDate(todayIso, false, 'bn')}`;

  if (kind === 'daily') {
    return buildDailyReportHtml(data, options as DailyPdfOptions, generatedLabel);
  }
  if (kind === 'monthly') {
    return buildMonthlyReportHtml(data, options as MonthlyPdfOptions, generatedLabel);
  }
  return buildBazarReportHtml(data, options as BazarPdfOptions, generatedLabel);
}

const DYNAMIC_PRINT_STYLE_ID = 'print-dynamic-page-style';

export function cleanupPrintRoot(prevTitle?: string): void {
  if (typeof document === 'undefined') return;
  document.body.classList.remove('printing-report');
  const printRoot = document.getElementById('print-root');
  if (printRoot) {
    printRoot.innerHTML = '';
  }
  const dynStyle = document.getElementById(DYNAMIC_PRINT_STYLE_ID);
  if (dynStyle?.parentNode) {
    dynStyle.parentNode.removeChild(dynStyle);
  }
  if (prevTitle !== undefined) {
    document.title = prevTitle;
  }
}

function buildLocalizedAtPageCss(lang: Language): string {
  if (lang === 'en') {
    return `@page {
      size: A4 portrait;
      margin: 14mm 12mm 16mm 12mm;
      @bottom-left {
        content: "Hisab — Personal Budget & Expense Tracker";
        font-family: "Noto Sans Bengali", system-ui, sans-serif;
        font-size: 9pt;
        color: #475569;
        vertical-align: top;
        padding-top: 2mm;
        padding-bottom: 6mm;
      }
      @bottom-right {
        content: "Page " counter(page) " / " counter(pages);
        font-family: "Noto Sans Bengali", system-ui, sans-serif;
        font-size: 9pt;
        color: #475569;
        vertical-align: top;
        padding-top: 2mm;
        padding-bottom: 6mm;
      }
    }`;
  }
  return `@page {
    size: A4 portrait;
    margin: 14mm 12mm 16mm 12mm;
    @bottom-left {
      content: "হিসাব — ব্যক্তিগত বাজেট ও খরচ";
      font-family: "Noto Sans Bengali", system-ui, sans-serif;
      font-size: 9pt;
      color: #475569;
      vertical-align: top;
      padding-top: 2mm;
      padding-bottom: 6mm;
    }
    @bottom-right {
      content: "পৃষ্ঠা " counter(page, bengali) " / " counter(pages, bengali);
      font-family: "Noto Sans Bengali", system-ui, sans-serif;
      font-size: 9pt;
      color: #475569;
      vertical-align: top;
      padding-top: 2mm;
      padding-bottom: 6mm;
    }
  }`;
}

export async function printReportDocument(report: BuiltHtmlReport): Promise<() => void> {
  const printRoot = document.getElementById('print-root');
  if (!printRoot) {
    throw new Error('Missing #print-root container');
  }

  const prevTitle = document.title;
  printRoot.innerHTML = report.bodyHtml;
  document.body.classList.add('printing-report');

  let dynStyle = document.getElementById(DYNAMIC_PRINT_STYLE_ID) as HTMLStyleElement | null;
  if (!dynStyle) {
    dynStyle = document.createElement('style');
    dynStyle.id = DYNAMIC_PRINT_STYLE_ID;
    document.head.appendChild(dynStyle);
  }
  dynStyle.textContent = buildLocalizedAtPageCss(report.lang);

  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await Promise.all([
        document.fonts.load('400 13px "Noto Sans Bengali"'),
        document.fonts.load('700 15px "Noto Sans Bengali"'),
        document.fonts.ready,
      ]);
    } catch {
      // continue even if font API rejects in older environments
    }
  }

  const imgs = Array.from(printRoot.querySelectorAll('img'));
  if (imgs.length > 0) {
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((res) => {
              img.addEventListener('load', () => res(), { once: true });
              img.addEventListener('error', () => res(), { once: true });
            })
      )
    );
  }

  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );

  document.title = report.documentTitle;

  const cleanup = () => cleanupPrintRoot(prevTitle);
  window.addEventListener('afterprint', cleanup, { once: true });

  window.print();
  return cleanup;
}

const EMBED_FONT_SPECS = [
  {
    url: './fonts/noto-sans-bengali-bengali-400.woff2',
    weight: 400,
    range:
      'U+0951-0952, U+0964-0965, U+0980-09FE, U+1CD0, U+1CD2, U+1CD5-1CD6, U+1CD8, U+1CE1, U+1CEA, U+1CED, U+1CF2, U+1CF5-1CF7, U+200C-200D, U+20B9, U+25CC, U+A8F1',
  },
  {
    url: './fonts/noto-sans-bengali-latin-400.woff2',
    weight: 400,
    range:
      'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  },
  {
    url: './fonts/noto-sans-bengali-bengali-700.woff2',
    weight: 700,
    range:
      'U+0951-0952, U+0964-0965, U+0980-09FE, U+1CD0, U+1CD2, U+1CD5-1CD6, U+1CD8, U+1CE1, U+1CEA, U+1CED, U+1CF2, U+1CF5-1CF7, U+200C-200D, U+20B9, U+25CC, U+A8F1',
  },
  {
    url: './fonts/noto-sans-bengali-latin-700.woff2',
    weight: 700,
    range:
      'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  },
];

async function fetchFontAsDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Font fetch failed: ${url}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

function getStandaloneReportStyles(lang: Language): string {
  return `
    *, *::before, *::after { box-sizing: border-box; max-width: 100%; }
    html, body {
      margin: 0;
      padding: 0;
      background: #F1F5F9;
      color: #0F172A;
      font-family: "Noto Sans Bengali", system-ui, -apple-system, sans-serif;
      letter-spacing: 0;
      text-rendering: optimizeLegibility;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .standalone-toolbar {
      max-width: 794px;
      margin: 14px auto 0 auto;
      padding: 12px 16px;
      background: #FFFFFF;
      border: 1px solid #CBD5E1;
      border-radius: 10px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .standalone-print-btn {
      background: #0F766E;
      color: #FFFFFF;
      border: none;
      border-radius: 8px;
      padding: 10px 18px;
      font-family: inherit;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
    .standalone-sheet {
      width: 794px;
      max-width: 100%;
      margin: 14px auto 24px auto;
      background: #FFFFFF;
      padding: 14mm 12mm 16mm 12mm;
      border: 1px solid #CBD5E1;
      border-radius: 10px;
    }
    .report-document {
      width: 100%;
      max-width: 100%;
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      color: #0F172A;
      font-family: "Noto Sans Bengali", system-ui, -apple-system, sans-serif;
      font-size: 13px;
      line-height: 1.4;
      letter-spacing: 0;
      text-rendering: optimizeLegibility;
    }
    .report-document * { overflow-wrap: anywhere; word-break: break-word; }
    .report-doc-header {
      display: flex; justify-content: space-between; align-items: flex-end; gap: 14px;
      padding-bottom: 12px; margin-bottom: 14px; border-bottom: 2.5px solid #0F766E;
      break-inside: avoid; page-break-inside: avoid; break-after: avoid; page-break-after: avoid;
    }
    .report-brand-row { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 4px; }
    .hisab-logo-badge {
      display: inline-block; background: #0F766E; color: #FFFFFF; border-radius: 6px;
      padding: 5px 12px 4px 12px; font-size: 16px; font-weight: 700; line-height: 1.4;
      white-space: nowrap; word-break: keep-all; overflow-wrap: normal; flex-shrink: 0;
    }
    .hisab-logo-text { display: inline-block; white-space: nowrap; word-break: keep-all; overflow-wrap: normal; line-height: 1.4; }
    .report-main-title { margin: 0; font-size: 20px; font-weight: 700; line-height: 1.4; color: #0F172A; }
    .report-period-label { font-size: 13px; font-weight: 600; color: #0F766E; }
    .report-generated-meta { text-align: right; font-size: 11px; color: #475569; flex-shrink: 0; white-space: nowrap; word-break: normal; overflow-wrap: normal; }
    .report-summary-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 14px; }
    .report-summary-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .report-summary-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .card { background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px; padding: 12px; break-inside: avoid; page-break-inside: avoid; }
    .card.highlight { background: #ECFDF5; border-color: #6EE7B7; }
    .report-my-cost-banner {
      width: 100%; background: #F8FAFC; border: 1px solid #CBD5E1; border-left: 4px solid #D97706;
      border-radius: 8px; padding: 10px 12px; margin-bottom: 14px; font-size: 12.5px; line-height: 1.5;
      break-inside: avoid; page-break-inside: avoid;
    }
    .report-written-off-chip {
      display: inline-block; background: #FEF3C7; color: #92400E; border: 1px solid #F59E0B;
      border-radius: 4px; padding: 1px 6px; font-weight: 700;
    }
    .report-inline-summary-line {
      width: 100%; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px;
      padding: 9px 12px; margin-bottom: 14px; font-size: 12.5px; font-weight: 600; color: #1E293B;
      break-inside: avoid; page-break-inside: avoid;
    }
    .report-card-label { font-size: 11px; font-weight: 600; color: #475569; margin-bottom: 3px; }
    .report-card-value { font-size: 15px; font-weight: 700; color: #0F172A; font-variant-numeric: tabular-nums; }
    .report-card-sub { font-size: 10.5px; color: #475569; margin-top: 2px; }
    .report-section-heading {
      display: flex; justify-content: space-between; align-items: baseline; gap: 8px;
      margin: 16px 0 8px 0; padding-bottom: 4px; border-bottom: 1.5px solid #CBD5E1;
      font-size: 18px; font-weight: 700; line-height: 1.4; color: #0F172A;
      break-after: avoid; page-break-after: avoid; break-inside: avoid; page-break-inside: avoid;
    }
    .report-section-sub { font-size: 12px; font-weight: 600; color: #0F766E; }
    .chart { background: #FFFFFF; border: 1px solid #CBD5E1; border-radius: 8px; padding: 12px; margin-bottom: 14px; break-inside: avoid; page-break-inside: avoid; }
    .report-chart-title { font-size: 14px; font-weight: 700; color: #0F172A; margin-bottom: 8px; }
    .report-pie-wrap { display: flex; align-items: center; gap: 16px; }
    .report-legend-grid { flex: 1; display: grid; grid-template-columns: 1fr; gap: 4px; }
    .report-legend-grid.two-col { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px 14px; }
    .report-legend-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; padding-bottom: 3px; border-bottom: 1px dashed #E2E8F0; }
    .report-legend-left { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .report-legend-dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px; line-height: 1.4; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th { background: #F1F5F9; color: #1E293B; font-weight: 700; font-size: 12px; padding: 6px 8px; text-align: left; border-top: 1px solid #94A3B8; border-bottom: 1.5px solid #64748B; }
    td { font-size: 12px; padding: 6px 8px; color: #0F172A; border-bottom: 1px solid #E2E8F0; vertical-align: top; font-variant-numeric: tabular-nums; }
    tbody tr:nth-child(even) td { background: #F8FAFC; }
    tr.totals td { background: #ECFDF5 !important; font-weight: 700; border-top: 1.5px solid #0F766E; border-bottom: 1.5px solid #0F766E; }
    tr.shop-group-row td { background: #EEF2F6 !important; font-weight: 700; border-top: 1px solid #CBD5E1; border-bottom: 1px solid #CBD5E1; }
    .num { text-align: right; white-space: nowrap; word-break: normal; overflow-wrap: normal; font-variant-numeric: tabular-nums; }
    .report-grand-banner {
      margin-top: 8px; margin-bottom: 14px; padding: 10px 14px; border-radius: 8px;
      background: #0F766E; color: #FFFFFF; display: flex; justify-content: space-between;
      align-items: center; font-size: 14px; font-weight: 700; break-inside: avoid; page-break-inside: avoid;
    }
    .report-budget-track { position: relative; width: 100%; height: 10px; border-radius: 999px; background: #E2E8F0; overflow: hidden; margin-top: 8px; }
    .report-budget-fill { height: 100%; }
    .report-budget-marker { position: absolute; top: 0; bottom: 0; width: 3px; background: #0F172A; }
    .report-trip-meta { border: 1px solid #CBD5E1; border-radius: 8px; background: #F8FAFC; padding: 12px; margin-top: 16px; margin-bottom: 8px; break-after: avoid; page-break-after: avoid; }
    .report-trip-meta-top, .report-trip-summary-line, .report-trip-debt-box { break-inside: avoid; page-break-inside: avoid; }
    .report-action-list { margin: 6px 0 0 0; padding: 6px 8px; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 6px; list-style: none; font-size: 11.5px; color: #1E293B; }
    .report-action-list li { padding: 2px 0; break-inside: avoid; page-break-inside: avoid; }
    .report-doc-footer { margin-top: 16px; padding-top: 8px; border-top: 1px solid #CBD5E1; display: flex; justify-content: space-between; font-size: 11px; color: #475569; break-inside: avoid; page-break-inside: avoid; }
    ${buildLocalizedAtPageCss(lang)}
    @media print {
      html, body { background: #FFFFFF !important; height: auto !important; width: 100% !important; overflow: visible !important; position: static !important; margin: 0 !important; padding: 0 !important; }
      .no-print { display: none !important; }
      .standalone-sheet { width: 100% !important; max-width: 100% !important; margin: 0 !important; padding: 0 !important; border: none !important; border-radius: 0 !important; }
    }
  `;
}

export async function downloadStandaloneReportHtml(
  report: BuiltHtmlReport
): Promise<'downloaded' | 'shared' | 'copied' | 'failed'> {
  const settled = await Promise.allSettled(
    EMBED_FONT_SPECS.map(async (spec) => ({
      ...spec,
      dataUrl: await fetchFontAsDataUrl(spec.url),
    }))
  );

  const fontFacesCss = settled
    .filter(
      (r): r is PromiseFulfilledResult<(typeof EMBED_FONT_SPECS)[number] & { dataUrl: string }> =>
        r.status === 'fulfilled' && Boolean(r.value.dataUrl)
    )
    .map(
      ({ value }) => `
    @font-face {
      font-family: "Noto Sans Bengali";
      font-style: normal;
      font-weight: ${value.weight};
      font-display: block;
      src: url("${value.dataUrl}") format("woff2");
      unicode-range: ${value.range};
    }`
    )
    .join('\n');

  const isEn = report.lang === 'en';
  const htmlDoc = `<!doctype html>
<html lang="${isEn ? 'en' : 'bn'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(report.documentTitle)}</title>
  <style>
    ${fontFacesCss}
    ${getStandaloneReportStyles(report.lang)}
  </style>
</head>
<body>
  <div class="standalone-toolbar no-print">
    <div style="font-size:13px;color:#334155;font-weight:600;">
      ${escapeHtml(
        isEn
          ? "In the print dialog choose Margins: Default, turn off Headers and footers, and Save as PDF."
          : "প্রিন্ট স্ক্রিনে Margins: Default, Headers and footers: বন্ধ, Save as PDF সিলেক্ট করুন।"
      )}
    </div>
    <button type="button" class="standalone-print-btn" onclick="window.print()">
      ${escapeHtml(isEn ? 'Print / Save as PDF' : 'প্রিন্ট / PDF সেভ করুন')}
    </button>
  </div>
  <div class="standalone-sheet">
    ${report.bodyHtml}
  </div>
</body>
</html>`;

  const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
  return downloadFile(blob, `${report.filenameBase}.html`, report.csvFallback);
}
