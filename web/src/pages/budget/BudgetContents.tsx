import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { totalFmt, truncateNote } from '../../lib/format';
import type { Transaction } from '../../lib/types';

const PREVIEW = 3;

/** The transactions behind the "Terpakai" amount of a budget, largest first. */
export default function BudgetContents({
  transactions,
  backTo,
  locked,
  categoryName,
}: {
  transactions: Transaction[];
  /** Where the transaction form returns to. */
  backTo: string;
  /** Opening a transaction leaves the dialog, so block it while an amount is not saved yet. */
  locked: boolean;
  /** Name to show per row; leave out when every row is in the same category. */
  categoryName?: (id: string | null) => string;
}) {
  const navigate = useNavigate();
  const [showAll, setShowAll] = useState(false);
  const sorted = [...transactions].sort((a, b) => b.amount - a.amount);
  const shown = showAll ? sorted : sorted.slice(0, PREVIEW);

  if (sorted.length === 0) {
    return <p className="mt-3 rounded-xl bg-surface-2 px-4 py-3 text-sm text-muted">Belum ada transaksi di bulan ini.</p>;
  }

  return (
    <section aria-label="Isi pengeluaran" className="mt-3 overflow-hidden rounded-xl border border-line bg-surface-2">
      <ul className={showAll ? 'max-h-72 overflow-y-auto' : ''}>
        {shown.map((transaction) => {
          const date = new Date(transaction.date * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
          const category = categoryName?.(transaction.category_id);
          return (
            <li key={transaction.id} className="border-b border-line">
              <button
                type="button"
                disabled={locked}
                onClick={() => navigate(`/transactions/${transaction.id}/edit`, { state: { backTo } })}
                className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left transition-colors enabled:hover:bg-line/40 disabled:cursor-default"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{truncateNote(transaction.note) || transaction.merchant || 'Tanpa catatan'}</span>
                  <span className="block truncate text-xs font-medium text-muted">{category ? `${date} · ${category}` : date}</span>
                </span>
                <span className="shrink-0 text-sm font-bold tabular-nums text-ink">Rp {totalFmt(transaction.amount)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {locked && <p role="status" className="px-4 pt-2 text-xs font-medium text-muted">Simpan anggaran dulu untuk membuka transaksi.</p>}
      {sorted.length > PREVIEW ? (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((current) => !current)}
          className="min-h-11 w-full cursor-pointer text-sm font-bold text-accent hover:underline"
        >
          {showAll ? `Tampilkan ${PREVIEW} terbesar` : `Lihat semua ${sorted.length} transaksi`}
        </button>
      ) : null}
    </section>
  );
}
