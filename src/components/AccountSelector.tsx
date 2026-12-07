import React from 'react';
import { AccountId, ExpensePaymentSource, Language } from '../types';
import {
  ACCOUNT_DOT_BG,
  ALL_ACCOUNTS,
  CASH_ACCOUNTS,
  formatTaka,
  getAccountLabel,
} from '../utils/bengali';

type AccountSelectorChangeArg<T extends ExpensePaymentSource> =
  'credit' extends T ? ExpensePaymentSource : AccountId;

interface AccountSelectorProps<T extends ExpensePaymentSource = AccountId> {
  value: T;
  onChange: (account: AccountSelectorChangeArg<T>) => void;
  balances?: Record<AccountId, number>;
  lang: Language;
  label?: string;
  includeLoan?: boolean;
  includeCredit?: boolean;
}

export function AccountSelector<T extends ExpensePaymentSource = AccountId>({
  value,
  onChange,
  balances,
  lang,
  label,
  includeLoan = false,
  includeCredit = false,
}: AccountSelectorProps<T>) {
  const baseOptions: ExpensePaymentSource[] = includeLoan
    ? [...ALL_ACCOUNTS]
    : [...CASH_ACCOUNTS];
  const options: ExpensePaymentSource[] = includeCredit
    ? [...baseOptions, 'credit']
    : baseOptions;

  const gridColsClass = includeCredit
    ? 'grid-cols-3'
    : includeLoan
      ? 'grid-cols-2 sm:grid-cols-4'
      : 'grid-cols-3';

  return (
    <div>
      {label && (
        <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
          {label}
        </span>
      )}
      <div className={`grid gap-2 ${gridColsClass}`}>
        {options.map((acc) => {
          const selected = value === acc;
          const isLoan = acc === 'loan';
          const isCredit = acc === 'credit';
          const optionLabel = isCredit
            ? lang === 'en'
              ? 'Buy on Credit'
              : 'বাকিতে ক্রয়'
            : getAccountLabel(acc, lang);
          const dotBg = isCredit ? 'bg-[#E8590C]' : ACCOUNT_DOT_BG[acc];

          return (
            <button
              key={acc}
              type="button"
              onClick={() => onChange(acc as unknown as AccountSelectorChangeArg<T>)}
              className={`min-h-[46px] px-2 py-1.5 rounded-xl border text-center flex flex-col items-center justify-center transition-colors ${
                selected
                  ? isLoan
                    ? 'bg-[#7C5CFC] text-white border-[#7C5CFC] shadow-xs'
                    : isCredit
                      ? 'bg-[#E8590C] text-white border-[#E8590C] shadow-xs'
                      : 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-xs'
                  : 'bg-white dark:bg-[#1C1923] text-[#1F2430] dark:text-[#F1EEF5] border-[#ECECF1] dark:border-[#2A2536] hover:bg-pink-50/50 dark:hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    selected ? 'bg-white' : dotBg
                  }`}
                />
                <span>{optionLabel}</span>
              </span>
              {balances && !isCredit && (
                <span
                  className={`text-[11px] tabular-nums mt-0.5 ${
                    selected
                      ? 'text-white/90'
                      : isLoan || balances[acc] < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {formatTaka(balances[acc], { lang })}
                </span>
              )}
              {isCredit && (
                <span
                  className={`text-[10px] mt-0.5 ${
                    selected ? 'text-white/90' : 'text-[#7A8190] dark:text-[#9CA3AF]'
                  }`}
                >
                  {lang === 'en' ? 'Store due' : 'দোকান বাকি'}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
