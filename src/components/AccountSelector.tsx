import React from 'react';
import { AccountId, ExpensePaymentSource, Language } from '../types';
import {
  ALL_ACCOUNTS,
  CASH_ACCOUNTS,
  formatTaka,
  getAccountLabel,
} from '../utils/bengali';
import { getAccountEmoji } from '../utils/emoji';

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
        <span className="block text-xs font-medium text-[#7A8190] dark:text-[#A496A4] mb-1.5">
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
          const emoji = getAccountEmoji(acc);

          return (
            <button
              key={acc}
              type="button"
              onClick={() => onChange(acc as unknown as AccountSelectorChangeArg<T>)}
              className={`min-h-[48px] px-2 py-1.5 rounded-[14px] border text-center flex flex-col items-center justify-center transition-colors ${
                selected
                  ? isLoan
                    ? 'bg-[#7C5CFC] text-white border-[#7C5CFC] shadow-xs'
                    : isCredit
                      ? 'bg-[#E8590C] text-white border-[#E8590C] shadow-xs'
                      : 'bg-gradient-to-r from-[#E2136E] to-[#FF4D94] text-white border-transparent shadow-xs'
                  : 'bg-white dark:bg-[#211421] text-[#1F2430] dark:text-[#F5EFF4] border-[rgba(226,19,110,0.12)] dark:border-[rgba(255,77,148,0.14)] hover:bg-[#FFF4F9] dark:hover:bg-[#2A1A29]'
              }`}
            >
              <span className="flex items-center gap-1 text-xs font-semibold whitespace-nowrap">
                <span className="text-sm leading-none" aria-hidden="true">{emoji}</span>
                <span>{optionLabel}</span>
              </span>
              {balances && !isCredit && (
                <span
                  className={`text-[11px] tabular-nums mt-0.5 ${
                    selected
                      ? 'text-white/90'
                      : isLoan || balances[acc] < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-[#7A8190] dark:text-[#A496A4]'
                  }`}
                >
                  {formatTaka(balances[acc], { lang })}
                </span>
              )}
              {isCredit && (
                <span
                  className={`text-[10px] mt-0.5 ${
                    selected ? 'text-white/90' : 'text-[#7A8190] dark:text-[#A496A4]'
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
