import {
  AccountId,
  CashAccountId,
  DebtTransaction,
  ExpenseCategory,
  ExpenseEntry,
  HisabData,
  Language,
  LoanEntry,
  LoanRepayment,
} from '../types';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const BENGALI_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const ENGLISH_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const ENGLISH_SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const CASH_ACCOUNTS: CashAccountId[] = ['bkash', 'bank', 'cash'];
export const ACCOUNTS: CashAccountId[] = CASH_ACCOUNTS;
export const ALL_ACCOUNTS: AccountId[] = ['bkash', 'bank', 'cash', 'loan'];

export const ACCOUNT_LABELS: Record<AccountId, { bn: string; en: string }> = {
  bkash: { bn: 'বিকাশ', en: 'bKash' },
  bank: { bn: 'ব্যাংক', en: 'Bank' },
  cash: { bn: 'হাতে নগদ', en: 'Hand Cash' },
  loan: { bn: 'ঋণ', en: 'Loan' },
};

export const ACCOUNT_COLORS: Record<AccountId, string> = {
  bkash: '#DB2777',
  bank: '#0284C7',
  cash: '#0F766E',
  loan: '#DC2626',
};

export const ACCOUNT_DOT_BG: Record<AccountId, string> = {
  bkash: 'bg-pink-600',
  bank: 'bg-sky-600',
  cash: 'bg-teal-700',
  loan: 'bg-red-600',
};

export function getAccountLabel(account: AccountId, lang: Language = 'bn'): string {
  return ACCOUNT_LABELS[account]?.[lang] ?? ACCOUNT_LABELS.cash[lang];
}

export interface LoanSummary {
  loan: LoanEntry;
  totalBorrowed: number;
  totalRepaid: number;
  remaining: number;
  repayments: LoanRepayment[];
  linkedExpenses: ExpenseEntry[];
}

export function computeLoanTotals(data: HisabData): {
  summaries: LoanSummary[];
  unlinkedLoanExpenses: ExpenseEntry[];
  totalBorrowed: number;
  totalRepaid: number;
  totalOutstanding: number;
} {
  const loans = data.loans || [];
  const repaymentsAll = data.loanRepayments || [];
  const loanExpenses = data.expenses.filter((e) => e.account === 'loan');
  const loanIds = new Set(loans.map((l) => l.id));

  const summaries: LoanSummary[] = loans.map((loan) => {
    const linkedExpenses = loanExpenses.filter(
      (e) => e.linkedLoanId === loan.id || e.id === loan.linkedExpenseId
    );
    const extraExpensesSum = linkedExpenses
      .filter((e) => e.id !== loan.linkedExpenseId)
      .reduce((s, e) => s + e.amount, 0);
    const totalBorrowed = loan.amount + extraExpensesSum;

    const repayments = repaymentsAll
      .filter((r) => r.loanId === loan.id)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    const totalRepaid = repayments.reduce((s, r) => s + r.amount, 0);
    const remaining = Math.max(0, Math.round((totalBorrowed - totalRepaid) * 100) / 100);

    return {
      loan,
      totalBorrowed,
      totalRepaid,
      remaining,
      repayments,
      linkedExpenses,
    };
  });

  const unlinkedLoanExpenses = loanExpenses.filter(
    (e) =>
      (!e.linkedLoanId || !loanIds.has(e.linkedLoanId)) &&
      !loans.some((l) => l.linkedExpenseId === e.id)
  );
  const unlinkedSum = unlinkedLoanExpenses.reduce((s, e) => s + e.amount, 0);

  const totalBorrowed =
    summaries.reduce((s, item) => s + item.totalBorrowed, 0) + unlinkedSum;
  const totalRepaid = summaries.reduce((s, item) => s + item.totalRepaid, 0);
  const totalOutstanding =
    summaries.reduce((s, item) => s + item.remaining, 0) + unlinkedSum;

  return {
    summaries,
    unlinkedLoanExpenses,
    totalBorrowed,
    totalRepaid,
    totalOutstanding: Math.max(0, Math.round(totalOutstanding * 100) / 100),
  };
}

