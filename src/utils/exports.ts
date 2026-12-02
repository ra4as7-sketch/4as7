import { HisabData, Language } from '../types';
import {
  computeMonthSummary,
  formatBengaliDate,
  formatBengaliMonthYear,
  formatDigits,
  formatPercent,
  formatTaka,
  getAccountLabel,
  getCategoryColor,
  getCategoryLabel,
  getMonthKeyFromDate,
} from './bengali';
import { getIncomeSourceLabel } from './categories';
import { isNativeCapacitor } from './notifications';

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function deliverFileOrFallback(
  blob: Blob,
  filename: string,
  fallbackText?: string
): Promise<'downloaded' | 'shared' | 'copied' | 'failed'> {
  // Try Web Share with file first inside native Capacitor WebView (handles Android Save/Share sheet cleanly)
  if (isNativeCapacitor() && typeof navigator !== 'undefined' && 'share' in navigator) {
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
      // fall through to Blob download / clipboard
    }
  }

  // Standard browser / WebView Blob download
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
    if (!isNativeCapacitor()) {
      return 'downloaded';
    }
  } catch {
    // ignore
  }

  // Clipboard text fallback (e.g. if WebView blocks Blob download)
  if (fallbackText && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(fallbackText);
      return 'copied';
    } catch {
      // ignore
    }
  }

  return isNativeCapacitor() ? 'failed' : 'downloaded';
}

