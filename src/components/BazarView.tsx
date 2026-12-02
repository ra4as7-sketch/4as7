import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FolderOpen,
  History,
  Plus,
  ShoppingBasket,
  SlidersHorizontal,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  BazarFinishedTrip,
  BazarListItem,
  BazarPurchaseRecord,
  BazarSavedTemplate,
  BazarTripBudget,
  BazarUnit,
  CashAccountId,
  HisabData,
} from '../types';
import {
  computeAccountBalances,
  formatBengaliDate,
  formatBengaliMonthYear,
  formatDigits,
  formatPercent,
  formatTaka,
  getAccountLabel,
  getCurrentMonthKey,
  getMonthKeyFromDate,
  getPrevMonthKey,
} from '../utils/bengali';
import {
  BazarSearchCandidate,
  formatAccumulatedQty,
  getBazarNodeName,
  getBazarUnitLabel,
  makeBazarItemKey,
  matchesBazarQuery,
  resolveBazarCatalog,
} from '../utils/bazarCatalog';
import {
  BazarAddEditModal,
  BazarSearchBar,
  HighlightedText,
} from './BazarSearchAndAdd';
import {
  BazarBudgetModal,
  BazarDeleteTripConfirmModal,
  BazarFinishTripModal,
  BazarItemDetailModal,
  BazarTemplatesModal,
  BazarTickModal,
} from './BazarTrackingModals';

interface BazarViewProps {
  data: HisabData;
  onAddItem: (
    item: Omit<BazarListItem, 'id' | 'order' | 'bought' | 'createdAt'>
  ) => void;
  onUpdateItem: (
    id: string,
    updates: Omit<BazarListItem, 'id' | 'order' | 'bought' | 'createdAt'>
  ) => void;
  onReorderItem: (id: string, direction: 'up' | 'down') => void;
  onDeleteItem: (id: string) => void;
  onMarkItemBought: (payload: {
    itemId: string;
    actualQty: number;
    actualUnit: BazarUnit;
    actualTotalPrice: number;
    pricePerUnit: number;
    shopName?: string;
  }) => void;
  onUnmarkItemBought: (itemId: string) => void;
  onToggleFavorite: (itemKey: string) => void;
  onSaveBudget: (
    tripBudget: BazarTripBudget,
    monthKey: string,
    monthlyBudget: number
  ) => void;
  onFinishTrip: (params: {
    account: CashAccountId;
    date: string;
    recordMode: 'single' | 'per_category';
    returnAccount: CashAccountId;
    extraPaidAccount: CashAccountId;
  }) => void;
  onDeleteFinishedTrip: (tripId: string) => void;
  onSaveTemplate: (name: string) => void;
  onLoadTemplate: (tpl: BazarSavedTemplate) => void;
  onDeleteTemplate: (id: string) => void;
  onSaveCustomNode: (input: {
    level: 1 | 2 | 3;
    l1Id?: string;
    l2Id?: string;
    nameBn: string;
    nameEn: string;
    defaultUnit?: BazarUnit;
    isService?: boolean;
  }) => { id: string; l1Id?: string; l2Id?: string };
  onRenameNode: (nodeId: string, nameBn: string, nameEn: string) => void;
  onToggleHideNode: (nodeId: string) => void;
  onNotify: (msg: string) => void;
}

