import type { Transaction } from './types';

export type Tone = 'good' | 'bad' | 'warn' | 'neutral';

export interface CategoryShare {
  id: string | null;
  total: number;
  pct: number;
}

export interface MonthSummary {
  key: string;
  income: number;
  expense: number;
  net: number;
  txCount: number;
  topCategories: CategoryShare[];
  biggest: Transaction | null;
}

export interface Headline {
  tone: Tone;
  text: string;
}

export function monthKeyOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function previousMonthKey(key: string, back = 1): string {
  const [y, m] = key.split('-').map(Number);
  return monthKeyOf(new Date(y, m - 1 - back, 1));
}

// Same counting rules as Dashboard: transfers count as expense only when the
// destination account is flagged count_transfer_as_expense.
function countsInMonth(t: Transaction, flaggedAccountIds: Set<string>, key: string): boolean {
  if (monthKeyOf(new Date(t.date * 1000)) !== key) return false;
  if (t.type !== 'income' && t.type !== 'expense') return false;
  return t.transfer_to === null || flaggedAccountIds.has(t.transfer_to);
}

export function expensesInMonth(transactions: Transaction[], flaggedAccountIds: Set<string>, key: string): Transaction[] {
  return transactions.filter((t) => t.type === 'expense' && countsInMonth(t, flaggedAccountIds, key));
}

export function spentByCategory(transactions: Transaction[], flaggedAccountIds: Set<string>, key: string): Map<string | null, number> {
  const totals = new Map<string | null, number>();
  for (const t of expensesInMonth(transactions, flaggedAccountIds, key)) {
    totals.set(t.category_id, (totals.get(t.category_id) ?? 0) + t.amount);
  }
  return totals;
}

export function summarizeMonth(
  transactions: Transaction[],
  flaggedAccountIds: Set<string>,
  key: string,
  override?: { income: number; expense: number } | null,
): MonthSummary {
  const counted = transactions.filter((t) => countsInMonth(t, flaggedAccountIds, key));

  const incomeTx = counted.filter((t) => t.type === 'income' && t.transfer_to === null);
  const expenseTx = counted.filter((t) => t.type === 'expense');

  const income = override?.income ?? incomeTx.reduce((s, t) => s + t.amount, 0);
  const expense = override?.expense ?? expenseTx.reduce((s, t) => s + t.amount, 0);

  const byCategory = spentByCategory(expenseTx, flaggedAccountIds, key);
  // Shares are measured against the categories that still cost money, so a
  // category that nets below zero after a return cannot push another past 100%.
  const spending = [...byCategory.entries()].filter(([, total]) => total > 0);
  const spendingSum = spending.reduce((s, [, total]) => s + total, 0);
  const topCategories = spending
    .map(([id, total]) => ({ id, total, pct: (total / spendingSum) * 100 }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 3);

  const biggest = expenseTx
    .filter((t) => t.amount > 0 && !t.returned_by_transaction_id)
    .reduce<Transaction | null>((max, t) => (max === null || t.amount > max.amount ? t : max), null);

  return { key, income, expense, net: income - expense, txCount: counted.length, topCategories, biggest };
}

// % change vs baseline; null when there is no baseline to compare with.
export function pctChange(current: number, baseline: number): number | null {
  if (baseline === 0) return null;
  return ((current - baseline) / Math.abs(baseline)) * 100;
}

// Phrase table: edit wording here. First matching rule wins, and a rule is
// skipped when the number it needs does not exist.
export const HEADLINES = {
  empty: 'Bulan lalu sepi. Belum ada catatan.',
  loss: 'Boncos bulan lalu. Pengeluaran lebih besar dari pemasukan.',
  overBudget: 'Anggaran jebol. Rem sedikit bulan ini.',
  spendDown: (n: number) => `Hemat! Pengeluaran turun ${n}%.`,
  spendUp: (n: number) => `Dompet agak bocor. Pengeluaran naik ${n}%.`,
  saver: (n: number) => `Mantap! ${n}% pemasukan berhasil disimpan.`,
  ok: (net: string) => `Aman terkendali. Sisa ${net}.`,
} as const;

export function buildHeadline(
  summary: MonthSummary,
  expenseDeltaPct: number | null,
  budgetUsedPct: number | null,
  formatMoney: (n: number) => string,
): Headline {
  if (summary.txCount === 0) return { tone: 'neutral', text: HEADLINES.empty };
  if (summary.net < 0) return { tone: 'bad', text: HEADLINES.loss };
  if (budgetUsedPct !== null && budgetUsedPct > 100) return { tone: 'warn', text: HEADLINES.overBudget };
  if (expenseDeltaPct !== null && expenseDeltaPct <= -10) {
    return { tone: 'good', text: HEADLINES.spendDown(Math.round(Math.abs(expenseDeltaPct))) };
  }
  if (expenseDeltaPct !== null && expenseDeltaPct >= 10) {
    return { tone: 'warn', text: HEADLINES.spendUp(Math.round(expenseDeltaPct)) };
  }
  if (summary.income > 0) {
    const rate = (summary.net / summary.income) * 100;
    if (rate >= 30) return { tone: 'good', text: HEADLINES.saver(Math.round(rate)) };
  }
  return { tone: 'neutral', text: HEADLINES.ok(formatMoney(summary.net)) };
}
