import React from 'react';
import { AccountId, Language } from '../types';
import {
  ACCOUNT_DOT_BG,
  ALL_ACCOUNTS,
  CASH_ACCOUNTS,
  formatTaka,
  getAccountLabel,
} from '../utils/bengali';

interface AccountSelectorProps {
  value: AccountId;
  onChange: (account: AccountId) => void;
  balances?: Record<AccountId, number>;
  lang: Language;
  label?: string;
  includeLoan?: boolean;
}

export const AccountSelector: React.FC<AccountSelectorProps> = ({
  value,
  onChange,
  balances,
  lang,
  label,
  includeLoan = false,
}) => {
  const options = includeLoan ? ALL_ACCOUNTS : CASH_ACCOUNTS;

  return (
    <div>
      {label && (
        <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
          {label}
        </span>
      )}
      <div className={`grid gap-2 ${includeLoan ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
        {options.map((acc) => {
          const selected = value === acc;
          const isLoan = acc === 'loan';
          return (
            <button
              key={acc}
              type="button"
              onClick={() => onChange(acc)}
              className={`min-h-[46px] px-2 py-1.5 rounded-xl border text-center flex flex-col items-center justify-center transition-colors ${
                selected
                  ? isLoan
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600'
                  : 'bg-slate-50 dark:bg-[#0B0F14] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    selected ? 'bg-white' : ACCOUNT_DOT_BG[acc]
                  }`}
                />
                <span>{getAccountLabel(acc, lang)}</span>
              </span>
              {balances && (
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
            </button>
          );
        })}
      </div>
    </div>
  );
};
