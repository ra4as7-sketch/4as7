import {
  AccountId,
  CashAccountId,
  CreditRecordKind,
  DebtTransaction,
  ExpenseEntry,
  Friend,
  HisabData,
  Language,
  LoanEntry,
  LoanRepayment,
} from '../types';
import {
  getCreditKind,
  getCreditRemaining,
  isCreditRecord,
  roundMoney,
} from './creditRecords';
import {
  ALL_CATEGORIES,
  BUILTIN_CATEGORIES,
  CATEGORIES,
  CATEGORY_COLORS,
  getCategoryColor,
  getCategoryDef,
  getCategoryGroupLabel,
  getCategoryLabel,
  normalizeCategoryId,
  PRIMARY_BUDGET_CATEGORY_IDS,
} from './categories';

export {
  ALL_CATEGORIES,
  BUILTIN_CATEGORIES,
  CATEGORIES,
  CATEGORY_COLORS,
  getCategoryColor,
  getCategoryDef,
  getCategoryGroupLabel,
  getCategoryLabel,
  normalizeCategoryId,
  PRIMARY_BUDGET_CATEGORY_IDS,
  roundMoney,
};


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
  bkash: '#E2136E',
  bank: '#0284C7',
  cash: '#1FA971',
  loan: '#7C5CFC',
};

