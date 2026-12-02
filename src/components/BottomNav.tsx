import React from 'react';
import {
  BarChart3,
  CalendarClock,
  Home,
  ReceiptText,
  ShoppingBasket,
  Users,
} from 'lucide-react';
import { Language, TabId } from '../types';

interface BottomNavProps {
  activeTab: TabId;
  lang: Language;
  onChange: (tab: TabId) => void;
}

export const NAV_ITEMS: {
  id: TabId;
  labelBn: string;
  labelEn: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'home', labelBn: 'হোম', labelEn: 'Home', Icon: Home },
  { id: 'expenses', labelBn: 'খরচ', labelEn: 'Expenses', Icon: ReceiptText },
  { id: 'upcoming', labelBn: 'আপকামিং', labelEn: 'Upcoming', Icon: CalendarClock },
  { id: 'bazar', labelBn: 'বাজার', labelEn: 'Bazar', Icon: ShoppingBasket },
  { id: 'debts', labelBn: 'দেনা-পাওনা', labelEn: 'Debts', Icon: Users },
  { id: 'reports', labelBn: 'রিপোর্ট', labelEn: 'Reports', Icon: BarChart3 },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, lang, onChange }) => {
  return (
    <nav
      aria-label={lang === 'en' ? 'Primary navigation' : 'প্রধান নেভিগেশন'}
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-white/95 dark:bg-[#131A22]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
    >
      <div className="grid grid-cols-6 items-center h-16 max-w-lg mx-auto">
        {NAV_ITEMS.map(({ id, labelBn, labelEn, Icon }) => {
          const active = activeTab === id;
          const label = lang === 'en' ? labelEn : labelBn;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 px-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                active
                  ? 'text-teal-700 dark:text-teal-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-[19px] h-[19px] shrink-0" />
              <span className="text-[10px] leading-tight whitespace-nowrap truncate max-w-full">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
