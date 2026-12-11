export type ExpenseCategory = string;

export type CategoryGroupId =
  | 'food'
  | 'stay'
  | 'transport'
  | 'education'
  | 'health'
  | 'bills'
  | 'personal'
  | 'social'
  | 'tech'
  | 'others'
  | 'savings'
  | 'system';

export interface CategoryDef {
  id: string;
  groupId: CategoryGroupId;
  nameBn: string;
  nameEn: string;
  color: string;
  emoji?: string;
  isSystem?: boolean;
}

export interface CustomCategory {
  id: string;
  groupId: CategoryGroupId;
  nameBn: string;
  nameEn: string;
  color: string;
  emoji?: string;
  createdAt: number;
}

export type CashAccountId = 'bkash' | 'bank' | 'cash';
export type AccountId = CashAccountId | 'loan';
export type ExpensePaymentSource = AccountId | 'credit';

export type TabId =
  | 'home'
  | 'expenses'
  | 'bazar'
  | 'upcoming'
  | 'accounts'
  | 'debts'
  | 'reports'
  | 'savings'
  | 'settings';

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
  linkedBatchId?: string;
  isStoreCreditPayment?: boolean;
  linkedLoanId?: string;
  linkedLoanRepaymentId?: string;
  linkedUpcomingId?: string;
  linkedEstimatedId?: string;
  linkedBazarTripId?: string;
  isBazarWriteoff?: boolean;
  linkedErrandId?: string;
  linkedErrandLineId?: string;
  isErrandWriteoff?: boolean;
  noteMeta?: SystemNoteMeta;
}

export type SystemNoteMeta =
  | {
      kind: 'loan_settlement';
      partyName: string;
      category: ExpenseCategory;
      origNote?: string;
      isStoreCredit?: boolean;
    }
  | {
      kind: 'debt_repayment';
      partyName: string;
      origNote?: string;
    }
  | {
      kind: 'debt_split';
      origNote: string;
      totalPeople: number;
    }
  | {
      kind: 'expense_split_my_share';
      origNote: string;
    }
  | {
      kind: 'bazar_extra';
      partyName: string;
      itemsPreview: string;
    }
  | {
      kind: 'bazar_writeoff';
      partyName: string;
      origNote?: string;
    }
  | {
      kind: 'bazar_leftover_income';
      fromWhom: string;
    }
  | {
      kind: 'bazar_trip_expense';
      tripNote?: string;
      itemsPreview: string;
    }
  | {
      kind: 'bazar_group_expense';
      groupNameBn: string;
      groupNameEn: string;
      itemsPreview: string;
    }
  | {
      kind: 'errand_extra';
      partyName: string;
      errandTitle: string;
    }
  | {
      kind: 'errand_writeoff';
      partyName: string;
      errandTitle?: string;
    }
  | {
      kind: 'errand_leftover_income';
      fromWhom: string;
      errandTitle: string;
    }
  | {
      kind: 'errand_own_expense';
      errandTitle: string;
      itemTitle: string;
    };

export interface ExpenseTemplate {
  id: string;
  name: string;
  amount: number;
  category: ExpenseCategory;
  account: CashAccountId;
  emoji?: string;
  createdAt: number;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  targetDate?: string; // YYYY-MM-DD
  createdAt: number;
}