export const BazarView: React.FC<BazarViewProps> = ({
  data,
  onAddItem,
  onUpdateItem,
  onReorderItem,
  onDeleteItem,
  onMarkItemBought,
  onUnmarkItemBought,
  onToggleFavorite,
  onSaveBudget,
  onFinishTrip,
  onDeleteFinishedTrip,
  onSaveTemplate,
  onLoadTemplate,
  onDeleteTemplate,
  onSaveCustomNode,
  onRenameNode,
  onToggleHideNode,
  onNotify,
}) => {
  const lang = data.settings.language;
  const isEn = lang === 'en';
  const currentMonth = getCurrentMonthKey();

  const [subTab, setSubTab] = useState<'list' | 'analytics' | 'history'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [analyticsMonth, setAnalyticsMonth] = useState(currentMonth);
  const [analyticsL1Filter, setAnalyticsL1Filter] = useState<string>('all');
  const [expandedAnalyticsL1, setExpandedAnalyticsL1] = useState<string | null>(null);

  const [collapsedL1, setCollapsedL1] = useState<Record<string, boolean>>({});
  const [expandedTrips, setExpandedTrips] = useState<Record<string, boolean>>({});

  // Modals
  const [addModalState, setAddModalState] = useState<{
    open: boolean;
    editItem: BazarListItem | null;
    prefillName?: string;
  }>({ open: false, editItem: null });
  const [tickTarget, setTickTarget] = useState<BazarListItem | null>(null);
  const [detailTarget, setDetailTarget] = useState<{
    key: string;
    title: string;
  } | null>(null);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [deleteTripTarget, setDeleteTripTarget] =
    useState<BazarFinishedTrip | null>(null);

  // Swipe-left delete state
  const touchStartXRef = useRef<{ id: string; x: number } | null>(null);
  const [swipedId, setSwipedId] = useState<string | null>(null);

  const catalog = useMemo(
    () => resolveBazarCatalog(data.bazarCustomNodes, false),
    [data.bazarCustomNodes]
  );
  const fullCatalog = useMemo(
    () => resolveBazarCatalog(data.bazarCustomNodes, true),
    [data.bazarCustomNodes]
  );

  const balances = useMemo(() => computeAccountBalances(data), [data]);

  const orderedList = useMemo(
    () =>
      [...(data.bazarList || [])].sort(
        (a, b) => a.order - b.order || a.createdAt - b.createdAt
      ),
    [data.bazarList]
  );

  const filteredList = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return orderedList;
    return orderedList.filter((item) => {
      const l1 = catalog.l1Map.get(item.l1Id);
      const l2 = catalog.l2Map.get(item.l2Id);
      const l3 = item.catalogId ? catalog.l3Map.get(item.catalogId) : undefined;
      return matchesBazarQuery(
        [
          item.name,
          item.nameBn,
          item.nameEn,
          item.varietyNote,
          item.note,
          l1?.nameBn,
          l1?.nameEn,
          l2?.nameBn,
          l2?.nameEn,
          ...(l3?.aliases || []),
        ],
        q
      );
    });
  }, [orderedList, searchQuery, catalog]);

  const untickedItems = useMemo(
    () => filteredList.filter((i) => !i.bought),
    [filteredList]
  );
  const boughtItems = useMemo(
    () => filteredList.filter((i) => i.bought),
    [filteredList]
  );

  const allUnticked = useMemo(
    () => orderedList.filter((i) => !i.bought),
    [orderedList]
  );
  const allBought = useMemo(
    () => orderedList.filter((i) => i.bought),
    [orderedList]
  );

  // Group unticked items by L1 -> L2
  const groupedUnticked = useMemo(() => {
    const l1Map = new Map<
      string,
      {
        l1Id: string;
        l1Name: string;
        l1Order: number;
        items: BazarListItem[];
        l2Groups: Map<string, { l2Id: string; l2Name: string; items: BazarListItem[] }>;
      }
    >();

    for (const item of untickedItems) {
      const l1Def = catalog.l1Map.get(item.l1Id);
      const l2Def = catalog.l2Map.get(item.l2Id);
      const l1Name = getBazarNodeName(l1Def, lang, item.l1Id);
      const l2Name = getBazarNodeName(l2Def, lang, item.l2Id);
      const l1Order = l1Def?.order ?? 99;

      let grp = l1Map.get(item.l1Id);
      if (!grp) {
        grp = {
          l1Id: item.l1Id,
          l1Name,
          l1Order,
          items: [],
          l2Groups: new Map(),
        };
        l1Map.set(item.l1Id, grp);
      }
      grp.items.push(item);

      let l2Grp = grp.l2Groups.get(item.l2Id);
      if (!l2Grp) {
        l2Grp = { l2Id: item.l2Id, l2Name, items: [] };
        grp.l2Groups.set(item.l2Id, l2Grp);
      }
      l2Grp.items.push(item);
    }

    return Array.from(l1Map.values()).sort((a, b) => a.l1Order - b.l1Order);
  }, [untickedItems, catalog, lang]);

  // Subtotals & Budget Math
  const boughtTotal = useMemo(
    () =>
      Math.round(
        allBought.reduce((s, i) => s + (i.actualTotalPrice || 0), 0) * 100
      ) / 100,
    [allBought]
  );

  const untickedEstimate = useMemo(() => {
    let sum = 0;
    for (const item of allUnticked) {
      if (item.estimatedPrice && item.estimatedPrice > 0) {
        sum += item.estimatedPrice;
      } else {
        const key = makeBazarItemKey(item);
        const meta = data.bazarItemMeta?.[key];
        if (meta?.lastPricePerUnit) {
          sum += meta.lastPricePerUnit * item.plannedQty;
        }
      }
    }
    return Math.round(sum * 100) / 100;
  }, [allUnticked, data.bazarItemMeta]);

  const totalEstimatedAll = Math.round((boughtTotal + untickedEstimate) * 100) / 100;

  const tripBudget = data.bazarBudget?.tripBudget || 0;
  const budgetRemaining = tripBudget - boughtTotal;
  const budgetPct = tripBudget > 0 ? (boughtTotal / tripBudget) * 100 : 0;

  // Per-L1 stats across full active list
  const l1Totals = useMemo(() => {
    const map: Record<
      string,
      { totalCount: number; boughtCount: number; spent: number; planned: number }
    > = {};
    for (const it of orderedList) {
      if (!map[it.l1Id]) {
        map[it.l1Id] = { totalCount: 0, boughtCount: 0, spent: 0, planned: 0 };
      }
      map[it.l1Id].totalCount++;
      if (it.bought) {
        map[it.l1Id].boughtCount++;
        map[it.l1Id].spent += it.actualTotalPrice || 0;
      } else {
        map[it.l1Id].planned += it.estimatedPrice || 0;
      }
    }
    return map;
  }, [orderedList]);

  // Historical suggestions
  const lastTripSpent = useMemo(() => {
    const sorted = [...(data.bazarHistory || [])].sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
    );
    return sorted[0]?.totalSpent ?? null;
  }, [data.bazarHistory]);

  const avg3TripsSpent = useMemo(() => {
    const sorted = [...(data.bazarHistory || [])]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
      .slice(0, 3);
    if (sorted.length === 0) return null;
    return (
      Math.round(
        (sorted.reduce((s, t) => s + t.totalSpent, 0) / sorted.length) * 100
      ) / 100
    );
  }, [data.bazarHistory]);

  // Current month finished trips + active bought
  const thisMonthTrips = useMemo(
    () =>
      (data.bazarHistory || []).filter(
        (t) => getMonthKeyFromDate(t.date) === currentMonth
      ),
    [data.bazarHistory, currentMonth]
  );
  const thisMonthHistorySpent = useMemo(
    () => thisMonthTrips.reduce((s, t) => s + t.totalSpent, 0),
    [thisMonthTrips]
  );
  const thisMonthCombinedSpent = Math.round((thisMonthHistorySpent + boughtTotal) * 100) / 100;
  const currentMonthlyBudget = data.bazarMonthlyBudgets?.[currentMonth] || 0;
  const currentMonthlyPct =
    currentMonthlyBudget > 0
      ? (thisMonthCombinedSpent / currentMonthlyBudget) * 100
      : 0;

  // Analytics & Purchase Log for selected analyticsMonth
  const analyticsData = useMemo(() => {
    const prevM = getPrevMonthKey(analyticsMonth);
    const logs = data.bazarPurchaseLog || [];

    const monthLogsAll = logs.filter((r) => getMonthKeyFromDate(r.date) === analyticsMonth);
    const prevLogsAll = logs.filter((r) => getMonthKeyFromDate(r.date) === prevM);

    const monthLogs = monthLogsAll.filter((r) => {
      if (analyticsL1Filter !== 'all' && r.l1Id !== analyticsL1Filter) return false;
      if (searchQuery.trim()) {
        const l1 = catalog.l1Map.get(r.l1Id);
        const l2 = catalog.l2Map.get(r.l2Id);
        return matchesBazarQuery(
          [r.name, r.nameBn, r.nameEn, r.varietyNote, r.shopName, l1?.nameBn, l1?.nameEn, l2?.nameBn, l2?.nameEn],
          searchQuery
        );
      }
      return true;
    });

    const totalSpent = monthLogsAll.reduce((s, r) => s + r.totalPrice, 0);
    const prevTotalSpent = prevLogsAll.reduce((s, r) => s + r.totalPrice, 0);
    const tripsCount = (data.bazarHistory || []).filter(
      (t) => getMonthKeyFromDate(t.date) === analyticsMonth
    ).length;

    // L1 & L2 breakdown
    const byL1 = new Map<
      string,
      { l1Id: string; spent: number; byL2: Map<string, number> }
    >();
    for (const r of monthLogsAll) {
      let cur = byL1.get(r.l1Id);
      if (!cur) {
        cur = { l1Id: r.l1Id, spent: 0, byL2: new Map() };
        byL1.set(r.l1Id, cur);
      }
      cur.spent += r.totalPrice;
      cur.byL2.set(r.l2Id, (cur.byL2.get(r.l2Id) || 0) + r.totalPrice);
    }
    const categoryBreakdown = Array.from(byL1.values()).sort(
      (a, b) => b.spent - a.spent
    );

    // Per-item rollup
    const byItem = new Map<
      string,
      {
        itemKey: string;
        title: string;
        totalSpent: number;
        count: number;
        records: { quantity: number; unit: BazarUnit }[];
      }
    >();
    for (const r of monthLogsAll) {
      const title = isEn ? r.nameEn || r.name : r.nameBn || r.name;
      const existing = byItem.get(r.itemKey) || {
        itemKey: r.itemKey,
        title,
        totalSpent: 0,
        count: 0,
        records: [],
      };
      existing.totalSpent += r.totalPrice;
      existing.count += 1;
      existing.records.push({ quantity: r.quantity, unit: r.unit });
      byItem.set(r.itemKey, existing);
    }
    const itemStats = Array.from(byItem.values());
    const topExpensive = [...itemStats]
      .sort((a, b) => b.totalSpent - a.totalSpent)
      .slice(0, 5);
    const mostFrequent = [...itemStats]
      .sort((a, b) => b.count - a.count || b.totalSpent - a.totalSpent)
      .slice(0, 5);

    const sortedLogs = [...monthLogs].sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
    );

    return {
      totalSpent: Math.round(totalSpent * 100) / 100,
      prevTotalSpent: Math.round(prevTotalSpent * 100) / 100,
      tripsCount,
      categoryBreakdown,
      topExpensive,
      mostFrequent,
      itemStats: [...itemStats].sort((a, b) => b.totalSpent - a.totalSpent),
      sortedLogs,
    };
  }, [
    data.bazarPurchaseLog,
    data.bazarHistory,
    analyticsMonth,
    analyticsL1Filter,
    searchQuery,
    catalog,
    isEn,
  ]);

  // Filtered Trip History
  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim();
    const sorted = [...(data.bazarHistory || [])].sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
    );
    if (!q) return sorted;
    return sorted.filter((trip) =>
      trip.items.some((it) => {
        const l1 = catalog.l1Map.get(it.l1Id);
        const l2 = catalog.l2Map.get(it.l2Id);
        return matchesBazarQuery(
          [
            it.name,
            it.nameBn,
            it.nameEn,
            it.varietyNote,
            it.shopName,
            l1?.nameBn,
            l1?.nameEn,
            l2?.nameBn,
            l2?.nameEn,
          ],
          q
        );
      })
    );
  }, [data.bazarHistory, searchQuery, catalog]);

  const handleQuickAddCandidate = (cand: BazarSearchCandidate, qty: number) => {
    const meta = data.bazarItemMeta?.[cand.itemKey];
    const unit = meta?.lastUnit || cand.l3.defaultUnit;
    const estPrice =
      meta?.lastPricePerUnit && meta.lastPricePerUnit > 0
        ? Math.round(meta.lastPricePerUnit * qty)
        : meta?.lastPrice && meta.lastQty
          ? Math.round((meta.lastPrice / meta.lastQty) * qty)
          : undefined;
    onAddItem({
      catalogId: cand.l3.id,
      l1Id: cand.l3.l1Id,
      l2Id: cand.l3.l2Id,
      name: getBazarNodeName(cand.l3, lang),
      nameBn: cand.l3.nameBn,
      nameEn: cand.l3.nameEn,
      plannedQty: Math.round(qty * 1000) / 1000,
      unit,
      estimatedPrice: estPrice,
    });
  };

  const getLastPurchaseForItem = (item: BazarListItem): BazarPurchaseRecord | undefined => {
    const key = makeBazarItemKey(item);
    return [...(data.bazarPurchaseLog || [])]
      .filter((r) => r.itemKey === key && r.listItemId !== item.id)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)[0];
  };

  const openDetailForItem = (itemKey: string, title: string) => {
    setDetailTarget({ key: itemKey, title });
  };

  const selectedDetailRecords = useMemo(() => {
    if (!detailTarget) return [];
    return (data.bazarPurchaseLog || []).filter(
      (r) => r.itemKey === detailTarget.key
    );
  }, [data.bazarPurchaseLog, detailTarget]);

  const nextAnalyticsMonth = (key: string) => {
    const [y, m] = key.split('-').map(Number);
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-4">
      {/* Header & Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShoppingBasket className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {isEn ? 'Bazar' : 'বাজার'}
          </h1>
        </div>

        <div className="flex items-center gap-1 max-w-full overflow-x-auto rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-1">
          {(
            [
              { id: 'list', labelBn: 'লিস্ট', labelEn: 'List' },
              { id: 'analytics', labelBn: 'হিসাব ও মূল্য', labelEn: 'Log & Stats' },
              { id: 'history', labelBn: 'ইতিহাস', labelEn: 'History' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                subTab === t.id
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {isEn ? t.labelEn : t.labelBn}
            </button>
          ))}
        </div>
      </div>

      {/* Always-Visible Fast Search Bar */}
      <BazarSearchBar
        query={searchQuery}
        onQueryChange={setSearchQuery}
        lang={lang}
        catalog={catalog}
        bazarList={orderedList}
        bazarItemMeta={data.bazarItemMeta || {}}
        onQuickAddCandidate={handleQuickAddCandidate}
        onOpenCustomAdd={(prefill) =>
          setAddModalState({ open: true, editItem: null, prefillName: prefill })
        }
        onToggleFavorite={onToggleFavorite}
      />

      {/* ===================================================================== */}
      {/* SUB-TAB 1: ACTIVE SHOPPING LIST & BUDGET */}
      {/* ===================================================================== */}
      {subTab === 'list' && (
        <div className="space-y-4">
          {/* Bazar Budget Card ("বাজারের বাজেট / নিয়ে যাওয়া টাকা") */}
          <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {isEn ? 'Bazar Budget' : 'বাজারের বাজেট'}
                  </h2>
                  {data.bazarBudget?.note && (
                    <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      · {data.bazarBudget.note}
                    </span>
                  )}
                </div>
                {tripBudget > 0 && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {getAccountLabel(data.bazarBudget.account || 'cash', lang)}
                    {data.bazarBudget.walletSeparated
                      ? isEn
                        ? ' · Separated into Bazar Wallet'
                        : ' · আলাদা করা টাকা (বাজার ওয়ালেট)'
                      : isEn
                        ? ' · Deducts on Finish'
                        : ' · বাজার শেষে অ্যাকাউন্ট থেকে কাটবে'}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setBudgetModalOpen(true)}
                className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>
                  {tripBudget > 0
                    ? isEn
                      ? 'Edit'
                      : 'পরিবর্তন'
                    : isEn
                      ? 'Set Budget'
                      : 'বাজেট দিন'}
                </span>
              </button>
            </div>

            {tripBudget === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="tabular-nums">
                  {isEn
                    ? `Bought: ${formatTaka(boughtTotal, { lang })} · Est. total: ${formatTaka(totalEstimatedAll, { lang })}`
                    : `কেনা হয়েছে: ${formatTaka(boughtTotal, { lang })} · আনুমানিক মোট: ${formatTaka(totalEstimatedAll, { lang })}`}
                </span>
                {lastTripSpent !== null && lastTripSpent > 0 && (
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {isEn
                      ? `Last trip: ${formatTaka(lastTripSpent, { lang })}`
                      : `গত বাজার: ${formatTaka(lastTripSpent, { lang })}`}
                  </span>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">
                      {isEn ? 'Budget' : 'নিয়ে যাওয়া'}
                    </p>
                    <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {formatTaka(tripBudget, { lang })}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">
                      {isEn ? 'Spent' : 'খরচ হয়েছে'}
                    </p>
                    <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {formatTaka(boughtTotal, { lang })}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">
                      {budgetRemaining < 0
                        ? isEn
                          ? 'Exceeded'
                          : 'বেশি গেছে'
                        : isEn
                          ? 'Remaining'
                          : 'বাকি আছে'}
                    </p>
                    <p
                      className={`font-bold mt-0.5 ${
                        budgetRemaining < 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatTaka(Math.abs(budgetRemaining), { lang })}
                    </p>
                  </div>
                </div>

                {/* Progress Bar: <80% Green, 80-99% Orange, >=100% Red */}
                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      budgetPct >= 100
                        ? 'bg-red-600 dark:bg-red-500'
                        : budgetPct >= 80
                          ? 'bg-amber-500'
                          : 'bg-emerald-600 dark:bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, budgetPct))}%` }}
                  />
                </div>

                {budgetPct >= 100 && (
                  <p className="text-xs font-bold text-red-600 dark:text-red-400 flex items-center gap-1.5 tabular-nums">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isEn
                        ? `Budget exceeded by ${formatTaka(boughtTotal - tripBudget, { lang })}`
                        : `বাজেট ছাড়িয়ে গেছে ${formatTaka(boughtTotal - tripBudget, { lang })} বেশি`}
                    </span>
                  </p>
                )}

                {untickedEstimate > 0 && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {isEn
                      ? `Remaining list est. ${formatTaka(untickedEstimate, { lang })}, cash left ${formatTaka(budgetRemaining, { lang })}`
                      : `বাকি লিস্টের আনুমানিক খরচ ${formatTaka(untickedEstimate, { lang })}, হাতে আছে ${formatTaka(budgetRemaining, { lang })}`}
                  </p>
                )}
              </div>
            )}

            {/* Optional Monthly Bazar Budget Tracker */}
            {currentMonthlyBudget > 0 && (
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] tabular-nums">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {isEn
                      ? `Monthly Bazar (${formatDigits(thisMonthTrips.length, lang)} trips):`
                      : `এই মাসে বাজার (${formatDigits(thisMonthTrips.length, lang)}টি):`}
                  </span>
                  <span
                    className={`font-bold ${
                      currentMonthlyPct >= 100
                        ? 'text-red-600 dark:text-red-400'
                        : currentMonthlyPct >= 80
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {formatTaka(thisMonthCombinedSpent, { lang })} /{' '}
                    {formatTaka(currentMonthlyBudget, { lang })} (
                    {formatPercent(currentMonthlyPct, lang)})
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      currentMonthlyPct >= 100
                        ? 'bg-red-600'
                        : currentMonthlyPct >= 80
                          ? 'bg-amber-500'
                          : 'bg-teal-600'
                    }`}
                    style={{ width: `${Math.min(100, currentMonthlyPct)}%` }}
                  />
                </div>
              </div>
            )}
          </section>

          {/* Action Buttons Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setAddModalState({ open: true, editItem: null })}
              className="min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'Add Item' : 'আইটেম যোগ করুন'}</span>
            </button>

            <button
              type="button"
              onClick={() => setTemplatesModalOpen(true)}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A22] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
            >
              <FolderOpen className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>{isEn ? 'Templates & Share' : 'টেমপ্লেট ও শেয়ার'}</span>
            </button>
          </div>

          {/* Empty State */}
          {orderedList.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
              <ShoppingBasket className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {isEn ? 'Your Bazar list is empty' : 'বাজারের লিস্ট এখনো খালি'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Search above to add items in one tap, or load a saved template.'
                  : 'উপরে সার্চ করে এক ট্যাপে আইটেম যোগ করুন অথবা সেভ করা টেমপ্লেট ব্যবহার করুন।'}
              </p>
            </div>
          ) : (
            <>
              {/* Active Pending Items Grouped by Category (L1) & Sub-category (L2) */}
              {groupedUnticked.length === 0 && searchQuery.trim() && boughtItems.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
                  {isEn ? 'No matching items in list' : 'লিস্টে মিল আছে এমন কোনো আইটেম নেই'}
                </div>
              ) : (
                <div className="space-y-3">
                  {groupedUnticked.map((group) => {
                    const isCollapsed = Boolean(collapsedL1[group.l1Id]);
                    const stats = l1Totals[group.l1Id] || {
                      totalCount: group.items.length,
                      boughtCount: 0,
                      spent: 0,
                      planned: 0,
                    };
                    const catBudget =
                      data.bazarBudget?.categoryBudgets?.[group.l1Id] || 0;
                    const catOver = catBudget > 0 && stats.spent > catBudget;

                    return (
                      <section
                        key={group.l1Id}
                        className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedL1((p) => ({
                              ...p,
                              [group.l1Id]: !p[group.l1Id],
                            }))
                          }
                          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left bg-slate-50/70 dark:bg-[#0B0F14]/60 border-b border-slate-100 dark:border-slate-800"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <ChevronDown
                              className={`w-4 h-4 text-slate-400 transition-transform ${
                                isCollapsed ? '-rotate-90' : ''
                              }`}
                            />
                            <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {group.l1Name}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                              — {formatDigits(stats.boughtCount, lang)}/
                              {formatDigits(stats.totalCount, lang)}{' '}
                              {isEn ? 'bought' : 'কেনা'}
                            </span>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <span
                              className={`text-xs font-bold ${
                                catOver
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {stats.spent > 0
                                ? formatTaka(stats.spent, { lang })
                                : stats.planned > 0
                                  ? `~${formatTaka(stats.planned, { lang })}`
                                  : ''}
                            </span>
                            {catBudget > 0 && (
                              <span className="block text-[10px] text-slate-500">
                                / {formatTaka(catBudget, { lang })}
                              </span>
                            )}
                          </div>
                        </button>

                        {!isCollapsed && (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {Array.from(group.l2Groups.values()).map((sub) => (
                              <div key={sub.l2Id}>
                                <div className="px-4 py-1.5 bg-slate-50/40 dark:bg-slate-900/20 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  {sub.l2Name}
                                </div>
                                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {sub.items.map((item) => {
                                    const itemKey = makeBazarItemKey(item);
                                    const meta = data.bazarItemMeta?.[itemKey];
                                    const displayName = isEn
                                      ? item.nameEn || item.name
                                      : item.nameBn || item.name;
                                    const isSwiped = swipedId === item.id;

                                    return (
                                      <div
                                        key={item.id}
                                        onTouchStart={(e) => {
                                          touchStartXRef.current = {
                                            id: item.id,
                                            x: e.touches[0].clientX,
                                          };
                                        }}
                                        onTouchMove={(e) => {
                                          if (
                                            !touchStartXRef.current ||
                                            touchStartXRef.current.id !== item.id
                                          ) {
                                            return;
                                          }
                                          const dx =
                                            touchStartXRef.current.x -
                                            e.touches[0].clientX;
                                          if (dx > 45) setSwipedId(item.id);
                                          else if (dx < -25) setSwipedId(null);
                                        }}
                                        onTouchEnd={() => {
                                          touchStartXRef.current = null;
                                        }}
                                        className={`px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                                          isSwiped
                                            ? 'bg-red-500/8'
                                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                                        }`}
                                      >
                                        <div className="flex items-center gap-2 min-w-0 flex-1">
                                          <button
                                            type="button"
                                            onClick={() => setTickTarget(item)}
                                            aria-label={
                                              isEn
                                                ? `Mark ${displayName} bought`
                                                : `${displayName} কেনা হয়েছে`
                                            }
                                            className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-xl text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 shrink-0"
                                          >
                                            <span className="w-6 h-6 rounded-lg border-2 border-slate-300 dark:border-slate-600 flex items-center justify-center" />
                                          </button>

                                          <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1 min-w-0">
                                              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                                <HighlightedText
                                                  text={displayName}
                                                  query={searchQuery}
                                                />
                                              </p>
                                              {item.varietyNote && (
                                                <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                                  (
                                                  <HighlightedText
                                                    text={item.varietyNote}
                                                    query={searchQuery}
                                                  />
                                                  )
                                                </span>
                                              )}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                                {formatDigits(item.plannedQty, lang)}{' '}
                                                {getBazarUnitLabel(item.unit, lang)}
                                              </span>
                                              {item.estimatedPrice ? (
                                                <span>
                                                  · ~
                                                  {formatTaka(item.estimatedPrice, {
                                                    lang,
                                                  })}
                                                </span>
                                              ) : null}
                                              {item.note && (
                                                <span className="truncate">
                                                  · {item.note}
                                                </span>
                                              )}
                                              {meta?.lastBoughtAt && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    openDetailForItem(
                                                      itemKey,
                                                      displayName
                                                    )
                                                  }
                                                  className="text-teal-700 dark:text-teal-400 hover:underline font-medium"
                                                >
                                                  ·{' '}
                                                  {isEn ? 'Price history' : 'আগের দাম'}
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-0.5 shrink-0">
                                          {isSwiped ? (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setSwipedId(null);
                                                onDeleteItem(item.id);
                                              }}
                                              className="min-h-[38px] px-3 rounded-xl bg-red-600 text-white text-xs font-semibold"
                                            >
                                              {isEn ? 'Delete' : 'মুছুন'}
                                            </button>
                                          ) : (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() => onToggleFavorite(itemKey)}
                                                aria-label={isEn ? 'Favorite' : 'ফেভারিট'}
                                                className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-amber-500"
                                              >
                                                <Star
                                                  className={`w-3.5 h-3.5 ${
                                                    meta?.favorite
                                                      ? 'fill-amber-400 text-amber-500'
                                                      : ''
                                                  }`}
                                                />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  onReorderItem(item.id, 'up')
                                                }
                                                aria-label={isEn ? 'Move up' : 'উপরে নিন'}
                                                className="min-h-[36px] min-w-[30px] hidden sm:flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                              >
                                                <ArrowUp className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  onReorderItem(item.id, 'down')
                                                }
                                                aria-label={isEn ? 'Move down' : 'নিচে নিন'}
                                                className="min-h-[36px] min-w-[30px] hidden sm:flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                              >
                                                <ArrowDown className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setAddModalState({
                                                    open: true,
                                                    editItem: item,
                                                  })
                                                }
                                                aria-label={isEn ? 'Edit' : 'এডিট'}
                                                className="min-h-[38px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-700 dark:hover:text-teal-400"
                                              >
                                                <Edit3 className="w-4 h-4" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => onDeleteItem(item.id)}
                                                aria-label={isEn ? 'Delete' : 'মুছুন'}
                                                className="min-h-[38px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600"
                                              >
                                                <Trash2 className="w-4 h-4" />
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}

              {/* Bought Items Section (Struck-through, Move Below Active List) */}
              {boughtItems.length > 0 && (
                <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="px-4 py-3 bg-emerald-500/8 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {isEn ? 'Bought' : 'কেনা হয়েছে'} (
                        {formatDigits(boughtItems.length, lang)})
                      </h3>
                    </div>
                    <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatTaka(boughtTotal, { lang })}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {boughtItems.map((item) => {
                      const displayName = isEn
                        ? item.nameEn || item.name
                        : item.nameBn || item.name;
                      const qty = item.actualQty ?? item.plannedQty;
                      const u = item.actualUnit || item.unit;
                      const ppu = item.pricePerUnit || 0;
                      const tot = item.actualTotalPrice || 0;
                      const isService = item.l1Id === 'services' || u === 'service';

                      return (
                        <div
                          key={item.id}
                          className="px-3 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onUnmarkItemBought(item.id)}
                              aria-label={isEn ? 'Uncheck' : 'অপরিশোধিত অবস্থায় ফেরান'}
                              className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-xl shrink-0"
                            >
                              <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                                <Check className="w-4 h-4" />
                              </span>
                            </button>

                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium line-through text-slate-500 dark:text-slate-400 truncate">
                                <HighlightedText
                                  text={displayName}
                                  query={searchQuery}
                                />
                                {item.varietyNote ? ` (${item.varietyNote})` : ''}
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums mt-0.5">
                                {isService
                                  ? formatTaka(tot, { lang })
                                  : `${formatDigits(qty, lang)} ${getBazarUnitLabel(u, lang)} × ${formatTaka(ppu, { decimals: true, lang })} = ${formatTaka(tot, { lang })}`}
                                {item.shopName ? ` · ${item.shopName}` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setTickTarget(item)}
                              className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-700/10"
                            >
                              {isEn ? 'Edit' : 'এডিট'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteItem(item.id)}
                              aria-label={isEn ? 'Delete' : 'মুছুন'}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}

          {/* Finish Trip Bar ("বাজার শেষ") */}
          {allBought.length > 0 && (
            <div
              style={{
                bottom:
                  'calc(var(--bottom-nav-offset, calc(4rem + env(safe-area-inset-bottom, 0px))) + 0.5rem)',
              }}
              className="sticky z-20 rounded-2xl bg-slate-900 dark:bg-teal-950 border border-slate-700 dark:border-teal-800 p-3.5 shadow-xl flex items-center justify-between gap-3 text-white"
            >
              <div className="min-w-0">
                <p className="text-xs text-slate-300">
                  {isEn
                    ? `${allBought.length} bought · ${allUnticked.length} remaining`
                    : `${formatDigits(allBought.length, lang)}টি কেনা · ${formatDigits(allUnticked.length, lang)}টি বাকি`}
                </p>
                <p className="text-base font-bold tabular-nums">
                  {isEn ? 'Total: ' : 'মোট: '}
                  {formatTaka(boughtTotal, { lang })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFinishModalOpen(true)}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm whitespace-nowrap shrink-0"
              >
                {isEn ? 'Finish Bazar' : 'বাজার শেষ'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 2: ANALYTICS & PURCHASE LOG */}
      {/* ===================================================================== */}
      {subTab === 'analytics' && (
        <div className="space-y-4">
          {/* Month & Category Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setAnalyticsMonth(getPrevMonthKey(analyticsMonth))}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-bold whitespace-nowrap">
                {formatBengaliMonthYear(analyticsMonth, lang)}
              </span>
              <button
                type="button"
                onClick={() => setAnalyticsMonth(nextAnalyticsMonth(analyticsMonth))}
                disabled={analyticsMonth >= currentMonth}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <select
              value={analyticsL1Filter}
              onChange={(e) => setAnalyticsL1Filter(e.target.value)}
              className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 text-xs font-semibold"
            >
              <option value="all">{isEn ? 'All Categories' : 'সব ক্যাটাগরি'}</option>
              {catalog.l1.map((c) => (
                <option key={c.id} value={c.id}>
                  {getBazarNodeName(c, lang)}
                </option>
              ))}
            </select>
          </div>

          {/* Monthly Summary Card */}
          <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isEn ? 'Monthly Bazar Total' : 'মাসের মোট বাজার খরচ'}
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {formatTaka(analyticsData.totalSpent, { lang })}
                </p>
              </div>
              <div className="text-right text-xs tabular-nums">
                <p className="text-slate-500">
                  {formatDigits(analyticsData.tripsCount, lang)}{' '}
                  {isEn ? 'trips' : 'বার বাজার'}
                </p>
                {analyticsData.prevTotalSpent > 0 && (
                  <p
                    className={`font-semibold flex items-center justify-end gap-0.5 mt-0.5 ${
                      analyticsData.totalSpent > analyticsData.prevTotalSpent
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {analyticsData.totalSpent > analyticsData.prevTotalSpent ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                    {formatTaka(
                      Math.abs(
                        analyticsData.totalSpent - analyticsData.prevTotalSpent
                      ),
                      { lang }
                    )}{' '}
                    {analyticsData.totalSpent > analyticsData.prevTotalSpent
                      ? isEn
                        ? 'more vs prev'
                        : 'বেশি (আগের মাস)'
                      : isEn
                        ? 'less vs prev'
                        : 'কম (আগের মাস)'}
                  </p>
                )}
              </div>
            </div>

            {/* Category Rollup Breakdown */}
            {analyticsData.categoryBreakdown.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {isEn ? 'Spent by Category (Tap for sub-categories)' : 'ক্যাটাগরি অনুযায়ী খরচ (বিস্তারিত দেখতে ট্যাপ করুন)'}
                </p>
                {analyticsData.categoryBreakdown.map((cat) => {
                  const pct =
                    analyticsData.totalSpent > 0
                      ? (cat.spent / analyticsData.totalSpent) * 100
                      : 0;
                  const l1Name = getBazarNodeName(
                    catalog.l1Map.get(cat.l1Id),
                    lang,
                    cat.l1Id
                  );
                  const isOpen = expandedAnalyticsL1 === cat.l1Id;
                  return (
                    <div key={cat.l1Id} className="space-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedAnalyticsL1(isOpen ? null : cat.l1Id)
                        }
                        className="w-full text-left"
                      >
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {l1Name}
                          </span>
                          <span className="font-bold">
                            {formatTaka(cat.spent, { lang })} (
                            {formatPercent(pct, lang)})
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-1">
                          <div
                            className="h-full rounded-full bg-teal-600"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </button>
                      {isOpen && (
                        <div className="pl-3 pt-1 space-y-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                          {Array.from(cat.byL2.entries())
                            .sort((a, b) => b[1] - a[1])
                            .map(([l2Id, amt]) => (
                              <div
                                key={l2Id}
                                className="flex items-center justify-between"
                              >
                                <span>
                                  {getBazarNodeName(
                                    catalog.l2Map.get(l2Id),
                                    lang,
                                    l2Id
                                  )}
                                </span>
                                <span className="font-semibold">
                                  {formatTaka(amt, { lang })}
                                </span>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Top 5 Expensive & Most Frequent Items */}
          {analyticsData.itemStats.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {isEn ? 'Top 5 Expensive Items' : 'সবচেয়ে বেশি খরচের ৫টি আইটেম'}
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analyticsData.topExpensive.map((it) => (
                    <button
                      key={it.itemKey}
                      type="button"
                      onClick={() => openDetailForItem(it.itemKey, it.title)}
                      className="w-full py-2 flex items-center justify-between gap-2 text-left text-xs tabular-nums hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <span className="font-medium truncate">
                        {it.title}{' '}
                        <span className="text-slate-500">
                          ({formatAccumulatedQty(it.records, lang)})
                        </span>
                      </span>
                      <span className="font-bold shrink-0">
                        {formatTaka(it.totalSpent, { lang })}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {isEn ? 'Most Frequently Bought' : 'সবচেয়ে বেশি বার কেনা আইটেম'}
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analyticsData.mostFrequent.map((it) => (
                    <button
                      key={it.itemKey}
                      type="button"
                      onClick={() => openDetailForItem(it.itemKey, it.title)}
                      className="w-full py-2 flex items-center justify-between gap-2 text-left text-xs tabular-nums hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <span className="font-medium truncate">
                        {it.title}{' '}
                        <span className="text-slate-500">
                          · {formatAccumulatedQty(it.records, lang)}
                        </span>
                      </span>
                      <span className="font-bold text-teal-700 dark:text-teal-400 shrink-0">
                        {formatDigits(it.count, lang)} {isEn ? 'times' : 'বার'}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* Purchase Log List */}
          <section className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>{isEn ? 'Purchase Log (Tap item for price history)' : 'ক্রয় লগ (দামের ইতিহাস দেখতে ট্যাপ করুন)'}</span>
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {formatDigits(analyticsData.sortedLogs.length, lang)}
              </span>
            </div>

            {analyticsData.sortedLogs.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                {isEn
                  ? 'No purchases recorded for this selection.'
                  : 'এই মাসে কোনো বাজারের ক্রয় রেকর্ড নেই।'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {analyticsData.sortedLogs.map((rec) => {
                  const title = isEn ? rec.nameEn || rec.name : rec.nameBn || rec.name;
                  const l1Name = getBazarNodeName(
                    catalog.l1Map.get(rec.l1Id),
                    lang,
                    rec.l1Id
                  );
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => openDetailForItem(rec.itemKey, title)}
                      className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          <HighlightedText text={title} query={searchQuery} />
                          {rec.varietyNote ? ` (${rec.varietyNote})` : ''}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          {l1Name} · {formatDigits(rec.quantity, lang)}{' '}
                          {getBazarUnitLabel(rec.unit, lang)} ×{' '}
                          {formatTaka(rec.pricePerUnit, { decimals: true, lang })} ·{' '}
                          {formatBengaliDate(rec.date, true, lang)}
                          {rec.shopName ? ` · ${rec.shopName}` : ''}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                        {formatTaka(rec.totalPrice, { lang })}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 3: FINISHED BAZAR TRIPS HISTORY */}
      {/* ===================================================================== */}
      {subTab === 'history' && (
        <div className="space-y-3">
          {filteredHistory.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
              <History className="w-9 h-9 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {isEn ? 'No finished Bazar trips yet' : 'এখনো কোনো বাজারের ইতিহাস নেই'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Tick bought items in the List tab and tap "Finish Bazar" to archive a trip.'
                  : 'লিস্ট ট্যাবে কেনা আইটেম টিক দিয়ে "বাজার শেষ" চাপলে এখানে সংরক্ষিত হবে।'}
              </p>
            </div>
          ) : (
            filteredHistory.map((trip) => {
              const isExpanded = Boolean(expandedTrips[trip.id]);
              const diff = trip.budget > 0 ? trip.budget - trip.totalSpent : 0;

              return (
                <section
                  key={trip.id}
                  className="rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  <div className="p-4 flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTrips((p) => ({
                          ...p,
                          [trip.id]: !p[trip.id],
                        }))
                      }
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex items-center gap-1.5">
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
                            isExpanded ? '' : '-rotate-90'
                          }`}
                        />
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {formatBengaliDate(trip.date, true, lang)}
                        </p>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          · {getAccountLabel(trip.account, lang)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1 pl-5 tabular-nums">
                        <span>
                          {formatDigits(trip.items.length, lang)}{' '}
                          {isEn ? 'items' : 'টি আইটেম'}
                        </span>
                        <span>
                          ·{' '}
                          {trip.recordMode === 'per_category'
                            ? isEn
                              ? 'Per category'
                              : 'ক্যাটাগরি অনুযায়ী'
                            : isEn
                              ? 'Single expense'
                              : 'একসাথে খরচ'}
                        </span>
                        {trip.budget > 0 && (
                          <span
                            className={`font-semibold ${
                              diff >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            ·{' '}
                            {diff >= 0
                              ? isEn
                                ? `${formatTaka(diff, { lang })} saved`
                                : `${formatTaka(diff, { lang })} বেঁচেছে`
                              : isEn
                                ? `${formatTaka(Math.abs(diff), { lang })} over`
                                : `${formatTaka(Math.abs(diff), { lang })} বেশি`}
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatTaka(trip.totalSpent, { lang })}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeleteTripTarget(trip)}
                        aria-label={isEn ? 'Delete trip' : 'বাজারের হিসাব মুছুন'}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 bg-slate-50/50 dark:bg-[#0B0F14]/50 px-4">
                      {trip.items.map((it) => {
                        const nm = isEn
                          ? it.nameEn || it.name
                          : it.nameBn || it.name;
                        const q = it.actualQty ?? it.plannedQty;
                        const u = it.actualUnit || it.unit;
                        const tot = it.actualTotalPrice || 0;
                        return (
                          <div
                            key={it.id}
                            className="py-2 flex items-center justify-between gap-2 text-xs tabular-nums"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                <HighlightedText text={nm} query={searchQuery} />
                              </span>
                              <span className="text-slate-500 ml-1.5">
                                ({formatDigits(q, lang)}{' '}
                                {getBazarUnitLabel(u, lang)})
                              </span>
                            </div>
                            <span className="font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                              {formatTaka(tot, { lang })}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}

      {/* Modals */}
      {addModalState.open && (
        <BazarAddEditModal
          isOpen={addModalState.open}
          lang={lang}
          catalog={catalog}
          fullCatalogIncludingHidden={fullCatalog}
          bazarItemMeta={data.bazarItemMeta || {}}
          initialItem={addModalState.editItem}
          initialPrefillName={addModalState.prefillName}
          onClose={() => setAddModalState({ open: false, editItem: null })}
          onSaveItem={(item, editId) => {
            if (editId) onUpdateItem(editId, item);
            else onAddItem(item);
          }}
          onSaveCustomNode={onSaveCustomNode}
          onRenameNode={onRenameNode}
          onToggleHideNode={onToggleHideNode}
        />
      )}

      {tickTarget && (
        <BazarTickModal
          item={tickTarget}
          lang={lang}
          meta={data.bazarItemMeta?.[makeBazarItemKey(tickTarget)]}
          lastPurchase={getLastPurchaseForItem(tickTarget)}
          onClose={() => setTickTarget(null)}
          onConfirm={(payload) => {
            onMarkItemBought(payload);
            setTickTarget(null);
          }}
        />
      )}

      {detailTarget && (
        <BazarItemDetailModal
          itemKey={detailTarget.key}
          itemTitle={detailTarget.title}
          lang={lang}
          currentMonth={currentMonth}
          records={selectedDetailRecords}
          isFavorite={Boolean(data.bazarItemMeta?.[detailTarget.key]?.favorite)}
          onToggleFavorite={onToggleFavorite}
          onClose={() => setDetailTarget(null)}
        />
      )}

      {budgetModalOpen && (
        <BazarBudgetModal
          isOpen={budgetModalOpen}
          lang={lang}
          currentMonth={currentMonth}
          budget={data.bazarBudget}
          monthlyBudget={currentMonthlyBudget}
          estimatedListTotal={totalEstimatedAll}
          lastTripSpent={lastTripSpent}
          avg3TripsSpent={avg3TripsSpent}
          balances={balances}
          catalog={catalog}
          onClose={() => setBudgetModalOpen(false)}
          onSave={(nextBudget, nextMonthly) =>
            onSaveBudget(nextBudget, currentMonth, nextMonthly)
          }
        />
      )}

      {finishModalOpen && (
        <BazarFinishTripModal
          isOpen={finishModalOpen}
          lang={lang}
          boughtItems={allBought}
          budget={data.bazarBudget}
          balances={balances}
          defaultAccount={data.settings.lastUsedAccount || 'cash'}
          onClose={() => setFinishModalOpen(false)}
          onConfirm={(params) => {
            onFinishTrip(params);
            setFinishModalOpen(false);
          }}
        />
      )}

      {templatesModalOpen && (
        <BazarTemplatesModal
          isOpen={templatesModalOpen}
          lang={lang}
          bazarList={orderedList}
          tripBudget={tripBudget}
          templates={data.bazarTemplates || []}
          catalog={catalog}
          onClose={() => setTemplatesModalOpen(false)}
          onSaveTemplate={onSaveTemplate}
          onLoadTemplate={onLoadTemplate}
          onDeleteTemplate={onDeleteTemplate}
          onNotify={onNotify}
        />
      )}

      {deleteTripTarget && (
        <BazarDeleteTripConfirmModal
          trip={deleteTripTarget}
          lang={lang}
          onCancel={() => setDeleteTripTarget(null)}
          onConfirm={(id) => {
            onDeleteFinishedTrip(id);
            setDeleteTripTarget(null);
          }}
        />
      )}
    </div>
  );
};
