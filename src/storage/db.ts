import {
  AccountId,
  AppSettings,
  CashAccountId,
  ExpenseCategory,
  HisabData,
  MonthlyRecord,
  UpcomingItem,
} from '../types';
import {
  ALL_CATEGORIES,
  CASH_ACCOUNTS,
  generateId,
  getCurrentMonthKey,
  getDaysInMonth,
  getNextMonthKey,
  getTodayISO,
} from '../utils/bengali';

const STORAGE_KEY = 'hisab_app_data_v1';
const THEME_KEY = 'hisab_theme';
const LANG_KEY = 'hisab_lang';
const IDB_NAME = 'hisab_indexed_db';
const IDB_STORE = 'state';
const IDB_RECORD_KEY = 'hisab_main';

export function createEmptyCategoryBudgets(): Record<ExpenseCategory, number> {
  return {
    খাবার: 0,
    যাতায়াত: 0,
    বিল: 0,
    কেনাকাটা: 0,
    অন্যান্য: 0,
    'দেনা পরিশোধ': 0,
    'ঋণ পরিশোধ': 0,
  };
}

export function createEmptyMonthRecord(): MonthlyRecord {
  return {
    budget: 0,
    categoryBudgets: createEmptyCategoryBudgets(),
  };
}

export function createEmptyData(): HisabData {
  const currentMonth = getCurrentMonthKey();
  const prefersDark =
    typeof window !== 'undefined' &&
    (localStorage.getItem(THEME_KEY) === 'dark' ||
      (!localStorage.getItem(THEME_KEY) &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches));
  const savedLang =
    typeof window !== 'undefined' && localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'bn';

  const settings: AppSettings = {
    theme: prefersDark ? 'dark' : 'light',
    language: savedLang,
    lastUsedAccount: 'cash',
    countExpensesInBudget: false,
    pinEnabled: false,
    pinHash: '',
    onboardingDismissed: false,
  };

  return {
    version: 1,
    lastActiveMonth: currentMonth,
    openingBalances: {
      bkash: 0,
      bank: 0,
      cash: 0,
    },
    transfers: [],
    loans: [],
    loanRepayments: [],
    months: {
      [currentMonth]: createEmptyMonthRecord(),
    },
    incomes: [],
    expenses: [],
    upcoming: [],
    recurringTemplates: [],
    nextMonthPlans: {},
    friends: [],
    debtTransactions: [],
    settings,
  };
}

