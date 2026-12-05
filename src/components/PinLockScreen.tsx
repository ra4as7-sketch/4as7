import React, { useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { Language } from '../types';
import { formatDigits, hashPin } from '../utils/bengali';

interface PinLockScreenProps {
  expectedHash: string;
  lang: Language;
  onUnlock: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  expectedHash,
  lang,
  onUnlock,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const isEn = lang === 'en';

  const handleDigit = (digit: string) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError('');
    if (next.length === 4) {
      if (hashPin(next) === expectedHash) {
        onUnlock();
      } else {
        setTimeout(() => {
          setPin('');
          setError(isEn ? 'Incorrect PIN, please try again' : 'পিন সঠিক নয়, আবার চেষ্টা করুন');
        }, 180);
      }
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError('');
  };

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

  return (
    <div className="app-shell pt-safe pb-safe overflow-y-auto overflow-x-hidden flex flex-col items-center justify-center bg-[#F6F7F5] dark:bg-[#0B0F14] px-4 py-6">
      <div className="w-full max-w-xs flex flex-col items-center">
        <div className="w-14 h-14 rounded-2xl bg-teal-700/10 dark:bg-teal-500/15 text-teal-700 dark:text-teal-400 flex items-center justify-center mb-4">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          {isEn ? 'Hisab' : 'হিসাব'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {isEn ? 'Enter your 4-digit PIN to unlock' : 'প্রবেশ করতে ৪ সংখ্যার পিন দিন'}
        </p>

        <div className="mt-6 flex items-center gap-4" aria-label={isEn ? 'PIN input' : 'পিন ইনপুট'}>
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`w-4 h-4 rounded-full border-2 transition-colors ${
                idx < pin.length
                  ? 'bg-teal-700 border-teal-700 dark:bg-teal-400 dark:border-teal-400'
                  : 'border-slate-300 dark:border-slate-600'
              }`}
            />
          ))}
        </div>

        <div className="h-6 mt-3 flex items-center justify-center">
          {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 w-full">
          {digits.map((item, idx) => {
            if (item === '') {
              return <div key={idx} />;
            }
            if (item === 'del') {
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={handleBackspace}
                  aria-label={isEn ? 'Backspace' : 'মুছুন'}
                  className="h-14 rounded-2xl flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 active:scale-95 transition-transform"
                >
                  <Delete className="w-6 h-6" />
                </button>
              );
            }
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleDigit(item)}
                className="h-14 rounded-2xl bg-white dark:bg-[#131A22] border border-slate-200 dark:border-slate-800 text-xl font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/80 active:scale-95 transition-transform tabular-nums"
              >
                {formatDigits(item, lang)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
