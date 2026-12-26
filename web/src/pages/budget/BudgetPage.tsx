import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from '../../components/Button';
import { ChevronLeftIcon, ChevronRightIcon } from '../../components/compactIcons';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import { ApiError, apiFetch } from '../../lib/api';
import { buildBudgetGroups, spentIn, type BudgetGroup, type BudgetLine } from '../../lib/budget';
import { clampPct, totalFmt } from '../../lib/format';
import { expensesInMonth, monthKeyOf, previousMonthKey, spentByCategory } from '../../lib/monthSummary';
import type { Account, BudgetMonth, Category, Transaction } from '../../lib/types';
import BudgetEditDialog, { type BudgetSuggestion } from './BudgetEditDialog';
import BudgetGroupCard from './BudgetGroupCard';
import CategoryBudgetYear from './CategoryBudgetYear';

const HISTORY_MONTHS = 3;

function monthTitle(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

// Days left including today; null when the month is not the current one.
function daysLeftIn(key: string): number | null {
  const today = new Date();
  if (monthKeyOf(today) !== key) return null;
  return new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate() + 1;
}

function monthFromQuery(value: string | null): string {
  return value !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : monthKeyOf(new Date());
}

export default function BudgetPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const month = useMemo(() => monthFromQuery(searchParams.get('month')), [searchParams]);
  const [loadedBudget, setBudget] = useState<BudgetMonth | null>(null);
  const [previousBudget, setPreviousBudget] = useState<BudgetMonth | null>(null);
  const [ledger, setLedger] = useState<{ transactions: Transaction[]; flaggedAccountIds: Set<string>; categories: Category[] } | null>(null);
  // Kept apart from `error`: the ledger is loaded once, so changing month must not hide this.
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const [editing, setEditing] = useState<BudgetLine | null>(null);
  const [yearFor, setYearFor] = useState<BudgetLine | null>(null);
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(new Set());
  const savedGroupId = useRef<string | null>(null);
  const previousMonth = previousMonthKey(month);
  // A slow answer for another month must not show up under this one.
  const budget = loadedBudget?.month_key === month ? loadedBudget : null;

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiFetch<Transaction[]>('/transactions'),
      apiFetch<Account[]>('/accounts?include_inactive=true'),
      apiFetch<Category[]>('/categories?include_inactive=true'),
    ])
      .then(([transactions, accounts, categories]) => {
        if (cancelled) return;
        setLedger({
          transactions,
          categories,
          flaggedAccountIds: new Set(accounts.filter((account) => account.count_transfer_as_expense === 1).map((account) => account.id)),
        });
      })
      .catch((err) => {
        if (!cancelled) setLedgerError(err instanceof ApiError ? err.message : 'Gagal memuat transaksi. Muat ulang halaman ini.');
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([apiFetch<BudgetMonth>(`/budgets?month=${month}`), apiFetch<BudgetMonth>(`/budgets?month=${previousMonth}`)])
      .then(([current, previous]) => {
        if (cancelled) return;
        setBudget(current);
        setPreviousBudget(previous);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat anggaran. Muat ulang halaman ini.');
      });
    return () => { cancelled = true; };
  }, [month, previousMonth, reloadCount]);

  const reloadBudgets = () => setReloadCount((count) => count + 1);

  const groups = useMemo(() => (
    budget && ledger
      ? buildBudgetGroups(budget.items, ledger.categories, spentByCategory(ledger.transactions, ledger.flaggedAccountIds, month))
      : []
  ), [budget, ledger, month]);

  // The months before this one, newest first, for the suggestions in the edit dialog.
  const history = useMemo(() => {
    if (!ledger) return [];
    return Array.from({ length: HISTORY_MONTHS }, (_, index) =>
      spentByCategory(ledger.transactions, ledger.flaggedAccountIds, previousMonthKey(month, index + 1)));
  }, [ledger, month]);

  // A saved group can move to another section, which remounts it: bring it back into view and focus.
  useEffect(() => {
    if (savedGroupId.current === null) return;
    const card = document.getElementById(`budget-${savedGroupId.current}`);
    card?.scrollIntoView({ block: 'nearest' });
    if (document.activeElement === document.body) card?.querySelector('button')?.focus({ preventScroll: true });
    savedGroupId.current = null;
  }, [groups]);

  // Most used first, so what needs attention is on top.
  const budgeted = groups.filter((group) => group.budget > 0).sort((a, b) => b.spent / b.budget - a.spent / a.budget);
  const unbudgeted = groups.filter((group) => group.budget <= 0).sort((a, b) => b.uncovered - a.uncovered || a.name.localeCompare(b.name));
  const totalBudget = budgeted.reduce((sum, group) => sum + group.budget, 0);
  const totalSpent = budgeted.reduce((sum, group) => sum + group.spent, 0);
  const unbudgetedSpent = unbudgeted.reduce((sum, group) => sum + group.uncovered, 0);
  const remaining = totalBudget - totalSpent;
  const daysLeft = daysLeftIn(month);
  const copyable = (previousBudget?.month_key === previousMonth ? previousBudget.items : []).filter((item) => item.own_amount > 0);
  const shownError = ledgerError ?? error;
  const loading = !shownError && (!budget || !ledger);

  function changeMonth(delta: number) {
    setError(null);
    setNotice(null);
    setSearchParams({ month: previousMonthKey(month, -delta) }, { replace: true });
  }

  function transactionsFor(line: BudgetLine): Transaction[] {
    if (!ledger) return [];
    return expensesInMonth(ledger.transactions, ledger.flaggedAccountIds, month)
      .filter((transaction) => transaction.category_id !== null && line.categoryIds.includes(transaction.category_id));
  }

  function suggestionsFor(line: BudgetLine): BudgetSuggestion[] {
    const totals = history.map((spent) => spentIn(line.categoryIds, spent));
    const lastMonth = Math.round(totals[0] ?? 0);
    const average = Math.round(totals.reduce((sum, total) => sum + total, 0) / HISTORY_MONTHS);
    return [
      { label: 'Bulan lalu', amount: lastMonth },
      { label: `Rata-rata ${HISTORY_MONTHS} bulan`, amount: average },
    ].filter((item, index, all) => item.amount > 0 && all.findIndex((other) => other.amount === item.amount) === index);
  }

  async function copyPreviousMonth() {
    setCopying(true);
    setError(null);
    try {
      await apiFetch(`/budgets/${month}`, {
        method: 'PUT',
        body: JSON.stringify({ items: copyable.map((item) => ({ category_id: item.category_id, amount: item.own_amount })) }),
      });
      reloadBudgets();
      setNotice(`Anggaran ${monthTitle(previousMonth)} disalin ke ${monthTitle(month)}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyalin anggaran. Coba lagi.');
    } finally {
      setCopying(false);
    }
  }

  function toggleGroup(groupId: string) {
    setOpenGroups((current) => {
      const next = new Set(current);
      if (!next.delete(groupId)) next.add(groupId);
      return next;
    });
  }

  function handleSaved(line: BudgetLine, message: string) {
    savedGroupId.current = groups.find((group) => group.id === line.id || group.children.some((child) => child.id === line.id))?.id ?? null;
    setEditing(null);
    setNotice(message);
    reloadBudgets();
  }

  const renderGroup = (group: BudgetGroup) => (
    <BudgetGroupCard
      key={group.id}
      group={group}
      icon={ledger?.categories.find((category) => category.id === group.id)?.icon}
      open={openGroups.has(group.id)}
      onToggle={() => toggleGroup(group.id)}
      onEdit={setEditing}
    />
  );
  const stepBtn = 'flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink';

  return (
    <PageContainer wide>
      <PageHeader
        title="Anggaran"
        backTo="/config"
        info="Bandingkan pengeluaran bulan ini dengan batas yang kamu tentukan. Ketuk kategori untuk mengatur batasnya."
      />

      <div className="mb-4 flex w-fit items-center rounded-xl border border-line bg-surface p-0.5">
        <button type="button" aria-label="Bulan sebelumnya" onClick={() => changeMonth(-1)} className={stepBtn}><ChevronLeftIcon /></button>
        <span aria-live="polite" className="min-w-36 text-center text-sm font-bold capitalize text-ink">{monthTitle(month)}</span>
        <button type="button" aria-label="Bulan berikutnya" onClick={() => changeMonth(1)} className={stepBtn}><ChevronRightIcon /></button>
      </div>

      <p role="status" className={notice ? 'mb-4 rounded-xl bg-income-soft px-4 py-3 text-sm font-semibold text-income' : 'sr-only'}>{notice}</p>
      {loading && <p className="py-10 text-center text-muted">Memuat…</p>}
      {shownError && <p role="alert" className="py-5 text-center text-expense">{shownError}</p>}

      {!loading && budget && ledger && groups.length === 0 && (
        <div className="mx-auto max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center shadow-[var(--shadow-card)]">
          <h2 className="text-lg font-extrabold text-ink">Belum ada kategori pengeluaran</h2>
          <p className="mt-2 text-sm text-muted">Tambahkan kategori pengeluaran dulu, lalu atur anggarannya di sini.</p>
        </div>
      )}

      {!loading && groups.length > 0 && (
        <div className="flex flex-col gap-6">
          {totalBudget > 0 ? (
            <section aria-label="Ringkasan anggaran" className="rounded-[var(--radius-card)] bg-brand p-5 text-white shadow-[var(--shadow-card)] md:p-6">
              <p className="text-sm font-medium text-white/90">{remaining < 0 ? 'Lewat anggaran' : 'Sisa anggaran'}</p>
              <p className="mt-1 text-4xl font-extrabold tracking-tight tabular-nums">Rp {totalFmt(Math.abs(remaining))}</p>
              {daysLeft !== null && remaining > 0 && (
                <p className="mt-1 text-sm font-medium tabular-nums text-white/90">
                  Cukup untuk Rp {totalFmt(Math.floor(remaining / daysLeft))} per hari, {daysLeft} hari lagi
                </p>
              )}
              <div aria-hidden="true" className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/25">
                <div className="h-full rounded-full bg-white" style={{ width: `${clampPct((totalSpent / totalBudget) * 100)}%` }} />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white/15 px-4 py-3">
                  <dt className="text-xs font-medium text-white/90">Terpakai</dt>
                  <dd className="mt-0.5 text-base font-bold tabular-nums">Rp {totalFmt(totalSpent)}</dd>
                </div>
                <div className="rounded-xl bg-white/15 px-4 py-3">
                  <dt className="text-xs font-medium text-white/90">Anggaran</dt>
                  <dd className="mt-0.5 text-base font-bold tabular-nums">Rp {totalFmt(totalBudget)}</dd>
                </div>
              </dl>
            </section>
          ) : (
            <section className="rounded-[var(--radius-card)] border border-line bg-surface p-6 text-center shadow-[var(--shadow-card)]">
              <h2 className="text-lg font-extrabold text-ink">Belum ada anggaran di {monthTitle(month)}</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted">
                {copyable.length > 0
                  ? `Pakai lagi ${copyable.length} anggaran dari ${monthTitle(previousMonth)}, atau ketuk kategori di bawah untuk mengatur satu per satu.`
                  : 'Ketuk kategori di bawah untuk menentukan batas pengeluarannya.'}
              </p>
              {copyable.length > 0 && (
                <Button className="mt-5" disabled={copying} onClick={copyPreviousMonth}>
                  {copying ? 'Menyalin…' : `Salin dari ${monthTitle(previousMonth)}`}
                </Button>
              )}
            </section>
          )}

          {budgeted.length > 0 && (
            <section aria-label="Kategori dengan anggaran">
              <h2 className="mb-3 text-base font-extrabold text-ink">Sudah diatur</h2>
              <div className="grid items-start gap-3 md:grid-cols-2">
                {budgeted.map(renderGroup)}
              </div>
            </section>
          )}

          {unbudgeted.length > 0 && (
            <section aria-label="Kategori tanpa anggaran">
              <h2 className="text-base font-extrabold text-ink">Belum diatur</h2>
              <p className="mb-3 mt-0.5 text-sm tabular-nums text-muted">
                {unbudgetedSpent > 0
                  ? `Rp ${totalFmt(unbudgetedSpent)} terpakai di kategori yang belum punya anggaran.`
                  : 'Belum ada pengeluaran di kategori ini.'}
              </p>
              <div className="grid items-start gap-3 md:grid-cols-2">
                {unbudgeted.map(renderGroup)}
              </div>
            </section>
          )}
        </div>
      )}

      {editing && (
        <BudgetEditDialog
          line={editing}
          monthKey={month}
          monthName={monthTitle(month)}
          suggestions={suggestionsFor(editing)}
          transactions={transactionsFor(editing)}
          categoryName={editing.categoryIds.length > 1 ? (id) => ledger?.categories.find((category) => category.id === id)?.name ?? '' : undefined}
          onSaved={(message) => handleSaved(editing, message)}
          onShowYear={() => { setYearFor(editing); setEditing(null); }}
          onClose={() => setEditing(null)}
        />
      )}

      {yearFor && (
        <CategoryBudgetYear
          categoryId={yearFor.id}
          categoryName={yearFor.name}
          year={month.slice(0, 4)}
          onClose={() => { setYearFor(null); reloadBudgets(); }}
        />
      )}
    </PageContainer>
  );
}
