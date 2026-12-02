import React, { useRef, useState } from 'react';
import {
  Database,
  Download,
  Languages,
  Lock,
  Moon,
  PieChart,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { HisabData, Language } from '../types';
import { validateBackupJson } from '../storage/db';
import { formatDigits, hashPin, toEnglishDigits } from '../utils/bengali';
import { PWAInstallButton } from './PWAComponents';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: HisabData;
  onToggleTheme: () => void;
  onToggleCountExpensesInBudget: () => void;
  onChangeLanguage: (lang: Language) => void;
  onUpdatePin: (enabled: boolean, pinHash: string) => void;
  onRestoreData: (newData: HisabData) => void;
  onLoadSampleData: () => void;
  onResetAllData: () => void;
  onNotify: (msg: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  data,
  onToggleTheme,
  onToggleCountExpensesInBudget,
  onChangeLanguage,
  onUpdatePin,
  onRestoreData,
  onLoadSampleData,
  onResetAllData,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinMode, setPinMode] = useState<'idle' | 'setup'>('idle');
  const [pinError, setPinError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmSample, setConfirmSample] = useState(false);

  if (!isOpen) return null;

  const isDark = data.settings.theme === 'dark';
  const lang = data.settings.language;
  const isEn = lang === 'en';

  const handleExport = () => {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hisab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(isEn ? 'Backup file downloaded' : 'ব্যাকআপ ফাইল ডাউনলোড হয়েছে');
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Settings' : 'সেটিংস'}
    >
      <div className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {isEn ? 'Settings & Security' : 'সেটিংস ও নিরাপত্তা'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Language Option */}
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <Languages className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isEn ? 'Language / ভাষা' : 'ভাষা / Language'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isEn ? 'Switch between Bengali & English' : 'বাংলা ও ইংরেজি পরিবর্তন করুন'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onClick={() => onChangeLanguage('bn')}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                  lang === 'bn'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                  lang === 'en'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                English
              </button>
            </div>
          </div>

          {/* Dark Mode */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              {isDark ? (
                <Moon className="w-5 h-5 text-teal-400" />
              ) : (
                <Sun className="w-5 h-5 text-amber-600" />
              )}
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
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                isDark
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
              }`}
            >
              {isDark ? (isEn ? 'On' : 'চালু') : isEn ? 'Off' : 'বন্ধ'}
            </button>
          </div>

          {/* Count Expenses in Budget Toggle */}
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <PieChart className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isEn ? 'Count expenses in budget' : 'বাজেটে খরচ হিসাব করুন'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {data.settings.countExpensesInBudget
                    ? isEn
                      ? 'On: expenses also deduct from monthly budget target'
                      : 'চালু: খরচ মাসিক বাজেট লক্ষ্য থেকেও বিয়োগ হবে'
                    : isEn
                      ? 'Off: expenses deduct from account balance only'
                      : 'বন্ধ: খরচ শুধু অ্যাকাউন্ট ব্যালেন্স থেকেই কমবে'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={data.settings.countExpensesInBudget}
              onClick={onToggleCountExpensesInBudget}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors shrink-0 ${
                data.settings.countExpensesInBudget
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300'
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

          {/* PIN Lock */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                {data.settings.pinEnabled ? (
                  <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0" />
                ) : (
                  <Lock className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0" />
                )}
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {isEn ? 'PIN Lock Security' : 'পিন লক নিরাপত্তা'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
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
                    className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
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
                  className="min-h-[40px] px-3 rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  {isEn ? 'Set PIN' : 'সেট করুন'}
                </button>
              )}
            </div>

            {pinMode === 'setup' && (
              <form onSubmit={handleSavePin} className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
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
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#131A22] border border-slate-300 dark:border-slate-700 text-base tracking-widest text-center text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 rounded-xl bg-teal-700 text-sm font-semibold text-white hover:bg-teal-800"
                  >
                    {isEn ? 'Save' : 'সংরক্ষণ'}
                  </button>
                </div>
                {pinError && <p className="text-xs text-red-600 dark:text-red-400">{pinError}</p>}
              </form>
            )}
          </div>

          {/* Backup & Restore */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 space-y-2.5">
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
                className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A22] flex items-center justify-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Export Backup' : 'ব্যাকআপ নিন'}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A22] flex items-center justify-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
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
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800 space-y-2.5">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isEn ? 'Sample Data & Reset' : 'নমুনা ও রিসেট'}
            </p>

            {!confirmSample ? (
              <button
                type="button"
                onClick={() => setConfirmSample(true)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A22] flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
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
                    className="flex-1 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {isEn ? 'No' : 'না'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onLoadSampleData();
                      setConfirmSample(false);
                      onClose();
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
                    className="flex-1 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {isEn ? 'Cancel' : 'বাতিল'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetAllData();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="flex-1 min-h-[38px] rounded-lg bg-red-600 text-xs font-semibold text-white"
                  >
                    {isEn ? 'Yes, Delete All' : 'হ্যাঁ, সব মুছুন'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
