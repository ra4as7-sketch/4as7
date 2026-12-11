import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderDown,
  Loader2,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { getReportPageUrl, REPORT_MAX_URL_LENGTH, REPORT_PAGE_URL } from '../config/reportViewer';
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
  buildInitialErrandCategories,
  hasErrandCategoryConflict,
} from '../utils/errandCategories';
import { isNativeCapacitor } from '../utils/notifications';
import {
  BazarReportOptions,
  buildCompactReportPayload,
  buildReportDocumentFromPayload,
  DailyReportOptions,
  EstimatedReportOptions,
  FamilyReportOptions,
  MonthlyReportOptions,
  ReportKind,
  ReportOptions,
} from '../utils/reportBuilder';
import {
  copyReportLinkToClipboard,
  openReportLinkExternally,
} from '../utils/reportLinkOpener';
import { sanitizePdfDownloadFilename } from '../utils/reportPdfCss';
import {
  CompactReportPayload,
  compressPayloadToBase64Url,
} from '../utils/reportPayload';

interface ReportPdfModalProps {
  isOpen: boolean;
  initialKind: ReportKind;
  initialMonth: string;
  data: HisabData;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

interface GeneratedPdfState {
  blob: Blob;
  objectUrl: string;
  fileName: string;
  title: string;
  periodLabel: string;
  sizeBytes: number;
}

interface NativeCapPlugins {
  Filesystem?: {
    writeFile?: (opts: {
      path: string;
      data: string;
      directory: string;
      recursive?: boolean;
    }) => Promise<{ uri?: string }>;
    getUri?: (opts: { path: string; directory: string }) => Promise<{ uri: string }>;
  };
  Share?: {
    share?: (opts: {
      title?: string;
      text?: string;
      url?: string;
      dialogTitle?: string;
    }) => Promise<unknown>;
  };
}

function getNativePlugins(): NativeCapPlugins | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Capacitor?: { Plugins?: NativeCapPlugins } }).Capacitor?.Plugins;
}

