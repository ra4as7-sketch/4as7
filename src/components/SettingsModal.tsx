import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Database,
  Download,
  ExternalLink,
  FolderPlus,
  Globe,
  Languages,
  Lock,
  Moon,
  PieChart,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  runDataConsistencyCheck,
  ConsistencyCheckResult,
} from '../utils/balanceCarryForward';
import { runSettleControllerSelfTest } from '../utils/settleController';
import { REPORT_PAGE_URL, normalizeReportPageUrl } from '../config/reportViewer';
import { openReportLinkExternally } from '../utils/reportLinkOpener';
import { isNativeCapacitor } from '../utils/notifications';
import {
  CashAccountId,
  CategoryGroupId,
  HisabData,
  Language,
  ReminderSettings,
} from '../types';
import { validateBackupJson } from '../storage/db';
import {
  CASH_ACCOUNTS,
  formatDigits,
  getAccountLabel,
  hashPin,
  parseNumericInput,
  toEnglishDigits,
} from '../utils/bengali';
import { CATEGORY_GROUPS } from '../utils/categories';
import { deliverFileOrFallback } from '../utils/exports';
import {
  requestNotificationPermission,
  sendTestNotification,
} from '../utils/notifications';
import { CategoryIcon } from './CategoryIcon';
import { PWAInstallButton } from './PWAComponents';

interface SettingsContentProps {
  data: HisabData;
  onToggleTheme: () => void;
  onToggleCountExpensesInBudget: () => void;
  onToggleBudgetCarryForward?: () => void;
  onChangeLanguage: (lang: Language) => void;

  onUpdatePin: (enabled: boolean, pinHash: string) => void;
  onUpdateLowBalanceSettings: (
    total: number,
    byAccount: Partial<Record<CashAccountId, number>>
  ) => void;
  onUpdateReminderSettings: (reminders: ReminderSettings) => void;
  onUpdateReportPageUrl: (url: string) => void;
  onCreateCustomCategory: (input: {
    nameBn: string;
    nameEn: string;
    groupId: CategoryGroupId;
  }) => string;
  onDeleteCustomCategory: (id: string) => void;
  onRestoreData: (newData: HisabData) => void;
  onLoadSampleData: () => void;
  onResetAllData: () => void;
  onRepairData?: () => void;
  onUndoDataRepair?: () => void;
  hasRepairBackup?: boolean;
  lastRepairResult?: any;
  onNotify: (msg: string) => void;
  onBackupExported?: () => void;
  onClose?: () => void;
}

