import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Copy,
  Share2,
  Star,
  Store,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AccountId,
  BazarFinishedTrip,
  BazarItemMeta,
  BazarListItem,
  BazarPurchaseRecord,
  BazarSavedTemplate,
  BazarTripBudget,
  BazarUnit,
  CashAccountId,
  Language,
} from '../types';
import {
  CASH_ACCOUNTS,
  formatBengaliDate,
  formatDigits,
  formatTaka,
  getAccountLabel,
  getTodayISO,
  parseNumericInput,
} from '../utils/bengali';
import {
  BAZAR_UNITS,
  formatAccumulatedQty,
  getBazarNodeName,
  getBazarUnitLabel,
  getNormalizedUnitPrice,
  makeBazarItemKey,
  ResolvedBazarCatalog,
} from '../utils/bazarCatalog';
import { AccountSelector } from './AccountSelector';

// =============================================================================
// 1. TICK-TO-BUY MODAL
// =============================================================================

interface BazarTickModalProps {
  item: BazarListItem | null;
  lang: Language;
  meta?: BazarItemMeta;
  lastPurchase?: BazarPurchaseRecord;
  onClose: () => void;
  onConfirm: (payload: {
    itemId: string;
    actualQty: number;
    actualUnit: BazarUnit;
    actualTotalPrice: number;
    pricePerUnit: number;
    shopName?: string;
  }) => void;
}