export interface SavingsTransaction {
  id: string;
  goalId: string;
  type: 'deposit' | 'withdraw';
  amount: number;
  account: CashAccountId;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt: number;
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
  linkedBazarTripId?: string;
  linkedErrandId?: string;
  noteMeta?: SystemNoteMeta;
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
  isAutoFromLoanExpense?: boolean;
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
  note?: string;
  isMonthlyRecurring: boolean;
  monthKey: string; // YYYY-MM
  completed: boolean;
  paidDate?: string; // YYYY-MM-DD
  paidAmount?: number;
  paidAccount?: AccountId;
  nextRecurringItemId?: string;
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

export interface EstimatedExpenseItem {
  id: string;
  name: string;
  category: ExpenseCategory;
  estimatedAmount: number;
  note?: string;
  monthKey: string; // YYYY-MM
  completed: boolean;
  actualAmount?: number;
  paidAccount?: CashAccountId;
  paidDate?: string; // YYYY-MM-DD
  linkedExpenseId?: string;
  createdAt: number;
}

export interface MonthlyRecord {
  budget: number;
  categoryBudgets: Record<string, number>;
}

export type PartyType = 'person' | 'store' | 'friend';

export interface Friend {
  id: string;
  name: string;
  partyType?: PartyType;
  hiddenFromSuggestions?: boolean;
  createdAt: number;
}

export type DebtTransactionType = 'gave' | 'took' | 'repayment_received' | 'repayment_paid';
export type CreditRecordKind = 'person_loan' | 'store_credit';
export type CreditSettlementStatus = 'unpaid' | 'partial' | 'settled' | 'cancelled';

export interface DebtSettlement {
  id: string;
  amount: number;
  expensePortionPaid?: number;
  extraCashPortionPaid?: number;
  account: CashAccountId;
  date: string; // YYYY-MM-DD
  linkedExpenseId?: string;
  batchId?: string;
  createdAt: number;
}

export interface BazarDebtResolution {
  id: string;
  kind: 'receive' | 'writeoff';
  amount: number;
  account?: CashAccountId;
  date: string; // YYYY-MM-DD
  note?: string;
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
  dueDate?: string; // YYYY-MM-DD (optional due date for store credit / loan)
  note: string;
  createdAt: number;
  linkedExpenseId?: string;
  linkedIncomeId?: string;
  // Unified credit record (person_loan or store_credit)
  isLoanExpense?: boolean;
  creditKind?: CreditRecordKind;
  expenseCategory?: ExpenseCategory;
  expensePortion?: number; // actual expense part (e.g. 70 out of 100 loan)
  extraCashAmount?: number; // extra cash received in hand (e.g. 30 out of 100 loan)
  extraCashAccount?: CashAccountId; // cash account that received extraCashAmount
  settlements?: DebtSettlement[];
  settledDate?: string; // YYYY-MM-DD derived cache when fully settled
  cancelledAmount?: number; // write-off / cancelled remaining amount
  cancelledDate?: string; // YYYY-MM-DD when remaining was cancelled
  // Bazar / Errand extra spending debt (receivable from Home/fromWhom)
  isBazarExtra?: boolean;
  linkedBazarTripId?: string;
  isErrandExtra?: boolean;
  linkedErrandId?: string;
  bazarResolutions?: BazarDebtResolution[];
  noteMeta?: SystemNoteMeta;
}

export interface TrashEntry {
  id: string;
  deletedAt: number;
  expiresAt: number;
  kind: 'debt_tx' | 'debt_batch' | 'party_bundle' | 'errand';
  labelBn: string;
  labelEn: string;
  friends: Friend[];
  debtTransactions: DebtTransaction[];
  expenses: ExpenseEntry[];
  incomes: IncomeEntry[];
  restoredUpcomingIds?: string[];
  errands?: FamilyErrand[];
}

export type Language = 'bn' | 'en';

export interface ReminderSettings {
  upcomingEnabled: boolean;
  debtDueEnabled: boolean;
  storeCreditWeeklyEnabled?: boolean;
  errandStaleEnabled?: boolean;
  dailyEnabled: boolean;
  dailyTime: string; // HH:MM (24h)
  lowBalanceEnabled: boolean;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  language: Language;
  userName?: string;
  hideBalances?: boolean;
  lastUsedAccount: CashAccountId;
  countExpensesInBudget: boolean;
  pinEnabled: boolean;
  pinHash: string;
  onboardingDismissed: boolean;
  dailyCardExpanded: boolean;
  lowBalanceTotal: number;
  lowBalanceByAccount: Partial<Record<CashAccountId, number>>;
  reminders: ReminderSettings;
  reportPageUrl: string;
  lastBackupDate?: string; // YYYY-MM-DD
  budgetCarryForward?: boolean;
}

// =============================================================================
// BAZAR (বাজার) TYPES
// =============================================================================

export type BazarUnit =
  | 'kg'
  | 'g'
  | 'l'
  | 'ml'
  | 'pcs'
  | 'hali'
  | 'dozen'
  | 'packet'
  | 'bundle'
  | 'service';

export interface BazarCatalogLevel1 {
  id: string;
  nameBn: string;
  nameEn: string;
  order: number;
}

export interface BazarCatalogLevel2 {
  id: string;
  l1Id: string;
  nameBn: string;
  nameEn: string;
}

export interface BazarCatalogLevel3 {
  id: string;
  l1Id: string;
  l2Id: string;
  nameBn: string;
  nameEn: string;
  defaultUnit: BazarUnit;
  aliases?: string[];
  isService?: boolean;
}

export interface BazarCustomNodes {
  customL1: BazarCatalogLevel1[];
  customL2: BazarCatalogLevel2[];
  customL3: BazarCatalogLevel3[];
  renamedNodes: Record<string, { nameBn: string; nameEn: string }>;
  hiddenNodeIds: string[];
}

export interface BazarListItem {
  id: string;
  catalogId?: string;
  l1Id: string;
  l2Id: string;
  name: string;
  nameBn?: string;
  nameEn?: string;
  varietyNote?: string;
  plannedQty: number;
  unit: BazarUnit;
  estimatedPrice?: number;
  note?: string;
  order: number;
  bought: boolean;
  actualQty?: number;
  actualUnit?: BazarUnit;
  actualTotalPrice?: number;
  pricePerUnit?: number;
  shopName?: string;
  cylinderSize?: string;
  deliveryCharge?: number;
  isGroupPayment?: boolean;
  boughtAt?: number;
  createdAt: number;
}

export interface BazarPurchaseRecord {
  id: string;
  itemKey: string;
  catalogId?: string;
  l1Id: string;
  l2Id: string;
  name: string;
  nameBn?: string;
  nameEn?: string;
  varietyNote?: string;
  cylinderSize?: string;
  deliveryCharge?: number;
  date: string; // YYYY-MM-DD
  quantity: number;
  unit: BazarUnit;
  totalPrice: number;
  pricePerUnit: number;
  shopName?: string;
  isGroupPayment?: boolean;
  tripId?: string; // 'active' while in current list, or finished trip id
  listItemId?: string;
  createdAt: number;
}

export type BazarBudgetSourceType = 'home_budget' | 'own_money';

export interface BazarTripBudget {
  tripBudget: number;
  note?: string;
  account: CashAccountId;
  sourceType: BazarBudgetSourceType;
  fromWhom: string;
  categoryBudgets: Record<string, number>;
}

export type BazarLeftoverAction = 'none' | 'returned_home' | 'added_to_balance' | 'split';

export interface BazarFinishedTrip {
  id: string;
  date: string; // YYYY-MM-DD
  account: CashAccountId;
  recordMode: 'single' | 'per_category';
  totalSpent: number;
  budget: number;
  note?: string;
  sourceType?: BazarBudgetSourceType;
  fromWhom?: string;
  leftoverAction?: BazarLeftoverAction;
  leftoverReturnedAmount?: number;
  leftoverKeptAmount?: number;
  returnAccount?: CashAccountId;
  linkedIncomeId?: string;
  extraAmount?: number;
  extraPaidAccount?: CashAccountId;
  linkedDebtTxId?: string;
  items: BazarListItem[];
  linkedExpenseIds: string[];
  linkedTransferId?: string;
  createdAt: number;
}

export interface BazarSavedTemplateItem {
  catalogId?: string;
  l1Id: string;
  l2Id: string;
  name: string;
  nameBn?: string;
  nameEn?: string;
  varietyNote?: string;
  plannedQty: number;
  unit: BazarUnit;
  estimatedPrice?: number;
  shopName?: string;
  cylinderSize?: string;
  note?: string;
}

export interface BazarSavedTemplate {
  id: string;
  name: string;
  budget?: number;
  fromWhom?: string;
  sourceType?: BazarBudgetSourceType;
  items: BazarSavedTemplateItem[];
  createdAt: number;
}

export interface BazarItemMeta {
  favorite?: boolean;
  lastQty?: number;
  lastUnit?: BazarUnit;
  lastPrice?: number; // last totalPrice or unit price (we store lastPricePerUnit & lastTotalPrice)
  lastPricePerUnit?: number;
  lastShop?: string;
  buyCount?: number;
  lastBoughtAt?: number;
  count?: number;
  avgPrice?: number;
  shopName?: string;
}

// =============================================================================
// FAMILY ERRANDS (কাজ) TYPES
// =============================================================================

export interface ErrandCategory {
  id: string;
  nameBn: string;
  nameEn: string;
  emoji: string;
  color: string;
  groupId?: CategoryGroupId;
  sourceCategoryId?: string;
  isBuiltinErrandOnly?: boolean;
  createdAt?: number;
}

export interface ErrandExtraCashLog {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  note?: string;
  createdAt: number;
}

export interface ErrandSpendingLine {
  id: string;
  title: string;
  amount: number;
  categoryId: string;
  date: string; // YYYY-MM-DD
  paidFrom: 'home_budget' | 'own_money';
  ownAccount?: CashAccountId;
  linkedExpenseId?: string;
  receiptPhotoDataUrl?: string;
  note?: string;
  createdAt: number;
}

export interface ErrandTemplate {
  id: string;
  titleBn: string;
  titleEn: string;
  categoryId: string;
  emoji: string;
  defaultBudget: number;
  defaultFromWhom?: string;
  isStarter?: boolean;
  createdAt: number;
}

export type ErrandLeftoverAction = 'none' | 'returned_home' | 'kept_own_balance' | 'split';

export interface FamilyErrand {
  id: string;
  title: string;
  categoryId: string;
  fromWhom: string;
  date: string; // YYYY-MM-DD
  budgetReceived: number;
  extraCashHistory: ErrandExtraCashLog[];
  lines: ErrandSpendingLine[];
  status: 'active' | 'completed';
  completedAt?: number;
  completedDate?: string; // YYYY-MM-DD
  leftoverAction?: ErrandLeftoverAction;
  leftoverReturnedAmount?: number;
  leftoverKeptAmount?: number;
  returnAccount?: CashAccountId;
  linkedIncomeId?: string;
  extraPaidByOwn?: number;
  extraPaidAccount?: CashAccountId;
  extraResolution?: 'receivable' | 'writeoff';
  linkedDebtTxId?: string;
  linkedWriteoffExpenseId?: string;
  note?: string;
  createdAt: number;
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
  estimatedExpenses: EstimatedExpenseItem[];
  recurringTemplates: RecurringTemplate[];
  friends: Friend[];
  debtTransactions: DebtTransaction[];
  customCategories: CustomCategory[];
  expenseTemplates: ExpenseTemplate[];
  savingsGoals: SavingsGoal[];
  savingsTransactions: SavingsTransaction[];
  bazarList: BazarListItem[];
  bazarBudget: BazarTripBudget;
  bazarPurchaseLog: BazarPurchaseRecord[];
  bazarHistory: BazarFinishedTrip[];
  bazarTemplates: BazarSavedTemplate[];
  bazarMonthlyBudgets: Record<string, number>;
  bazarItemMeta: Record<string, BazarItemMeta>;
  bazarCustomNodes: BazarCustomNodes;
  errands?: FamilyErrand[];
  errandCategories?: ErrandCategory[];
  errandTemplates?: ErrandTemplate[];
  trash?: TrashEntry[];
  closedMonths?: Record<string, boolean>;
  settings: AppSettings;
}