interface SettingsModalProps extends SettingsContentProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsView: React.FC<SettingsContentProps> = ({
  onClose,
  data,
  onToggleTheme,
  onToggleCountExpensesInBudget,
  onToggleBudgetCarryForward,
  onChangeLanguage,
  onUpdatePin,
  onUpdateLowBalanceSettings,
  onUpdateReminderSettings,
  onUpdateReportPageUrl,
  onCreateCustomCategory,
  onDeleteCustomCategory,
  onRestoreData,
  onLoadSampleData,
  onResetAllData,
  onRepairData,
  onUndoDataRepair,
  hasRepairBackup,
  lastRepairResult,
  onNotify,
  onBackupExported,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinMode, setPinMode] = useState<'idle' | 'setup'>('idle');
  const [pinError, setPinError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmSample, setConfirmSample] = useState(false);

  // Consistency check
  const [consistencyResult, setConsistencyResult] = useState<ConsistencyCheckResult | null>(null);
  const [checkingConsistency, setCheckingConsistency] = useState(false);

  // Low balance alert inputs
  const [lowTotalStr, setLowTotalStr] = useState('');
  const [lowAccStrs, setLowAccStrs] = useState<Record<CashAccountId, string>>({
    bkash: '',
    bank: '',
    cash: '',
  });

  // Custom category inline form
  const [catNameBn, setCatNameBn] = useState('');
  const [catNameEn, setCatNameEn] = useState('');
  const [catGroupId, setCatGroupId] = useState<CategoryGroupId>('others');
  const [catError, setCatError] = useState('');

  // Report viewer link input
  const [reportUrlInput, setReportUrlInput] = useState(
    data.settings.reportPageUrl || REPORT_PAGE_URL
  );

  const [selfTestResult, setSelfTestResult] = useState<{
    allPassed: boolean;
    results: { entryPoint: string; labelBn: string; labelEn: string; ok: boolean; stepsTrace: string[]; finalStep: string }[];
  } | null>(null);


  useEffect(() => {
    setLowTotalStr(data.settings.lowBalanceTotal > 0 ? String(data.settings.lowBalanceTotal) : '');
    setLowAccStrs({
      bkash: (data.settings.lowBalanceByAccount?.bkash || 0) > 0 ? String(data.settings.lowBalanceByAccount.bkash) : '',
      bank: (data.settings.lowBalanceByAccount?.bank || 0) > 0 ? String(data.settings.lowBalanceByAccount.bank) : '',
      cash: (data.settings.lowBalanceByAccount?.cash || 0) > 0 ? String(data.settings.lowBalanceByAccount.cash) : '',
    });
    setCatError('');
    setReportUrlInput(data.settings.reportPageUrl || REPORT_PAGE_URL);
  }, [data.settings.lowBalanceTotal, data.settings.lowBalanceByAccount, data.settings.reportPageUrl]);

  const isDark = data.settings.theme === 'dark';
  const lang = data.settings.language;
  const isEn = lang === 'en';
  const reminders = data.settings.reminders || {
    upcomingEnabled: true,
    debtDueEnabled: true,
    dailyEnabled: false,
    dailyTime: '21:00',
    lowBalanceEnabled: true,
  };

  const handleExport = async () => {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const filename = `hisab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const res = await deliverFileOrFallback(blob, filename, json);
    if (res === 'shared') {
      onBackupExported?.();
      onNotify(isEn ? 'Backup file shared/saved' : 'ব্যাকআপ ফাইল শেয়ার/সংরক্ষিত হয়েছে');
    } else if (res === 'copied') {
      onBackupExported?.();
      onNotify(isEn ? 'Backup JSON copied to clipboard' : 'ব্যাকআপ ডাটা ক্লিপবোর্ডে কপি হয়েছে');
    } else if (res === 'downloaded') {
      onBackupExported?.();
      onNotify(isEn ? 'Backup file downloaded' : 'ব্যাকআপ ফাইল ডাউনলোড হয়েছে');
    } else {
      onNotify(isEn ? 'Backup export failed' : 'ব্যাকআপ এক্সপোর্ট ব্যর্থ হয়েছে');
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const validated = validateBackupJson(content);
      if (!validated) {
        onNotify(isEn ? 'Invalid Hisab backup file' : 'সঠিক হিসাব ব্যাকআপ ফাইল নয়');
        return;
      }
      onRestoreData(validated);
      onNotify(isEn ? 'Data restored from backup' : 'ব্যাকআপ থেকে ডাটা রিস্টোর হয়েছে');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    const eng = toEnglishDigits(pinInput).replace(/\D/g, '');
    if (eng.length !== 4) {
      setPinError(isEn ? 'Enter a 4-digit PIN' : 'ঠিক ৪ সংখ্যার পিন দিন');
      return;
    }
    onUpdatePin(true, hashPin(eng));
    setPinInput('');
    setPinError('');
    setPinMode('idle');
    onNotify(isEn ? 'PIN lock enabled' : 'পিন লক চালু হয়েছে');
  };

  const handleSaveLowBalance = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTotal = lowTotalStr.trim() ? parseNumericInput(lowTotalStr) : 0;
    const byAcc: Partial<Record<CashAccountId, number>> = {};
    for (const acc of CASH_ACCOUNTS) {
      const raw = lowAccStrs[acc].trim();
      const val = raw ? parseNumericInput(raw) : 0;
      if (Number.isFinite(val) && val > 0) {
        byAcc[acc] = Math.round(val);
      }
    }
    onUpdateLowBalanceSettings(
      Number.isFinite(parsedTotal) && parsedTotal > 0 ? Math.round(parsedTotal) : 0,
      byAcc
    );
    onNotify(isEn ? 'Low balance alert thresholds saved' : 'কম ব্যালেন্স সতর্কতার সীমা সংরক্ষিত হয়েছে');
  };

  const toggleReminder = async (key: keyof ReminderSettings) => {
    if (key === 'dailyTime') return;
    const nextVal = !reminders[key];
    if (nextVal) {
      await requestNotificationPermission();
    }
    onUpdateReminderSettings({
      ...reminders,
      [key]: nextVal,
    });
  };

  const handleSaveReportUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeReportPageUrl(reportUrlInput);
    onUpdateReportPageUrl(cleaned);
    setReportUrlInput(cleaned);
    onNotify(isEn ? 'Report link address saved' : 'রিপোর্ট লিংক ঠিকানা সংরক্ষিত হয়েছে');
  };

  const handleResetDefaultReportUrl = () => {
    onUpdateReportPageUrl(REPORT_PAGE_URL);
    setReportUrlInput(REPORT_PAGE_URL);
    onNotify(
      isEn
        ? 'Report link reset to default address'
        : 'রিপোর্ট লিংক ডিফল্ট ঠিকানায় ফিরিয়ে আনা হয়েছে'
    );
  };

  const handleTestReportUrl = async () => {
    const targetUrl = normalizeReportPageUrl(reportUrlInput);
    try {
      await openReportLinkExternally(targetUrl, isNativeCapacitor());
      onNotify(
        isEn
          ? 'Opening report link in Chrome...'
          : 'Chrome-এ টেস্ট লিংক খোলা হচ্ছে...'
      );
    } catch {
      onNotify(
        isEn
          ? 'Could not open Chrome automatically'
          : 'স্বয়ংক্রিয়ভাবে Chrome খোলা যায়নি'
      );
    }
  };

  const handleAddCustomCat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catNameBn.trim() && !catNameEn.trim()) {
      setCatError(isEn ? 'Enter a category name' : 'ক্যাটাগরির নাম লিখুন');
      return;
    }
    onCreateCustomCategory({
      nameBn: catNameBn.trim() || catNameEn.trim(),
      nameEn: catNameEn.trim() || catNameBn.trim(),
      groupId: catGroupId,
    });
    setCatNameBn('');
    setCatNameEn('');
    setCatError('');
    onNotify(isEn ? 'Custom category added' : 'কাস্টম ক্যাটাগরি যোগ হয়েছে');
  };

  return (
    <div className={onClose ? 'space-y-4' : 'space-y-4 max-w-2xl mx-auto'}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          {isEn ? 'Settings & Security' : 'সেটিংস ও নিরাপত্তা'}
        </h2>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="space-y-4">
          {/* Language Option */}
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#FDE7F1] dark:bg-[#E2136E]/15 flex items-center justify-center shrink-0">
                <Languages className="w-4 h-4 text-[#E2136E] dark:text-[#FF4D94]" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                  {isEn ? 'Language / ভাষা' : 'ভাষা / Language'}
                </p>
                <p className="text-xs text-[#7A8190] dark:text-slate-400">
                  {isEn ? 'Switch between Bengali & English' : 'বাংলা ও ইংরেজি পরিবর্তন করুন'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] shrink-0">
              <button
                type="button"
                onClick={() => onChangeLanguage('bn')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition-colors ${
                  lang === 'bn'
                    ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white'
                    : 'text-[#7A8190] dark:text-slate-300 hover:bg-[#FDE7F1]/50 dark:hover:bg-white/5'
                }`}
              >
                বাং
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition-colors ${
                  lang === 'en'
                    ? 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white'
                    : 'text-[#7A8190] dark:text-slate-300 hover:bg-[#FDE7F1]/50 dark:hover:bg-white/5'
                }`}
              >
                EN
              </button>
            </div>
          </div>

          {/* Dark Mode */}
          <div className="flex items-center justify-between p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#FDE7F1] dark:bg-[#E2136E]/15 flex items-center justify-center shrink-0">
                {isDark ? (
                  <Moon className="w-4 h-4 text-[#FF4D94]" />
                ) : (
                  <Sun className="w-4 h-4 text-[#F5A524]" />
                )}
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isEn ? 'Dark Mode' : 'ডার্ক মোড'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isDark
                    ? isEn
                      ? 'Dark theme enabled'
                      : 'রাতের আরামদায়ক অন্ধকার থিম চালু'
                    : isEn
                      ? 'Clean light theme enabled'
                      : 'পরিষ্কার দিনের থিম চালু'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isDark}
              onClick={onToggleTheme}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold transition-colors ${
                isDark
                  ? 'bg-[#E2136E] text-white'
                  : 'bg-slate-200 text-[#1F2430] hover:bg-slate-300'
              }`}
            >
              {isDark ? (isEn ? 'On' : 'চালু') : isEn ? 'Off' : 'বন্ধ'}
            </button>
          </div>

          {/* Count All Expenses in Budget Toggle */}
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#FDE7F1] dark:bg-[#E2136E]/15 flex items-center justify-center shrink-0">
                <PieChart className="w-4 h-4 text-[#E2136E] dark:text-[#FF4D94]" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                  {isEn ? 'Count all expenses in budget' : 'সব খরচ বাজেটে ধরুন'}
                </p>
                <p className="text-xs text-[#7A8190] dark:text-slate-400">
                  {data.settings.countExpensesInBudget
                    ? isEn
                      ? 'On: every daily expense counts in the monthly budget'
                      : 'চালু: এই মাসের সব দৈনিক খরচই বাজেটে ধরা হচ্ছে'
                    : isEn
                      ? 'Off: only ticked estimated expenses count in the monthly budget'
                      : 'বন্ধ: শুধু টিক দেওয়া সম্ভাব্য খরচই বাজেটে ধরা হচ্ছে'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={data.settings.countExpensesInBudget}
              onClick={onToggleCountExpensesInBudget}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                data.settings.countExpensesInBudget
                  ? 'bg-[#E2136E] text-white'
                  : 'bg-slate-200 dark:bg-[#2A2536] text-[#1F2430] dark:text-slate-200 hover:bg-slate-300'
              }`}
            >
              {data.settings.countExpensesInBudget
                ? isEn
                  ? 'On'
                  : 'চালু'
                : isEn
                  ? 'Off'
                  : 'বন্ধ'}
            </button>
          </div>

          {/* Budget Carry Forward Toggle */}
          <div className="p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#1FA971]/10 flex items-center justify-center shrink-0">
                <RotateCcw className="w-4 h-4 text-[#1FA971] dark:text-[#34D399]" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                  {isEn ? 'Carry Forward Leftover Budget' : 'বাকি বাজেট পরের মাসে যোগ করুন'}
                </p>
                <p className="text-xs text-[#7A8190] dark:text-slate-400">
                  {data.settings.budgetCarryForward
                    ? isEn
                      ? 'On: Unspent budget automatically rolls over to the next month'
                      : 'চালু: চলতি মাসের অবশিষ্টাংশ পরবর্তী মাসের বাজেটে যোগ হবে'
                    : isEn
                      ? 'Off: Each month starts with its own clean budget (default)'
                      : 'বন্ধ: প্রতি মাসের বাজেট আলাদা থাকে (ডিফল্ট)'}
                </p>
              </div>
            </div>
            {onToggleBudgetCarryForward && (
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(data.settings.budgetCarryForward)}
                onClick={onToggleBudgetCarryForward}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                  data.settings.budgetCarryForward
                    ? 'bg-[#1FA971] text-white'
                    : 'bg-slate-200 dark:bg-[#2A2536] text-[#1F2430] dark:text-slate-200 hover:bg-slate-300'
                }`}
              >
                {data.settings.budgetCarryForward
                  ? isEn
                    ? 'On'
                    : 'চালু'
                  : isEn
                    ? 'Off'
                    : 'বন্ধ'}
              </button>
            )}
          </div>


          {/* Low Balance Alert Thresholds */}
          <form
            onSubmit={handleSaveLowBalance}
            className="p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] space-y-2.5"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#F5A524] shrink-0" />
              <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Low Balance Alert Thresholds' : 'কম ব্যালেন্স সতর্কতার সীমা'}
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#7A8190] dark:text-slate-400 mb-1">
                {isEn ? 'Total Available Balance Alert (৳)' : 'মোট ব্যালেন্স এর নিচে নামলে সতর্কতা (৳)'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder={isEn ? 'e.g. 500 (0 = off)' : 'যেমন: ৫০০ (০ = বন্ধ)'}
                value={lowTotalStr}
                onChange={(e) => setLowTotalStr(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-sm font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {CASH_ACCOUNTS.map((acc) => (
                <div key={acc}>
                  <label className="block text-[11px] text-[#7A8190] dark:text-slate-400 mb-1 truncate">
                    {getAccountLabel(acc, lang)}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="০"
                    value={lowAccStrs[acc]}
                    onChange={(e) =>
                      setLowAccStrs((prev) => ({ ...prev, [acc]: e.target.value }))
                    }
                    className="w-full min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-xs font-bold text-[#1F2430] dark:text-[#F1EEF5] tabular-nums"
                  />
                </div>
              ))}
            </div>
            <button
              type="submit"
              className="w-full min-h-[42px] rounded-[14px] bg-gradient-to-r from-[#E2136E] to-[#FF4D94] hover:brightness-105 text-xs font-bold text-white shadow-[0_4px_12px_rgba(226,19,110,0.2)]"
            >
              {isEn ? 'Save Thresholds' : 'সতর্কতার সীমা সেভ করুন'}
            </button>
          </form>

          {/* Notification Reminders */}
          <div className="p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#E2136E] dark:text-[#FF4D94] shrink-0" />
                <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                  {isEn ? 'Notification Reminders' : 'নোটিফিকেশন রিমাইন্ডার'}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const ok = await sendTestNotification(lang);
                  onNotify(
                    ok
                      ? isEn
                        ? 'Test notification sent'
                        : 'টেস্ট নোটিফিকেশন পাঠানো হয়েছে'
                      : isEn
                        ? 'Notification permission not granted'
                        : 'নোটিফিকেশন অনুমতি দেওয়া হয়নি'
                  );
                }}
                className="min-h-[32px] px-2.5 rounded-lg border border-[#ECECF1] dark:border-[#2A2536] bg-white dark:bg-[#1C1923] text-[11px] font-semibold text-[#1F2430] dark:text-slate-200"
              >
                {isEn ? 'Test Alert' : 'টেস্ট করুন'}
              </button>
            </div>

            {(
              [
                {
                  key: 'upcomingEnabled',
                  labelBn: 'আপকামিং খরচের তারিখ (আজ ও আগামীকাল)',
                  labelEn: 'Upcoming expense due dates',
                },
                {
                  key: 'debtDueEnabled',
                  labelBn: 'ঋণ ও দেনা পরিশোধের তারিখ',
                  labelEn: 'Loan & debt due date alerts',
                },
                {
                  key: 'storeCreditWeeklyEnabled',
                  labelBn: 'বাকিতে ক্রয় সাপ্তাহিক রিমাইন্ডার',
                  labelEn: 'Weekly store credit reminder',
                },
                {
                  key: 'lowBalanceEnabled',
                  labelBn: 'ব্যালেন্স সীমার নিচে নামলে নোটিফিকেশন',
                  labelEn: 'Low balance notification alert',
                },
                {
                  key: 'dailyEnabled',
                  labelBn: 'প্রতিদিন "আজকের খরচ লিখেছেন?" রিমাইন্ডার',
                  labelEn: 'Daily expense check-in reminder',
                },
              ] as const
            ).map((item) => {
              const checked = reminders[item.key];
              return (
                <div key={item.key} className="flex items-center justify-between gap-2 py-1">
                  <span className="text-xs text-slate-700 dark:text-slate-300">
                    {isEn ? item.labelEn : item.labelBn}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() => void toggleReminder(item.key)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-bold shrink-0 ${
                      checked
                        ? 'bg-[#E2136E] text-white'
                        : 'bg-slate-200 dark:bg-[#2A2536] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {checked ? (isEn ? 'On' : 'চালু') : isEn ? 'Off' : 'বন্ধ'}
                  </button>
                </div>
              );
            })}

            {reminders.dailyEnabled && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#ECECF1] dark:border-[#2A2536]">
                <label className="text-xs text-[#7A8190] dark:text-slate-400">
                  {isEn ? 'Daily reminder time' : 'দৈনিক রিমাইন্ডারের সময়'}
                </label>
                <input
                  type="time"
                  value={reminders.dailyTime || '21:00'}
                  onChange={(e) =>
                    onUpdateReminderSettings({
                      ...reminders,
                      dailyTime: e.target.value || '21:00',
                    })
                  }
                  className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-xs font-semibold text-[#1F2430] dark:text-[#F1EEF5]"
                />
              </div>
            )}
          </div>

          {/* Custom Categories Manager */}
          <div className="p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] space-y-2.5">
            <div className="flex items-center gap-2">
              <FolderPlus className="w-4 h-4 text-[#E2136E] dark:text-[#FF4D94] shrink-0" />
              <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Custom Categories' : 'কাস্টম ক্যাটাগরি'}
              </p>
            </div>

            {data.customCategories.length > 0 && (
              <div className="divide-y divide-[#ECECF1] dark:divide-[#2A2536] rounded-xl bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] px-3">
                {data.customCategories.map((c) => (
                  <div key={c.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <CategoryIcon
                        categoryId={c.id}
                        customCategories={data.customCategories}
                        className="w-4 h-4 shrink-0"
                      />
                      <span className="text-xs font-semibold text-[#1F2430] dark:text-slate-200 truncate">
                        {c.nameBn}
                        {c.nameEn && c.nameEn !== c.nameBn ? ` · ${c.nameEn}` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomCategory(c.id)}
                      aria-label={isEn ? 'Delete custom category' : 'কাস্টম ক্যাটাগরি মুছুন'}
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddCustomCat} className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder={isEn ? 'Bengali name *' : 'বাংলা নাম *'}
                  value={catNameBn}
                  onChange={(e) => {
                    setCatNameBn(e.target.value);
                    setCatError('');
                  }}
                  className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-xs text-[#1F2430] dark:text-[#F1EEF5]"
                />
                <input
                  type="text"
                  placeholder={isEn ? 'English (optional)' : 'ইংরেজি (ঐচ্ছিক)'}
                  value={catNameEn}
                  onChange={(e) => {
                    setCatNameEn(e.target.value);
                    setCatError('');
                  }}
                  className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-xs text-[#1F2430] dark:text-[#F1EEF5]"
                />
              </div>
              <div className="flex gap-2">
                <select
                  value={catGroupId}
                  onChange={(e) => setCatGroupId(e.target.value as CategoryGroupId)}
                  className="flex-1 min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-xs text-[#1F2430] dark:text-[#F1EEF5]"
                >
                  {CATEGORY_GROUPS.filter((g) => g.id !== 'system').map((g) => (
                    <option key={g.id} value={g.id}>
                      {isEn ? g.nameEn : g.nameBn}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="min-h-[38px] px-3 rounded-lg bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-xs font-bold text-white whitespace-nowrap"
                >
                  {isEn ? '+ Add' : '+ যোগ করুন'}
                </button>
              </div>
              {catError && <p className="text-[11px] text-red-600 dark:text-red-400">{catError}</p>}
            </form>
          </div>

          {/* PIN Lock */}
          <div className="p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                {data.settings.pinEnabled ? (
                  <ShieldCheck className="w-5 h-5 text-[#1FA971] dark:text-[#34D399] shrink-0" />
                ) : (
                  <Lock className="w-5 h-5 text-[#7A8190] dark:text-slate-400 shrink-0" />
                )}
                <div>
                  <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                    {isEn ? 'PIN Lock Security' : 'পিন লক নিরাপত্তা'}
                  </p>
                  <p className="text-xs text-[#7A8190] dark:text-slate-400">
                    {data.settings.pinEnabled
                      ? isEn
                        ? '4-digit PIN required to open'
                        : 'অ্যাপ খুলতে ৪ সংখ্যার পিন লাগবে'
                      : isEn
                        ? 'PIN lock is currently off'
                        : 'বর্তমানে পিন লক বন্ধ আছে'}
                  </p>
                </div>
              </div>
              {data.settings.pinEnabled ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPinMode(pinMode === 'setup' ? 'idle' : 'setup');
                      setPinError('');
                    }}
                    className="min-h-[38px] px-2.5 rounded-lg border border-[#ECECF1] dark:border-[#2A2536] text-xs font-medium text-[#1F2430] dark:text-slate-200"
                  >
                    {isEn ? 'Change' : 'বদলান'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdatePin(false, '');
                      setPinMode('idle');
                      onNotify(isEn ? 'PIN lock disabled' : 'পিন লক বন্ধ করা হয়েছে');
                    }}
                    className="min-h-[38px] px-2.5 rounded-lg bg-red-600/10 text-xs font-medium text-red-700 dark:text-red-400"
                  >
                    {isEn ? 'Disable' : 'বন্ধ করুন'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPinMode(pinMode === 'setup' ? 'idle' : 'setup');
                    setPinError('');
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-xs font-bold text-white"
                >
                  {isEn ? 'Set PIN' : 'সেট করুন'}
                </button>
              )}
            </div>

            {pinMode === 'setup' && (
              <form onSubmit={handleSavePin} className="pt-2 border-t border-[#ECECF1] dark:border-[#2A2536] space-y-2.5">
                <label className="block text-xs font-medium text-[#7A8190] dark:text-slate-400">
                  {isEn
                    ? 'Enter new 4-digit PIN (e.g. 1234)'
                    : `নতুন ৪ সংখ্যার পিন লিখুন (যেমন: ${formatDigits('1234', lang)})`}
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value);
                      setPinError('');
                    }}
                    placeholder="••••"
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-base tracking-widest text-center text-[#1F2430] dark:text-[#F1EEF5] focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-sm font-bold text-white"
                  >
                    {isEn ? 'Save' : 'সংরক্ষণ'}
                  </button>
                </div>
                {pinError && <p className="text-xs text-red-600 dark:text-red-400">{pinError}</p>}
              </form>
            )}
          </div>

          {/* Report Link Configuration (রিপোর্ট লিংক) */}
          <form
            onSubmit={handleSaveReportUrl}
            className="p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] space-y-3"
          >
            <div className="flex items-center gap-2">
              <Globe className="w-5 h-5 text-[#E2136E] dark:text-[#FF4D94] shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                  {isEn ? 'Report Image Link (রিপোর্ট লিংক)' : 'রিপোর্ট লিংক'}
                </p>
                <p className="text-xs text-[#7A8190] dark:text-slate-400">
                  {isEn
                    ? 'The fixed web address where Chrome opens and renders report.html'
                    : 'Chrome-এ ছবি রিপোর্ট তৈরির মূল ঠিকানা (report.html)'}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <input
                type="url"
                value={reportUrlInput}
                onChange={(e) => setReportUrlInput(e.target.value)}
                placeholder={REPORT_PAGE_URL}
                className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] text-xs font-mono text-[#1F2430] dark:text-[#F1EEF5] break-all focus:outline-none focus:ring-2 focus:ring-[#E2136E]"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-xs font-bold text-white whitespace-nowrap"
              >
                {isEn ? 'Save' : 'সংরক্ষণ'}
              </button>
              <button
                type="button"
                onClick={handleResetDefaultReportUrl}
                className="min-h-[38px] px-3 rounded-xl border border-[#ECECF1] dark:border-[#2A2536] bg-white dark:bg-[#1C1923] text-xs font-semibold text-[#1F2430] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? 'Reset to Default' : 'ডিফল্টে ফিরুন'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleTestReportUrl()}
                className="min-h-[38px] px-3 rounded-xl border border-[#E2136E]/25 bg-[#FDE7F1] dark:bg-[#E2136E]/15 text-xs font-semibold text-[#E2136E] dark:text-[#FF4D94] hover:brightness-95 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? 'Open Test Link' : 'টেস্ট লিংক খুলুন'}</span>
              </button>
            </div>
          </form>

          {/* Data Repair ("ডেটা ঠিক করুন") */}
          <div className="p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] space-y-2.5">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#E2136E] dark:text-[#FF4D94] shrink-0" />
              <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Data Repair & Deduplication' : 'ডাটা ঠিক ও ডুপ্লিকেট দূর করুন'}
              </p>
            </div>
            <p className="text-xs text-[#7A8190] dark:text-slate-400">
              {isEn
                ? 'Fix and merge duplicate loan/credit records and clean up data consistency.'
                : 'ডুপ্লিকেট ঋণ বা ক্রেডিট রেকর্ড একত্র করুন এবং ডাটা ঠিক করুন।'}
            </p>
            {lastRepairResult && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 tabular-nums">
                {isEn ? lastRepairResult.summaryEn : lastRepairResult.summaryBn}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              {onRepairData && (
                <button
                  type="button"
                  onClick={() => onRepairData()}
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-xs font-bold text-white shadow-xs"
                >
                  {isEn ? 'Fix Data Now' : 'ডেটা ঠিক করুন'}
                </button>
              )}
              {hasRepairBackup && onUndoDataRepair && (
                <button
                  type="button"
                  onClick={() => onUndoDataRepair()}
                  className="min-h-[40px] px-3 rounded-xl border border-[#ECECF1] dark:border-[#2A2536] bg-white dark:bg-[#1C1923] text-xs font-semibold text-[#1F2430] dark:text-slate-200 hover:bg-slate-100 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEn ? 'Undo Repair' : 'আগের অবস্থায় ফিরুন'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Data Consistency Check ("ডেটা মিল চেক") */}
          <div className="p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1FA971] dark:text-[#34D399] shrink-0" />
              <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
                {isEn ? 'Data Consistency Check (Balance Audit)' : 'ডেটা মিল চেক (ব্যালেন্স অডিট)'}
              </p>
            </div>
            <p className="text-xs text-[#7A8190] dark:text-slate-400">
              {isEn
                ? 'Verify that every month\'s closing balance equals the next month\'s opening balance and matches today\'s live balance.'
                : 'প্রতি মাসের শেষ ব্যালেন্সের সাথে পরের মাসের শুরুর ব্যালেন্সের নিখুঁত মিল এবং আজকের লাইভ ব্যালেন্স যাচাই করুন।'}
            </p>
            {consistencyResult && (
              <div
                className={`rounded-xl p-3 border text-xs space-y-1.5 ${
                  consistencyResult.allConsistent
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300'
                }`}
              >
                <p className="font-bold">
                  {consistencyResult.allConsistent
                    ? isEn
                      ? '✓ All balances and carry-forwards are 100% consistent!'
                      : '✓ সব মাসের ব্যালেন্স ও ক্যারি-ফরওয়ার্ড সম্পূর্ণ নির্ভুল ও মিলেছে!'
                    : isEn
                      ? '⚠ Some balance mismatches detected:'
                      : '⚠ কিছু ব্যালেন্সে অমিল পাওয়া গেছে:'}
                </p>
                <div className="space-y-1">
                  {(isEn ? consistencyResult.messagesEn : consistencyResult.messages).map(
                    (msg, idx) => (
                      <p key={idx} className="tabular-nums">
                        {msg}
                      </p>
                    )
                  )}
                </div>
              </div>
            )}
            <div className="pt-1">
              <button
                type="button"
                disabled={checkingConsistency}
                onClick={() => {
                  setCheckingConsistency(true);
                  setTimeout(() => {
                    const res = runDataConsistencyCheck(data);
                    setConsistencyResult(res);
                    setCheckingConsistency(false);
                  }, 120);
                }}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#ECECF1] dark:border-[#2A2536] bg-white dark:bg-[#1C1923] text-xs font-semibold text-[#1F2430] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center justify-center gap-1.5 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#1FA971] dark:text-[#34D399]" />
                <span>
                  {checkingConsistency
                    ? isEn
                      ? 'Checking...'
                      : 'চেক করা হচ্ছে...'
                    : isEn
                      ? 'Run Data Consistency Check'
                      : 'ডেটা মিল চেক করুন'}
                </span>
              </button>
            </div>
          </div>


          {/* Backup & Restore */}
          <div className="p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] space-y-2.5">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isEn ? 'Backup & Restore (JSON)' : 'ডাটা ব্যাকআপ ও রিস্টোর (JSON)'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn
                ? 'All data is stored on your device. Export a JSON file to keep a safe backup.'
                : 'সব হিসাব আপনার ডিভাইসে সংরক্ষিত। নিরাপদ রাখতে ফাইল হিসেবে ব্যাকআপ নিতে পারেন।'}
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleExport}
                className="min-h-[44px] px-3 rounded-xl border border-[#ECECF1] dark:border-[#2A2536] bg-white dark:bg-[#1C1923] flex items-center justify-center gap-2 text-xs font-semibold text-[#1F2430] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Export Backup' : 'ব্যাকআপ নিন'}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-3 rounded-xl border border-[#ECECF1] dark:border-[#2A2536] bg-white dark:bg-[#1C1923] flex items-center justify-center gap-2 text-xs font-semibold text-[#1F2430] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5"
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Restore File' : 'রিস্টোর করুন'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </div>

          {/* PWA Install */}
          <PWAInstallButton variant="full" lang={lang} />

          {/* Sample data & Reset */}
          <div className="p-3.5 rounded-[18px] bg-[#F6F6F8] dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] space-y-2.5">
            <p className="text-sm font-semibold text-[#1F2430] dark:text-[#F1EEF5]">
              {isEn ? 'Sample Data & Reset' : 'নমুনা ও রিসেট'}
            </p>

            {!confirmSample ? (
              <button
                type="button"
                onClick={() => setConfirmSample(true)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#ECECF1] dark:border-[#2A2536] bg-white dark:bg-[#1C1923] flex items-center justify-center gap-2 text-xs font-semibold text-[#1F2430] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
              >
                <Database className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Load Sample Data' : 'নমুনা ডাটা লোড করুন'}</span>
              </button>
            ) : (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  {isEn
                    ? 'Current records will be replaced with sample data. Continue?'
                    : 'বর্তমান হিসাবের বদলে নমুনা ডাটা লোড হবে। নিশ্চিত?'}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmSample(false)}
                    className="flex-1 min-h-[38px] rounded-lg border border-[#ECECF1] dark:border-[#2A2536] text-xs font-medium text-[#1F2430] dark:text-slate-300"
                  >
                    {isEn ? 'No' : 'না'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onLoadSampleData();
                      setConfirmSample(false);
                      onClose?.();
                    }}
                    className="flex-1 min-h-[38px] rounded-lg bg-amber-600 text-xs font-semibold text-white"
                  >
                    {isEn ? 'Yes, Load' : 'হ্যাঁ, লোড করুন'}
                  </button>
                </div>
              </div>
            )}

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-red-600/10 border border-red-600/25 flex items-center justify-center gap-2 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-600/15"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Reset All Data' : 'সব ডাটা মুছে ফেলুন'}</span>
              </button>
            ) : (
              <div className="p-2.5 rounded-xl bg-red-600/10 border border-red-600/30 space-y-2">
                <p className="text-xs text-red-700 dark:text-red-300">
                  {isEn
                    ? 'Warning: All expenses, budgets, and debts will be permanently deleted.'
                    : 'সতর্কতা: সব খরচ, বাজেট ও দেনা-পাওনার হিসাব স্থায়ীভাবে মুছে যাবে।'}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="flex-1 min-h-[38px] rounded-lg border border-[#ECECF1] dark:border-[#2A2536] text-xs font-medium text-[#1F2430] dark:text-slate-300"
                  >
                    {isEn ? 'Cancel' : 'বাতিল'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetAllData();
                      setConfirmReset(false);
                      onClose?.();
                    }}
                    className="flex-1 min-h-[38px] rounded-lg bg-red-600 text-xs font-semibold text-white"
                  >
                    {isEn ? 'Yes, Delete All' : 'হ্যাঁ, সব মুছুন'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Developer Self-Test Section */}
          <div className="rounded-2xl bg-slate-50 dark:bg-[#121018] border border-[#ECECF1] dark:border-[#2A2536] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#7C5CFC]" />
                <h4 className="text-xs font-bold text-[#1F2430] dark:text-[#F1EEF5]">
                  {isEn ? 'Developer Settle & Data Self-Test' : 'ডেভেলপার সেটেল ও ডাটা সেলফ-টেস্ট'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  const res = runSettleControllerSelfTest();
                  setSelfTestResult(res);
                  if (res.allPassed) {
                    onNotify(isEn ? 'All settle controller tests passed successfully!' : 'সব সেটেল টেস্ট সফলভাবে পাস করেছে!');
                  } else {
                    onNotify(isEn ? 'Some settle tests failed!' : 'কিছু সেটেল টেস্ট ব্যর্থ হয়েছে!');
                  }
                }}
                className="min-h-[36px] px-3 rounded-xl bg-[#7C5CFC]/15 border border-[#7C5CFC]/30 text-xs font-bold text-[#7C5CFC] hover:bg-[#7C5CFC]/25"
              >
                {isEn ? 'Run Test' : 'টেস্ট রান করুন'}
              </button>
            </div>
            {selfTestResult && (
              <div className="space-y-2 pt-2 border-t border-[#ECECF1] dark:border-[#2A2536]">
                <div className={`text-xs font-bold px-2.5 py-1.5 rounded-lg ${selfTestResult.allPassed ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-red-500/15 text-red-700 dark:text-red-300'}`}>
                  {selfTestResult.allPassed
                    ? (isEn ? '✓ All 4 Settle Flows Passed Cleanly without Reopening' : '✓ ৪টি সেটেল ফ্লোই সঠিকভাবে বন্ধ হয়েছে (রিওপেন হয়নি)')
                    : (isEn ? '✗ Test issues detected' : '✗ টেস্টে ত্রুটি পাওয়া গেছে')}
                </div>
                <div className="space-y-1">
                  {selfTestResult.results.map((r, idx) => (
                    <div key={idx} className="flex items-center justify-between text-[11px] bg-white dark:bg-[#1C1923] border border-[#ECECF1] dark:border-[#2A2536] px-2.5 py-1.5 rounded-lg">
                      <span className="font-semibold text-[#1F2430] dark:text-slate-300">
                        {isEn ? r.labelEn : r.labelBn}
                      </span>
                      <span className={r.ok ? 'text-emerald-600 font-bold' : 'text-red-600 font-bold'}>
                        {r.ok ? (isEn ? 'Passed' : 'পাস') : (isEn ? 'Failed' : 'ফেইল')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
      </div>
    </div>
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, ...rest }) => {
  if (!isOpen) return null;
  const isEn = rest.data.settings.language === 'en';

  return (
    <div
      className="fixed modal-above-nav z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Settings' : 'সেটিংস'}
    >
      <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-[24px] sm:rounded-[20px] bg-white dark:bg-[#1C1923] border-t sm:border border-[#ECECF1] dark:border-[#2A2536] p-5 shadow-2xl animate-wallet-in">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
        <SettingsView onClose={onClose} {...rest} />
      </div>
    </div>
  );
};
