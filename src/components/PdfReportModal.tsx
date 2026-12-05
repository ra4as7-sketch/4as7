import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Printer,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { resolveReportViewerBaseUrl } from '../config/reportViewer';
import { HisabData, Language } from '../types';
import { getBazarNodeName, resolveBazarCatalog } from '../utils/bazarCatalog';
import {
  formatBengaliDate,
  formatBengaliMonthYear,
  formatDigits,
  formatTaka,
  getCurrentMonthKey,
  getNextMonthKey,
  getPrevMonthKey,
  getTodayISO,
} from '../utils/bengali';
import { CATEGORY_GROUPS, getAllCategories } from '../utils/categories';
import {
  exportBazarCsv,
  exportDailyCsv,
  exportEstimatedCsv,
  exportMonthlyCsv,
} from '../utils/exports';
import { isNativeCapacitor } from '../utils/notifications';
import {
  BazarPdfOptions,
  buildReportLinks,
  BuiltHtmlReport,
  cleanupPrintRoot,
  DailyPdfOptions,
  downloadStandaloneReportHtml,
  EstimatedPdfOptions,
  MonthlyPdfOptions,
  PdfReportKind,
  PdfReportOptions,
  printReportDocument,
  ReportLinkPart,
} from '../utils/pdfReports';
import {
  copyReportLinkToClipboard,
  openReportLinkExternally,
} from '../utils/reportLinkOpener';

export type { PdfReportKind };