export function createSampleData(existingSettings?: AppSettings): HisabData {
  const today = getTodayISO();
  const currentMonth = getCurrentMonthKey();
  const nextMonth = getNextMonthKey(currentMonth);
  const year = currentMonth.slice(0, 4);
  const mon = currentMonth.slice(5, 7);
  const dayNum = Math.max(1, Number(today.slice(8, 10)));
  const dateAtDay = (d: number) => `${year}-${mon}-${String(Math.min(dayNum, Math.max(1, d))).padStart(2, '0')}`;
  const futureDay = (d: number) => {
    const maxD = getDaysInMonth(currentMonth);
    return `${year}-${mon}-${String(Math.min(maxD, Math.max(dayNum, d))).padStart(2, '0')}`;
  };

  const base = createEmptyData();
  base.settings = existingSettings
    ? { ...existingSettings, onboardingDismissed: true }
    : { ...base.settings, onboardingDismissed: true };

  const isEn = base.settings.language === 'en';

  base.openingBalances = {
    bkash: 4500,
    bank: 12000,
    cash: 2500,
  };

  base.transfers = [
    {
      id: generateId(),
      fromAccount: 'bkash',
      toAccount: 'cash',
      amount: 1000,
      date: dateAtDay(Math.max(1, dayNum - 1)),
      note: isEn ? 'Cash out for daily expenses' : 'দৈনিক খরচের জন্য ক্যাশ আউট',
      createdAt: Date.now() - 86400000,
    },
  ];

  base.months[currentMonth] = {
    budget: 18000,
    categoryBudgets: {
      খাবার: 6000,
      যাতায়াত: 2500,
      বিল: 4500,
      কেনাকাটা: 3000,
      অন্যান্য: 2000,
      'দেনা পরিশোধ': 0,
      'ঋণ পরিশোধ': 0,
    },
  };

  base.incomes = [
    {
      id: generateId(),
      amount: 2500,
      account: 'bkash',
      date: dateAtDay(1),
      note: isEn ? 'Tuition / Pocket money' : 'টিউশনি / হাতখরচ',
      monthKey: currentMonth,
      createdAt: Date.now() - 86400000 * 3,
    },
  ];

  base.expenses = [
    {
      id: generateId(),
      amount: 180,
      category: 'খাবার',
      account: 'cash',
      date: today,
      note: isEn ? 'Lunch' : 'দুপুরের খাবার',
      createdAt: Date.now() - 3600000 * 4,
    },
    {
      id: generateId(),
      amount: 70,
      category: 'যাতায়াত',
      account: 'cash',
      date: today,
      note: isEn ? 'Rickshaw & bus fare' : 'রিকশা ও বাস ভাড়া',
      createdAt: Date.now() - 3600000 * 2,
    },
    {
      id: generateId(),
      amount: 420,
      category: 'খাবার',
      account: 'bkash',
      date: dateAtDay(Math.max(1, dayNum - 1)),
      note: isEn ? 'Weekly groceries' : 'সাপ্তাহিক বাজার',
      createdAt: Date.now() - 86400000,
    },
    {
      id: generateId(),
      amount: 1200,
      category: 'কেনাকাটা',
      account: 'bank',
      date: dateAtDay(Math.max(1, dayNum - 2)),
      note: isEn ? 'Notebooks & essentials' : 'নোটবুক ও প্রয়োজনীয় সামগ্রী',
      createdAt: Date.now() - 86400000 * 2,
    },
  ];

  const rentTemplateId = generateId();
  const netTemplateId = generateId();

  base.recurringTemplates = [
    {
      id: rentTemplateId,
      name: isEn ? 'House Rent' : 'বাসা ভাড়া',
      amount: 5500,
      dayOfMonth: 5,
      category: 'বিল',
    },
    {
      id: netTemplateId,
      name: isEn ? 'WiFi & Mobile Bill' : 'ওয়াইফাই ও মোবাইল বিল',
      amount: 1100,
      dayOfMonth: 10,
      category: 'বিল',
    },
  ];

  base.upcoming = [
    {
      id: generateId(),
      name: isEn ? 'House Rent' : 'বাসা ভাড়া',
      amount: 5500,
      expectedDate: futureDay(5),
      category: 'বিল',
      isMonthlyRecurring: true,
      monthKey: currentMonth,
      completed: false,
      createdAt: Date.now() - 86400000,
    },
    {
      id: generateId(),
      name: isEn ? 'WiFi & Mobile Bill' : 'ওয়াইফাই ও মোবাইল বিল',
      amount: 1100,
      expectedDate: futureDay(10),
      category: 'বিল',
      isMonthlyRecurring: true,
      monthKey: currentMonth,
      completed: false,
      createdAt: Date.now() - 86400000,
    },
  ];

  base.nextMonthPlans[nextMonth] = {
    budget: 19000,
    plannedItems: [
      {
        id: generateId(),
        name: isEn ? 'Winter Jacket' : 'শীতের পোশাক',
        category: 'কেনাকাটা',
        estimatedAmount: 2500,
      },
    ],
  };

  const friend1 = generateId();
  const friend2 = generateId();
  const friend1Name = isEn ? 'Rafi' : 'রাফি';
  const friend2Name = isEn ? 'Sakib' : 'সাকিব';

  base.friends = [
    { id: friend1, name: friend1Name, createdAt: Date.now() - 86400000 * 10 },
    { id: friend2, name: friend2Name, createdAt: Date.now() - 86400000 * 5 },
  ];

  const fiveDaysAgo = new Date();
  fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 5);
  const fiveDaysIso = `${fiveDaysAgo.getFullYear()}-${String(fiveDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(fiveDaysAgo.getDate()).padStart(2, '0')}`;

  const sampleRepayTxId = generateId();
  const sampleRepayIncomeId = generateId();

  base.incomes.push({
    id: sampleRepayIncomeId,
    amount: 300,
    account: 'bkash',
    date: today,
    note: friend1Name,
    source: 'দেনা ফেরত',
    monthKey: currentMonth,
    createdAt: Date.now() - 3600000 * 5,
    linkedDebtTxId: sampleRepayTxId,
  });

  base.debtTransactions = [
    {
      id: generateId(),
      friendId: friend1,
      type: 'gave',
      amount: 800,
      account: 'bkash',
      date: fiveDaysIso,
      note: isEn ? 'Dinner bill' : 'রাতের খাবারের বিল',
      createdAt: Date.now() - 86400000 * 5,
    },
    {
      id: sampleRepayTxId,
      friendId: friend1,
      type: 'repayment_received',
      amount: 300,
      account: 'bkash',
      date: today,
      note: '',
      createdAt: Date.now() - 3600000 * 5,
      linkedIncomeId: sampleRepayIncomeId,
    },
    {
      id: generateId(),
      friendId: friend2,
      type: 'took',
      amount: 250,
      account: 'cash',
      date: today,
      note: isEn ? 'Borrowed for books' : 'বই কেনার সময় নিয়েছিলাম',
      createdAt: Date.now() - 3600000 * 3,
    },
    {
      id: generateId(),
      friendId: friend2,
      type: 'took',
      amount: 500,
      account: 'cash',
      date: today,
      note: isEn ? 'Snacks & tea' : 'সন্ধ্যার নাস্তা',
      createdAt: Date.now() - 3600000 * 1,
      isLoanExpense: true,
      expenseCategory: 'খাবার',
      expensePortion: 350,
      extraCashAmount: 150,
      extraCashAccount: 'cash',
      settlements: [],
    },
  ];

  const sampleLoanId = generateId();
  const sampleLoanDueDate = futureDay(Math.min(getDaysInMonth(currentMonth), dayNum + 4));
  base.loans = [
    {
      id: sampleLoanId,
      lenderName: isEn ? 'Karim Bhai' : 'করিম ভাই',
      amount: 2000,
      date: dateAtDay(Math.max(1, dayNum - 3)),
      dueDate: sampleLoanDueDate,
      note: isEn ? 'Short-term cash loan' : 'জরুরি প্রয়োজনে নেওয়া',
      receivedAccount: 'bkash',
      createdAt: Date.now() - 86400000 * 3,
    },
  ];

  const sampleRepayLoanId = generateId();
  const sampleLoanExpId = generateId();
  base.expenses.push({
    id: sampleLoanExpId,
    amount: 500,
    category: 'ঋণ পরিশোধ',
    account: 'cash',
    date: today,
    note: isEn ? 'Karim Bhai' : 'করিম ভাই',
    createdAt: Date.now() - 3600000 * 2,
    linkedLoanId: sampleLoanId,
    linkedLoanRepaymentId: sampleRepayLoanId,
  });
  base.loanRepayments = [
    {
      id: sampleRepayLoanId,
      loanId: sampleLoanId,
      amount: 500,
      fromAccount: 'cash',
      date: today,
      note: isEn ? 'First installment' : 'প্রথম কিস্তি',
      linkedExpenseId: sampleLoanExpId,
      createdAt: Date.now() - 3600000 * 2,
    },
  ];

  return base;
}