export function getDebtTxExpensePortion(tx: DebtTransaction): number {
  if (!tx.isLoanExpense) return 0;
  if (typeof tx.expensePortion === 'number' && Number.isFinite(tx.expensePortion)) {
    return Math.max(0, Math.min(tx.amount, Math.round(tx.expensePortion * 100) / 100));
  }
  return tx.amount;
}

export function getDebtTxExtraCash(tx: DebtTransaction): number {
  if (!tx.isLoanExpense) return 0;
  const expPortion = getDebtTxExpensePortion(tx);
  return Math.max(0, Math.round((tx.amount - expPortion) * 100) / 100);
}

export function getDebtTxSettledAmount(tx: DebtTransaction): number {
  if (!tx.settlements || tx.settlements.length === 0) return 0;
  return Math.round(tx.settlements.reduce((s, item) => s + item.amount, 0) * 100) / 100;
}

export function getDebtTxExpensedAmount(tx: DebtTransaction): number {
  if (!tx.isLoanExpense || !tx.settlements || tx.settlements.length === 0) return 0;
  const sum = tx.settlements.reduce((s, item) => {
    if (typeof item.expensePortionPaid === 'number') return s + item.expensePortionPaid;
    return s + (item.linkedExpenseId ? item.amount : 0);
  }, 0);
  return Math.min(getDebtTxExpensePortion(tx), Math.round(sum * 100) / 100);
}

export function getDebtTxRemainingExpensePortion(tx: DebtTransaction): number {
  if (!tx.isLoanExpense) return 0;
  return Math.max(0, Math.round((getDebtTxExpensePortion(tx) - getDebtTxExpensedAmount(tx)) * 100) / 100);
}

export function getDebtTxRemaining(tx: DebtTransaction): number {
  if (!tx.isLoanExpense) return tx.amount;
  const settled = getDebtTxSettledAmount(tx);
  return Math.max(0, Math.round((tx.amount - settled) * 100) / 100);
}

export function computeUnsettledLoanDebtsTotal(data: HisabData): number {
  let total = 0;
  for (const tx of data.debtTransactions) {
    if (tx.isLoanExpense) {
      total += getDebtTxRemaining(tx);
    }
  }
  return Math.round(total * 100) / 100;
}

export function computeAccountBalances(data: HisabData): Record<AccountId, number> {
  const balances: Record<AccountId, number> = {
    bkash: data.openingBalances?.bkash || 0,
    bank: data.openingBalances?.bank || 0,
    cash: data.openingBalances?.cash || 0,
    loan: 0,
  };

  const incomeIds = new Set<string>();
  for (const inc of data.incomes) {
    incomeIds.add(inc.id);
    const acc = inc.account || 'cash';
    balances[acc] += inc.amount;
  }

  const expenseMap = new Map<string, ExpenseEntry>();
  for (const exp of data.expenses) {
    expenseMap.set(exp.id, exp);
    const acc = exp.account || 'cash';
    if (acc !== 'loan') {
      balances[acc] -= exp.amount;
    }
  }

  for (const tr of data.transfers || []) {
    balances[tr.fromAccount] -= tr.amount;
    balances[tr.toAccount] += tr.amount;
  }

  for (const tx of data.debtTransactions) {
    if (tx.isLoanExpense) {
      // Extra cash borrowed beyond the expense (e.g. 100 borrowed for 70 expense => +30 cash) increases that cash account immediately
      const extraCash = getDebtTxExtraCash(tx);
      if (extraCash > 0 && tx.extraCashAccount) {
        balances[tx.extraCashAccount] += extraCash;
      }
      // On settlement, ExpenseEntry only covers the expense portion; subtract any remaining cash paid back for extra cash
      for (const st of tx.settlements || []) {
        const linkedExp = st.linkedExpenseId ? expenseMap.get(st.linkedExpenseId) : undefined;
        const expDeducted = linkedExp ? linkedExp.amount : 0;
        const extraCashPaidOut = Math.max(0, Math.round((st.amount - expDeducted) * 100) / 100);
        balances[st.account] -= extraCashPaidOut;
      }
      continue;
    }
    const acc = tx.account || 'cash';
    if (tx.type === 'gave') {
      balances[acc] -= tx.amount;
    } else if (tx.type === 'took') {
      balances[acc] += tx.amount;
    } else if (tx.type === 'repayment_paid') {
      if (!tx.linkedExpenseId || !expenseMap.has(tx.linkedExpenseId)) {
        balances[acc] -= tx.amount;
      }
    } else if (tx.type === 'repayment_received') {
      if (!tx.linkedIncomeId || !incomeIds.has(tx.linkedIncomeId)) {
        balances[acc] += tx.amount;
      }
    }
  }

  // Loan money received into bKash / Bank / Hand Cash increases that account's balance (not income)
  for (const loan of data.loans || []) {
    if (loan.receivedAccount) {
      balances[loan.receivedAccount] += loan.amount;
    }
  }

  balances.loan =
    Math.round(
      (computeLoanTotals(data).totalOutstanding + computeUnsettledLoanDebtsTotal(data)) * 100
    ) / 100;

  return balances;
}

