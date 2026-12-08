import {
  CashAccountId,
  CreditRecordKind,
  CreditSettlementStatus,
  DebtSettlement,
  DebtTransaction,
  Friend,
  Language,
} from '../types';

export function roundMoney(val: number): number {
  return Math.round((Number.isFinite(val) ? val : 0) * 100) / 100;
}

export function isCreditRecord(tx: DebtTransaction): boolean {
  return Boolean(tx.isLoanExpense);
}

export function getCreditKind(
  tx: DebtTransaction,
  friendMap?: Map<string, Friend>
): CreditRecordKind {
  if (tx.creditKind === 'store_credit' || tx.creditKind === 'person_loan') {
    return tx.creditKind;
  }
  const friend = friendMap?.get(tx.friendId);
  if (friend?.partyType === 'store') {
    return 'store_credit';
  }
  return 'person_loan';
}

export function getCreditPaid(tx: DebtTransaction): number {
  if (!tx.settlements || tx.settlements.length === 0) return 0;
  const rawSum = tx.settlements.reduce((s, st) => s + (Number(st.amount) || 0), 0);
  return Math.max(0, Math.min(tx.amount, roundMoney(rawSum)));
}

export function getCreditCancelledAmount(tx: DebtTransaction): number {
  const rawCancelled = Number(tx.cancelledAmount) || 0;
  if (rawCancelled <= 0) return 0;
  const paid = getCreditPaid(tx);
  return Math.max(0, Math.min(roundMoney(tx.amount - paid), roundMoney(rawCancelled)));
}

export function getCreditRemaining(tx: DebtTransaction): number {
  return Math.max(0, roundMoney(tx.amount - getCreditPaid(tx) - getCreditCancelledAmount(tx)));
}

export function getCreditStatus(tx: DebtTransaction): CreditSettlementStatus {
  const paid = getCreditPaid(tx);
  const cancelled = getCreditCancelledAmount(tx);
  const remaining = getCreditRemaining(tx);
  if (remaining <= 0) return cancelled > 0 ? 'cancelled' : 'settled';
  if (paid > 0) return 'partial';
  return 'unpaid';
}

export function getCreditStatusLabel(
  status: CreditSettlementStatus,
  lang: Language = 'bn'
): string {
  if (status === 'cancelled') return lang === 'en' ? 'Cancelled' : 'বাতিল';
  if (status === 'settled') return lang === 'en' ? 'Settled' : 'সেটেল হয়েছে';
  if (status === 'partial') return lang === 'en' ? 'Partially settled' : 'আংশিক সেটেল';
  return lang === 'en' ? 'Unpaid' : 'বাকি';
}

export type DueDateUrgencyState = 'none' | 'overdue' | 'due_soon' | 'upcoming';

export interface DueDateUrgency {
  state: DueDateUrgencyState;
  daysDiff: number;
}

export function getDueDateUrgency(
  dueDate: string | undefined,
  todayIso: string
): DueDateUrgency {
  if (!dueDate || dueDate.length < 10 || !todayIso || todayIso.length < 10) {
    return { state: 'none', daysDiff: 0 };
  }
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [dy, dm, dd] = dueDate.split('-').map(Number);
  if (!ty || !tm || !td || !dy || !dm || !dd) {
    return { state: 'none', daysDiff: 0 };
  }
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const dueUtc = Date.UTC(dy, dm - 1, dd);
  const daysDiff = Math.round((dueUtc - todayUtc) / (1000 * 60 * 60 * 24));

  if (daysDiff < 0) return { state: 'overdue', daysDiff };
  if (daysDiff <= 3) return { state: 'due_soon', daysDiff };
  return { state: 'upcoming', daysDiff };
}

export interface SmartAllocationItem {
  debtTxId: string;
  tx: DebtTransaction;
  prevRemaining: number;
  allocateAmount: number;
  newRemaining: number;
  willSettleFull: boolean;
}

export interface SmartAllocationPlan {
  allocations: SmartAllocationItem[];
  totalAllocated: number;
  totalRemainingAvailable: number;
  leftoverUnsettled: number;
}

export function sortOpenCreditRecords(
  records: DebtTransaction[],
  order: 'fifo' | 'lifo' = 'fifo'
): DebtTransaction[] {
  const copy = records.filter((r) => isCreditRecord(r) && getCreditRemaining(r) > 0);
  copy.sort((a, b) => {
    const cmp =
      a.date.localeCompare(b.date) ||
      (a.createdAt || 0) - (b.createdAt || 0) ||
      a.id.localeCompare(b.id);
    return order === 'fifo' ? cmp : -cmp;
  });
  return copy;
}