export function applyMonthRollover(data: HisabData): HisabData {
  const currentMonth = getCurrentMonthKey();
  if (!data.lastActiveMonth) {
    return { ...data, lastActiveMonth: currentMonth };
  }
  if (data.lastActiveMonth >= currentMonth) {
    if (!data.months[currentMonth]) {
      return {
        ...data,
        months: {
          ...data.months,
          [currentMonth]: createEmptyMonthRecord(),
        },
      };
    }
    return data;
  }

  let updated: HisabData = {
    ...data,
    months: { ...data.months },
    upcoming: [...data.upcoming],
    nextMonthPlans: { ...data.nextMonthPlans },
  };

  let cursor = data.lastActiveMonth;
  let guard = 0;
  while (cursor < currentMonth && guard < 24) {
    guard++;
    const nextM = getNextMonthKey(cursor);
    const plan = updated.nextMonthPlans[nextM];
    const prevRecord = updated.months[cursor] || createEmptyMonthRecord();

    if (!updated.months[nextM]) {
      updated.months[nextM] = {
        budget: plan && plan.budget > 0 ? plan.budget : prevRecord.budget,
        categoryBudgets: { ...prevRecord.categoryBudgets },
      };
    }

    const existingForNext = updated.upcoming.filter((u) => u.monthKey === nextM);
    const existingNames = new Set(existingForNext.map((u) => u.name.trim()));
    const maxDay = getDaysInMonth(nextM);

    // 1. Add recurring templates
    for (const tpl of updated.recurringTemplates) {
      if (!existingNames.has(tpl.name.trim())) {
        const day = String(Math.min(maxDay, Math.max(1, tpl.dayOfMonth))).padStart(2, '0');
        const item: UpcomingItem = {
          id: generateId(),
          name: tpl.name,
          amount: tpl.amount,
          expectedDate: `${nextM}-${day}`,
          category: tpl.category,
          isMonthlyRecurring: true,
          monthKey: nextM,
          completed: false,
          createdAt: Date.now(),
        };
        updated.upcoming.push(item);
        existingNames.add(tpl.name.trim());
      }
    }

    // 2. Add planned items from nextMonthPlans
    if (plan && plan.plannedItems.length > 0) {
      for (const pItem of plan.plannedItems) {
        if (!existingNames.has(pItem.name.trim())) {
          updated.upcoming.push({
            id: generateId(),
            name: pItem.name,
            amount: pItem.estimatedAmount,
            expectedDate: `${nextM}-01`,
            category: pItem.category,
            isMonthlyRecurring: false,
            monthKey: nextM,
            completed: false,
            createdAt: Date.now(),
          });
          existingNames.add(pItem.name.trim());
        }
      }
    }

    cursor = nextM;
  }

  updated.lastActiveMonth = currentMonth;
  return updated;
}