export const CATEGORIES: ExpenseCategory[] = ['খাবার', 'যাতায়াত', 'বিল', 'কেনাকাটা', 'অন্যান্য'];

export const ALL_CATEGORIES: ExpenseCategory[] = [
  'খাবার',
  'যাতায়াত',
  'বিল',
  'কেনাকাটা',
  'অন্যান্য',
  'দেনা পরিশোধ',
  'ঋণ পরিশোধ',
];

export const CATEGORY_LABELS_EN: Record<ExpenseCategory, string> = {
  খাবার: 'Food',
  যাতায়াত: 'Transport',
  বিল: 'Bills',
  কেনাকাটা: 'Shopping',
  অন্যান্য: 'Others',
  'দেনা পরিশোধ': 'Debt Repayment',
  'ঋণ পরিশোধ': 'Loan Repayment',
};

export function getCategoryLabel(category: ExpenseCategory, lang: Language = 'bn'): string {
  return lang === 'en' ? CATEGORY_LABELS_EN[category] : category;
}

export const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  খাবার: '#0F766E',
  যাতায়াত: '#0284C7',
  বিল: '#D97706',
  কেনাকাটা: '#7C3AED',
  অন্যান্য: '#64748B',
  'দেনা পরিশোধ': '#DB2777',
  'ঋণ পরিশোধ': '#DC2626',
};

export const CATEGORY_DOT_BG: Record<ExpenseCategory, string> = {
  খাবার: 'bg-teal-600',
  যাতায়াত: 'bg-sky-600',
  বিল: 'bg-amber-600',
  কেনাকাটা: 'bg-violet-600',
  অন্যান্য: 'bg-slate-500',
  'দেনা পরিশোধ': 'bg-pink-600',
  'ঋণ পরিশোধ': 'bg-red-600',
};

export function toBengaliDigits(input: number | string): string {
  return String(input).replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)]);
}

export function formatDigits(input: number | string, lang: Language = 'bn'): string {
  return lang === 'en' ? String(input) : toBengaliDigits(input);
}

export function toEnglishDigits(input: string): string {
  return input.replace(/[০-৯]/g, (char) => {
    const idx = BENGALI_DIGITS.indexOf(char);
    return idx >= 0 ? String(idx) : char;
  });
}