export function buildMonthlyCsvContent(data: HisabData, monthKey: string): string {
  const lang: Language = data.settings.language;
  const isEn = lang === 'en';
  const summary = computeMonthSummary(data, monthKey);
  const monthExpenses = data.expenses
    .filter((e) => getMonthKeyFromDate(e.date) === monthKey)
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
      isEn ? 'Net Savings' : 'নিট সঞ্চয়',
      summary.netSavings,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push('');

  // Expenses table
  lines.push(
    [
      isEn ? 'Type' : 'ধরন',
      isEn ? 'Date' : 'তারিখ',
      isEn ? 'Category / Source' : 'ক্যাটাগরি / উৎস',
      isEn ? 'Account' : 'অ্যাকাউন্ট',
      isEn ? 'Note' : 'নোট',
      isEn ? 'Amount (BDT)' : 'পরিমাণ (৳)',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  for (const e of monthExpenses) {
    lines.push(
      [
        isEn ? 'Expense' : 'খরচ',
        e.date,
        getCategoryLabel(e.category, lang, data.customCategories),
        getAccountLabel(e.account || 'cash', lang),
        e.note || '',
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
        inc.note || '',
        inc.amount,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  // UTF-8 BOM ensures Microsoft Excel displays Bengali Unicode cleanly
  return `\uFEFF${lines.join('\r\n')}`;
}

export async function exportMonthlyCsv(
  data: HisabData,
  monthKey: string
): Promise<'downloaded' | 'shared' | 'copied' | 'failed'> {
  const csv = buildMonthlyCsvContent(data, monthKey);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  return deliverFileOrFallback(blob, `hisab-report-${monthKey}.csv`, csv);
}

/**
 * Packages one or more JPEG canvas data URLs into a real multi-page %PDF-1.4 binary Blob.
 * Using canvas + Noto Sans Bengali preserves exact Bengali conjunct shaping offline in WebView.
 */
function buildPdfBlobFromJpegPages(
  pages: { bytes: Uint8Array; widthPx: number; heightPx: number }[]
): Blob {
  // A4 in PDF points: 595 x 842
  const pageW = 595;
  const pageH = 842;

  const chunks: (Uint8Array | string)[] = [];
  const offsets: number[] = [0];
  let bytePos = 0;

  const pushStr = (s: string) => {
    const enc = new TextEncoder().encode(s);
    chunks.push(enc);
    bytePos += enc.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    bytePos += b.length;
  };

  pushStr('%PDF-1.4\n');

  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // For each page i (0..N-1):
  //   3 + i*3 + 0: Page object
  //   3 + i*3 + 1: Content stream
  //   3 + i*3 + 2: Image XObject
  const pageCount = pages.length;
  const pageObjIds: number[] = [];
  for (let i = 0; i < pageCount; i++) pageObjIds.push(3 + i * 3);

  // Obj 1: Catalog
  offsets[1] = bytePos;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages
  offsets[2] = bytePos;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`
  );

  for (let i = 0; i < pageCount; i++) {
    const pageObjId = 3 + i * 3;
    const contentObjId = pageObjId + 1;
    const imgObjId = pageObjId + 2;
    const { bytes, widthPx, heightPx } = pages[i];

    const streamContent = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
    const streamBytes = new TextEncoder().encode(streamContent);

    // Page
    offsets[pageObjId] = bytePos;
    pushStr(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );

    // Content stream
    offsets[contentObjId] = bytePos;
    pushStr(`${contentObjId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
    pushBytes(streamBytes);
    pushStr('\nendstream\nendobj\n');

    // Image XObject (DCTDecode JPEG)
    offsets[imgObjId] = bytePos;
    pushStr(
      `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`
    );
    pushBytes(bytes);
    pushStr('\nendstream\nendobj\n');
  }

  const xrefOffset = bytePos;
  const totalObjs = 2 + pageCount * 3;
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= totalObjs; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  const blobParts: BlobPart[] = chunks.map((c) => {
    if (typeof c === 'string') return c;
    const copy = new Uint8Array(c.byteLength);
    copy.set(c);
    return copy;
  });
  return new Blob(blobParts, { type: 'application/pdf' });
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function exportMonthlyPdf(
  data: HisabData,
  monthKey: string
): Promise<'downloaded' | 'shared' | 'copied' | 'failed'> {
  const lang: Language = data.settings.language;
  const isEn = lang === 'en';
  const summary = computeMonthSummary(data, monthKey);
  const monthExpenses = data.expenses
    .filter((e) => getMonthKeyFromDate(e.date) === monthKey)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  const W = 1190;
  const H = 1684;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 'failed';

  const pages: { bytes: Uint8Array; widthPx: number; heightPx: number }[] = [];
  const fontFamily = '"Noto Sans Bengali", system-ui, sans-serif';

  const drawPageChrome = (pageNum: number) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(0, 0, W, 110);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 34px ${fontFamily}`;
    ctx.fillText(
      isEn
        ? `Hisab Monthly Report — ${formatBengaliMonthYear(monthKey, lang)}`
        : `হিসাব মাসিক রিপোর্ট — ${formatBengaliMonthYear(monthKey, lang)}`,
      56,
      68
    );

    ctx.fillStyle = '#64748B';
    ctx.font = `500 20px ${fontFamily}`;
    ctx.fillText(
      isEn
        ? `Page ${pageNum}`
        : `পৃষ্ঠা ${formatDigits(pageNum, lang)}`,
      W - 160,
      H - 36
    );
  };

  drawPageChrome(1);
  let y = 160;

  // Summary Metrics Row
  const cards = [
    { label: isEn ? 'Total Income' : 'মোট আয়', val: formatTaka(summary.totalIncome, { lang }), color: '#0F766E' },
    { label: isEn ? 'Total Expense' : 'মোট খরচ', val: formatTaka(summary.totalExpense, { lang }), color: '#0F172A' },
    { label: isEn ? 'Net Savings' : 'নিট সঞ্চয়', val: formatTaka(summary.netSavings, { lang }), color: '#059669' },
    {
      label: isEn ? 'No-Spend Days' : 'খরচ ছাড়া দিন',
      val: formatDigits(summary.noSpendDaysCount, lang),
      color: '#0284C7',
    },
  ];
  const cardW = (W - 112 - 48) / 4;
  cards.forEach((c, i) => {
    const x = 56 + i * (cardW + 16);
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, cardW, 108);
    ctx.strokeRect(x, y, cardW, 108);

    ctx.fillStyle = '#64748B';
    ctx.font = `600 20px ${fontFamily}`;
    ctx.fillText(c.label, x + 18, y + 38);

    ctx.fillStyle = c.color;
    ctx.font = `700 30px ${fontFamily}`;
    ctx.fillText(c.val, x + 18, y + 84);
  });
  y += 145;

  // Category Breakdown
  ctx.fillStyle = '#0F172A';
  ctx.font = `700 26px ${fontFamily}`;
  ctx.fillText(isEn ? 'Spending by Category' : 'ক্যাটাগরি অনুযায়ী খরচ', 56, y);
  y += 32;

  for (const cat of summary.categoryComparisons.filter((c) => c.currentAmount > 0).slice(0, 12)) {
    const pct = summary.totalExpense > 0 ? (cat.currentAmount / summary.totalExpense) * 100 : 0;
    const catName = getCategoryLabel(cat.categoryId, lang, data.customCategories);
    ctx.fillStyle = getCategoryColor(cat.categoryId, data.customCategories);
    ctx.fillRect(56, y - 16, 14, 14);
    ctx.fillStyle = '#1E293B';
    ctx.font = `600 22px ${fontFamily}`;
    ctx.fillText(catName, 84, y);
    ctx.fillText(
      `${formatTaka(cat.currentAmount, { lang })} (${formatPercent(pct, lang)})`,
      740,
      y
    );
    y += 34;
  }
  y += 28;

  // Expense Table Header
  const drawTableHeader = () => {
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(56, y, W - 112, 42);
    ctx.fillStyle = '#334155';
    ctx.font = `700 20px ${fontFamily}`;
    ctx.fillText(isEn ? 'Date' : 'তারিখ', 70, y + 28);
    ctx.fillText(isEn ? 'Category' : 'ক্যাটাগরি', 260, y + 28);
    ctx.fillText(isEn ? 'Note' : 'নোট', 520, y + 28);
    ctx.fillText(isEn ? 'Account' : 'অ্যাকাউন্ট', 830, y + 28);
    ctx.fillText(isEn ? 'Amount' : 'পরিমাণ', 1000, y + 28);
    y += 56;
  };

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 26px ${fontFamily}`;
  ctx.fillText(isEn ? 'Expense Details' : 'খরচের বিস্তারিত তালিকা', 56, y);
  y += 24;
  drawTableHeader();

  let pageNum = 1;
  for (const exp of monthExpenses) {
    if (y > H - 90) {
      pages.push({
        bytes: dataUrlToUint8Array(canvas.toDataURL('image/jpeg', 0.9)),
        widthPx: W,
        heightPx: H,
      });
      pageNum++;
      drawPageChrome(pageNum);
      y = 150;
      drawTableHeader();
    }
    ctx.fillStyle = '#1E293B';
    ctx.font = `500 19px ${fontFamily}`;
    ctx.fillText(formatBengaliDate(exp.date, false, lang), 70, y);
    ctx.fillText(
      getCategoryLabel(exp.category, lang, data.customCategories).slice(0, 18),
      260,
      y
    );
    ctx.fillText((exp.note || '—').slice(0, 24), 520, y);
    ctx.fillText(getAccountLabel(exp.account || 'cash', lang), 830, y);
    ctx.fillText(formatTaka(exp.amount, { lang }), 1000, y);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(56, y + 12);
    ctx.lineTo(W - 56, y + 12);
    ctx.stroke();
    y += 38;
  }

  pages.push({
    bytes: dataUrlToUint8Array(canvas.toDataURL('image/jpeg', 0.9)),
    widthPx: W,
    heightPx: H,
  });

  const pdfBlob = buildPdfBlobFromJpegPages(pages);
  const plainFallback = buildMonthlyCsvContent(data, monthKey);
  return deliverFileOrFallback(pdfBlob, `hisab-report-${monthKey}.pdf`, plainFallback);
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

  return deliverFileOrFallback(blob, `hisab-summary-${monthKey}.png`, summaryText);
}