export const ACCOUNT_DOT_BG: Record<AccountId, string> = {
  bkash: 'bg-[#E2136E]',
  bank: 'bg-[#0284C7]',
  cash: 'bg-[#1FA971]',
  loan: 'bg-[#7C5CFC]',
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

export interface BazarExtraDebtSummary {
  totalExtra: number;
  received: number;
  writtenOff: number;
  resolved: number;
  remaining: number;
  status: 'pending' | 'partial' | 'received' | 'written_off' | 'settled_mixed';
}

export function getBazarExtraDebtSummary(tx: DebtTransaction): BazarExtraDebtSummary {
  const resolutions = tx.bazarResolutions || [];
  let received = 0;
  let writtenOff = 0;
  for (const r of resolutions) {
    if (r.kind === 'receive') received += r.amount;
    else if (r.kind === 'writeoff') writtenOff += r.amount;
  }
  received = Math.round(received * 100) / 100;
  writtenOff = Math.round(writtenOff * 100) / 100;
  const resolved = Math.round((received + writtenOff) * 100) / 100;
  const remaining = Math.max(0, Math.round((tx.amount - resolved) * 100) / 100);
  let status: BazarExtraDebtSummary['status'] = 'pending';
  if (remaining === 0) {
    if (received > 0 && writtenOff === 0) status = 'received';
    else if (writtenOff > 0 && received === 0) status = 'written_off';
    else if (resolved > 0) status = 'settled_mixed';
    else status = 'received';
  } else if (resolved > 0) {
    status = 'partial';
  }
  return {
    totalExtra: tx.amount,
    received,
    writtenOff,
    resolved,
    remaining,
    status,
  };
}

export function getDebtTxRemaining(tx: DebtTransaction): number {
  if (tx.isBazarExtra) {
    return getBazarExtraDebtSummary(tx).remaining;
  }
  if (!tx.isLoanExpense) return tx.amount;
  return getCreditRemaining(tx);
}

export function computeUnsettledLoanDebtsTotal(
  data: HisabData,
  kindFilter?: CreditRecordKind
): number {
  const friendMap = new Map<string, Friend>();
  for (const f of data.friends || []) friendMap.set(f.id, f);

  let total = 0;
  for (const tx of data.debtTransactions || []) {
    if (!isCreditRecord(tx)) continue;
    const rem = getCreditRemaining(tx);
    if (rem <= 0) continue;
    if (kindFilter && getCreditKind(tx, friendMap) !== kindFilter) continue;
    total += rem;
  }
  return roundMoney(total);
}

export interface OpenCreditBreakdown {
  personLoanTotal: number;
  personLoanCount: number;
  storeCreditTotal: number;
  storeCreditCount: number;
  storeCount: number;
  total: number;
  openCount: number;
}

export function computeOpenCreditBreakdown(data: HisabData): OpenCreditBreakdown {
  const friendMap = new Map<string, Friend>();
  for (const f of data.friends || []) friendMap.set(f.id, f);

  let personLoanTotal = 0;
  let personLoanCount = 0;
  let storeCreditTotal = 0;
  let storeCreditCount = 0;
  const openStoreIds = new Set<string>();

  for (const tx of data.debtTransactions || []) {
    if (!isCreditRecord(tx)) continue;
    const rem = getCreditRemaining(tx);
    if (rem <= 0) continue;
    const kind = getCreditKind(tx, friendMap);
    if (kind === 'store_credit') {
      storeCreditTotal += rem;
      storeCreditCount++;
      openStoreIds.add(tx.friendId);
    } else {
      personLoanTotal += rem;
      personLoanCount++;
    }
  }

  return {
    personLoanTotal: roundMoney(personLoanTotal),
    personLoanCount,
    storeCreditTotal: roundMoney(storeCreditTotal),
    storeCreditCount,
    storeCount: openStoreIds.size,
    total: roundMoney(personLoanTotal + storeCreditTotal),
    openCount: personLoanCount + storeCreditCount,
  };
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
    // Write-off expense for a Bazar / Errand extra spending debt was already deducted from balance when extra was paid
    if (exp.isBazarWriteoff || exp.isErrandWriteoff) continue;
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

    if (tx.isBazarExtra) {
      // Deduct the extra amount paid out of pocket once, and restore any cash received back (without IncomeEntry)
      const acc = tx.account || 'cash';
      balances[acc] -= tx.amount;
      for (const res of tx.bazarResolutions || []) {
        if (res.kind === 'receive') {
          balances[res.account || 'cash'] += res.amount;
        }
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

  // Savings goal transfers: deposits deduct from cash account (not counted as expense); withdrawals return to cash account
  for (const stx of data.savingsTransactions || []) {
    const acc = stx.account || 'cash';
    if (stx.type === 'deposit') {
      balances[acc] -= stx.amount;
    } else if (stx.type === 'withdraw') {
      balances[acc] += stx.amount;
    }
  }

  balances.loan =
    Math.round(
      (computeLoanTotals(data).totalOutstanding + computeUnsettledLoanDebtsTotal(data)) * 100
    ) / 100;

  return balances;
}

export function computeSavingsSummary(data: HisabData): {
  savedByGoal: Record<string, number>;
  totalSaved: number;
} {
  const savedByGoal: Record<string, number> = {};
  for (const g of data.savingsGoals || []) {
    savedByGoal[g.id] = 0;
  }
  for (const stx of data.savingsTransactions || []) {
    if (!(stx.goalId in savedByGoal)) savedByGoal[stx.goalId] = 0;
    if (stx.type === 'deposit') savedByGoal[stx.goalId] += stx.amount;
    else savedByGoal[stx.goalId] -= stx.amount;
  }
  let totalSaved = 0;
  for (const [k, v] of Object.entries(savedByGoal)) {
    const clamped = Math.max(0, Math.round(v * 100) / 100);
    savedByGoal[k] = clamped;
    totalSaved += clamped;
  }
  return {
    savedByGoal,
    totalSaved: Math.round(totalSaved * 100) / 100,
  };
}

export function toBengaliDigits(input: number | string): string {
  return String(input).replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)]);
}

export const toBengaliNumber = toBengaliDigits;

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