function getOffsetIsoDate(daysDelta: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysDelta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatBytesLabel(bytes: number, lang: Language): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  if (kb >= 1024) {
    const mb = (kb / 1024).toFixed(1);
    return lang === 'en' ? `${mb} MB` : `${formatDigits(mb, 'bn')} MB`;
  }
  return lang === 'en' ? `${kb} KB` : `${formatDigits(kb, 'bn')} KB`;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function canSharePdfViaNavigator(blob: Blob, fileName: string): boolean {
  if (typeof navigator === 'undefined' || !('share' in navigator)) return false;
  const nav = navigator as Navigator & { canShare?: (d: { files?: File[] }) => boolean };
  if (typeof nav.canShare !== 'function') return false;
  try {
    const f = new File([blob], fileName, { type: 'application/pdf' });
    return nav.canShare({ files: [f] });
  } catch {
    return false;
  }
}

export const ReportPdfModal: React.FC<ReportPdfModalProps> = ({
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

  const sortedErrands = useMemo(
    () =>
      [...(data.errands || [])].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
      ),
    [data.errands]
  );

  const errandCategories = useMemo(() => {
    const raw =
      data.errandCategories && data.errandCategories.length > 0
        ? data.errandCategories
        : buildInitialErrandCategories(data.customCategories);
    const unique: typeof raw = [];
    for (const c of raw) {
      if (!hasErrandCategoryConflict(unique, c)) unique.push(c);
    }
    return unique;
  }, [data.errandCategories, data.customCategories]);

  const allExpenseCategories = useMemo(
    () => getAllCategories(data.customCategories, true),
    [data.customCategories]
  );

  const [kind, setKind] = useState<ReportKind>(initialKind);
  const [reportLang, setReportLang] = useState<Language>(uiLang);
  const [includeCharts, setIncludeCharts] = useState(true);
  const [includeNotes, setIncludeNotes] = useState(true);

  const [dailyMode, setDailyMode] = useState<'single' | 'range'>('single');
  const [dailyFrom, setDailyFrom] = useState(todayIso);
  const [dailyTo, setDailyTo] = useState(todayIso);
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState('all');

  const [monthlyKey, setMonthlyKey] = useState(initialMonth || currentMonth);

  const [bazarMode, setBazarMode] = useState<'trip' | 'range' | 'month'>('month');
  const [bazarTripId, setBazarTripId] = useState<string>('');
  const [bazarFrom, setBazarFrom] = useState(getOffsetIsoDate(-30));
  const [bazarTo, setBazarTo] = useState(todayIso);
  const [bazarMonthKey, setBazarMonthKey] = useState(initialMonth || currentMonth);
  const [bazarCatFilter, setBazarCatFilter] = useState('all');

  const [familyMode, setFamilyMode] = useState<'month' | 'range' | 'errand'>('month');
  const [familyScope, setFamilyScope] = useState<'all' | 'bazar' | 'errands'>('all');
  const [familyErrandId, setFamilyErrandId] = useState<string>('');
  const [familyFrom, setFamilyFrom] = useState(getOffsetIsoDate(-30));
  const [familyTo, setFamilyTo] = useState(todayIso);
  const [familyMonthKey, setFamilyMonthKey] = useState(initialMonth || currentMonth);
  const [familyCatFilter, setFamilyCatFilter] = useState('all');

  const [estimatedMonthKey, setEstimatedMonthKey] = useState(initialMonth || currentMonth);
  const [estimatedStatus, setEstimatedStatus] = useState<'all' | 'pending' | 'completed'>('all');

  const [phase, setPhase] = useState<'form' | 'loading' | 'ready' | 'error'>('form');
  const [noDataMessage, setNoDataMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [generatedPdf, setGeneratedPdf] = useState<GeneratedPdfState | null>(null);
  const [lastPayload, setLastPayload] = useState<CompactReportPayload | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [nativeBusy, setNativeBusy] = useState<'share' | 'download' | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const [fallbackTooLarge, setFallbackTooLarge] = useState(false);
  const [copiedFallback, setCopiedFallback] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const revokeCurrentPdf = (curr: GeneratedPdfState | null) => {
    if (curr?.objectUrl) {
      try {
        URL.revokeObjectURL(curr.objectUrl);
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    if (!isOpen) {
      abortRef.current?.abort();
      abortRef.current = null;
      setGeneratedPdf((prev) => {
        revokeCurrentPdf(prev);
        return null;
      });
      return;
    }

    setKind(initialKind);
    setReportLang(data.settings.language);
    setMonthlyKey(initialMonth || currentMonth);
    setBazarMonthKey(initialMonth || currentMonth);
    setFamilyMonthKey(initialMonth || currentMonth);
    setEstimatedMonthKey(initialMonth || currentMonth);
    setEstimatedStatus('all');
    setBazarTripId(sortedTrips[0]?.id || '');
    setBazarMode(sortedTrips.length > 0 && initialKind === 'bazar' ? 'trip' : 'month');
    setFamilyErrandId(sortedErrands[0]?.id || '');
    setFamilyMode('month');
    setFamilyScope('all');
    setFamilyCatFilter('all');
    setPhase('form');
    setNoDataMessage(null);
    setErrorMessage(null);
    setLastPayload(null);
    setSavedNotice(null);
    setNativeBusy(null);
    setFallbackUrl(null);
    setFallbackTooLarge(false);
    setCopiedFallback(false);
    setGeneratedPdf((prev) => {
      revokeCurrentPdf(prev);
      return null;
    });
  }, [isOpen, initialKind, initialMonth, currentMonth, data.settings.language, sortedTrips, sortedErrands]);

  if (!isOpen) return null;

  const resolveServerBaseOrigin = (): string => {
    if (!isNative && typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
      return window.location.origin;
    }
    const configured = getReportPageUrl(data.settings?.reportPageUrl || REPORT_PAGE_URL);
    try {
      return new URL(configured).origin;
    } catch {
      return new URL(REPORT_PAGE_URL).origin;
    }
  };

  const buildOptions = (): ReportOptions => {
    if (kind === 'daily') {
      const opts: DailyReportOptions = {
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
      const opts: MonthlyReportOptions = {
        monthKey: monthlyKey,
        lang: reportLang,
        includeCharts,
        includeNotes,
        categoryFilter: expenseCategoryFilter,
      };
      return opts;
    }
    if (kind === 'estimated') {
      const opts: EstimatedReportOptions = {
        monthKey: estimatedMonthKey,
        lang: reportLang,
        includeCharts,
        includeNotes,
        categoryFilter: expenseCategoryFilter,
        status: estimatedStatus,
      };
      return opts;
    }
    if (kind === 'family') {
      const opts: FamilyReportOptions = {
        mode: familyMode,
        scope: familyScope,
        errandId: familyErrandId || sortedErrands[0]?.id,
        fromDate: familyFrom,
        toDate: familyTo,
        monthKey: familyMonthKey,
        lang: reportLang,
        includeCharts,
        includeNotes,
        categoryFilter: familyCatFilter,
      };
      return opts;
    }
    const opts: BazarReportOptions = {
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

  const handleGeneratePdf = async () => {
    setNoDataMessage(null);
    setErrorMessage(null);
    setSavedNotice(null);
    setFallbackUrl(null);
    setFallbackTooLarge(false);

    const payload = buildCompactReportPayload(data, kind, buildOptions());
    if (!payload) {
      setNoDataMessage(
        isUiEn
          ? 'No matching records found for the selected period or filter.'
          : 'নির্বাচিত সময় বা ক্যাটাগরিতে কোনো তথ্য পাওয়া যায়নি।'
      );
      return;
    }

    const built = buildReportDocumentFromPayload(payload);
    if (!built.hasData || !built.bodyHtml) {
      setNoDataMessage(
        isUiEn
          ? 'No matching records found for the selected period or filter.'
          : 'নির্বাচিত সময় বা ক্যাটাগরিতে কোনো তথ্য পাওয়া যায়নি।'
      );
      return;
    }

    setLastPayload(payload);
    setGeneratedPdf((prev) => {
      revokeCurrentPdf(prev);
      return null;
    });
    setPhase('loading');

    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 45_000);

    try {
      const endpoint = isNative
        ? `${resolveServerBaseOrigin()}/api/report-pdf`
        : '/api/report-pdf';

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Server returned status ${response.status}`);
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('pdf')) {
        throw new Error('Unexpected response content type');
      }

      const blob = await response.blob();
      if (!blob || blob.size < 100) {
        throw new Error('Empty PDF returned');
      }

      const fileName = sanitizePdfDownloadFilename(built.filenameBase);
      const objectUrl = URL.createObjectURL(blob);

      setGeneratedPdf({
        blob,
        objectUrl,
        fileName,
        title: built.title,
        periodLabel: built.periodLabel,
        sizeBytes: blob.size,
      });
      setPhase('ready');
    } catch {
      setPhase('error');
      setErrorMessage(
        isUiEn
          ? 'Could not generate PDF from the server. Check your internet connection and try again, or open in Chrome to save as PDF.'
          : 'সার্ভার থেকে PDF তৈরি করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন, অথবা Chrome-এ খুলে PDF সেভ করুন।'
      );
    } finally {
      clearTimeout(timeoutId);
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  const handleBrowserSavePdf = () => {
    if (!generatedPdf) return;
    try {
      const a = document.createElement('a');
      a.href = generatedPdf.objectUrl;
      a.download = generatedPdf.fileName;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setSavedNotice(
        isUiEn
          ? `Saved (${generatedPdf.fileName})`
          : `সেভ হয়েছে (${generatedPdf.fileName})`
      );
      onNotify(isUiEn ? 'PDF download started' : 'সেভ হয়েছে');
    } catch {
      onNotify(isUiEn ? 'Could not start PDF download' : 'PDF ডাউনলোড শুরু করা যায়নি');
    }
  };

  const handleBrowserSharePdf = async () => {
    if (!generatedPdf) return;
    try {
      const file = new File([generatedPdf.blob], generatedPdf.fileName, {
        type: 'application/pdf',
      });
      await navigator.share({
        files: [file],
        title: generatedPdf.title,
        text: `${generatedPdf.title} · ${generatedPdf.periodLabel}`,
      });
      setSavedNotice(isUiEn ? 'Shared' : 'শেয়ার সম্পন্ন হয়েছে');
    } catch {
      // User cancelled or share unavailable
    }
  };

  const handleNativeShareOrOpen = async () => {
    if (!generatedPdf || nativeBusy) return;
    const plugins = getNativePlugins();
    if (!plugins?.Filesystem?.writeFile || !plugins?.Filesystem?.getUri || !plugins?.Share?.share) {
      handleBrowserSavePdf();
      return;
    }
    setNativeBusy('share');
    try {
      const base64 = await blobToBase64(generatedPdf.blob);
      await plugins.Filesystem.writeFile({
        path: generatedPdf.fileName,
        data: base64,
        directory: 'CACHE',
      });
      const uriRes = await plugins.Filesystem.getUri({
        path: generatedPdf.fileName,
        directory: 'CACHE',
      });
      await plugins.Share.share({
        title: generatedPdf.title,
        text: `${generatedPdf.title} · ${generatedPdf.periodLabel}`,
        url: uriRes.uri,
        dialogTitle: isUiEn ? 'Share or Open PDF' : 'PDF শেয়ার বা খুলুন',
      });
      setSavedNotice(isUiEn ? 'Opened / Shared' : 'শেয়ার / খোলা হয়েছে');
    } catch {
      onNotify(
        isUiEn
          ? 'Could not share PDF directly. Try saving to Documents.'
          : 'PDF সরাসরি শেয়ার করা যায়নি। ডাউনলোডে সেভ করে দেখুন।'
      );
    } finally {
      setNativeBusy(null);
    }
  };

  const handleNativeSaveToDocuments = async () => {
    if (!generatedPdf || nativeBusy) return;
    const plugins = getNativePlugins();
    if (!plugins?.Filesystem?.writeFile) {
      handleBrowserSavePdf();
      return;
    }
    setNativeBusy('download');
    try {
      const base64 = await blobToBase64(generatedPdf.blob);
      const targetPath = `Hisab/${generatedPdf.fileName}`;
      await plugins.Filesystem.writeFile({
        path: targetPath,
        data: base64,
        directory: 'DOCUMENTS',
        recursive: true,
      });
      const okMsg = isUiEn
        ? `Saved — Documents/${targetPath}`
        : `সেভ হয়েছে — Documents/${targetPath}`;
      setSavedNotice(okMsg);
      onNotify(okMsg);
    } catch {
      onNotify(
        isUiEn
          ? 'Could not write to Documents folder. Use "Share / Open" instead.'
          : 'Documents ফোল্ডারে সেভ করা যায়নি। "শেয়ার / খুলুন" ব্যবহার করুন।'
      );
    } finally {
      setNativeBusy(null);
    }
  };

  const handleOpenChromeFallback = async () => {
    if (!lastPayload) return;
    try {
      const token = await compressPayloadToBase64Url(lastPayload);
      const origin = resolveServerBaseOrigin();
      const basePage = isNative
        ? `${origin}/report-pdf.html`
        : typeof window !== 'undefined'
          ? new URL('./report-pdf.html', window.location.href).href
          : `${origin}/report-pdf.html`;
      const fullUrl = `${basePage}#d=${token}`;
      setFallbackUrl(fullUrl);
      setFallbackTooLarge(fullUrl.length > REPORT_MAX_URL_LENGTH);

      await openReportLinkExternally(fullUrl, isNative);
      onNotify(
        isNative
          ? isUiEn
            ? 'Opened fallback PDF view in Chrome'
            : 'Chrome-এ PDF পেজ খোলা হয়েছে'
          : isUiEn
            ? 'Opened fallback PDF view in new tab'
            : 'নতুন ট্যাবে PDF পেজ খোলা হয়েছে'
      );
    } catch {
      setErrorMessage(
        isUiEn
          ? 'Could not open Chrome automatically. Copy the link below and open it manually.'
          : 'স্বয়ংক্রিয়ভাবে Chrome খোলা যায়নি। নিচের লিংক কপি করে Chrome-এ খুলুন।'
      );
    }
  };

  const handleCopyFallbackUrl = async () => {
    if (!fallbackUrl) return;
    const ok = await copyReportLinkToClipboard(fallbackUrl);
    if (ok) {
      setCopiedFallback(true);
      setTimeout(() => setCopiedFallback(false), 2500);
      onNotify(isUiEn ? 'Link copied' : 'লিংক কপি হয়েছে');
    } else {
      onNotify(isUiEn ? 'Failed to copy link' : 'লিংক কপি করা যায়নি');
    }
  };

  const handleBackToForm = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setGeneratedPdf((prev) => {
      revokeCurrentPdf(prev);
      return null;
    });
    setPhase('form');
    setErrorMessage(null);
    setSavedNotice(null);
    setFallbackUrl(null);
  };

  const switchKind = (nextKind: ReportKind) => {
    setKind(nextKind);
    setNoDataMessage(null);
    if (nextKind === 'bazar' && !bazarTripId && sortedTrips[0]) {
      setBazarTripId(sortedTrips[0].id);
    }
    if (nextKind === 'family' && !familyErrandId && sortedErrands[0]) {
      setFamilyErrandId(sortedErrands[0].id);
    }
  };

  const showNavigatorShare =
    !isNative &&
    generatedPdf !== null &&
    canSharePdfViaNavigator(generatedPdf.blob, generatedPdf.fileName);

  return (
    <div
      className="fixed inset-0 z-[72] bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 modal-above-nav"
      role="dialog"
      aria-modal="true"
      aria-label={isUiEn ? 'Create PDF Report' : 'PDF রিপোর্ট তৈরি করুন'}
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#1C1923] rounded-t-[24px] sm:rounded-[20px] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] shadow-2xl flex flex-col max-h-[88dvh] overflow-hidden animate-wallet-in">
        {/* Top Header with visible Close button */}
        <div className="px-4 py-3.5 border-b border-[#ECECF1] dark:border-[#2A2536] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#FDE7F1] dark:bg-[#FF4D94]/15 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-[#E2136E] dark:text-[#FF4D94]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#1F2430] dark:text-[#F1EEF5] truncate">
                {isUiEn ? 'PDF Report' : 'PDF রিপোর্ট'}
              </h2>
              {generatedPdf && (
                <p className="text-[11px] text-[#7A8190] dark:text-slate-400 truncate">
                  {generatedPdf.title} · {generatedPdf.periodLabel}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isUiEn ? 'Close' : 'বন্ধ করুন'}
            className="min-h-[40px] px-3 rounded-xl border border-[#ECECF1] dark:border-[#2A2536] bg-[#F6F6F8] dark:bg-[#121018] flex items-center justify-center gap-1 text-xs font-bold text-[#1F2430] dark:text-[#F1EEF5] hover:bg-[#ECECF1] dark:hover:bg-[#2A2536] shrink-0"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>{isUiEn ? 'Close' : 'বন্ধ করুন'}</span>
          </button>
        </div>

        {/* Report Type Switcher */}
        {phase === 'form' && (
          <div className="px-4 pt-3 shrink-0">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 rounded-[16px] bg-[#ECECF1]/80 dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
              {(
                [
                  { id: 'daily', bn: 'দৈনিক খরচ', en: 'Daily' },
                  { id: 'monthly', bn: 'মাসিক খরচ', en: 'Monthly' },
                  { id: 'bazar', bn: 'বাজারের খরচ', en: 'Bazar' },
                  { id: 'family', bn: 'ফ্যামিলি খরচ', en: 'Family' },
                  { id: 'estimated', bn: 'সম্ভাব্য খরচ', en: 'Estimated' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchKind(tab.id)}
                  className={`min-h-[40px] px-2 rounded-[12px] text-xs font-bold transition-all ${
                    kind === tab.id
                      ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white shadow-xs'
                      : 'text-[#7A8190] dark:text-slate-300 hover:bg-white/60 dark:hover:bg-[#1C1923]'
                  }`}
                >
                  {isUiEn ? tab.en : tab.bn}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
          {phase === 'form' && (
            <>
              <section className="rounded-[16px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] p-3.5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                  <Calendar className="w-4 h-4 text-[#E2136E] dark:text-[#FF4D94]" />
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
                        className={`min-h-[36px] px-3 rounded-[10px] text-xs font-semibold border transition-colors ${
                          dailyMode === 'single' && dailyFrom === todayIso
                            ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-xs'
                            : 'bg-white dark:bg-[#1C1923] border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5]'
                        }`}
                      >
                        {isUiEn ? 'Today' : 'আজ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDailyMode('single');
                          setDailyFrom(getOffsetIsoDate(-1));
                          setNoDataMessage(null);
                        }}
                        className={`min-h-[36px] px-3 rounded-[10px] text-xs font-semibold border transition-colors ${
                          dailyMode === 'single' && dailyFrom === getOffsetIsoDate(-1)
                            ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-xs'
                            : 'bg-white dark:bg-[#1C1923] border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5]'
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
                        className={`min-h-[36px] px-3 rounded-[10px] text-xs font-semibold border transition-colors ${
                          dailyMode === 'range'
                            ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-xs'
                            : 'bg-white dark:bg-[#1C1923] border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5]'
                        }`}
                      >
                        {isUiEn ? 'This Week / Range' : 'এই সপ্তাহ / তারিখ সীমা'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#7A8190] dark:text-slate-400 mb-1">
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
                          className="w-full min-h-[42px] px-3 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                        />
                      </div>
                      {dailyMode === 'range' && (
                        <div>
                          <label className="block text-[11px] font-semibold text-[#7A8190] dark:text-slate-400 mb-1">
                            {isUiEn ? 'To Date' : 'শেষ তারিখ'}
                          </label>
                          <input
                            type="date"
                            value={dailyTo}
                            onChange={(e) => {
                              if (e.target.value) setDailyTo(e.target.value);
                              setNoDataMessage(null);
                            }}
                            className="w-full min-h-[42px] px-3 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {kind === 'monthly' && (
                  <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] rounded-[14px] p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMonthlyKey(getPrevMonthKey(monthlyKey));
                        setNoDataMessage(null);
                      }}
                      aria-label={isUiEn ? 'Previous month' : 'আগের মাস'}
                      className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#1F2430] dark:text-[#F1EEF5] hover:bg-[#FDE7F1]/60 dark:hover:bg-[#FF4D94]/10"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                      {formatBengaliMonthYear(monthlyKey, uiLang)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMonthlyKey(getNextMonthKey(monthlyKey));
                        setNoDataMessage(null);
                      }}
                      aria-label={isUiEn ? 'Next month' : 'পরের মাস'}
                      className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#1F2430] dark:text-[#F1EEF5] hover:bg-[#FDE7F1]/60 dark:hover:bg-[#FF4D94]/10"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}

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
                          className={`min-h-[38px] px-2 rounded-[10px] text-xs font-semibold border transition-colors ${
                            bazarMode === m.id
                              ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-xs'
                              : 'bg-white dark:bg-[#1C1923] border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5]'
                          }`}
                        >
                          {isUiEn ? m.en : m.bn}
                        </button>
                      ))}
                    </div>

                    {bazarMode === 'trip' && (
                      <div>
                        {sortedTrips.length === 0 ? (
                          <p className="text-xs text-amber-800 dark:text-amber-300 bg-[#F5A524]/15 rounded-[12px] p-3">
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
                            className="w-full min-h-[42px] px-3 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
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
                      <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] rounded-[14px] p-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setBazarMonthKey(getPrevMonthKey(bazarMonthKey));
                            setNoDataMessage(null);
                          }}
                          className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#1F2430] dark:text-[#F1EEF5] hover:bg-[#FDE7F1]/60 dark:hover:bg-[#FF4D94]/10"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                          {formatBengaliMonthYear(bazarMonthKey, uiLang)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setBazarMonthKey(getNextMonthKey(bazarMonthKey));
                            setNoDataMessage(null);
                          }}
                          className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#1F2430] dark:text-[#F1EEF5] hover:bg-[#FDE7F1]/60 dark:hover:bg-[#FF4D94]/10"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {bazarMode === 'range' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#7A8190] dark:text-slate-400 mb-1">
                            {isUiEn ? 'From Date' : 'শুরুর তারিখ'}
                          </label>
                          <input
                            type="date"
                            value={bazarFrom}
                            onChange={(e) => {
                              if (e.target.value) setBazarFrom(e.target.value);
                              setNoDataMessage(null);
                            }}
                            className="w-full min-h-[42px] px-3 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#7A8190] dark:text-slate-400 mb-1">
                            {isUiEn ? 'To Date' : 'শেষ তারিখ'}
                          </label>
                          <input
                            type="date"
                            value={bazarTo}
                            onChange={(e) => {
                              if (e.target.value) setBazarTo(e.target.value);
                              setNoDataMessage(null);
                            }}
                            className="w-full min-h-[42px] px-3 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {kind === 'family' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'month', bn: 'মাসিক', en: 'Month' },
                          { id: 'range', bn: 'তারিখ সীমা', en: 'Range' },
                          { id: 'errand', bn: 'নির্দিষ্ট কাজ', en: 'Single Errand' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setFamilyMode(m.id);
                            setNoDataMessage(null);
                          }}
                          className={`min-h-[38px] px-2 rounded-[10px] text-xs font-semibold border transition-colors ${
                            familyMode === m.id
                              ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-xs'
                              : 'bg-white dark:bg-[#1C1923] border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5]'
                          }`}
                        >
                          {isUiEn ? m.en : m.bn}
                        </button>
                      ))}
                    </div>

                    {familyMode !== 'errand' && (
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'all', bn: 'বাজার + কাজ', en: 'All Family' },
                            { id: 'bazar', bn: 'শুধু বাজার', en: 'Bazar Only' },
                            { id: 'errands', bn: 'শুধু কাজ', en: 'Errands Only' },
                          ] as const
                        ).map((sc) => (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => {
                              setFamilyScope(sc.id);
                              setNoDataMessage(null);
                            }}
                            className={`min-h-[36px] px-2 rounded-[10px] text-[11px] font-semibold border transition-colors ${
                              familyScope === sc.id
                                ? 'border-[#E2136E] bg-[#FDE7F1] dark:bg-[#FF4D94]/15 text-[#E2136E] dark:text-[#FF4D94]'
                                : 'bg-white dark:bg-[#1C1923] border-[#ECECF1] dark:border-[#2A2536] text-[#7A8190] dark:text-slate-400'
                            }`}
                          >
                            {isUiEn ? sc.en : sc.bn}
                          </button>
                        ))}
                      </div>
                    )}

                    {familyMode === 'errand' && (
                      <div>
                        {sortedErrands.length === 0 ? (
                          <p className="text-xs text-amber-800 dark:text-amber-300 bg-[#F5A524]/15 rounded-[12px] p-3">
                            {isUiEn
                              ? 'No family errands found yet. Add an errand in Family → Errands first.'
                              : 'এখনো কোনো ফ্যামিলি কাজ যোগ করা হয়নি। ফ্যামিলি → কাজ ট্যাব থেকে যোগ করুন।'}
                          </p>
                        ) : (
                          <select
                            value={familyErrandId || sortedErrands[0]?.id || ''}
                            onChange={(e) => {
                              setFamilyErrandId(e.target.value);
                              setNoDataMessage(null);
                            }}
                            className="w-full min-h-[42px] px-3 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                          >
                            {sortedErrands.map((err) => {
                              const tot = err.lines.reduce((s, l) => s + l.amount, 0);
                              return (
                                <option key={err.id} value={err.id}>
                                  {err.title} · {formatBengaliDate(err.date, false, uiLang)} ·{' '}
                                  {formatTaka(tot, { lang: uiLang })}
                                </option>
                              );
                            })}
                          </select>
                        )}
                      </div>
                    )}

                    {familyMode === 'month' && (
                      <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] rounded-[14px] p-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setFamilyMonthKey(getPrevMonthKey(familyMonthKey));
                            setNoDataMessage(null);
                          }}
                          className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#1F2430] dark:text-[#F1EEF5] hover:bg-[#FDE7F1]/60 dark:hover:bg-[#FF4D94]/10"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                          {formatBengaliMonthYear(familyMonthKey, uiLang)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setFamilyMonthKey(getNextMonthKey(familyMonthKey));
                            setNoDataMessage(null);
                          }}
                          className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#1F2430] dark:text-[#F1EEF5] hover:bg-[#FDE7F1]/60 dark:hover:bg-[#FF4D94]/10"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {familyMode === 'range' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#7A8190] dark:text-slate-400 mb-1">
                            {isUiEn ? 'From Date' : 'শুরুর তারিখ'}
                          </label>
                          <input
                            type="date"
                            value={familyFrom}
                            onChange={(e) => {
                              if (e.target.value) setFamilyFrom(e.target.value);
                              setNoDataMessage(null);
                            }}
                            className="w-full min-h-[42px] px-3 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#7A8190] dark:text-slate-400 mb-1">
                            {isUiEn ? 'To Date' : 'শেষ তারিখ'}
                          </label>
                          <input
                            type="date"
                            value={familyTo}
                            onChange={(e) => {
                              if (e.target.value) setFamilyTo(e.target.value);
                              setNoDataMessage(null);
                            }}
                            className="w-full min-h-[42px] px-3 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {kind === 'estimated' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEstimatedMonthKey(currentMonth);
                          setNoDataMessage(null);
                        }}
                        className={`min-h-[36px] px-3 rounded-[10px] text-xs font-semibold border transition-colors ${
                          estimatedMonthKey === currentMonth
                            ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-xs'
                            : 'bg-white dark:bg-[#1C1923] border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5]'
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
                        className={`min-h-[36px] px-3 rounded-[10px] text-xs font-semibold border transition-colors ${
                          estimatedMonthKey === getNextMonthKey(currentMonth)
                            ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-xs'
                            : 'bg-white dark:bg-[#1C1923] border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5]'
                        }`}
                      >
                        {isUiEn ? 'Next Month' : 'আগামী মাস'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] rounded-[14px] p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEstimatedMonthKey(getPrevMonthKey(estimatedMonthKey));
                          setNoDataMessage(null);
                        }}
                        aria-label={isUiEn ? 'Previous month' : 'আগের মাস'}
                        className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#1F2430] dark:text-[#F1EEF5] hover:bg-[#FDE7F1]/60 dark:hover:bg-[#FF4D94]/10"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                        {formatBengaliMonthYear(estimatedMonthKey, uiLang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEstimatedMonthKey(getNextMonthKey(estimatedMonthKey));
                          setNoDataMessage(null);
                        }}
                        aria-label={isUiEn ? 'Next month' : 'পরের মাস'}
                        className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#1F2430] dark:text-[#F1EEF5] hover:bg-[#FDE7F1]/60 dark:hover:bg-[#FF4D94]/10"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'all', bn: 'সব আইটেম', en: 'All Items' },
                          { id: 'pending', bn: 'শুধু বাকি', en: 'Pending' },
                          { id: 'completed', bn: 'হয়ে যাওয়া', en: 'Done Only' },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setEstimatedStatus(st.id);
                            setNoDataMessage(null);
                          }}
                          className={`min-h-[38px] px-1.5 rounded-[10px] text-[11px] font-semibold border transition-colors ${
                            estimatedStatus === st.id
                              ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-xs'
                              : 'bg-white dark:bg-[#1C1923] border-[#ECECF1] dark:border-[#2A2536] text-[#1F2430] dark:text-[#F1EEF5]'
                          }`}
                        >
                          {isUiEn ? st.en : st.bn}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section className="rounded-[16px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] p-3.5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                  <SlidersHorizontal className="w-4 h-4 text-[#E2136E] dark:text-[#FF4D94]" />
                  <span>{isUiEn ? 'Report Options' : 'রিপোর্ট অপশন'}</span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                    {isUiEn ? 'Report Language' : 'রিপোর্টের ভাষা'}
                  </span>
                  <div className="grid grid-cols-2 gap-1 bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] rounded-[12px] p-1">
                    <button
                      type="button"
                      onClick={() => setReportLang('bn')}
                      className={`min-h-[34px] px-3 rounded-[9px] text-xs font-bold transition-colors ${
                        reportLang === 'bn'
                          ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white shadow-xs'
                          : 'text-[#7A8190] dark:text-slate-300'
                      }`}
                    >
                      বাংলা
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportLang('en')}
                      className={`min-h-[34px] px-3 rounded-[9px] text-xs font-bold transition-colors ${
                        reportLang === 'en'
                          ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white shadow-xs'
                          : 'text-[#7A8190] dark:text-slate-300'
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                    {isUiEn ? 'Category Filter' : 'ক্যাটাগরি ফিল্টার'}
                  </label>
                  {kind === 'bazar' ? (
                    <select
                      value={bazarCatFilter}
                      onChange={(e) => {
                        setBazarCatFilter(e.target.value);
                        setNoDataMessage(null);
                      }}
                      className="w-full min-h-[42px] px-3 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                    >
                      <option value="all">{isUiEn ? 'All Categories' : 'সব ক্যাটাগরি'}</option>
                      {bazarCatalog.l1.map((l1) => (
                        <option key={l1.id} value={l1.id}>
                          {getBazarNodeName(l1, uiLang)}
                        </option>
                      ))}
                    </select>
                  ) : kind === 'family' ? (
                    <select
                      value={familyCatFilter}
                      onChange={(e) => {
                        setFamilyCatFilter(e.target.value);
                        setNoDataMessage(null);
                      }}
                      className="w-full min-h-[42px] px-3 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                    >
                      <option value="all">{isUiEn ? 'All Categories' : 'সব ক্যাটাগরি'}</option>
                      <optgroup label={isUiEn ? 'Family Errand Categories' : 'ফ্যামিলি কাজের ক্যাটাগরি'}>
                        {errandCategories.map((ec) => (
                          <option key={ec.id} value={`errand:${ec.id}`}>
                            {ec.emoji} {isUiEn ? ec.nameEn : ec.nameBn}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label={isUiEn ? 'Bazar Categories' : 'বাজারের ক্যাটাগরি'}>
                        {bazarCatalog.l1.map((l1) => (
                          <option key={l1.id} value={`bazar:${l1.id}`}>
                            {getBazarNodeName(l1, uiLang)}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  ) : (
                    <select
                      value={expenseCategoryFilter}
                      onChange={(e) => {
                        setExpenseCategoryFilter(e.target.value);
                        setNoDataMessage(null);
                      }}
                      className="w-full min-h-[42px] px-3 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-sm text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] cursor-pointer">
                    <span className="text-xs font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                      {isUiEn ? 'Include Charts' : 'চার্ট যোগ করুন'}
                    </span>
                    <input
                      type="checkbox"
                      checked={includeCharts}
                      onChange={(e) => setIncludeCharts(e.target.checked)}
                      className="w-4 h-4 accent-[#E2136E]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-[12px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] cursor-pointer">
                    <span className="text-xs font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                      {isUiEn ? 'Include Notes' : 'নোট দেখান'}
                    </span>
                    <input
                      type="checkbox"
                      checked={includeNotes}
                      onChange={(e) => setIncludeNotes(e.target.checked)}
                      className="w-4 h-4 accent-[#E2136E]"
                    />
                  </label>
                </div>
              </section>

              {noDataMessage && (
                <div className="rounded-[14px] bg-[#F5A524]/15 border border-[#F5A524]/30 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  {noDataMessage}
                </div>
              )}
            </>
          )}

          {phase === 'loading' && (
            <div className="py-10 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-[#FDE7F1] dark:bg-[#FF4D94]/15 flex items-center justify-center">
                <Loader2 className="w-7 h-7 text-[#E2136E] dark:text-[#FF4D94] animate-spin" />
              </div>
              <p className="text-base font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                {isUiEn ? 'Creating PDF...' : 'PDF তৈরি হচ্ছে...'}
              </p>
              <p className="text-xs text-[#7A8190] dark:text-slate-400 max-w-xs">
                {isUiEn
                  ? 'Rendering crisp A4 layout with Noto Sans Bengali fonts on the server.'
                  : 'বাংলা ফন্ট ও সুন্দর A4 লেআউটে PDF তৈরি করা হচ্ছে।'}
              </p>
            </div>
          )}

          {phase === 'ready' && generatedPdf && (
            <div className="space-y-3.5">
              <button
                type="button"
                onClick={handleBackToForm}
                className="min-h-[36px] px-3 rounded-[12px] wallet-btn-secondary text-xs font-semibold"
              >
                ← {isUiEn ? 'Back / Change Options' : 'ফিরে যান / বিকল্প বদলান'}
              </button>

              <div className="rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-[14px] bg-[#1FA971]/15 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5 text-[#1FA971] dark:text-[#34D399]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#1FA971] dark:text-[#34D399]">
                      {isUiEn ? 'PDF Ready' : 'PDF তৈরি হয়েছে'}
                    </p>
                    <p className="text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5] break-all mt-0.5">
                      {generatedPdf.fileName}
                    </p>
                    <p className="text-xs text-[#7A8190] dark:text-slate-400 mt-0.5">
                      {generatedPdf.title} · {generatedPdf.periodLabel} ·{' '}
                      {formatBytesLabel(generatedPdf.sizeBytes, uiLang)}
                    </p>
                  </div>
                </div>

                {savedNotice && (
                  <div className="rounded-[12px] bg-[#1FA971]/12 border border-[#1FA971]/30 px-3 py-2 text-xs font-bold text-[#1FA971] dark:text-[#34D399]">
                    {savedNotice}
                  </div>
                )}

                {isNative ? (
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleNativeShareOrOpen()}
                      disabled={nativeBusy !== null}
                      className="w-full min-h-[48px] px-4 rounded-[14px] wallet-btn-primary text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Share2 className="w-4 h-4 shrink-0" />
                      <span>
                        {nativeBusy === 'share'
                          ? isUiEn
                            ? 'Opening...'
                            : 'খোলা হচ্ছে...'
                          : isUiEn
                            ? 'Share / Open'
                            : 'শেয়ার / খুলুন'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleNativeSaveToDocuments()}
                      disabled={nativeBusy !== null}
                      className="w-full min-h-[46px] px-4 rounded-[14px] wallet-btn-secondary text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <FolderDown className="w-4 h-4 shrink-0 text-[#E2136E] dark:text-[#FF4D94]" />
                      <span>
                        {nativeBusy === 'download'
                          ? isUiEn
                            ? 'Saving...'
                            : 'সেভ হচ্ছে...'
                          : isUiEn
                            ? 'Save to Downloads / Documents'
                            : 'ডাউনলোডে সেভ করুন'}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={handleBrowserSavePdf}
                      className="w-full min-h-[48px] px-4 rounded-[14px] wallet-btn-primary text-sm font-bold flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>{isUiEn ? 'Save PDF' : 'PDF সেভ করুন'}</span>
                    </button>
                    {showNavigatorShare && (
                      <button
                        type="button"
                        onClick={() => void handleBrowserSharePdf()}
                        className="w-full min-h-[46px] px-4 rounded-[14px] wallet-btn-secondary text-sm font-bold flex items-center justify-center gap-2"
                      >
                        <Share2 className="w-4 h-4 shrink-0 text-[#E2136E] dark:text-[#FF4D94]" />
                        <span>{isUiEn ? 'Share' : 'শেয়ার করুন'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {phase === 'error' && (
            <div className="space-y-3.5">
              <button
                type="button"
                onClick={handleBackToForm}
                className="min-h-[36px] px-3 rounded-[12px] wallet-btn-secondary text-xs font-semibold"
              >
                ← {isUiEn ? 'Back / Change Options' : 'ফিরে যান / বিকল্প বদলান'}
              </button>

              <div className="rounded-[18px] bg-[#E8590C]/10 border border-[#E8590C]/30 p-4 space-y-2.5">
                <div className="flex items-start gap-2.5 text-sm font-bold text-[#E8590C] dark:text-[#FB923C]">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => void handleGeneratePdf()}
                  className="w-full min-h-[48px] px-4 rounded-[14px] wallet-btn-primary text-sm font-bold flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>{isUiEn ? 'Try Again' : 'আবার চেষ্টা করুন'}</span>
                </button>

                {lastPayload && (
                  <button
                    type="button"
                    onClick={() => void handleOpenChromeFallback()}
                    className="w-full min-h-[46px] px-4 rounded-[14px] wallet-btn-secondary text-xs sm:text-sm font-bold flex items-center justify-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0 text-[#E2136E] dark:text-[#FF4D94]" />
                    <span>
                      {isUiEn ? 'Open in Chrome to Save PDF' : 'Chrome-এ খুলে PDF সেভ করুন'}
                    </span>
                  </button>
                )}

                {fallbackUrl && (
                  <div className="space-y-2 pt-1">
                    {fallbackTooLarge && (
                      <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        {isUiEn
                          ? 'Notice: Very large report link; if Chrome truncates it, filter to a shorter range.'
                          : 'লিংকটি বড় — প্রয়োজনে সময়কাল ছোট করে আবার চেষ্টা করুন।'}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyFallbackUrl()}
                      className="w-full min-h-[42px] px-3 rounded-[12px] border border-[#ECECF1] dark:border-[#2A2536] bg-[#F6F6F8] dark:bg-[#121018] text-xs font-bold text-[#1F2430] dark:text-[#F1EEF5] flex items-center justify-center gap-1.5"
                    >
                      {copiedFallback ? (
                        <Check className="w-3.5 h-3.5 text-[#1FA971]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedFallback
                          ? isUiEn
                            ? 'Copied'
                            : 'কপি হয়েছে'
                          : isUiEn
                            ? 'Copy Fallback Link'
                            : 'ফলব্যাক লিংক কপি করুন'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer CTA */}
        <div className="px-4 py-3 border-t border-[#ECECF1] dark:border-[#2A2536] bg-[#F6F6F8] dark:bg-[#121018] shrink-0">
          {phase === 'form' ? (
            <button
              type="button"
              onClick={() => void handleGeneratePdf()}
              disabled={
                (kind === 'bazar' && bazarMode === 'trip' && sortedTrips.length === 0) ||
                (kind === 'family' && familyMode === 'errand' && sortedErrands.length === 0)
              }
              className="w-full min-h-[48px] px-4 rounded-[14px] wallet-btn-primary text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>{isUiEn ? 'Create PDF' : 'PDF তৈরি করুন'}</span>
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleBackToForm}
                className="min-h-[42px] px-3 rounded-[12px] wallet-btn-secondary text-xs font-bold"
              >
                ← {isUiEn ? 'Back' : 'ফিরে যান'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 rounded-[12px] wallet-btn-secondary text-xs font-bold"
              >
                ✕ {isUiEn ? 'Close' : 'বন্ধ করুন'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