export function computeSmartAllocation(
  records: DebtTransaction[],
  totalAmount: number,
  order: 'fifo' | 'lifo' = 'fifo'
): SmartAllocationPlan {
  const ordered = sortOpenCreditRecords(records, order);
  const totalRemainingAvailable = roundMoney(
    ordered.reduce((s, r) => s + getCreditRemaining(r), 0)
  );
  let remainingToDistribute = Math.max(0, Math.min(roundMoney(totalAmount), totalRemainingAvailable));

  const allocations: SmartAllocationItem[] = [];
  for (const tx of ordered) {
    const prevRemaining = getCreditRemaining(tx);
    const allocateAmount =
      remainingToDistribute > 0
        ? Math.min(prevRemaining, roundMoney(remainingToDistribute))
        : 0;
    const newRemaining = Math.max(0, roundMoney(prevRemaining - allocateAmount));
    remainingToDistribute = Math.max(0, roundMoney(remainingToDistribute - allocateAmount));
    allocations.push({
      debtTxId: tx.id,
      tx,
      prevRemaining,
      allocateAmount: roundMoney(allocateAmount),
      newRemaining,
      willSettleFull: allocateAmount > 0 && newRemaining === 0,
    });
  }

  const totalAllocated = roundMoney(
    allocations.reduce((s, a) => s + a.allocateAmount, 0)
  );
  const leftoverUnsettled = Math.max(0, roundMoney(totalRemainingAvailable - totalAllocated));

  return {
    allocations,
    totalAllocated,
    totalRemainingAvailable,
    leftoverUnsettled,
  };
}

export interface BatchSettlementEntryItem {
  tx: DebtTransaction;
  settlement: DebtSettlement;
}

export type PartySettlementHistoryRow =
  | {
      kind: 'batch';
      batchId: string;
      date: string;
      account: CashAccountId;
      totalAmount: number;
      recordCount: number;
      createdAt: number;
      items: BatchSettlementEntryItem[];
    }
  | {
      kind: 'single';
      tx: DebtTransaction;
      settlement: DebtSettlement;
      date: string;
      account: CashAccountId;
      totalAmount: number;
      createdAt: number;
    };

export function groupPartySettlementHistory(
  txs: DebtTransaction[]
): PartySettlementHistoryRow[] {
  const byBatch = new Map<string, BatchSettlementEntryItem[]>();
  const singles: BatchSettlementEntryItem[] = [];

  for (const tx of txs) {
    if (!isCreditRecord(tx)) continue;
    for (const st of tx.settlements || []) {
      const entry = { tx, settlement: st };
      if (st.batchId) {
        const list = byBatch.get(st.batchId) || [];
        list.push(entry);
        byBatch.set(st.batchId, list);
      } else {
        singles.push(entry);
      }
    }
  }

  const rows: PartySettlementHistoryRow[] = [];

  for (const [batchId, items] of byBatch.entries()) {
    if (items.length >= 2) {
      items.sort(
        (a, b) =>
          a.tx.date.localeCompare(b.tx.date) ||
          (a.tx.createdAt || 0) - (b.tx.createdAt || 0)
      );
      const totalAmount = roundMoney(
        items.reduce((s, i) => s + (i.settlement.amount || 0), 0)
      );
      const latestCreated = Math.max(...items.map((i) => i.settlement.createdAt || 0));
      rows.push({
        kind: 'batch',
        batchId,
        date: items[0].settlement.date,
        account: items[0].settlement.account,
        totalAmount,
        recordCount: items.length,
        createdAt: latestCreated,
        items,
      });
    } else if (items.length === 1) {
      singles.push(items[0]);
    }
  }

  for (const item of singles) {
    rows.push({
      kind: 'single',
      tx: item.tx,
      settlement: item.settlement,
      date: item.settlement.date,
      account: item.settlement.account,
      totalAmount: item.settlement.amount,
      createdAt: item.settlement.createdAt || 0,
    });
  }

  rows.sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
  );
  return rows;
}

export interface SettlementReceiptItem {
  debtTxId: string;
  date: string;
  category: string;
  note: string;
  prevRemaining: number;
  paidAmount: number;
  newRemaining: number;
  settledFull: boolean;
}

export interface SettlementReceiptSummary {
  partyName: string;
  isStore: boolean;
  totalPaid: number;
  account: CashAccountId;
  date: string;
  batchId?: string;
  items: SettlementReceiptItem[];
}

export interface OpenCreditBreakdown {
  openCount: number;
  totalAmount: number;
  storeCount: number;
}

export function computeOpenCreditBreakdown(
  debtTransactions: DebtTransaction[],
  friends: Friend[]
): OpenCreditBreakdown {
  const friendMap = new Map(friends.map((f) => [f.id, f]));
  const openTxs = debtTransactions.filter((tx) => isCreditRecord(tx) && getCreditRemaining(tx) > 0);
  const openCount = openTxs.length;
  const totalAmount = roundMoney(openTxs.reduce((s, tx) => s + getCreditRemaining(tx), 0));
  const uniqueStores = new Set<string>();
  for (const tx of openTxs) {
    const friend = friendMap.get(tx.friendId);
    if (friend?.partyType === 'store' || getCreditKind(tx, friendMap) === 'store_credit') {
      uniqueStores.add(tx.friendId);
    }
  }
  return {
    openCount,
    totalAmount,
    storeCount: uniqueStores.size || new Set(openTxs.map((t) => t.friendId)).size,
  };
}