export function parseNumericInput(raw: string): number {
  const cleaned = toEnglishDigits(raw).replace(/,/g, '').trim();
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

function formatBangladeshiGrouping(intStr: string): string {
  if (intStr.length <= 3) return intStr;
  const lastThree = intStr.slice(-3);
  const rest = intStr.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

function formatInternationalGrouping(intStr: string): string {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatTaka(
  amount: number,
  options?: { showSign?: boolean; decimals?: boolean; lang?: Language }
): string {
  const lang = options?.lang ?? 'bn';
  const isNeg = amount < 0;
  const abs = Math.abs(amount);
  const rounded = options?.decimals ? Math.round(abs * 100) / 100 : Math.round(abs);
  const [intPart, decPart] = rounded.toString().split('.');
  const grouped =
    lang === 'en'
      ? formatInternationalGrouping(intPart)
      : formatBangladeshiGrouping(intPart);
  const formattedInt = formatDigits(grouped, lang);
  const formattedDec = decPart ? `.${formatDigits(decPart, lang)}` : '';
  const sign = isNeg ? '-' : options?.showSign && amount > 0 ? '+' : '';
  return `${sign}৳${formattedInt}${formattedDec}`;
}

export function formatPercent(value: number, lang: Language = 'bn'): string {
  return `${formatDigits(Math.round(value), lang)}%`;
}

export function getTodayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentMonthKey(): string {
  return getTodayISO().slice(0, 7);
}

export function getMonthKeyFromDate(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function getNextMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (m === 12) return `${y + 1}-01`;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

export function getPrevMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function getRemainingDaysInMonth(monthKey: string, todayIso: string): number {
  const totalDays = getDaysInMonth(monthKey);
  const todayMonth = todayIso.slice(0, 7);
  if (monthKey > todayMonth) return totalDays;
  if (monthKey < todayMonth) return 0;
  const currentDay = Number(todayIso.slice(8, 10));
  return Math.max(1, totalDays - currentDay + 1);
}

export function getElapsedDaysInMonth(monthKey: string, todayIso: string): number {
  const totalDays = getDaysInMonth(monthKey);
  const todayMonth = todayIso.slice(0, 7);
  if (monthKey < todayMonth) return totalDays;
  if (monthKey > todayMonth) return 0;
  return Math.max(1, Number(todayIso.slice(8, 10)));
}

export function formatBengaliMonthYear(monthKey: string, lang: Language = 'bn'): string {
  const [y, m] = monthKey.split('-').map(Number);
  const idx = (m - 1 + 12) % 12;
  if (lang === 'en') {
    return `${ENGLISH_MONTHS[idx] || ''} ${y}`;
  }
  return `${BENGALI_MONTHS[idx] || ''} ${toBengaliDigits(y)}`;
}

export function formatBengaliDate(
  isoDate: string,
  includeTodayLabel = false,
  lang: Language = 'bn'
): string {
  if (!isoDate || isoDate.length < 10) return '';
  const today = getTodayISO();
  if (includeTodayLabel && isoDate === today) {
    return `${lang === 'en' ? 'Today' : 'আজ'} · ${formatBengaliDate(isoDate, false, lang)}`;
  }
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yestIso = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;
  if (includeTodayLabel && isoDate === yestIso) {
    return `${lang === 'en' ? 'Yesterday' : 'গতকাল'} · ${formatBengaliDate(isoDate, false, lang)}`;
  }

  const [y, m, d] = isoDate.split('-').map(Number);
  const idx = (m - 1 + 12) % 12;
  if (lang === 'en') {
    return `${d} ${ENGLISH_SHORT_MONTHS[idx] || ''}, ${y}`;
  }
  return `${toBengaliDigits(d)} ${BENGALI_MONTHS[idx] || ''}, ${toBengaliDigits(y)}`;
}

export function formatShortBengaliDate(isoDate: string, lang: Language = 'bn'): string {
  if (!isoDate || isoDate.length < 10) return '';
  const [, m, d] = isoDate.split('-').map(Number);
  const idx = (m - 1 + 12) % 12;
  if (lang === 'en') {
    return `${d} ${ENGLISH_SHORT_MONTHS[idx] || ''}`;
  }
  return `${toBengaliDigits(d)} ${BENGALI_MONTHS[idx] || ''}`;
}

export function daysBetween(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.max(0, Math.floor((toUtc - fromUtc) / (1000 * 60 * 60 * 24)));
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function hashPin(pin: string): string {
  let h = 2166136261;
  for (let i = 0; i < pin.length; i++) {
    h ^= pin.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `h_${(h >>> 0).toString(16)}`;
}
