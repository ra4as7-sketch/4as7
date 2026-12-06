import { CategoryDef, CustomCategory, HisabData, Language } from '../types';
import {
  computeMonthSummary,
  formatBengaliMonthYear,
  formatDigits,
  formatPercent,
  formatTaka,
  getCategoryColor,
  getCategoryDef,
  getCategoryLabel,
  normalizeCategoryId,
} from './bengali';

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
  ctx.fillStyle = '#F6F6F8';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#E2136E';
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
    ctx.strokeStyle = '#ECECF1';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = '#7A8190';
    ctx.font = `600 24px ${fontFamily}`;
    ctx.fillText(label, x + 28, y + 48);

    ctx.fillStyle = accent;
    ctx.font = `700 40px ${fontFamily}`;
    ctx.fillText(val, x + 28, y + 106);
  };

  drawBox(64, 252, 460, 145, isEn ? 'Total Income' : 'মোট আয়', formatTaka(summary.totalIncome, { lang }), '#1FA971');
  drawBox(556, 252, 460, 145, isEn ? 'Total Expense' : 'মোট খরচ', formatTaka(summary.totalExpense, { lang }), '#E8590C');
  drawBox(64, 420, 460, 145, isEn ? 'Net Savings' : 'সঞ্চয়', formatTaka(summary.netSavings, { lang }), '#1FA971');
  drawBox(
    556,
    420,
    460,
    145,
    isEn ? 'No-Spend Days' : 'খরচ ছাড়া দিন',
    formatDigits(summary.noSpendDaysCount, lang),
    '#7C5CFC'
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(64, 600, 952, 340);
  ctx.strokeStyle = '#ECECF1';
  ctx.strokeRect(64, 600, 952, 340);

  ctx.fillStyle = '#1F2430';
  ctx.font = `700 28px ${fontFamily}`;
  ctx.fillText(isEn ? 'Top 3 Spending Categories' : 'শীর্ষ ৩ খরচের খাত', 92, 654);

  let ry = 716;
  summary.topCategories.forEach((cat, idx) => {
    ctx.fillStyle = getCategoryColor(cat.categoryId, data.customCategories);
    ctx.fillRect(92, ry - 20, 18, 18);

    ctx.fillStyle = '#1F2430';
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
    ctx.fillStyle = '#E8590C';
    ctx.font = `600 24px ${fontFamily}`;
    ctx.fillText(
      isEn
        ? `Unsettled Loan Carried Over: ${formatTaka(summary.unsettledLoanDebtsCarriedOver, { lang })}`
        : `অপরিশোধিত ঋণের জের: ${formatTaka(summary.unsettledLoanDebtsCarriedOver, { lang })}`,
      92,
      912
    );
  }

  ctx.fillStyle = '#7A8190';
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
