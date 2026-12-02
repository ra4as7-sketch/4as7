export type ExpenseCategory =
  | 'খাবার'
  | 'যাতায়াত'
  | 'বিল'
  | 'কেনাকাটা'
  | 'অন্যান্য'
  | 'দেনা পরিশোধ'
  | 'ঋণ পরিশোধ';

export type CashAccountId = 'bkash' | 'bank' | 'cash';
export type AccountId = CashAccountId | 'loan';

export type TabId = 'home' | 'expenses' | 'upcoming' | 'planning' | 'debts' | 'reports';

export interface ExpenseEntry {
  id: string;
  amount: number;
  category: ExpenseCategory;
  account: AccountId;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt: number;
  linkedDebtTxId?: string;
  linkedDebtSettlementId?: string;
  linkedLoanId?: string;
  linkedLoanRepaymentId?: string;
}

export interface IncomeEntry {
  id: string;
  amount: number;
  account: CashAccountId;
  date: string; // YYYY-MM-DD
  note: string;
  monthKey: string; // YYYY-MM
  createdAt: number;
  source?: string;
  linkedDebtTxId?: string;
}

export interface TransferEntry {
  id: string;
  fromAccount: CashAccountId;
  toAccount: CashAccountId;
  amount: number;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt: number;
}

export interface LoanEntry {
  id: string;
  lenderName: string;
  amount: number;
  date: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  note: string;
  receivedAccount?: CashAccountId; // set when loan money was received into bKash/Bank/Hand Cash
  linkedExpenseId?: string; // set when auto-created from a loan-funded expense
  createdAt: number;
}

export interface LoanRepayment {
  id: string;
  loanId: string;
  amount: number;
  fromAccount: CashAccountId;
  date: string; // YYYY-MM-DD
  note: string;
  linkedExpenseId?: string;
  createdAt: number;
}

export interface UpcomingItem {
  id: string;
  name: string;
  amount: number;
  expectedDate: string; // YYYY-MM-DD
  category: ExpenseCategory;
  isMonthlyRecurring: boolean;
  monthKey: string; // YYYY-MM
  completed: boolean;
  convertedExpenseId?: string;
  convertedDebtTxId?: string;
  createdAt: number;
}

export interface RecurringTemplate {
  id: string;
  name: string;
  amount: number;
  dayOfMonth: number;
  category: ExpenseCategory;
}

export interface MonthlyRecord {
  budget: number;
  categoryBudgets: Record<ExpenseCategory, number>;
}

export interface PlannedUpcomingItem {
  id: string;
  name: string;
  category: ExpenseCategory;
  estimatedAmount: number;
}

export interface NextMonthPlan {
  budget: number;
  plannedItems: PlannedUpcomingItem[];
}

export interface Friend {
  id: string;
  name: string;
  createdAt: number;
}

export type DebtTransactionType = 'gave' | 'took' | 'repayment_received' | 'repayment_paid';

export interface DebtSettlement {
  id: string;
  amount: number;
  expensePortionPaid?: number;
  extraCashPortionPaid?: number;
  account: CashAccountId;
  date: string; // YYYY-MM-DD
  linkedExpenseId?: string;
  createdAt: number;
}

export interface DebtTransaction {
  id: string;
  friendId: string;
  type: DebtTransactionType;
  amount: number;
  account: CashAccountId;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt: number;
  linkedExpenseId?: string;
  linkedIncomeId?: string;
  // Loan-funded expense debt (counted as expense only when settled)
  isLoanExpense?: boolean;
  expenseCategory?: ExpenseCategory;
  expensePortion?: number; // actual expense part (e.g. 70 out of 100 loan)
  extraCashAmount?: number; // extra cash received in hand (e.g. 30 out of 100 loan)
  extraCashAccount?: CashAccountId; // cash account that received extraCashAmount
  settlements?: DebtSettlement[];
  settledDate?: string; // YYYY-MM-DD when fully settled
}

export type Language = 'bn' | 'en';

export interface AppSettings {
  theme: 'light' | 'dark';
  language: Language;
  lastUsedAccount: CashAccountId;
  countExpensesInBudget: boolean;
  pinEnabled: boolean;
  pinHash: string;
  onboardingDismissed: boolean;
}

export interface HisabData {
  version: number;
  lastActiveMonth: string; // YYYY-MM
  openingBalances: Record<CashAccountId, number>;
  transfers: TransferEntry[];
  loans: LoanEntry[];
  loanRepayments: LoanRepayment[];
  months: Record<string, MonthlyRecord>;
  incomes: IncomeEntry[];
  expenses: ExpenseEntry[];
  upcoming: UpcomingItem[];
  recurringTemplates: RecurringTemplate[];
  nextMonthPlans: Record<string, NextMonthPlan>;
  friends: Friend[];
  debtTransactions: DebtTransaction[];
  settings: AppSettings;
}
