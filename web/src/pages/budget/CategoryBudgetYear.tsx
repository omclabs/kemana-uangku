import { useEffect, useState } from 'react';
import Calculator from '../../components/Calculator';
import { ApiError, apiFetch } from '../../lib/api';
import { totalFmt } from '../../lib/format';
import { useDialogFocus } from '../../lib/useDialogFocus';
import type { CategoryBudgetYear as CategoryBudgetYearData, CategoryBudgetYearMonth } from '../../lib/types';

const MONTH_LABELS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function XIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

const SEED_ALL = 'ALL' as const;
const CLOSE_ID = 'budget-year-close';

export default function CategoryBudgetYear({
  categoryId,
  categoryName,
  year,
  onClose,
}: {
  categoryId: string;
  categoryName: string;
  year: string;
  onClose: () => void;
}) {
  const [months, setMonths] = useState<CategoryBudgetYearMonth[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeMonthKey, setActiveMonthKey] = useState<string | typeof SEED_ALL | null>(null);

  useDialogFocus(CLOSE_ID);

  useEffect(() => {
    let cancelled = false;

    apiFetch<CategoryBudgetYearData>(`/budgets/category/${categoryId}/year/${year}`)
      .then((data) => {
        if (!cancelled) setMonths(data.months);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat anggaran tahunan');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [categoryId, year]);

  async function handleConfirm(value: number) {
    if (activeMonthKey === null) return;

    try {
      if (activeMonthKey === SEED_ALL) {
        const data = await apiFetch<CategoryBudgetYearData>(`/budgets/category/${categoryId}/year/${year}`, {
          method: 'PUT',
          body: JSON.stringify({ amount: value }),
        });
        setMonths(data.months);
      } else {
        await apiFetch(`/budgets/${activeMonthKey}`, {
          method: 'PUT',
          body: JSON.stringify({ items: [{ category_id: categoryId, amount: value }] }),
        });
        setMonths((current) =>
          (current ?? []).map((month) =>
            month.month_key === activeMonthKey ? { ...month, amount: value, is_saved: true } : month
          )
        );
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan anggaran');
    } finally {
      setActiveMonthKey(null);
    }
  }

  const allUnsaved = months !== null && months.every((month) => !month.is_saved);
  const activeAmount = activeMonthKey === null
    ? undefined
    : activeMonthKey === SEED_ALL
      ? undefined
      : months?.find((month) => month.month_key === activeMonthKey)?.amount || undefined;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Anggaran ${categoryName} per bulan`}
        className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4"
        onClick={onClose}
        onKeyDown={(event) => { if (event.key === 'Escape' && activeMonthKey === null) onClose(); }}
      >
        <div
          className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:rounded-3xl"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-lg font-extrabold text-ink">{categoryName}</h2>
              <p className="text-sm text-muted">Anggaran per bulan · {year}</p>
            </div>
            <button
              id={CLOSE_ID}
              type="button"
              aria-label="Tutup"
              onClick={onClose}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-surface-2 text-muted transition-colors hover:text-ink"
            >
              <XIcon />
            </button>
          </div>

          {loading && <p className="py-6 text-center text-muted">Memuat…</p>}
          {error && <p role="alert" className="py-3 text-center text-sm text-expense">{error}</p>}

          {!loading && months && (
            allUnsaved ? (
              <button
                type="button"
                onClick={() => setActiveMonthKey(SEED_ALL)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-line bg-surface-2 p-4 text-left transition-colors hover:border-accent"
              >
                <span>
                  <span className="block text-sm font-bold text-ink">Atur anggaran satu tahun</span>
                  <span className="mt-0.5 block text-xs text-muted">
                    Berlaku untuk 12 bulan. Tiap bulan bisa diubah nanti.
                  </span>
                </span>
                <span className="text-xl font-extrabold text-accent" aria-hidden="true">+</span>
              </button>
            ) : (
              <div className="flex flex-col gap-2">
                {months.map((month, index) => (
                  <button
                    key={month.month_key}
                    type="button"
                    onClick={() => setActiveMonthKey(month.month_key)}
                    className={`flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-line px-4 text-left transition-colors hover:border-accent ${
                      month.is_saved ? 'bg-surface-2' : 'bg-surface'
                    }`}
                  >
                    <span className="text-sm font-semibold text-ink">{MONTH_LABELS[index]}</span>
                    <span className="flex items-center gap-2">
                      <span className={`text-sm font-bold tabular-nums ${month.is_saved && month.amount > 0 ? 'text-ink' : 'text-muted'}`}>
                        {month.amount > 0 ? `Rp ${totalFmt(month.amount)}` : 'Belum diatur'}
                      </span>
                      {!month.is_saved && month.amount > 0 && (
                        <span className="rounded-full bg-line px-2 py-0.5 text-xs font-bold text-muted">bawaan</span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )
          )}
        </div>
      </div>

      {activeMonthKey !== null && (
        <Calculator
          initialValue={activeAmount}
          onConfirm={handleConfirm}
          onClose={() => setActiveMonthKey(null)}
        />
      )}
    </>
  );
}
