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
      className={`fixed bottom-0 left-0 right-0 w-full max-w-[100vw] z-[80] bg-white/95 dark:bg-[#131A22]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe overflow-hidden transition-transform duration-150 ${
        isKeyboardOpen ? 'translate-y-full pointer-events-none' : 'translate-y-0'
      }`}
    >
      <div className="grid grid-cols-5 items-stretch min-h-[64px] max-w-2xl mx-auto">
        {PRIMARY_NAV_ITEMS.map(({ id, labelBn, labelEn, Icon }) => {
          const active = !moreOpen && activeTab === id;
          const label = lang === 'en' ? labelEn : labelBn;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[48px] py-1.5 flex flex-col items-center justify-center gap-1 px-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 ${
                active
                  ? 'text-teal-700 dark:text-teal-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2.5px] rounded-b-full bg-teal-700 dark:bg-teal-400"
                />
              )}
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[11px] sm:text-xs leading-tight whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onToggleMore}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          aria-current={moreHighlighted ? 'page' : undefined}
          className={`relative min-h-[48px] py-1.5 flex flex-col items-center justify-center gap-1 px-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 ${
            moreHighlighted
              ? 'text-teal-700 dark:text-teal-400 font-semibold'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          {moreHighlighted && (
            <span
              aria-hidden="true"
              className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2.5px] rounded-b-full bg-teal-700 dark:bg-teal-400"
            />
          )}
          <LayoutGrid className="w-5 h-5 shrink-0" />
          <span className="text-[11px] sm:text-xs leading-tight whitespace-nowrap">
            {lang === 'en' ? 'More' : 'আরও'}
          </span>
        </button>
      </div>
    </nav>
  );
};