export const BazarTickModal: React.FC<BazarTickModalProps> = ({
  item,
  lang,
  meta,
  lastPurchase,
  onClose,
  onConfirm,
}) => {
  const isEn = lang === 'en';
  const isService = Boolean(item && (item.l1Id === 'services' || item.unit === 'service'));
  const initQty = item ? item.actualQty ?? item.plannedQty ?? 1 : 1;
  const initUnit: BazarUnit = item ? item.actualUnit || item.unit : 'pcs';
  const initTotal = item
    ? item.actualTotalPrice ?? item.estimatedPrice ?? (meta?.lastPricePerUnit ? Math.round(meta.lastPricePerUnit * initQty) : 0)
    : 0;
  const initPerUnit =
    initTotal > 0 && initQty > 0
      ? Math.round((initTotal / initQty) * 100) / 100
      : meta?.lastPricePerUnit || 0;

  const [qtyStr, setQtyStr] = useState(String(initQty));
  const [unit, setUnit] = useState<BazarUnit>(initUnit);
  const [totalStr, setTotalStr] = useState(initTotal > 0 ? String(initTotal) : '');
  const [perUnitStr, setPerUnitStr] = useState(initPerUnit > 0 ? String(initPerUnit) : '');
  const [shopName, setShopName] = useState(item?.shopName || meta?.lastShop || '');
  const [error, setError] = useState('');

  if (!item) return null;

  const parsedQty = parseNumericInput(qtyStr);
  const validQty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
  const parsedTotal = parseNumericInput(totalStr);
  const validTotal = Number.isFinite(parsedTotal) && parsedTotal >= 0 ? parsedTotal : 0;

  const handleQtyChange = (val: string) => {
    setQtyStr(val);
    const q = parseNumericInput(val);
    const pu = parseNumericInput(perUnitStr);
    const tot = parseNumericInput(totalStr);
    if (Number.isFinite(q) && q > 0) {
      if (Number.isFinite(pu) && pu > 0) {
        setTotalStr(String(Math.round(q * pu * 100) / 100));
      } else if (Number.isFinite(tot) && tot > 0) {
        setPerUnitStr(String(Math.round((tot / q) * 100) / 100));
      }
    }
  };

  const handleTotalChange = (val: string) => {
    setTotalStr(val);
    const tot = parseNumericInput(val);
    if (Number.isFinite(tot) && tot >= 0 && validQty > 0) {
      setPerUnitStr(tot > 0 ? String(Math.round((tot / validQty) * 100) / 100) : '');
    } else if (!val.trim()) {
      setPerUnitStr('');
    }
  };

  const handlePerUnitChange = (val: string) => {
    setPerUnitStr(val);
    const pu = parseNumericInput(val);
    if (Number.isFinite(pu) && pu >= 0 && validQty > 0) {
      setTotalStr(pu > 0 ? String(Math.round(pu * validQty * 100) / 100) : '');
    } else if (!val.trim()) {
      setTotalStr('');
    }
  };

  // Price comparison vs last purchase (normalized unit)
  const priceDiffInfo = useMemo(() => {
    if (!lastPurchase || validQty <= 0 || validTotal <= 0) return null;
    const curNorm = getNormalizedUnitPrice(validTotal, validQty, unit);
    const prevNorm = getNormalizedUnitPrice(
      lastPurchase.totalPrice,
      lastPurchase.quantity,
      lastPurchase.unit
    );
    if (curNorm.normalizedUnit !== prevNorm.normalizedUnit || prevNorm.unitPrice <= 0) {
      return null;
    }
    const diff = Math.round((curNorm.unitPrice - prevNorm.unitPrice) * 100) / 100;
    return {
      prevUnitPrice: Math.round(prevNorm.unitPrice * 100) / 100,
      diff,
      normUnit: curNorm.normalizedUnit,
    };
  }, [lastPurchase, validQty, validTotal, unit]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validQty <= 0) {
      setError(isEn ? 'Enter valid quantity' : 'সঠিক পরিমাণ লিখুন');
      return;
    }
    if (!totalStr.trim() || !Number.isFinite(parsedTotal) || parsedTotal < 0) {
      setError(isEn ? 'Enter the paid price' : 'কত টাকা লেগেছে তা লিখুন');
      return;
    }
    const finalTotal = Math.round(parsedTotal * 100) / 100;
    const finalPerUnit = Math.round((finalTotal / validQty) * 100) / 100;
    onConfirm({
      itemId: item.id,
      actualQty: Math.round(validQty * 1000) / 1000,
      actualUnit: unit,
      actualTotalPrice: finalTotal,
      pricePerUnit: finalPerUnit,
      shopName: shopName.trim() || undefined,
    });
  };

  const displayName = isEn
    ? item.nameEn || item.name
    : item.nameBn || item.name;

  return (
    <div
      className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Mark Bought' : 'কেনা হয়েছে'}
    >
      <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {displayName}
              {item.varietyNote ? ` (${item.varietyNote})` : ''}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {isEn ? 'Planned:' : 'লিস্টে ছিল:'} {formatDigits(item.plannedQty, lang)}{' '}
              {getBazarUnitLabel(item.unit, lang)}
              {item.estimatedPrice ? ` · ~${formatTaka(item.estimatedPrice, { lang })}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {!isService && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isEn ? 'Actual Quantity' : 'আসল পরিমাণ'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={qtyStr}
                  onChange={(e) => handleQtyChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isEn ? 'Unit' : 'একক'}
                </label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as BazarUnit)}
                  className="w-full min-h-[44px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                >
                  {BAZAR_UNITS.map((u) => (
                    <option key={u.id} value={u.id}>
                      {isEn ? u.en : u.bn}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className={`grid ${isService ? 'grid-cols-1' : 'grid-cols-2'} gap-2.5`}>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isService
                  ? isEn
                    ? 'Service Fee (৳)'
                    : 'সার্ভিস চার্জ / খরচ (৳)'
                  : isEn
                    ? 'Total Price (৳)'
                    : 'মোট দাম (৳)'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={totalStr}
                onChange={(e) => handleTotalChange(e.target.value)}
                placeholder="০"
                className="w-full min-h-[46px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            {!isService && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isEn
                    ? `Price / ${getBazarUnitLabel(unit, lang)}`
                    : `দর / ${getBazarUnitLabel(unit, lang)} (৳)`}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={perUnitStr}
                  onChange={(e) => handlePerUnitChange(e.target.value)}
                  placeholder="০"
                  className="w-full min-h-[46px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            )}
          </div>

          {/* Price Change Comparison Indicator */}
          {priceDiffInfo && (
            <div
              className={`rounded-xl px-3 py-2 text-xs flex items-center justify-between gap-2 tabular-nums ${
                priceDiffInfo.diff > 0.5
                  ? 'bg-red-500/10 text-red-700 dark:text-red-300'
                  : priceDiffInfo.diff < -0.5
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <span>
                {isEn ? 'Last:' : 'আগে ছিল:'}{' '}
                {formatTaka(priceDiffInfo.prevUnitPrice, { decimals: true, lang })}/
                {getBazarUnitLabel(priceDiffInfo.normUnit, lang)}
              </span>
              <span className="font-bold flex items-center gap-0.5">
                {priceDiffInfo.diff > 0.5 ? (
                  <>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    {formatTaka(priceDiffInfo.diff, { decimals: true, lang })}{' '}
                    {isEn ? 'higher' : 'বেড়েছে'}
                  </>
                ) : priceDiffInfo.diff < -0.5 ? (
                  <>
                    <ArrowDownRight className="w-3.5 h-3.5" />
                    {formatTaka(Math.abs(priceDiffInfo.diff), { decimals: true, lang })}{' '}
                    {isEn ? 'lower' : 'কমেছে'}
                  </>
                ) : isEn ? (
                  'Same price'
                ) : (
                  'দাম সমান'
                )}
              </span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isEn ? 'Shop / Market (optional)' : 'দোকান / বাজার (ঐচ্ছিক)'}
            </label>
            <div className="relative">
              <Store className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder={isEn ? 'e.g. Karwan Bazar / Shwapno' : 'যেমন: কাঁচাবাজার / মুদি দোকান'}
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {isEn ? 'Cancel' : 'বাতিল'}
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>{isEn ? 'Mark Bought' : 'কেনা হয়েছে'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// =============================================================================
// 2. ITEM DETAIL + PRICE HISTORY CHART MODAL
// =============================================================================

interface BazarItemDetailModalProps {
  itemKey: string | null;
  itemTitle: string;
  lang: Language;
  currentMonth: string;
  records: BazarPurchaseRecord[];
  isFavorite: boolean;
  onToggleFavorite: (key: string) => void;
  onClose: () => void;
}

export const BazarItemDetailModal: React.FC<BazarItemDetailModalProps> = ({
  itemKey,
  itemTitle,
  lang,
  currentMonth,
  records,
  isFavorite,
  onToggleFavorite,
  onClose,
}) => {
  const isEn = lang === 'en';
  const sorted = useMemo(
    () =>
      [...records].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
      ),
    [records]
  );

  const stats = useMemo(() => {
    if (sorted.length === 0) return null;
    const chrono = [...sorted].reverse();
    const normPrices = chrono.map((r) => ({
      date: r.date,
      ...getNormalizedUnitPrice(r.totalPrice, r.quantity, r.unit),
    }));
    const vals = normPrices.map((p) => p.unitPrice).filter((v) => v > 0);
    const avg = vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
    const min = vals.length > 0 ? Math.min(...vals) : 0;
    const max = vals.length > 0 ? Math.max(...vals) : 0;
    const thisMonthRecs = sorted.filter((r) => r.date.startsWith(currentMonth));
    const thisMonthSpent = thisMonthRecs.reduce((s, r) => s + r.totalPrice, 0);
    const thisMonthQtyText = formatAccumulatedQty(thisMonthRecs, lang);
    const baseUnit = normPrices[0]?.normalizedUnit || sorted[0].unit;

    return {
      latest: sorted[0],
      normPrices,
      avg,
      min,
      max,
      baseUnit,
      thisMonthSpent,
      thisMonthQtyText,
    };
  }, [sorted, currentMonth, lang]);

  if (!itemKey) return null;

  // Build SVG polyline points if >= 2 points
  const chartPoints = (() => {
    if (!stats || stats.normPrices.length < 2) return '';
    const pts = stats.normPrices.slice(-12);
    const w = 280;
    const h = 76;
    const minP = Math.min(...pts.map((p) => p.unitPrice));
    const maxP = Math.max(...pts.map((p) => p.unitPrice));
    const span = maxP - minP || 1;
    return pts
      .map((p, idx) => {
        const x = 10 + (idx / Math.max(1, pts.length - 1)) * (w - 20);
        const y = h - 12 - ((p.unitPrice - minP) / span) * (h - 24);
        return `${x},${y}`;
      })
      .join(' ');
  })();

  return (
    <div
      className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={itemTitle}
    >
      <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onToggleFavorite(itemKey)}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800"
              aria-label={isEn ? 'Toggle favorite' : 'ফেভারিট'}
            >
              <Star
                className={`w-4 h-4 ${
                  isFavorite ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
                }`}
              />
            </button>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
              {itemTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!stats ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
            {isEn
              ? 'No purchase history recorded for this item yet.'
              : 'এই আইটেম কেনার কোনো রেকর্ড এখনো নেই।'}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">
                  {isEn ? 'Last Bought' : 'সর্বশেষ কেনা'}
                </p>
                <p className="mt-1 font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatDigits(stats.latest.quantity, lang)}{' '}
                  {getBazarUnitLabel(stats.latest.unit, lang)} ·{' '}
                  {formatTaka(stats.latest.totalPrice, { lang })}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatBengaliDate(stats.latest.date, false, lang)}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">
                  {isEn ? 'This Month' : 'এই মাসে মোট'}
                </p>
                <p className="mt-1 font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                  {stats.thisMonthQtyText || '—'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {formatTaka(stats.thisMonthSpent, { lang })}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0F14] text-center">
                <p className="text-[11px] text-slate-500">{isEn ? 'Avg Price' : 'গড় দর'}</p>
                <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatTaka(stats.avg, { decimals: true, lang })}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-500/8 text-center">
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  {isEn ? 'Min' : 'সর্বনিম্ন'}
                </p>
                <p className="font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                  {formatTaka(stats.min, { decimals: true, lang })}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-red-500/8 text-center">
                <p className="text-[11px] text-red-700 dark:text-red-300">
                  {isEn ? 'Max' : 'সর্বোচ্চ'}
                </p>
                <p className="font-bold text-red-700 dark:text-red-300 mt-0.5">
                  {formatTaka(stats.max, { decimals: true, lang })}
                </p>
              </div>
            </div>

            {chartPoints && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/50 dark:bg-[#0B0F14]">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  {isEn
                    ? `Price Trend (per ${getBazarUnitLabel(stats.baseUnit, lang)})`
                    : `দামের পরিবর্তন (প্রতি ${getBazarUnitLabel(stats.baseUnit, lang)})`}
                </p>
                <svg viewBox="0 0 280 76" className="w-full h-20 overflow-visible">
                  <polyline
                    fill="none"
                    stroke="#0F766E"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={chartPoints}
                  />
                </svg>
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
              {sorted.map((rec) => (
                <div
                  key={rec.id}
                  className="py-2 flex items-center justify-between gap-2 text-xs tabular-nums"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 dark:text-slate-200">
                      {formatBengaliDate(rec.date, true, lang)}
                      {rec.shopName ? ` · ${rec.shopName}` : ''}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatDigits(rec.quantity, lang)}{' '}
                      {getBazarUnitLabel(rec.unit, lang)} ×{' '}
                      {formatTaka(rec.pricePerUnit, { decimals: true, lang })}
                    </p>
                  </div>
                  <span className="font-bold text-slate-900 dark:text-slate-100 shrink-0">
                    {formatTaka(rec.totalPrice, { lang })}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// =============================================================================
// 3. BAZAR BUDGET SETTINGS MODAL
// =============================================================================

interface BazarBudgetModalProps {
  isOpen: boolean;
  lang: Language;
  currentMonth: string;
  budget: BazarTripBudget;
  monthlyBudget: number;
  estimatedListTotal: number;
  lastTripSpent: number | null;
  avg3TripsSpent: number | null;
  balances: Record<AccountId, number>;
  catalog: ResolvedBazarCatalog;
  onClose: () => void;
  onSave: (
    nextTripBudget: BazarTripBudget,
    nextMonthlyBudget: number
  ) => void;
}

export const BazarBudgetModal: React.FC<BazarBudgetModalProps> = ({
  isOpen,
  lang,
  budget,
  monthlyBudget,
  estimatedListTotal,
  lastTripSpent,
  avg3TripsSpent,
  balances,
  catalog,
  onClose,
  onSave,
}) => {
  const isEn = lang === 'en';
  const [tripBudgetStr, setTripBudgetStr] = useState(
    budget.tripBudget > 0 ? String(budget.tripBudget) : ''
  );
  const [note, setNote] = useState(budget.note || '');
  const [account, setAccount] = useState<CashAccountId>(budget.account || 'cash');
  const [walletSeparated, setWalletSeparated] = useState(Boolean(budget.walletSeparated));
  const [monthlyStr, setMonthlyStr] = useState(
    monthlyBudget > 0 ? String(monthlyBudget) : ''
  );
  const [catBudgetsStr, setCatBudgetsStr] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const c of catalog.l1) {
      const v = budget.categoryBudgets?.[c.id] || 0;
      out[c.id] = v > 0 ? String(v) : '';
    }
    return out;
  });
  const [showCatLimits, setShowCatLimits] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTrip = tripBudgetStr.trim() ? parseNumericInput(tripBudgetStr) : 0;
    const parsedMonthly = monthlyStr.trim() ? parseNumericInput(monthlyStr) : 0;
    const nextCatBudgets: Record<string, number> = {};
    for (const c of catalog.l1) {
      const v = parseNumericInput(catBudgetsStr[c.id] || '');
      if (Number.isFinite(v) && v > 0) nextCatBudgets[c.id] = Math.round(v);
    }
    const cleanTrip =
      Number.isFinite(parsedTrip) && parsedTrip > 0 ? Math.round(parsedTrip) : 0;
    onSave(
      {
        tripBudget: cleanTrip,
        note: note.trim(),
        account,
        walletSeparated: cleanTrip > 0 ? walletSeparated : false,
        categoryBudgets: nextCatBudgets,
      },
      Number.isFinite(parsedMonthly) && parsedMonthly > 0 ? Math.round(parsedMonthly) : 0
    );
    onClose();
  };

  return (
    <div
      className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Bazar Budget' : 'বাজারের বাজেট'}
    >
      <div className="w-full sm:max-w-lg max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isEn ? 'Bazar Budget & Money Carried' : 'বাজারের বাজেট / নিয়ে যাওয়া টাকা'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isEn ? 'Trip Budget / Money Taken (৳)' : 'এই বাজারের বাজেট / নিয়ে যাওয়া টাকা (৳)'}
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={tripBudgetStr}
              onChange={(e) => setTripBudgetStr(e.target.value)}
              placeholder="০"
              className="w-full min-h-[46px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums"
            />

            {/* Smart Suggested Budget Buttons */}
            <div className="flex flex-wrap gap-1.5 mt-2">
              {estimatedListTotal > 0 && (
                <button
                  type="button"
                  onClick={() => setTripBudgetStr(String(Math.round(estimatedListTotal)))}
                  className="px-2.5 py-1.5 rounded-lg bg-teal-700/10 text-teal-800 dark:text-teal-300 text-[11px] font-semibold tabular-nums"
                >
                  {isEn
                    ? `Use list estimate (${formatTaka(estimatedListTotal, { lang })})`
                    : `লিস্টের আনুমানিক খরচ (${formatTaka(estimatedListTotal, { lang })})`}
                </button>
              )}
              {lastTripSpent !== null && lastTripSpent > 0 && (
                <button
                  type="button"
                  onClick={() => setTripBudgetStr(String(Math.round(lastTripSpent)))}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium tabular-nums"
                >
                  {isEn
                    ? `Last trip: ${formatTaka(lastTripSpent, { lang })}`
                    : `গত বাজার: ${formatTaka(lastTripSpent, { lang })}`}
                </button>
              )}
              {avg3TripsSpent !== null && avg3TripsSpent > 0 && (
                <button
                  type="button"
                  onClick={() => setTripBudgetStr(String(Math.round(avg3TripsSpent)))}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium tabular-nums"
                >
                  {isEn
                    ? `3-trip avg: ${formatTaka(avg3TripsSpent, { lang })}`
                    : `৩ বাজারের গড়: ${formatTaka(avg3TripsSpent, { lang })}`}
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isEn ? 'Trip Label / Note (optional)' : 'নোট (ঐচ্ছিক, যেমন: বড় বাজার / সাপ্তাহিক)'}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isEn ? 'Weekly groceries...' : 'সাপ্তাহিক বাজার...'}
              className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {isEn ? 'Account' : 'টাকার উৎস অ্যাকাউন্ট'}
            </label>
            <AccountSelector
              value={account}
              onChange={(a) => setAccount(a as CashAccountId)}
              balances={balances}
              lang={lang}
            />
          </div>

          {/* Separate Bazar Wallet Toggle */}
          <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3 cursor-pointer">
            <div className="space-y-0.5">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                {isEn ? 'Separate Bazar Money' : 'টাকা আলাদা করুন'}
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Temporarily sets aside the budget from the selected account into a "Bazar Wallet" until you finish the trip.'
                  : 'চালু করলে বাজেটের টাকা অ্যাকাউন্ট থেকে সাময়িকভাবে "বাজারের টাকা" হিসেবে আলাদা থাকবে, বাজার শেষে বাকি টাকা ফেরত যাবে।'}
              </p>
            </div>
            <input
              type="checkbox"
              checked={walletSeparated}
              onChange={(e) => setWalletSeparated(e.target.checked)}
              className="w-5 h-5 mt-0.5 rounded accent-teal-700 shrink-0"
            />
          </label>

          {/* Monthly Bazar Budget */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isEn ? 'Monthly Total Bazar Budget (optional)' : 'মাসিক মোট বাজার বাজেট (ঐচ্ছিক)'}
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={monthlyStr}
              onChange={(e) => setMonthlyStr(e.target.value)}
              placeholder={isEn ? 'Optional monthly cap' : 'যেমন: ৮০০০'}
              className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm tabular-nums"
            />
          </div>

          {/* Per-Category Bazar Budgets */}
          <div>
            <button
              type="button"
              onClick={() => setShowCatLimits((v) => !v)}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              {showCatLimits
                ? isEn
                  ? 'Hide category budgets'
                  : 'ক্যাটাগরি বাজেট লুকান'
                : isEn
                  ? 'Set per-category budgets (optional)'
                  : 'ক্যাটাগরি অনুযায়ী বাজেট সেট করুন (ঐচ্ছিক)'}
            </button>
            {showCatLimits && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                {catalog.l1.map((c) => (
                  <div key={c.id}>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5 truncate">
                      {getBazarNodeName(c, lang)}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={catBudgetsStr[c.id] || ''}
                      onChange={(e) =>
                        setCatBudgetsStr((prev) => ({
                          ...prev,
                          [c.id]: e.target.value,
                        }))
                      }
                      placeholder="০"
                      className="w-full min-h-[38px] px-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-700 text-xs tabular-nums"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {isEn ? 'Cancel' : 'বাতিল'}
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
            >
              {isEn ? 'Save Budget' : 'বাজেট সেভ করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// =============================================================================
// 4. FINISH TRIP ("বাজার শেষ") MODAL
// =============================================================================

interface BazarFinishTripModalProps {
  isOpen: boolean;
  lang: Language;
  boughtItems: BazarListItem[];
  budget: BazarTripBudget;
  balances: Record<AccountId, number>;
  defaultAccount: CashAccountId;
  onClose: () => void;
  onConfirm: (params: {
    account: CashAccountId;
    date: string;
    recordMode: 'single' | 'per_category';
    returnAccount: CashAccountId;
    extraPaidAccount: CashAccountId;
  }) => void;
}

export const BazarFinishTripModal: React.FC<BazarFinishTripModalProps> = ({
  isOpen,
  lang,
  boughtItems,
  budget,
  balances,
  defaultAccount,
  onClose,
  onConfirm,
}) => {
  const isEn = lang === 'en';
  const today = getTodayISO();
  const [account, setAccount] = useState<CashAccountId>(budget.account || defaultAccount);
  const [date, setDate] = useState(today);
  const [recordMode, setRecordMode] = useState<'single' | 'per_category'>('single');
  const [returnAccount, setReturnAccount] = useState<CashAccountId>(budget.account || defaultAccount);
  const [extraPaidAccount, setExtraPaidAccount] = useState<CashAccountId>(
    budget.account || defaultAccount
  );

  if (!isOpen) return null;

  const totalSpent =
    Math.round(boughtItems.reduce((s, i) => s + (i.actualTotalPrice || 0), 0) * 100) / 100;
  const hasSeparatedWallet = Boolean(budget.walletSeparated && budget.tripBudget > 0);
  const walletBalance = hasSeparatedWallet ? budget.tripBudget : 0;
  const leftover = hasSeparatedWallet ? Math.max(0, walletBalance - totalSpent) : 0;
  const excess = hasSeparatedWallet ? Math.max(0, totalSpent - walletBalance) : 0;

  const effectiveAvailForNonSep = balances[account];
  const lowBalance = hasSeparatedWallet
    ? excess > balances[extraPaidAccount]
    : totalSpent > effectiveAvailForNonSep;

  return (
    <div
      className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Finish Bazar Trip' : 'বাজার শেষ'}
    >
      <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isEn ? 'Finish Bazar & Save Expense' : 'বাজার শেষ ও খরচে সেভ করুন'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-600 dark:text-slate-400">
              {isEn ? 'Bought Items' : 'কেনা আইটেম'}
            </span>
            <span className="font-bold tabular-nums">
              {formatDigits(boughtItems.length, lang)} {isEn ? 'items' : 'টি'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600 dark:text-slate-400">
              {isEn ? 'Total Spent' : 'মোট খরচ'}
            </span>
            <span className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatTaka(totalSpent, { lang })}
            </span>
          </div>
          {budget.tripBudget > 0 && (
            <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200 dark:border-slate-800 tabular-nums">
              <span className="text-slate-500">
                {isEn ? 'Trip Budget:' : 'বাজেট:'} {formatTaka(budget.tripBudget, { lang })}
              </span>
              <span
                className={`font-bold ${
                  totalSpent > budget.tripBudget
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {totalSpent <= budget.tripBudget
                  ? isEn
                    ? `${formatTaka(budget.tripBudget - totalSpent, { lang })} saved`
                    : `${formatTaka(budget.tripBudget - totalSpent, { lang })} বেঁচেছে`
                  : isEn
                    ? `${formatTaka(totalSpent - budget.tripBudget, { lang })} over`
                    : `${formatTaka(totalSpent - budget.tripBudget, { lang })} বেশি গেছে`}
              </span>
            </div>
          )}
        </div>

        {/* Account / Separated Wallet Settlement */}
        {hasSeparatedWallet ? (
          <div className="space-y-3 rounded-xl bg-emerald-500/8 border border-emerald-500/25 p-3.5 text-xs">
            <p className="font-bold text-emerald-900 dark:text-emerald-200 tabular-nums">
              {isEn
                ? `Bazar Wallet: ${formatTaka(walletBalance, { lang })} (from ${getAccountLabel(budget.account, lang)})`
                : `বাজারের টাকা: ${formatTaka(walletBalance, { lang })} (${getAccountLabel(budget.account, lang)} থেকে)`}
            </p>
            {leftover > 0 && (
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isEn
                    ? `${formatTaka(leftover, { lang })} leftover — return to account:`
                    : `বেঁচে যাওয়া ${formatTaka(leftover, { lang })} কোন অ্যাকাউন্টে ফেরত যাবে?`}
                </label>
                <AccountSelector
                  value={returnAccount}
                  onChange={(a) => setReturnAccount(a as CashAccountId)}
                  balances={balances}
                  lang={lang}
                />
              </div>
            )}
            {excess > 0 && (
              <div>
                <label className="block font-medium text-red-700 dark:text-red-300 mb-1">
                  {isEn
                    ? `${formatTaka(excess, { lang })} over wallet — paid from account:`
                    : `বাজেটের চেয়ে ${formatTaka(excess, { lang })} বেশি গেছে — কোন অ্যাকাউন্ট থেকে নিয়েছেন?`}
                </label>
                <AccountSelector
                  value={extraPaidAccount}
                  onChange={(a) => setExtraPaidAccount(a as CashAccountId)}
                  balances={balances}
                  lang={lang}
                />
              </div>
            )}
          </div>
        ) : (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {isEn ? 'Pay from Account' : 'কোন অ্যাকাউন্ট থেকে খরচ হয়েছে'}
            </label>
            <AccountSelector
              value={account}
              onChange={(a) => setAccount(a as CashAccountId)}
              balances={balances}
              lang={lang}
            />
          </div>
        )}

        {lowBalance && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-500/30 px-3 py-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {isEn
                ? 'Warning: Account balance is less than the amount to deduct.'
                : 'সতর্কতা: নির্বাচিত অ্যাকাউন্টে পর্যাপ্ত ব্যালেন্স নেই।'}
            </span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            {isEn ? 'Expense Date' : 'খরচের তারিখ'}
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-300 dark:border-slate-700 text-sm"
          />
        </div>

        {/* Recording mode */}
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {isEn ? 'How to record in Daily Expenses?' : 'দৈনিক খরচে কীভাবে সেভ করবেন?'}
          </p>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => setRecordMode('single')}
              className={`p-3 rounded-xl border text-left text-xs transition-colors ${
                recordMode === 'single'
                  ? 'border-teal-700 bg-teal-700/10 text-teal-900 dark:text-teal-200 font-semibold'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {isEn
                ? '1. Single total expense ("Groceries")'
                : '১. একটি মোট খরচ হিসেবে ("খুচরা বাজার")'}
            </button>
            <button
              type="button"
              onClick={() => setRecordMode('per_category')}
              className={`p-3 rounded-xl border text-left text-xs transition-colors ${
                recordMode === 'per_category'
                  ? 'border-teal-700 bg-teal-700/10 text-teal-900 dark:text-teal-200 font-semibold'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {isEn
                ? '2. Separate expense per category (tagged "Bazar")'
                : '২. ক্যাটাগরি অনুযায়ী আলাদা খরচ (প্রতিটিতে "বাজার" ট্যাগ)'}
            </button>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {isEn
            ? 'Unticked items stay in your active list for the next market trip.'
            : 'যে আইটেমগুলো কেনা হয়নি সেগুলো পরের বাজারের জন্য লিস্টে থেকে যাবে।'}
        </p>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
          >
            {isEn ? 'Cancel' : 'বাতিল'}
          </button>
          <button
            type="button"
            onClick={() =>
              onConfirm({
                account: hasSeparatedWallet ? budget.account : account,
                date: date || today,
                recordMode,
                returnAccount: CASH_ACCOUNTS.includes(returnAccount) ? returnAccount : 'cash',
                extraPaidAccount: CASH_ACCOUNTS.includes(extraPaidAccount)
                  ? extraPaidAccount
                  : 'cash',
              })
            }
            className="flex-1 min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-semibold text-white"
          >
            {isEn ? 'Save & Finish' : 'খরচে সেভ করুন'}
          </button>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 5. SAVED TEMPLATES & SHARE LIST MODAL
// =============================================================================

interface BazarTemplatesModalProps {
  isOpen: boolean;
  lang: Language;
  bazarList: BazarListItem[];
  tripBudget: number;
  templates: BazarSavedTemplate[];
  catalog: ResolvedBazarCatalog;
  onClose: () => void;
  onSaveTemplate: (name: string) => void;
  onLoadTemplate: (tpl: BazarSavedTemplate) => void;
  onDeleteTemplate: (id: string) => void;
  onNotify: (msg: string) => void;
}

export const BazarTemplatesModal: React.FC<BazarTemplatesModalProps> = ({
  isOpen,
  lang,
  bazarList,
  tripBudget,
  templates,
  catalog,
  onClose,
  onSaveTemplate,
  onLoadTemplate,
  onDeleteTemplate,
  onNotify,
}) => {
  const isEn = lang === 'en';
  const [tplName, setTplName] = useState('');

  if (!isOpen) return null;

  const formattedShareText = (() => {
    const unticked = bazarList.filter((i) => !i.bought);
    const listToShare = unticked.length > 0 ? unticked : bazarList;
    if (listToShare.length === 0) return '';
    const groups = new Map<string, BazarListItem[]>();
    for (const item of listToShare) {
      const arr = groups.get(item.l1Id) || [];
      arr.push(item);
      groups.set(item.l1Id, arr);
    }
    const lines: string[] = [isEn ? 'Bazar List:' : 'বাজারের লিস্ট:'];
    for (const [l1Id, items] of groups.entries()) {
      const l1Name = getBazarNodeName(catalog.l1Map.get(l1Id), lang, l1Id);
      lines.push(`\n• ${l1Name}:`);
      for (const it of items) {
        const nm = isEn ? it.nameEn || it.name : it.nameBn || it.name;
        const vNote = it.varietyNote ? ` (${it.varietyNote})` : '';
        lines.push(
          `  - ${nm}${vNote}: ${formatDigits(it.plannedQty, lang)} ${getBazarUnitLabel(it.unit, lang)}`
        );
      }
    }
    if (tripBudget > 0) {
      lines.push(`\n${isEn ? 'Budget' : 'বাজেট'}: ${formatTaka(tripBudget, { lang })}`);
    }
    return lines.join('\n');
  })();

  const handleCopyShare = async (useWebShare: boolean) => {
    if (!formattedShareText) return;
    try {
      if (useWebShare && typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: isEn ? 'Bazar List' : 'বাজারের লিস্ট',
          text: formattedShareText,
        });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(formattedShareText);
        onNotify(isEn ? 'List copied to clipboard' : 'লিস্ট কপি করা হয়েছে');
      }
    } catch {
      // User cancelled share
    }
  };

  return (
    <div
      className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Templates & Share' : 'টেমপ্লেট ও শেয়ার'}
    >
      <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isEn ? 'Saved Lists & Share' : 'সেভ করা লিস্ট ও শেয়ার'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Share / Copy */}
        {bazarList.length > 0 && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleCopyShare(false)}
              className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{isEn ? 'Copy List' : 'টেক্সট কপি'}</span>
            </button>
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
              <button
                type="button"
                onClick={() => void handleCopyShare(true)}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Share' : 'শেয়ার করুন'}</span>
              </button>
            )}
          </div>
        )}

        {/* Save current list as template */}
        {bazarList.length > 0 && (
          <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isEn
                ? 'Save current list as template (includes budget)'
                : 'বর্তমান লিস্ট টেমপ্লেট হিসেবে সেভ করুন (বাজেটসহ)'}
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder={isEn ? 'e.g. Weekly Groceries' : 'যেমন: সাপ্তাহিক বাজার'}
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-300 dark:border-slate-700 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const nm = tplName.trim();
                  if (!nm) return;
                  onSaveTemplate(nm);
                  setTplName('');
                }}
                disabled={!tplName.trim()}
                className="min-h-[40px] px-3.5 rounded-xl bg-teal-700 disabled:opacity-40 text-white text-xs font-semibold"
              >
                {isEn ? 'Save' : 'সেভ'}
              </button>
            </div>
          </div>
        )}

        {/* Saved Templates List */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
            {isEn ? 'Saved List Templates' : 'সংরক্ষিত লিস্ট টেমপ্লেট'}
          </p>
          {templates.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              {isEn ? 'No saved templates yet' : 'কোনো টেমপ্লেট সেভ করা হয়নি'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-3 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onLoadTemplate(tpl);
                      onClose();
                    }}
                    className="flex-1 text-left min-w-0"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {tpl.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatDigits(tpl.items.length, lang)}{' '}
                      {isEn ? 'items' : 'টি আইটেম'}
                      {tpl.budget ? ` · ${isEn ? 'Budget' : 'বাজেট'} ${formatTaka(tpl.budget, { lang })}` : ''}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadTemplate(tpl)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-teal-700/10 text-teal-800 dark:text-teal-300 text-xs font-semibold shrink-0"
                  >
                    {isEn ? 'Load' : 'ব্যবহার'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTemplate(tpl.id)}
                    aria-label={isEn ? 'Delete template' : 'মুছুন'}
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 6. CONFIRM DELETE FINISHED TRIP MODAL
// =============================================================================

export const BazarDeleteTripConfirmModal: React.FC<{
  trip: BazarFinishedTrip | null;
  lang: Language;
  onCancel: () => void;
  onConfirm: (tripId: string) => void;
}> = ({ trip, lang, onCancel, onConfirm }) => {
  const isEn = lang === 'en';
  if (!trip) return null;

  return (
    <div
      className="fixed modal-above-nav z-[60] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm max-h-full overflow-y-auto rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          {isEn ? 'Undo & Delete Bazar Trip?' : 'এই বাজারের হিসাব মুছে ফেলবেন?'}
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {isEn
            ? `This will delete the finished trip (${formatTaka(trip.totalSpent, { lang })}), remove its linked entries from Daily Expenses and Purchase Log, and restore account balance.`
            : `এটি মুছলে এই বাজারের খরচ (${formatTaka(trip.totalSpent, { lang })}) দৈনিক খরচ ও ক্রয় লগ থেকে মুছে যাবে এবং অ্যাকাউন্ট ব্যালেন্স পুনরুদ্ধার হবে।`}
        </p>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
          >
            {isEn ? 'Cancel' : 'বাতিল'}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(trip.id)}
            className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
          >
            {isEn ? 'Confirm Delete' : 'হ্যাঁ, মুছে ফেলুন'}
          </button>
        </div>
      </div>
    </div>
  );
};