export function formatCurrency(amount: number, lang: Language = 'bn'): string {
  return formatTaka(amount, { lang });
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

export const getMonthLabel = formatBengaliMonthYear;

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

export function formatDate(isoDate: string, lang: Language = 'bn'): string {
  return formatBengaliDate(isoDate, false, lang);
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

export function addDaysISO(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getYesterdayISO(todayIso = getTodayISO()): string {
  return addDaysISO(todayIso, -1);
}

export function getWeekStartISO(todayIso = getTodayISO()): string {
  const [y, m, d] = todayIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat (Saturday-first or Sunday-first 7d week; use last 7 days / Sat-Fri or Mon-Sun)
  // In Bangladesh, week starts Saturday (6) or Sunday (0); using Saturday start (day === 6 ? 0 : day + 1)
  const diffToSaturday = day === 6 ? 0 : day + 1;
  return addDaysISO(todayIso, -diffToSaturday);
}

export function formatBengaliTime(timestamp: number, lang: Language = 'bn'): string {
  if (!timestamp || !Number.isFinite(timestamp)) return '';
  const dt = new Date(timestamp);
  const h = dt.getHours();
  const m = dt.getMinutes();
  const h12 = h % 12 || 12;
  const minStr = String(m).padStart(2, '0');
  if (lang === 'en') {
    const ampm = h < 12 ? 'AM' : 'PM';
    return `${h12}:${minStr} ${ampm}`;
  }
  let period = 'সকাল';
  if (h >= 12 && h < 16) period = 'দুপুর';
  else if (h >= 16 && h < 18) period = 'বিকাল';
  else if (h >= 18 && h < 20) period = 'সন্ধ্যা';
  else if (h >= 20 || h < 5) period = 'রাত';
  return `${period} ${toBengaliDigits(h12)}:${toBengaliDigits(minStr)}`;
}

export function formatRelativeTime(
  timestamp: number,
  dateISO: string,
  lang: Language = 'bn'
): string {
  const todayISO = getTodayISO();
  const yesterdayISO = getYesterdayISO(todayISO);

  if (dateISO === todayISO) {
    if (timestamp && Number.isFinite(timestamp)) {
      const diffMs = Date.now() - timestamp;
      if (diffMs >= 0 && diffMs < 60 * 60 * 1000) {
        const mins = Math.max(1, Math.floor(diffMs / 60000));
        if (mins < 2) return lang === 'en' ? 'Just now' : 'এইমাত্র';
        return lang === 'en'
          ? `${mins} mins ago`
          : `${toBengaliDigits(mins)} মিনিট আগে`;
      }
      if (diffMs >= 60 * 60 * 1000 && diffMs < 12 * 60 * 60 * 1000) {
        const hrs = Math.floor(diffMs / 3600000);
        return lang === 'en'
          ? `${hrs} hour${hrs > 1 ? 's' : ''} ago`
          : `${toBengaliDigits(hrs)} ঘণ্টা আগে`;
      }
    }
    return lang === 'en' ? 'Today' : 'আজ';
  }

  if (dateISO === yesterdayISO) {
    return lang === 'en' ? 'Yesterday' : 'গতকাল';
  }

  return formatShortBengaliDate(dateISO, lang);
}

export interface NoSpendStats {
  currentStreak: number;
  bestStreak: number;
  earliestTrackedDate: string | null;
  expenseDates: Set<string>;
}

/**
 * Only entries in data.expenses break the no-spend streak.
 * Unsettled loan-funded expenses and savings goal deposits do NOT break the streak.
 */
export function computeNoSpendStats(data: HisabData, todayIso = getTodayISO()): NoSpendStats {
  const expenseDates = new Set<string>();
  const allDates: string[] = [];

  for (const e of data.expenses) {
    if (e.date && e.date <= todayIso) {
      expenseDates.add(e.date);
      allDates.push(e.date);
    }
  }
  for (const inc of data.incomes) {
    if (inc.date && inc.date <= todayIso) allDates.push(inc.date);
  }
  for (const tr of data.transfers || []) {
    if (tr.date && tr.date <= todayIso) allDates.push(tr.date);
  }
  for (const stx of data.savingsTransactions || []) {
    if (stx.date && stx.date <= todayIso) allDates.push(stx.date);
  }
  for (const tx of data.debtTransactions || []) {
    if (tx.date && tx.date <= todayIso) allDates.push(tx.date);
  }

  if (allDates.length === 0) {
    return {
      currentStreak: 0,
      bestStreak: 0,
      earliestTrackedDate: null,
      expenseDates,
    };
  }

  allDates.sort();
  const earliest = allDates[0];

  // Current consecutive no-spend days counting backwards from todayIso
  let currentStreak = 0;
  let cursor = todayIso;
  let guard = 0;
  while (cursor >= earliest && guard < 1500) {
    if (expenseDates.has(cursor)) break;
    currentStreak++;
    cursor = addDaysISO(cursor, -1);
    guard++;
  }

  // Best streak from earliest to todayIso
  let bestStreak = 0;
  let run = 0;
  let walk = earliest;
  guard = 0;
  while (walk <= todayIso && guard < 1500) {
    if (expenseDates.has(walk)) {
      run = 0;
    } else {
      run++;
      if (run > bestStreak) bestStreak = run;
    }
    walk = addDaysISO(walk, 1);
    guard++;
  }

  return {
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    earliestTrackedDate: earliest,
    expenseDates,
  };
}

export interface CategoryComparisonItem {
  categoryId: string;
  currentAmount: number;
  prevAmount: number;
  diffAmount: number;
  diffPercent: number | null; // null if prev was 0
}

export interface MonthEndSummaryData {
  monthKey: string;
  prevMonthKey: string;
  totalIncome: number;
  totalExpense: number;
  totalSavingsDeposited: number;
  totalSavingsWithdrawn: number;
  netSavings: number;
  netBalanceChange: number;
  prevTotalExpense: number;
  prevTotalIncome: number;
  expenseChangePercent: number | null;
  topCategories: { categoryId: string; amount: number; percent: number }[];
  highestSpendingDay: { date: string; amount: number } | null;
  noSpendDaysCount: number;
  trackedDaysInMonth: number;
  categoryComparisons: CategoryComparisonItem[];
  unsettledLoanDebtsCarriedOver: number;
}

export function computeMonthSummary(
  data: HisabData,
  monthKey: string,
  todayIso = getTodayISO()
): MonthEndSummaryData {
  const prevMonthKey = getPrevMonthKey(monthKey);
  const monthExpenses = data.expenses.filter((e) => getMonthKeyFromDate(e.date) === monthKey);
  const prevMonthExpenses = data.expenses.filter(
    (e) => getMonthKeyFromDate(e.date) === prevMonthKey
  );
  const monthIncomes = data.incomes.filter(
    (i) => i.monthKey === monthKey || getMonthKeyFromDate(i.date) === monthKey
  );
  const prevMonthIncomes = data.incomes.filter(
    (i) => i.monthKey === prevMonthKey || getMonthKeyFromDate(i.date) === prevMonthKey
  );
  const monthSavings = (data.savingsTransactions || []).filter(
    (s) => getMonthKeyFromDate(s.date) === monthKey
  );

  const totalExpense = Math.round(monthExpenses.reduce((s, e) => s + e.amount, 0) * 100) / 100;
  const prevTotalExpense =
    Math.round(prevMonthExpenses.reduce((s, e) => s + e.amount, 0) * 100) / 100;
  const totalIncome = Math.round(monthIncomes.reduce((s, i) => s + i.amount, 0) * 100) / 100;
  const prevTotalIncome =
    Math.round(prevMonthIncomes.reduce((s, i) => s + i.amount, 0) * 100) / 100;

  const totalSavingsDeposited =
    Math.round(
      monthSavings
        .filter((s) => s.type === 'deposit')
        .reduce((sum, s) => sum + s.amount, 0) * 100
    ) / 100;
  const totalSavingsWithdrawn =
    Math.round(
      monthSavings
        .filter((s) => s.type === 'withdraw')
        .reduce((sum, s) => sum + s.amount, 0) * 100
    ) / 100;
  const netSavings = Math.round((totalSavingsDeposited - totalSavingsWithdrawn) * 100) / 100;

  // Net cash flow change across accounts for the month (Income - Expense)
  const netBalanceChange = Math.round((totalIncome - totalExpense) * 100) / 100;

  const expenseChangePercent =
    prevTotalExpense > 0
      ? Math.round(((totalExpense - prevTotalExpense) / prevTotalExpense) * 100)
      : null;

  const curCatMap = new Map<string, number>();
  for (const e of monthExpenses) {
    const cid = normalizeCategoryId(e.category);
    curCatMap.set(cid, (curCatMap.get(cid) || 0) + e.amount);
  }
  const prevCatMap = new Map<string, number>();
  for (const e of prevMonthExpenses) {
    const cid = normalizeCategoryId(e.category);
    prevCatMap.set(cid, (prevCatMap.get(cid) || 0) + e.amount);
  }

  const topCategories = Array.from(curCatMap.entries())
    .map(([categoryId, amount]) => ({
      categoryId,
      amount: Math.round(amount * 100) / 100,
      percent: totalExpense > 0 ? (amount / totalExpense) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);

  const dayMap = new Map<string, number>();
  for (const e of monthExpenses) {
    dayMap.set(e.date, (dayMap.get(e.date) || 0) + e.amount);
  }
  let highestSpendingDay: { date: string; amount: number } | null = null;
  for (const [date, amount] of dayMap.entries()) {
    if (!highestSpendingDay || amount > highestSpendingDay.amount) {
      highestSpendingDay = { date, amount: Math.round(amount * 100) / 100 };
    }
  }

  const totalDays = getDaysInMonth(monthKey);
  const currentMonth = todayIso.slice(0, 7);
  const maxDayToCount =
    monthKey < currentMonth
      ? totalDays
      : monthKey > currentMonth
        ? 0
        : Number(todayIso.slice(8, 10));

  let noSpendDaysCount = 0;
  for (let d = 1; d <= maxDayToCount; d++) {
    const iso = `${monthKey}-${String(d).padStart(2, '0')}`;
    if (!dayMap.has(iso)) noSpendDaysCount++;
  }

  const allCatIds = new Set([...curCatMap.keys(), ...prevCatMap.keys()]);
  const categoryComparisons: CategoryComparisonItem[] = Array.from(allCatIds)
    .map((categoryId) => {
      const currentAmount = Math.round((curCatMap.get(categoryId) || 0) * 100) / 100;
      const prevAmount = Math.round((prevCatMap.get(categoryId) || 0) * 100) / 100;
      const diffAmount = Math.round((currentAmount - prevAmount) * 100) / 100;
      const diffPercent =
        prevAmount > 0 ? Math.round(((currentAmount - prevAmount) / prevAmount) * 100) : null;
      return { categoryId, currentAmount, prevAmount, diffAmount, diffPercent };
    })
    .sort((a, b) => b.currentAmount - a.currentAmount || b.prevAmount - a.prevAmount);

  const unsettledLoanDebtsCarriedOver =
    Math.round(
      (computeUnsettledLoanDebtsTotal(data) + computeLoanTotals(data).totalOutstanding) * 100
    ) / 100;

  return {
    monthKey,
    prevMonthKey,
    totalIncome,
    totalExpense,
    totalSavingsDeposited,
    totalSavingsWithdrawn,
    netSavings,
    netBalanceChange,
    prevTotalExpense,
    prevTotalIncome,
    expenseChangePercent,
    topCategories,
    highestSpendingDay,
    noSpendDaysCount,
    trackedDaysInMonth: maxDayToCount,
    categoryComparisons,
    unsettledLoanDebtsCarriedOver,
  };
}

export interface CategoryBudgetProgress {
  categoryId: string;
  limit: number;
  estimated: number;
  actual: number;
  percent: number;
  estimatedPercent: number;
}

export interface MonthBudgetProgress {
  monthKey: string;
  budget: number;
  estimatedTotal: number;
  actualSpent: number;
  remainingBudget: number;
  actualPercent: number;
  estimatedPercent: number;
  estimatedOverBudget: number;
  actualOverBudget: number;
  estimatedItemsCount: number;
  tickedItemsCount: number;
  countAllExpenses: boolean;
  byCategory: Record<string, { estimated: number; actual: number }>;
  categoryProgressList: CategoryBudgetProgress[];
}

/**
 * Connected Monthly Budget computation:
 * - estimatedTotal = sum of estimatedAmount for month's estimatedExpenses
 * - When countExpensesInBudget is OFF (default): actualSpent = sum of actualAmount of ticked estimated items
 * - When countExpensesInBudget is ON: actualSpent = all daily expenses in month (+ any ticked estimated item not already in month's expenses)
 */
export function computeMonthBudgetProgress(
  data: HisabData,
  monthKey: string
): MonthBudgetProgress {
  const countAllExpenses = Boolean(data.settings.countExpensesInBudget);
  const monthRecord = data.months?.[monthKey] || { budget: 0, categoryBudgets: {} };
  const budget = Math.max(0, monthRecord.budget || 0);

  const monthEstItems = (data.estimatedExpenses || []).filter(
    (item) => item.monthKey === monthKey
  );
  const monthExpenses = (data.expenses || []).filter(
    (e) => getMonthKeyFromDate(e.date) === monthKey
  );
  const monthExpenseIds = new Set(monthExpenses.map((e) => e.id));

  let estimatedTotal = 0;
  let actualSpent = 0;
  let tickedItemsCount = 0;
  const byCategory: Record<string, { estimated: number; actual: number }> = {};

  const ensureCat = (cid: string) => {
    if (!byCategory[cid]) byCategory[cid] = { estimated: 0, actual: 0 };
    return byCategory[cid];
  };

  for (const item of monthEstItems) {
    const cid = normalizeCategoryId(item.category);
    const estAmt = Math.max(0, item.estimatedAmount || 0);
    estimatedTotal += estAmt;
    ensureCat(cid).estimated += estAmt;
    if (item.completed) {
      tickedItemsCount++;
      const actAmt = Math.max(0, item.actualAmount ?? estAmt);
      if (!countAllExpenses) {
        actualSpent += actAmt;
        ensureCat(cid).actual += actAmt;
      } else if (!item.linkedExpenseId || !monthExpenseIds.has(item.linkedExpenseId)) {
        // Fallback if ticked item's linked expense wasn't dated inside monthKey
        actualSpent += actAmt;
        ensureCat(cid).actual += actAmt;
      }
    }
  }

  if (countAllExpenses) {
    for (const exp of monthExpenses) {
      const cid = normalizeCategoryId(exp.category);
      actualSpent += exp.amount;
      ensureCat(cid).actual += exp.amount;
    }
  }

  estimatedTotal = Math.round(estimatedTotal * 100) / 100;
  actualSpent = Math.round(actualSpent * 100) / 100;
  for (const val of Object.values(byCategory)) {
    val.estimated = Math.round(val.estimated * 100) / 100;
    val.actual = Math.round(val.actual * 100) / 100;
  }

  const remainingBudget = Math.round((budget - actualSpent) * 100) / 100;
  const actualPercent = budget > 0 ? (actualSpent / budget) * 100 : actualSpent > 0 ? 100 : 0;
  const estimatedPercent =
    budget > 0 ? (estimatedTotal / budget) * 100 : estimatedTotal > 0 ? 100 : 0;
  const estimatedOverBudget =
    budget > 0 && estimatedTotal > budget
      ? Math.round((estimatedTotal - budget) * 100) / 100
      : 0;
  const actualOverBudget =
    budget > 0 && actualSpent > budget
      ? Math.round((actualSpent - budget) * 100) / 100
      : 0;

  const catKeys = new Set<string>([
    ...Object.keys(monthRecord.categoryBudgets || {}),
    ...Object.keys(byCategory),
  ]);
  const categoryProgressList: CategoryBudgetProgress[] = [];
  for (const rawCat of catKeys) {
    const cid = normalizeCategoryId(rawCat);
    const limit = monthRecord.categoryBudgets?.[cid] || monthRecord.categoryBudgets?.[rawCat] || 0;
    if (limit <= 0) continue;
    const stats = byCategory[cid] || { estimated: 0, actual: 0 };
    categoryProgressList.push({
      categoryId: cid,
      limit,
      estimated: stats.estimated,
      actual: stats.actual,
      percent: (stats.actual / limit) * 100,
      estimatedPercent: (stats.estimated / limit) * 100,
    });
  }
  categoryProgressList.sort((a, b) => b.percent - a.percent || b.limit - a.limit);

  return {
    monthKey,
    budget,
    estimatedTotal,
    actualSpent,
    remainingBudget,
    actualPercent,
    estimatedPercent,
    estimatedOverBudget,
    actualOverBudget,
    estimatedItemsCount: monthEstItems.length,
    tickedItemsCount,
    countAllExpenses,
    byCategory,
    categoryProgressList,
  };
}


