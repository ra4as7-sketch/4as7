import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { Language } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC<{
  variant?: 'compact' | 'full';
  lang?: Language;
}> = ({ variant = 'full', lang = 'bn' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const isEn = lang === 'en';

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'compact'
            ? 'inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3 min-h-[40px] text-xs font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0'
            : 'w-full flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 min-h-[46px] text-sm font-semibold text-white hover:bg-teal-800 transition-colors'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{isEn ? 'Install App' : 'অ্যাপ ইনস্টল করুন'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'compact'
              ? 'inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0'
              : 'w-full flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 min-h-[46px] text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors'
          }
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>{isEn ? 'Add to Home Screen' : 'হোম স্ক্রিনে যোগ করুন'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed modal-above-nav z-[60] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 p-5 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {isEn ? 'Install on iPhone / iPad' : 'আইফোন / আইপ্যাডে ইনস্টল করুন'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {isEn ? (
                <ol className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                  <li>Tap the <strong>Share</strong> button in Safari toolbar.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>Tap <strong>Add</strong> at the top right.</li>
                </ol>
              ) : (
                <ol className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                  <li>সাফারি ব্রাউজারের নিচে <strong>শেয়ার (Share)</strong> বোতামে ট্যাপ করুন।</li>
                  <li>নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।</li>
                  <li>উপরে <strong>Add</strong> বোতামে ট্যাপ করুন।</li>
                </ol>
              )}
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-teal-700 min-h-[44px] text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
              >
                {isEn ? 'Got it' : 'বুঝেছি'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ lang?: Language }> = ({ lang = 'bn' }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="mx-4 mt-2 flex items-center justify-center gap-2 rounded-xl bg-amber-600/10 dark:bg-amber-500/15 border border-amber-600/25 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-300"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {lang === 'en'
          ? 'Offline mode — all your records are saved locally'
          : 'অফলাইন মোড — আপনার সব হিসাব ফোনে সংরক্ষিত আছে'}
      </span>
    </div>
  );
};