function normalizeLoadedData(raw: Partial<HisabData>): HisabData {
  const empty = createEmptyData();
  const months: Record<string, MonthlyRecord> = {};

  if (raw.months && typeof raw.months === 'object') {
    for (const [k, v] of Object.entries(raw.months)) {
      const catBudgets = createEmptyCategoryBudgets();
      if (v && v.categoryBudgets) {
        for (const cat of ALL_CATEGORIES) {
          const val = Number(v.categoryBudgets[cat]);
          catBudgets[cat] = Number.isFinite(val) && val >= 0 ? val : 0;
        }
      }
      months[k] = {
        budget: v && Number.isFinite(Number(v.budget)) && Number(v.budget) >= 0 ? Number(v.budget) : 0,
        categoryBudgets: catBudgets,
      };
    }
  }

  const currentMonth = getCurrentMonthKey();
  if (!months[currentMonth]) {
    months[currentMonth] = createEmptyMonthRecord();
  }

  const isValidCashAccount = (a: unknown): a is CashAccountId =>
    a === 'bkash' || a === 'bank' || a === 'cash';
  const isValidExpenseAccount = (a: unknown): a is AccountId =>
    isValidCashAccount(a) || a === 'loan';

  const openingBalances: Record<CashAccountId, number> = {
    bkash: 0,
    bank: 0,
    cash: 0,
  };
  if (raw.openingBalances && typeof raw.openingBalances === 'object') {
    for (const acc of CASH_ACCOUNTS) {
      const val = Number(raw.openingBalances[acc]);
      openingBalances[acc] = Number.isFinite(val) && val >= 0 ? val : 0;
    }
  }

  const normalized: HisabData = {
    version: 1,
    lastActiveMonth: typeof raw.lastActiveMonth === 'string' ? raw.lastActiveMonth : currentMonth,
    openingBalances,
    transfers: Array.isArray(raw.transfers) ? raw.transfers : [],
    loans: Array.isArray(raw.loans) ? raw.loans : [],
    loanRepayments: Array.isArray(raw.loanRepayments) ? raw.loanRepayments : [],
    months,
    incomes: Array.isArray(raw.incomes)
      ? raw.incomes.map((i) => ({
          ...i,
          account: isValidCashAccount(i.account) ? i.account : 'cash',
        }))
      : [],
    expenses: Array.isArray(raw.expenses)
      ? raw.expenses.map((e) => ({
          ...e,
          account: isValidExpenseAccount(e.account) ? e.account : 'cash',
        }))
      : [],
    upcoming: Array.isArray(raw.upcoming) ? raw.upcoming : [],
    recurringTemplates: Array.isArray(raw.recurringTemplates) ? raw.recurringTemplates : [],
    nextMonthPlans: raw.nextMonthPlans && typeof raw.nextMonthPlans === 'object' ? raw.nextMonthPlans : {},
    friends: Array.isArray(raw.friends) ? raw.friends : [],
    debtTransactions: Array.isArray(raw.debtTransactions)
      ? raw.debtTransactions.map((t) => {
          const expPortion =
            t.isLoanExpense && typeof t.expensePortion === 'number' && Number.isFinite(t.expensePortion)
              ? Math.max(0, Math.min(t.amount, t.expensePortion))
              : t.isLoanExpense
                ? t.amount
                : undefined;
          const extraCash =
            t.isLoanExpense && typeof expPortion === 'number'
              ? Math.max(0, Math.round((t.amount - expPortion) * 100) / 100)
              : undefined;
          return {
            ...t,
            account: isValidCashAccount(t.account) ? t.account : 'cash',
            expensePortion: expPortion,
            extraCashAmount: extraCash,
            extraCashAccount:
              extraCash && extraCash > 0
                ? isValidCashAccount(t.extraCashAccount)
                  ? t.extraCashAccount
                  : 'cash'
                : undefined,
            settlements: Array.isArray(t.settlements)
              ? t.settlements.map((s) => ({
                  ...s,
                  account: isValidCashAccount(s.account) ? s.account : 'cash',
                  expensePortionPaid:
                    typeof s.expensePortionPaid === 'number'
                      ? s.expensePortionPaid
                      : s.linkedExpenseId
                        ? s.amount
                        : 0,
                  extraCashPortionPaid:
                    typeof s.extraCashPortionPaid === 'number'
                      ? s.extraCashPortionPaid
                      : s.linkedExpenseId
                        ? 0
                        : s.amount,
                }))
              : t.isLoanExpense
                ? []
                : undefined,
          };
        })
      : [],
    settings: {
      theme: raw.settings?.theme === 'dark' ? 'dark' : raw.settings?.theme === 'light' ? 'light' : empty.settings.theme,
      language: raw.settings?.language === 'en' ? 'en' : raw.settings?.language === 'bn' ? 'bn' : empty.settings.language,
      lastUsedAccount: isValidCashAccount(raw.settings?.lastUsedAccount)
        ? raw.settings.lastUsedAccount
        : 'cash',
      countExpensesInBudget: Boolean(raw.settings?.countExpensesInBudget),
      pinEnabled: Boolean(raw.settings?.pinEnabled),
      pinHash: typeof raw.settings?.pinHash === 'string' ? raw.settings.pinHash : '',
      onboardingDismissed: Boolean(raw.settings?.onboardingDismissed),
    },
  };

  return applyMonthRollover(normalized);
}

function openIDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveToIndexedDB(data: HisabData): Promise<void> {
  const db = await openIDB();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(data, IDB_RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // fallback handled by localStorage
  }
}

export async function loadFromIndexedDB(): Promise<HisabData | null> {
  const db = await openIDB();
  if (!db) return null;
  try {
    return await new Promise<HisabData | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_RECORD_KEY);
      req.onsuccess = () => resolve(req.result ? normalizeLoadedData(req.result) : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export function loadInitialDataSync(): { data: HisabData; isBrandNew: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { data: createEmptyData(), isBrandNew: true };
    }
    const parsed = JSON.parse(raw);
    return { data: normalizeLoadedData(parsed), isBrandNew: false };
  } catch {
    return { data: createEmptyData(), isBrandNew: true };
  }
}

export function persistData(data: HisabData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    localStorage.setItem(THEME_KEY, data.settings.theme);
    localStorage.setItem(LANG_KEY, data.settings.language);
  } catch {
    // ignore quota errors
  }
  void saveToIndexedDB(data);
}

export function validateBackupJson(jsonText: string): HisabData | null {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!('months' in parsed) && !('expenses' in parsed) && !('friends' in parsed)) {
      return null;
    }
    return normalizeLoadedData(parsed as Partial<HisabData>);
  } catch {
    return null;
  }
}