interface PdfReportModalProps {
  isOpen: boolean;
  initialKind: PdfReportKind;
  initialMonth: string;
  data: HisabData;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const A4_PREVIEW_WIDTH = 794;

function getOffsetIsoDate(daysDelta: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysDelta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export const PdfReportModal: React.FC<PdfReportModalProps> = ({
  isOpen,
  initialKind,
  initialMonth,
  data,
  onClose,
  onNotify,
}) => {
  const uiLang = data.settings.language;
  const isUiEn = uiLang === 'en';
  const isNative = isNativeCapacitor();
  const todayIso = getTodayISO();
  const currentMonth = getCurrentMonthKey();

  const sortedTrips = useMemo(
    () =>
      [...(data.bazarHistory || [])].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
      ),
    [data.bazarHistory]
  );

  const bazarCatalog = useMemo(
    () => resolveBazarCatalog(data.bazarCustomNodes),
    [data.bazarCustomNodes]
  );

  const allExpenseCategories = useMemo(
    () => getAllCategories(data.customCategories, true),
    [data.customCategories]
  );

  const [kind, setKind] = useState<PdfReportKind>(initialKind);
  const [reportLang, setReportLang] = useState<Language>(uiLang);
  const [includeCharts, setIncludeCharts] = useState(true);
  const [includeNotes, setIncludeNotes] = useState(true);

  // Daily options
  const [dailyMode, setDailyMode] = useState<'single' | 'range'>('single');
  const [dailyFrom, setDailyFrom] = useState(todayIso);
  const [dailyTo, setDailyTo] = useState(todayIso);
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState('all');

  // Monthly options
  const [monthlyKey, setMonthlyKey] = useState(initialMonth || currentMonth);

  // Bazar options
  const [bazarMode, setBazarMode] = useState<'trip' | 'range' | 'month'>('month');
  const [bazarTripId, setBazarTripId] = useState<string>('');
  const [bazarFrom, setBazarFrom] = useState(getOffsetIsoDate(-30));
  const [bazarTo, setBazarTo] = useState(todayIso);
  const [bazarMonthKey, setBazarMonthKey] = useState(initialMonth || currentMonth);
  const [bazarCatFilter, setBazarCatFilter] = useState('all');

  // Estimated options
  const [estimatedMonthKey, setEstimatedMonthKey] = useState(initialMonth || currentMonth);
  const [estimatedStatus, setEstimatedStatus] = useState<'all' | 'pending' | 'completed'>('all');

  // Preview & link state
  const [previewReport, setPreviewReport] = useState<BuiltHtmlReport | null>(null);
  const [reportParts, setReportParts] = useState<ReportLinkPart[]>([]);
  const [wasSplit, setWasSplit] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const [copiedPartIdx, setCopiedPartIdx] = useState<number | null>(null);
  const [noDataMessage, setNoDataMessage] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [busyAction, setBusyAction] = useState<'build' | 'open' | 'print' | 'html' | 'csv' | null>(null);

  // Scaled 794px A4 preview measurements
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState(340);
  const [sheetHeight, setSheetHeight] = useState(1123);

  useEffect(() => {
    if (!isOpen) {
      cleanupPrintRoot();
      return;
    }
    setKind(initialKind);
    setReportLang(data.settings.language);
    setMonthlyKey(initialMonth || currentMonth);
    setBazarMonthKey(initialMonth || currentMonth);
    setEstimatedMonthKey(initialMonth || currentMonth);
    setEstimatedStatus('all');
    setBazarTripId(sortedTrips[0]?.id || '');
    setBazarMode(sortedTrips.length > 0 && initialKind === 'bazar' ? 'trip' : 'month');
    setPreviewReport(null);
    setReportParts([]);
    setWasSplit(false);
    setOpenError(null);
    setCopiedPartIdx(null);
    setNoDataMessage(null);
    setZoomed(false);
  }, [isOpen, initialKind, initialMonth, currentMonth, data.settings.language, sortedTrips]);

  useEffect(() => {
    if (!isOpen || !previewReport) return;

    const measure = () => {
      if (viewportRef.current) {
        setViewportWidth(Math.max(240, viewportRef.current.clientWidth - 16));
      }
      if (sheetRef.current) {
        setSheetHeight(Math.max(400, sheetRef.current.scrollHeight));
      }
    };

    measure();
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => measure())
        : null;
    if (ro) {
      if (viewportRef.current) ro.observe(viewportRef.current);
      if (sheetRef.current) ro.observe(sheetRef.current);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [isOpen, previewReport, zoomed]);

  if (!isOpen) return null;

  const buildOptions = (): PdfReportOptions => {
    if (kind === 'daily') {
      const opts: DailyPdfOptions = {
        mode: dailyMode,
        fromDate: dailyFrom,
        toDate: dailyMode === 'single' ? dailyFrom : dailyTo,
        lang: reportLang,
        includeCharts,
        includeNotes,
        categoryFilter: expenseCategoryFilter,
      };
      return opts;
    }
    if (kind === 'monthly') {
      const opts: MonthlyPdfOptions = {
        monthKey: monthlyKey,
        lang: reportLang,
        includeCharts,
        includeNotes,
        categoryFilter: expenseCategoryFilter,
      };
      return opts;
    }
    if (kind === 'estimated') {
      const opts: EstimatedPdfOptions = {
        monthKey: estimatedMonthKey,
        lang: reportLang,
        includeCharts,
        includeNotes,
        categoryFilter: expenseCategoryFilter,
        status: estimatedStatus,
      };
      return opts;
    }
    const opts: BazarPdfOptions = {
      mode: bazarMode,
      tripId: bazarTripId || sortedTrips[0]?.id,
      fromDate: bazarFrom,
      toDate: bazarTo,
      monthKey: bazarMonthKey,
      lang: reportLang,
      includeCharts,
      includeNotes,
      categoryFilter: bazarCatFilter,
    };
    return opts;
  };

  const resetGeneratedView = () => {
    setPreviewReport(null);
    setReportParts([]);
    setWasSplit(false);
    setOpenError(null);
    setCopiedPartIdx(null);
  };

  const handleBuildPreviewAndLinks = async () => {
    if (busyAction) return;
    setNoDataMessage(null);
    setOpenError(null);
    setCopiedPartIdx(null);
    setBusyAction('build');
    try {
      const baseUrl = resolveReportViewerBaseUrl(isNative);
      const result = await buildReportLinks(data, kind, buildOptions(), baseUrl);
      if (!result.hasData) {
        setNoDataMessage(
          isUiEn
            ? 'No matching records found for the selected period or filter.'
            : 'নির্বাচিত সময় বা ক্যাটাগরিতে কোনো তথ্য পাওয়া যায়নি।'
        );
        resetGeneratedView();
        return;
      }
      setZoomed(false);
      setPreviewReport(result.report);
      setReportParts(result.parts);
      setWasSplit(result.wasSplit);
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenPartInChrome = async (part: ReportLinkPart) => {
    if (busyAction) return;
    setOpenError(null);
    setBusyAction('open');
    try {
      await openReportLinkExternally(part.url, isNative);
      onNotify(
        isNative
          ? isUiEn
            ? 'Report opened in Chrome'
            : 'Chrome-এ রিপোর্ট খোলা হয়েছে'
          : isUiEn
            ? 'Report opened in a new tab'
            : 'নতুন ট্যাবে রিপোর্ট খোলা হয়েছে'
      );
    } catch {
      const errMsg = isNative
        ? isUiEn
          ? 'Could not open Chrome automatically. Copy the link below and paste it into Chrome.'
          : 'স্বয়ংক্রিয়ভাবে Chrome খোলা যায়নি। নিচের "লিংক কপি করুন" দিয়ে লিংক কপি করে Chrome-এ খুলুন।'
        : isUiEn
          ? 'Browser blocked the new tab. Copy the link below to open it manually.'
          : 'নতুন ট্যাব খোলা যায়নি। নিচের "লিংক কপি করুন" দিয়ে লিংক কপি করে খুলুন।';
      setOpenError(errMsg);
      onNotify(errMsg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyPartLink = async (part: ReportLinkPart) => {
    const ok = await copyReportLinkToClipboard(part.url);
    if (ok) {
      setCopiedPartIdx(part.index);
      setTimeout(() => {
        setCopiedPartIdx((curr) => (curr === part.index ? null : curr));
      }, 2500);
      onNotify(
        isUiEn
          ? 'Report link copied. Paste it in Chrome.'
          : 'রিপোর্ট লিংক কপি হয়েছে। Chrome-এ পেস্ট করে খুলুন।'
      );
    } else {
      onNotify(isUiEn ? 'Failed to copy link' : 'লিংক কপি করা যায়নি');
    }
  };

  const handlePrintPdfInBrowser = async () => {
    if (!previewReport || busyAction || isNative) return;
    setBusyAction('print');
    try {
      await printReportDocument(previewReport);
    } catch {
      cleanupPrintRoot();
      onNotify(
        isUiEn
          ? 'Could not open print dialog. Open the report link in a new tab instead.'
          : 'প্রিন্ট স্ক্রিন খোলা যায়নি। নতুন ট্যাবে খুলে চেষ্টা করুন।'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadHtml = async () => {
    if (!previewReport || busyAction || isNative) return;
    setBusyAction('html');
    try {
      const res = await downloadStandaloneReportHtml(previewReport);
      if (res === 'downloaded' || res === 'shared') {
        onNotify(
          isUiEn
            ? 'HTML report downloaded. Open it in a browser to print/save PDF.'
            : 'HTML ফাইল ডাউনলোড হয়েছে। ব্রাউজারে খুলে PDF সেভ করুন।'
        );
      } else {
        onNotify(isUiEn ? 'Failed to download HTML' : 'HTML ফাইল ডাউনলোড করা যায়নি');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportCsv = async () => {
    if (busyAction) return;
    setBusyAction('csv');
    let res: 'downloaded' | 'shared' | 'copied' | 'failed' = 'failed';
    if (kind === 'daily') {
      res = await exportDailyCsv(data, {
        mode: dailyMode,
        fromDate: dailyFrom,
        toDate: dailyMode === 'single' ? dailyFrom : dailyTo,
        lang: reportLang,
        includeNotes,
        categoryFilter: expenseCategoryFilter,
      });
    } else if (kind === 'monthly') {
      res = await exportMonthlyCsv(data, {
        monthKey: monthlyKey,
        lang: reportLang,
        includeNotes,
        categoryFilter: expenseCategoryFilter,
      });
    } else if (kind === 'estimated') {
      res = await exportEstimatedCsv(data, {
        monthKey: estimatedMonthKey,
        lang: reportLang,
        includeNotes,
        categoryFilter: expenseCategoryFilter,
        status: estimatedStatus,
      });
    } else {
      res = await exportBazarCsv(data, {
        mode: bazarMode,
        tripId: bazarTripId || sortedTrips[0]?.id,
        fromDate: bazarFrom,
        toDate: bazarTo,
        monthKey: bazarMonthKey,
        lang: reportLang,
        includeNotes,
        categoryFilter: bazarCatFilter,
      });
    }
    setBusyAction(null);
    if (res === 'downloaded') {
      onNotify(isUiEn ? 'CSV downloaded' : 'CSV ডাউনলোড হয়েছে');
    } else if (res === 'shared') {
      onNotify(isUiEn ? 'CSV shared/saved' : 'CSV সংরক্ষিত/শেয়ার হয়েছে');
    } else if (res === 'copied') {
      onNotify(isUiEn ? 'CSV copied to clipboard' : 'CSV ডাটা কপি হয়েছে');
    } else {
      onNotify(isUiEn ? 'Failed to export CSV' : 'CSV এক্সপোর্ট করা যায়নি');
    }
  };

  const switchKind = (nextKind: PdfReportKind) => {
    setKind(nextKind);
    resetGeneratedView();
    setNoDataMessage(null);
    if (nextKind === 'bazar' && !bazarTripId && sortedTrips[0]) {
      setBazarTripId(sortedTrips[0].id);
    }
  };

  const previewScale = zoomed ? 1 : Math.min(1, viewportWidth / A4_PREVIEW_WIDTH);
  const scaledWidth = Math.round(A4_PREVIEW_WIDTH * previewScale);
  const scaledHeight = Math.ceil(sheetHeight * previewScale);

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 modal-above-nav no-print"
      role="dialog"
      aria-modal="true"
      aria-label={isUiEn ? 'PDF Report Builder' : 'PDF রিপোর্ট'}
    >
      <div className="w-full max-w-3xl bg-white dark:bg-[#131A22] rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[88dvh] overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {previewReport
                  ? isUiEn
                    ? 'A4 Report Preview'
                    : 'PDF রিপোর্ট প্রিভিউ'
                  : isUiEn
                    ? 'PDF Report'
                    : 'PDF রিপোর্ট'}
              </h2>
              {previewReport && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {previewReport.title} · {previewReport.periodLabel}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isUiEn ? 'Close' : 'বন্ধ করুন'}
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Report Type Switcher */}
        {!previewReport && (
          <div className="px-4 pt-3 shrink-0">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
              {(
                [
                  { id: 'daily', bn: 'দৈনিক খরচ', en: 'Daily' },
                  { id: 'monthly', bn: 'মাসিক খরচ', en: 'Monthly' },
                  { id: 'bazar', bn: 'বাজারের খরচ', en: 'Bazar' },
                  { id: 'estimated', bn: 'সম্ভাব্য খরচ', en: 'Estimated' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchKind(tab.id)}
                  className={`min-h-[40px] px-2 rounded-lg text-xs font-bold transition-colors ${
                    kind === tab.id
                      ? 'bg-teal-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800'
                  }`}
                >
                  {isUiEn ? tab.en : tab.bn}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Scrollable Content Area */}
        <div
          ref={viewportRef}
          className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4"
        >
          {!previewReport ? (
            <>
              {/* Report Period Section */}
              <section className="rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <Calendar className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>
                    {kind === 'monthly' || kind === 'estimated'
                      ? isUiEn
                        ? 'Select Month'
                        : 'মাস বেছে নিন'
                      : isUiEn
                        ? 'Select Period'
                        : 'সময়কাল বেছে নিন'}
                  </span>
                </div>

                {/* Daily Period Controls */}
                {kind === 'daily' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setDailyMode('single');
                          setDailyFrom(todayIso);
                          setNoDataMessage(null);
                        }}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border ${
                          dailyMode === 'single' && dailyFrom === todayIso
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white dark:bg-[#131A22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {isUiEn ? 'Today' : 'আজ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const yest = getOffsetIsoDate(-1);
                          setDailyMode('single');
                          setDailyFrom(yest);
                          setNoDataMessage(null);
                        }}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border ${
                          dailyMode === 'single' && dailyFrom === getOffsetIsoDate(-1)
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white dark:bg-[#131A22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {isUiEn ? 'Yesterday' : 'গতকাল'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDailyMode('range');
                          setDailyFrom(getOffsetIsoDate(-6));
                          setDailyTo(todayIso);
                          setNoDataMessage(null);
                        }}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border ${
                          dailyMode === 'range'
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white dark:bg-[#131A22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {isUiEn ? 'This Week / Range' : 'এই সপ্তাহ / তারিখ সীমা'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setDailyMode('single')}
                        className={`min-h-[36px] rounded-lg text-xs font-semibold border ${
                          dailyMode === 'single'
                            ? 'border-teal-700 bg-teal-700/10 text-teal-800 dark:text-teal-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {isUiEn ? 'Single Day' : 'নির্দিষ্ট ১ দিন'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDailyMode('range')}
                        className={`min-h-[36px] rounded-lg text-xs font-semibold border ${
                          dailyMode === 'range'
                            ? 'border-teal-700 bg-teal-700/10 text-teal-800 dark:text-teal-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {isUiEn ? 'Date Range' : 'তারিখ থেকে তারিখ'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          {dailyMode === 'single'
                            ? isUiEn
                              ? 'Date'
                              : 'তারিখ'
                            : isUiEn
                              ? 'From Date'
                              : 'শুরুর তারিখ'}
                        </label>
                        <input
                          type="date"
                          value={dailyFrom}
                          onChange={(e) => {
                            if (e.target.value) setDailyFrom(e.target.value);
                            setNoDataMessage(null);
                          }}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      {dailyMode === 'range' && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            {isUiEn ? 'To Date' : 'শেষ তারিখ'}
                          </label>
                          <input
                            type="date"
                            value={dailyTo}
                            onChange={(e) => {
                              if (e.target.value) setDailyTo(e.target.value);
                              setNoDataMessage(null);
                            }}
                            className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Monthly Period Controls */}
                {kind === 'monthly' && (
                  <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 rounded-xl p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMonthlyKey(getPrevMonthKey(monthlyKey));
                        setNoDataMessage(null);
                      }}
                      aria-label={isUiEn ? 'Previous month' : 'আগের মাস'}
                      className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {formatBengaliMonthYear(monthlyKey, uiLang)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMonthlyKey(getNextMonthKey(monthlyKey));
                        setNoDataMessage(null);
                      }}
                      aria-label={isUiEn ? 'Next month' : 'পরের মাস'}
                      className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Bazar Period Controls */}
                {kind === 'bazar' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'trip', bn: 'নির্দিষ্ট বাজার', en: 'Single Trip' },
                          { id: 'month', bn: 'মাসিক', en: 'Month' },
                          { id: 'range', bn: 'তারিখ সীমা', en: 'Range' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setBazarMode(m.id);
                            setNoDataMessage(null);
                          }}
                          className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold border ${
                            bazarMode === m.id
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-white dark:bg-[#131A22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {isUiEn ? m.en : m.bn}
                        </button>
                      ))}
                    </div>

                    {bazarMode === 'trip' && (
                      <div>
                        {sortedTrips.length === 0 ? (
                          <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded-xl p-3">
                            {isUiEn
                              ? 'No finished Bazar trips found yet. Finish a trip from the Bazar list first.'
                              : 'এখনো কোনো বাজার শেষ করা হয়নি। বাজার লিস্ট থেকে "বাজার শেষ" করলে এখানে পাওয়া যাবে।'}
                          </p>
                        ) : (
                          <select
                            value={bazarTripId || sortedTrips[0]?.id || ''}
                            onChange={(e) => {
                              setBazarTripId(e.target.value);
                              setNoDataMessage(null);
                            }}
                            className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                          >
                            {sortedTrips.map((t) => (
                              <option key={t.id} value={t.id}>
                                {formatBengaliDate(t.date, false, uiLang)} ·{' '}
                                {formatTaka(t.totalSpent, { lang: uiLang })}
                                {t.fromWhom ? ` (${t.fromWhom})` : ''}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}

                    {bazarMode === 'month' && (
                      <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 rounded-xl p-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setBazarMonthKey(getPrevMonthKey(bazarMonthKey));
                            setNoDataMessage(null);
                          }}
                          className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {formatBengaliMonthYear(bazarMonthKey, uiLang)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setBazarMonthKey(getNextMonthKey(bazarMonthKey));
                            setNoDataMessage(null);
                          }}
                          className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {bazarMode === 'range' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            {isUiEn ? 'From Date' : 'শুরুর তারিখ'}
                          </label>
                          <input
                            type="date"
                            value={bazarFrom}
                            onChange={(e) => {
                              if (e.target.value) setBazarFrom(e.target.value);
                              setNoDataMessage(null);
                            }}
                            className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            {isUiEn ? 'To Date' : 'শেষ তারিখ'}
                          </label>
                          <input
                            type="date"
                            value={bazarTo}
                            onChange={(e) => {
                              if (e.target.value) setBazarTo(e.target.value);
                              setNoDataMessage(null);
                            }}
                            className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Estimated Expenses Period & Status Controls */}
                {kind === 'estimated' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEstimatedMonthKey(currentMonth);
                          setNoDataMessage(null);
                        }}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border ${
                          estimatedMonthKey === currentMonth
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white dark:bg-[#131A22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {isUiEn ? 'This Month' : 'চলতি মাস'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEstimatedMonthKey(getNextMonthKey(currentMonth));
                          setNoDataMessage(null);
                        }}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border ${
                          estimatedMonthKey === getNextMonthKey(currentMonth)
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white dark:bg-[#131A22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {isUiEn ? 'Next Month' : 'আগামী মাস'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 rounded-xl p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEstimatedMonthKey(getPrevMonthKey(estimatedMonthKey));
                          setNoDataMessage(null);
                        }}
                        aria-label={isUiEn ? 'Previous month' : 'আগের মাস'}
                        className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {formatBengaliMonthYear(estimatedMonthKey, uiLang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEstimatedMonthKey(getNextMonthKey(estimatedMonthKey));
                          setNoDataMessage(null);
                        }}
                        aria-label={isUiEn ? 'Next month' : 'পরের মাস'}
                        className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-slate-500">
                        {isUiEn ? 'Items to Include' : 'কোন আইটেম দেখাবেন'}
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'all', bn: 'সব আইটেম', en: 'All Items' },
                            { id: 'pending', bn: 'শুধু বাকি আইটেম', en: 'Pending Only' },
                            { id: 'completed', bn: 'শুধু হয়ে যাওয়া', en: 'Done Only' },
                          ] as const
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              setEstimatedStatus(st.id);
                              setNoDataMessage(null);
                            }}
                            className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-semibold border ${
                              estimatedStatus === st.id
                                ? 'bg-teal-700 text-white border-teal-700'
                                : 'bg-white dark:bg-[#131A22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {isUiEn ? st.en : st.bn}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* Common Report Options */}
              <section className="rounded-xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <SlidersHorizontal className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>{isUiEn ? 'Report Options' : 'রিপোর্ট অপশন'}</span>
                </div>

                {/* Report Language */}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isUiEn ? 'Report Language' : 'রিপোর্টের ভাষা'}
                  </span>
                  <div className="grid grid-cols-2 gap-1 bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 rounded-xl p-1">
                    <button
                      type="button"
                      onClick={() => setReportLang('bn')}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-bold ${
                        reportLang === 'bn'
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      বাংলা
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportLang('en')}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-bold ${
                        reportLang === 'en'
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>

                {/* Category Filter */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isUiEn ? 'Category Filter' : 'ক্যাটাগরি ফিল্টার'}
                  </label>
                  {kind === 'bazar' ? (
                    <select
                      value={bazarCatFilter}
                      onChange={(e) => {
                        setBazarCatFilter(e.target.value);
                        setNoDataMessage(null);
                      }}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="all">{isUiEn ? 'All Categories' : 'সব ক্যাটাগরি'}</option>
                      {bazarCatalog.l1.map((l1) => (
                        <option key={l1.id} value={l1.id}>
                          {getBazarNodeName(l1, uiLang)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={expenseCategoryFilter}
                      onChange={(e) => {
                        setExpenseCategoryFilter(e.target.value);
                        setNoDataMessage(null);
                      }}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="all">{isUiEn ? 'All Categories' : 'সব ক্যাটাগরি'}</option>
                      <optgroup label={isUiEn ? 'Category Groups' : 'মূল ক্যাটাগরি গ্রুপ'}>
                        {CATEGORY_GROUPS.map((g) => (
                          <option key={g.id} value={`group:${g.id}`}>
                            {isUiEn ? g.nameEn : g.nameBn}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label={isUiEn ? 'Specific Categories' : 'নির্দিষ্ট ক্যাটাগরি'}>
                        {allExpenseCategories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {isUiEn ? c.nameEn : c.nameBn}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  )}
                </div>

                {/* Toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {isUiEn ? 'Include Charts' : 'চার্ট যোগ করুন'}
                    </span>
                    <input
                      type="checkbox"
                      checked={includeCharts}
                      onChange={(e) => setIncludeCharts(e.target.checked)}
                      className="w-4 h-4 accent-teal-700"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {isUiEn ? 'Include Notes' : 'নোট দেখান'}
                    </span>
                    <input
                      type="checkbox"
                      checked={includeNotes}
                      onChange={(e) => setIncludeNotes(e.target.checked)}
                      className="w-4 h-4 accent-teal-700"
                    />
                  </label>
                </div>
              </section>

              {noDataMessage && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  {noDataMessage}
                </div>
              )}
            </>
          ) : (
            /* Scaled 794px A4-Width On-Screen Preview matching @media print CSS */
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={resetGeneratedView}
                  className="min-h-[36px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  ← {isUiEn ? 'Change Options' : 'বিকল্প বদলান'}
                </button>
                <div className="flex items-center gap-1.5">
                  {!isNative && (
                    <button
                      type="button"
                      onClick={() => void handleDownloadHtml()}
                      disabled={busyAction !== null}
                      className="min-h-[36px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <FileCode2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                      <span>{isUiEn ? 'Download HTML' : 'HTML ফাইল ডাউনলোড'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setZoomed((z) => !z)}
                    className="min-h-[36px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                    {zoomed ? (isUiEn ? 'Fit Width' : 'ফিট করুন') : isUiEn ? 'Zoom' : 'বড় করুন'}
                  </button>
                </div>
              </div>

              {wasSplit && (
                <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-3.5 py-2.5 flex items-start gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    {isUiEn
                      ? `Report is large, split into ${reportParts.length} parts so no data is lost.`
                      : `রিপোর্ট বড়, কয়েকটি অংশে ভাগ করা হয়েছে (${formatDigits(reportParts.length, uiLang)}টি অংশ)`}
                  </span>
                </div>
              )}

              {openError && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
                  {openError}
                </div>
              )}

              <div className="rounded-xl bg-slate-200/80 dark:bg-[#0B0F14] p-2 border border-slate-300 dark:border-slate-800 overflow-x-auto">
                <div
                  style={{
                    width: `${scaledWidth}px`,
                    height: `${scaledHeight}px`,
                    margin: '0 auto',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    ref={sheetRef}
                    style={{
                      width: `${A4_PREVIEW_WIDTH}px`,
                      padding: '14mm 12mm 16mm 12mm',
                      boxSizing: 'border-box',
                      backgroundColor: '#FFFFFF',
                      color: '#0F172A',
                      transform: `scale(${previewScale})`,
                      transformOrigin: 'top left',
                      boxShadow: '0 4px 16px rgba(15, 23, 42, 0.12)',
                      borderRadius: '4px',
                    }}
                    dangerouslySetInnerHTML={{ __html: previewReport.bodyHtml }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B0F14] shrink-0 space-y-2 max-h-[42dvh] overflow-y-auto">
          {!previewReport ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void handleExportCsv()}
                disabled={busyAction !== null}
                className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>{isUiEn ? 'CSV Download' : 'CSV ডাউনলোড'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleBuildPreviewAndLinks()}
                disabled={busyAction !== null || (kind === 'bazar' && bazarMode === 'trip' && sortedTrips.length === 0)}
                className="sm:col-span-2 min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>
                  {busyAction === 'build'
                    ? isUiEn
                      ? 'Preparing...'
                      : 'তৈরি হচ্ছে...'
                    : isUiEn
                      ? 'Generate PDF'
                      : 'PDF তৈরি করুন'}
                </span>
              </button>
            </div>
          ) : reportParts.length > 1 ? (
            /* Split Multi-Part Controls (Never silently cut data) */
            <div className="space-y-2">
              <div className="space-y-1.5">
                {reportParts.map((part) => (
                  <div key={part.index} className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleOpenPartInChrome(part)}
                      disabled={busyAction !== null}
                      className="col-span-3 min-h-[42px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs font-bold text-white flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {isNative
                          ? isUiEn
                            ? `Open Part ${part.index}/${part.total} in Chrome (${part.label})`
                            : `Chrome-এ খুলুন · অংশ ${formatDigits(part.index, uiLang)} (${part.label})`
                          : isUiEn
                            ? `Open Part ${part.index}/${part.total} (${part.label})`
                            : `নতুন ট্যাবে খুলুন · অংশ ${formatDigits(part.index, uiLang)} (${part.label})`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyPartLink(part)}
                      className="min-h-[42px] px-2 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1"
                    >
                      {copiedPartIdx === part.index ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">
                        {copiedPartIdx === part.index
                          ? isUiEn
                            ? 'Copied'
                            : 'কপি'
                          : isUiEn
                            ? 'Copy'
                            : 'কপি'}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                  {isNative
                    ? isUiEn
                      ? 'Chrome will open — save each part as PNG image or PDF from there.'
                      : 'Chrome খুলবে, সেখান থেকে প্রতিটি অংশ ছবি (PNG) বা PDF সেভ করুন।'
                    : isUiEn
                      ? 'Open each part in a new tab to save as PNG image or PDF.'
                      : 'প্রতিটি অংশ নতুন ট্যাবে খুলে ছবি (PNG) বা PDF সেভ করুন।'}
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0"
                >
                  {isUiEn ? 'Close' : 'বন্ধ করুন'}
                </button>
              </div>
            </div>
          ) : isNative ? (
            /* Native Capacitor App: Open in Chrome + Copy Link (Never WebView print/save) */
            <>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => reportParts[0] && void handleOpenPartInChrome(reportParts[0])}
                  disabled={busyAction !== null || !reportParts[0]}
                  className="min-h-[46px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>
                    {isUiEn ? 'Open Report in Chrome' : 'Chrome-এ রিপোর্ট খুলুন'}
                  </span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => reportParts[0] && void handleCopyPartLink(reportParts[0])}
                  disabled={!reportParts[0]}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                    openError
                      ? 'bg-amber-500/15 border-amber-500 text-amber-900 dark:text-amber-200'
                      : 'bg-white dark:bg-[#131A22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {copiedPartIdx === 1 ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {copiedPartIdx === 1
                      ? isUiEn
                        ? 'Link Copied'
                        : 'লিংক কপি হয়েছে'
                      : isUiEn
                        ? 'Copy Link'
                        : 'লিংক কপি করুন'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center"
                >
                  {isUiEn ? 'Close' : 'বন্ধ করুন'}
                </button>
              </div>
              <p className="text-[11px] font-semibold text-center text-teal-800 dark:text-teal-300">
                {isUiEn
                  ? 'Chrome will open — save as PNG image or PDF from there.'
                  : 'Chrome খুলবে, সেখান থেকে ছবি (PNG) বা PDF সেভ করুন।'}
              </p>
            </>
          ) : (
            /* Normal Browser / Installed PWA: Both in-place PDF print AND open report.html in new tab + copy link */
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handlePrintPdfInBrowser()}
                  disabled={busyAction !== null}
                  className="min-h-[44px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs sm:text-sm font-bold text-white flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>{isUiEn ? 'Save PDF' : 'PDF সেভ করুন'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => reportParts[0] && void handleOpenPartInChrome(reportParts[0])}
                  disabled={busyAction !== null || !reportParts[0]}
                  className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-teal-700/50 text-xs sm:text-sm font-bold text-teal-800 dark:text-teal-300 flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>{isUiEn ? 'Open in New Tab' : 'নতুন ট্যাবে খুলুন'}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => reportParts[0] && void handleCopyPartLink(reportParts[0])}
                  disabled={!reportParts[0]}
                  className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
                >
                  {copiedPartIdx === 1 ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {copiedPartIdx === 1
                      ? isUiEn
                        ? 'Link Copied'
                        : 'লিংক কপি হয়েছে'
                      : isUiEn
                        ? 'Copy Link'
                        : 'লিংক কপি করুন'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center"
                >
                  {isUiEn ? 'Close' : 'বন্ধ করুন'}
                </button>
              </div>
              <p className="text-[11px] font-semibold text-center text-teal-800 dark:text-teal-300">
                {isUiEn
                  ? 'In the print dialog choose Margins: Default, turn off Headers and footers, and Save as PDF.'
                  : 'প্রিন্ট স্ক্রিনে Margins: Default, Headers and footers: বন্ধ, Save as PDF সিলেক্ট করুন।'}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
