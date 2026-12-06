import React from 'react';
import {
  CalendarClock,
  Home,
  LayoutGrid,
  ReceiptText,
  ShoppingBasket,
} from 'lucide-react';
import { Language, TabId } from '../types';

export const MORE_SUB_TABS: readonly TabId[] = [
  'accounts',
  'debts',
  'reports',
  'savings',
  'settings',
] as const;

export function isMoreSubTab(tab: TabId): boolean {
  return MORE_SUB_TABS.includes(tab);
}

interface BottomNavProps {
  activeTab: TabId;
  moreOpen: boolean;
  isKeyboardOpen: boolean;
  lang: Language;
  onSelectTab: (tab: 'home' | 'expenses' | 'bazar' | 'upcoming') => void;
  onToggleMore: () => void;
}

export const PRIMARY_NAV_ITEMS: {
  id: 'home' | 'expenses' | 'bazar' | 'upcoming';
  labelBn: string;
  labelEn: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'home', labelBn: 'হোম', labelEn: 'Home', Icon: Home },
  { id: 'expenses', labelBn: 'খরচ', labelEn: 'Expenses', Icon: ReceiptText },
  { id: 'bazar', labelBn: 'বাজার', labelEn: 'Bazar', Icon: ShoppingBasket },
  { id: 'upcoming', labelBn: 'আপকামিং', labelEn: 'Upcoming', Icon: CalendarClock },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  moreOpen,
  isKeyboardOpen,
  lang,
  onSelectTab,
  onToggleMore,
}) => {
  const moreHighlighted = moreOpen || isMoreSubTab(activeTab);

  return (
    <nav
      aria-label={lang === 'en' ? 'Primary navigation' : 'প্রধান নেভিগেশন'}
      aria-hidden={isKeyboardOpen || undefined}
      className={`fixed bottom-0 left-0 right-0 w-full max-w-[100vw] z-[80] bg-white/95 dark:bg-[#1C1923]/95 backdrop-blur-md rounded-t-[22px] border-t border-[#ECECF1] dark:border-[#2A2536] shadow-[0_-4px_20px_rgba(226,19,110,0.06)] dark:shadow-[0_-4px_20px_rgba(0,0,0,0.35)] pb-safe overflow-visible transition-transform duration-150 ${
        isKeyboardOpen ? 'translate-y-full pointer-events-none' : 'translate-y-0'
      }`}
    >
      <div className="grid grid-cols-5 items-center min-h-[62px] max-w-2xl mx-auto px-1">
        {/* Item 1: Home */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          aria-current={!moreOpen && activeTab === 'home' ? 'page' : undefined}
          className={`relative min-h-[48px] py-1 flex flex-col items-center justify-center gap-0.5 px-0.5 transition-all focus-visible:outline-none ${
            !moreOpen && activeTab === 'home'
              ? 'text-[#E2136E] dark:text-[#FF4D94] font-bold'
              : 'text-[#7A8190] dark:text-[#9CA3AF] hover:text-[#1F2430] dark:hover:text-[#F1EEF5]'
          }`}
        >
          <Home className={`w-5 h-5 shrink-0 ${!moreOpen && activeTab === 'home' ? 'stroke-[2.4]' : ''}`} />
          <span className="text-[11px] leading-tight whitespace-nowrap">
            {lang === 'en' ? 'Home' : 'হোম'}
          </span>
          {!moreOpen && activeTab === 'home' && (
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[#E2136E] dark:bg-[#FF4D94]"
            />
          )}
        </button>

        {/* Item 2: Expenses */}
        <button
          type="button"
          onClick={() => onSelectTab('expenses')}
          aria-current={!moreOpen && activeTab === 'expenses' ? 'page' : undefined}
          className={`relative min-h-[48px] py-1 flex flex-col items-center justify-center gap-0.5 px-0.5 transition-all focus-visible:outline-none ${
            !moreOpen && activeTab === 'expenses'
              ? 'text-[#E2136E] dark:text-[#FF4D94] font-bold'
              : 'text-[#7A8190] dark:text-[#9CA3AF] hover:text-[#1F2430] dark:hover:text-[#F1EEF5]'
          }`}
        >
          <ReceiptText className={`w-5 h-5 shrink-0 ${!moreOpen && activeTab === 'expenses' ? 'stroke-[2.4]' : ''}`} />
          <span className="text-[11px] leading-tight whitespace-nowrap">
            {lang === 'en' ? 'Expenses' : 'খরচ'}
          </span>
          {!moreOpen && activeTab === 'expenses' && (
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[#E2136E] dark:bg-[#FF4D94]"
            />
          )}
        </button>

        {/* Item 3: Center Raised Round Pink Button for Bazar */}
        <button
          type="button"
          onClick={() => onSelectTab('bazar')}
          aria-current={!moreOpen && activeTab === 'bazar' ? 'page' : undefined}
          className="relative min-h-[48px] -mt-4 flex flex-col items-center justify-center group focus-visible:outline-none"
        >
          <div
            className={`w-13 h-13 rounded-full bg-gradient-to-tr from-[#E2136E] to-[#FF4D94] text-white flex items-center justify-center shadow-[0_6px_18px_rgba(226,19,110,0.38)] group-active:scale-95 transition-transform border-2 border-white dark:border-[#1C1923] ${
              !moreOpen && activeTab === 'bazar' ? 'ring-2 ring-[#E2136E]/40' : ''
            }`}
          >
            <ShoppingBasket className="w-6 h-6 stroke-[2.2]" />
          </div>
          <span
            className={`mt-0.5 text-[11px] leading-tight whitespace-nowrap font-semibold ${
              !moreOpen && activeTab === 'bazar'
                ? 'text-[#E2136E] dark:text-[#FF4D94] font-bold'
                : 'text-[#7A8190] dark:text-[#9CA3AF]'
            }`}
          >
            {lang === 'en' ? 'Bazar' : 'বাজার'}
          </span>
        </button>

        {/* Item 4: Upcoming */}
        <button
          type="button"
          onClick={() => onSelectTab('upcoming')}
          aria-current={!moreOpen && activeTab === 'upcoming' ? 'page' : undefined}
          className={`relative min-h-[48px] py-1 flex flex-col items-center justify-center gap-0.5 px-0.5 transition-all focus-visible:outline-none ${
            !moreOpen && activeTab === 'upcoming'
              ? 'text-[#E2136E] dark:text-[#FF4D94] font-bold'
              : 'text-[#7A8190] dark:text-[#9CA3AF] hover:text-[#1F2430] dark:hover:text-[#F1EEF5]'
          }`}
        >
          <CalendarClock className={`w-5 h-5 shrink-0 ${!moreOpen && activeTab === 'upcoming' ? 'stroke-[2.4]' : ''}`} />
          <span className="text-[11px] leading-tight whitespace-nowrap">
            {lang === 'en' ? 'Upcoming' : 'আপকামিং'}
          </span>
          {!moreOpen && activeTab === 'upcoming' && (
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[#E2136E] dark:bg-[#FF4D94]"
            />
          )}
        </button>

        {/* Item 5: More */}
        <button
          type="button"
          onClick={onToggleMore}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          aria-current={moreHighlighted ? 'page' : undefined}
          className={`relative min-h-[48px] py-1 flex flex-col items-center justify-center gap-0.5 px-0.5 transition-all focus-visible:outline-none ${
            moreHighlighted
              ? 'text-[#E2136E] dark:text-[#FF4D94] font-bold'
              : 'text-[#7A8190] dark:text-[#9CA3AF] hover:text-[#1F2430] dark:hover:text-[#F1EEF5]'
          }`}
        >
          <LayoutGrid className={`w-5 h-5 shrink-0 ${moreHighlighted ? 'stroke-[2.4]' : ''}`} />
          <span className="text-[11px] leading-tight whitespace-nowrap">
            {lang === 'en' ? 'More' : 'আরও'}
          </span>
          {moreHighlighted && (
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[#E2136E] dark:bg-[#FF4D94]"
            />
          )}
        </button>
      </div>
    </nav>
  );
};
