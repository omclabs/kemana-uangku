import { useEffect, useMemo, useState } from 'react';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import CategoryBudgetYear from './CategoryBudgetYear';
import { ChevronLeftIcon, ChevronRightIcon } from '../../components/compactIcons';
import { ApiError, apiFetch } from '../../lib/api';
import CategoryBadge from '../../components/CategoryBadge';
import type { BudgetItem, BudgetMonth, Category } from '../../lib/types';

function CalcIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <path d="M8 6h8M8 10h8M8 14h4M8 18h2" />
    </svg>
  );
}

const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

function monthInputValue(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(value: string, delta: number): string {
  const [y, m] = value.split('-').map(Number);
  return monthInputValue(new Date(y, m - 1 + delta, 1));
}

function monthTitle(value: string): string {
  const [y, m] = value.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

const plainNumber = new Intl.NumberFormat('id-ID');

function buildTotalAmounts(items: BudgetItem[]): Map<string, number> {
  const ownById = new Map(items.map((item) => [item.category_id, item.own_amount]));
  const childrenByParent = new Map<string, BudgetItem[]>();

  for (const item of items) {
    if (!item.parent_id) continue;
    const children = childrenByParent.get(item.parent_id) ?? [];
    children.push(item);
    childrenByParent.set(item.parent_id, children);
  }

  const totals = new Map<string, number>();
  for (const item of items) {
    const childTotal = (childrenByParent.get(item.category_id) ?? []).reduce(
      (sum, child) => sum + (ownById.get(child.category_id) ?? 0),
      0
    );
    totals.set(item.category_id, (ownById.get(item.category_id) ?? 0) + childTotal);
  }

  return totals;
}

export default function BudgetPage() {
  const [selectedMonth, setSelectedMonth] = useState(monthInputValue());
  const [items, setItems] = useState<BudgetItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeBudgetCategoryId, setActiveBudgetCategoryId] = useState<string | null>(null);

  function reloadItems() {
    let cancelled = false;

    apiFetch<BudgetMonth>(`/budgets?month=${selectedMonth}`)
      .then((budgetMonth) => {
        if (cancelled) return;
        setItems(budgetMonth.items);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat anggaran');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }

  useEffect(reloadItems, [selectedMonth]);

  useEffect(() => {
    let cancelled = false;
    // Icons only: the page still works if categories fail to load.
    apiFetch<Category[]>('/categories?include_inactive=true')
      .then((list) => {
        if (!cancelled) setCategories(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const totalsById = useMemo(() => buildTotalAmounts(items), [items]);
  const topLevelItems = useMemo(
    () => items.filter((item) => item.parent_id === null),
    [items]
  );
  const childrenByParent = useMemo(() => {
    const map = new Map<string, BudgetItem[]>();
    for (const item of items) {
      if (!item.parent_id) continue;
      const children = map.get(item.parent_id) ?? [];
      children.push(item);
      map.set(item.parent_id, children);
    }
    return map;
  }, [items]);

  const totalBudget = topLevelItems.reduce(
    (sum, item) => sum + (totalsById.get(item.category_id) ?? item.own_amount),
    0
  );

  async function handleSave() {
    setSaving(true);
    setError(null);

    try {
      const response = await apiFetch<BudgetMonth>(`/budgets/${selectedMonth}`, {
        method: 'PUT',
        body: JSON.stringify({
          items: items.map((item) => ({
            category_id: item.category_id,
            amount: item.own_amount,
          })),
        }),
      });
      setItems(response.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan anggaran');
    } finally {
      setSaving(false);
    }
  }

  function handleMonthChange(nextMonth: string) {
    setLoading(true);
    setError(null);
    setSelectedMonth(nextMonth);
  }

  const stepBtn =
    'flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink';
  const amountBtn =
    'flex min-h-11 w-full cursor-pointer items-center justify-end gap-2 rounded-xl border border-line px-3 text-sm font-bold tabular-nums text-ink transition-colors hover:border-accent';

  return (
    <PageContainer wide>
      <PageHeader
        title="Anggaran"
        backTo="/config"
        info="Tentukan batas pengeluaran tiap kategori untuk bulan ini. Ketuk angka untuk mengatur anggaran per bulan."
        actions={(
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="min-h-11 cursor-pointer rounded-xl bg-brand px-5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
          >
            {saving ? 'Menyimpan…' : 'Simpan'}
          </button>
        )}
      />

      <section aria-label="Bulan dan total" className="mb-5 flex flex-wrap items-stretch gap-3">
        <div className="flex items-center rounded-xl border border-line bg-surface p-0.5">
          <button type="button" aria-label="Bulan sebelumnya" onClick={() => handleMonthChange(shiftMonth(selectedMonth, -1))} className={stepBtn}>
            <ChevronLeftIcon />
          </button>
          <span className="min-w-36 text-center text-sm font-bold capitalize text-ink">{monthTitle(selectedMonth)}</span>
          <button type="button" aria-label="Bulan berikutnya" onClick={() => handleMonthChange(shiftMonth(selectedMonth, 1))} className={stepBtn}>
            <ChevronRightIcon />
          </button>
        </div>

        <div className="flex flex-1 items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-5 py-3 shadow-[var(--shadow-card)] sm:flex-none sm:justify-start sm:gap-8">
          <div>
            <p className="text-xs font-medium text-muted">Total anggaran</p>
            <p className="text-xl font-extrabold tabular-nums text-ink">{idr.format(totalBudget)}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-muted">Kategori utama</p>
            <p className="text-xl font-extrabold tabular-nums text-ink">{topLevelItems.length}</p>
          </div>
        </div>
      </section>

      {loading && <p className="py-10 text-center text-muted">Memuat…</p>}
      {error && <p role="alert" className="py-5 text-center text-expense">{error}</p>}

      {!loading && !error && topLevelItems.length === 0 && (
        <div className="mx-auto max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center shadow-[var(--shadow-card)]">
          <h2 className="text-lg font-extrabold text-ink">Belum ada kategori pengeluaran</h2>
          <p className="mt-2 text-sm text-muted">Tambahkan kategori pengeluaran dulu, lalu atur anggarannya di sini.</p>
        </div>
      )}

      {!loading && !error && topLevelItems.length > 0 && (
        <div className="grid items-start gap-4 md:grid-cols-2">
          {topLevelItems.map((item) => {
            const children = childrenByParent.get(item.category_id) ?? [];
            const totalAmount = totalsById.get(item.category_id) ?? item.own_amount;

            return (
              <section
                key={item.category_id}
                aria-label={item.name}
                className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]"
              >
                <div className="flex items-center gap-3 p-4">
                  <CategoryBadge name={item.name} icon={categories.find((c) => c.id === item.category_id)?.icon} large />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-sm font-bold text-ink">{item.name}</h2>
                    <p className="text-xs font-medium text-muted">Total {idr.format(totalAmount)}</p>
                  </div>
                  <div className="w-36 shrink-0">
                    <p className="mb-1 text-right text-xs font-medium text-muted">Anggaran sendiri</p>
                    <button
                      type="button"
                      aria-label={`Atur anggaran ${item.name}`}
                      onClick={() => setActiveBudgetCategoryId(item.category_id)}
                      className={`${amountBtn} bg-surface-2`}
                    >
                      <span className="text-muted"><CalcIcon /></span>
                      {plainNumber.format(item.own_amount)}
                    </button>
                  </div>
                </div>

                {children.length > 0 && (
                  <ul className="border-t border-line bg-surface-2">
                    {children.map((child) => (
                      <li key={child.category_id} className="flex items-center gap-3 border-b border-line py-2.5 pl-6 pr-4 last:border-b-0">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-ink">{child.name}</p>
                          <p className="text-xs font-medium text-muted">Template {idr.format(child.template_amount)}</p>
                        </div>
                        <div className="w-36 shrink-0">
                          <button
                            type="button"
                            aria-label={`Atur anggaran ${child.name}`}
                            onClick={() => setActiveBudgetCategoryId(child.category_id)}
                            className={`${amountBtn} bg-surface`}
                          >
                            <span className="text-muted"><CalcIcon /></span>
                            {plainNumber.format(child.own_amount)}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {activeBudgetCategoryId !== null && (
        <CategoryBudgetYear
          categoryId={activeBudgetCategoryId}
          categoryName={items.find((item) => item.category_id === activeBudgetCategoryId)?.name ?? ''}
          year={selectedMonth.slice(0, 4)}
          onClose={() => {
            setActiveBudgetCategoryId(null);
            reloadItems();
          }}
        />
      )}
    </PageContainer>
  );
}
