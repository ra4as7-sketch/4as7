import React from 'react';
import {
  BarChart3,
  ChevronRight,
  PiggyBank,
  Settings,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Language, TabId } from '../types';

interface MoreMenuSheetProps {
  isOpen: boolean;
  activeTab: TabId;
  lang: Language;
  onSelectPage: (tab: 'accounts' | 'debts' | 'reports' | 'savings' | 'settings') => void;
  onClose: () => void;
}

const MORE_MENU_ITEMS: {
  id: 'accounts' | 'debts' | 'reports' | 'savings' | 'settings';
  labelBn: string;
  labelEn: string;
  descBn: string;
  descEn: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'accounts',
    labelBn: 'ব্যালেন্স',
    labelEn: 'Accounts & Balance',
    descBn: 'বিকাশ, ব্যাংক, হাতে নগদ, ট্রান্সফার ও ঋণ',
    descEn: 'bKash, Bank, Hand Cash, transfers & loans',
    Icon: Wallet,
  },
  {
    id: 'debts',
    labelBn: 'দেনা-পাওনা',
    labelEn: 'Debts & Splits',
    descBn: 'বন্ধুদের সাথে পাওনা, ধার ও ভাগ-বাঁটোয়ারা',
    descEn: 'Friends balances, repayments & bill splits',
    Icon: Users,
  },
  {
    id: 'reports',
    labelBn: 'রিপোর্ট',
    labelEn: 'Reports & Export',
    descBn: 'মাসিক চার্ট, ক্যালেন্ডার ও CSV/JSON এক্সপোর্ট',
    descEn: 'Charts, calendar view & data export',
    Icon: BarChart3,
  },
  {
    id: 'savings',
    labelBn: 'সঞ্চয় লক্ষ্য',
    labelEn: 'Savings Goals',
    descBn: 'লক্ষ্য ঠিক করে জমানো টাকার হিসাব',
    descEn: 'Track targets, deposits & withdrawals',
    Icon: PiggyBank,
  },
  {
    id: 'settings',
    labelBn: 'সেটিংস',
    labelEn: 'Settings',
    descBn: 'ভাষা (বাং/EN), ডার্ক মোড, পিন লক ও ব্যাকআপ',
    descEn: 'Language, dark mode, PIN lock & backup',
    Icon: Settings,
  },
];

export const MoreMenuSheet: React.FC<MoreMenuSheetProps> = ({
  isOpen,
  activeTab,
  lang,
  onSelectPage,
  onClose,
}) => {
  if (!isOpen) return null;
  const isEn = lang === 'en';

  return (
    <div
      className="fixed modal-above-nav z-[75] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'More options' : 'আরও অপশন'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131A22] border-t sm:border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-2xl">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />

        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isEn ? 'More' : 'আরও'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'বন্ধ করুন'}
            className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          {MORE_MENU_ITEMS.map(({ id, labelBn, labelEn, descBn, descEn, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectPage(id)}
                className={`w-full min-h-[56px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition-colors ${
                  active
                    ? 'bg-teal-700/10 dark:bg-teal-500/15 border-teal-700/40 dark:border-teal-500/40'
                    : 'bg-slate-50 dark:bg-[#0B0F14] border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-teal-700 text-white'
                        : 'bg-white dark:bg-[#131A22] text-teal-700 dark:text-teal-400 border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-bold truncate ${
                        active
                          ? 'text-teal-800 dark:text-teal-300'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {isEn ? labelEn : labelBn}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {isEn ? descEn : descBn}
                    </p>
                  </div>
                </div>
                <ChevronRight
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
