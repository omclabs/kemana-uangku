import { useEffect, useState } from 'react';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import { ApiError, apiFetch } from '../../lib/api';
import { statFmt } from '../../lib/format';

interface ReconcileRow {
  id: string;
  name: string;
  type: string;
  balance: number;
  ledger: number;
  difference: number;
}

export default function BalanceCheck() {
  const [rows, setRows] = useState<ReconcileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<ReconcileRow[]>('/accounts/reconcile')
      .then((list) => {
        if (!cancelled) setRows(list);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memeriksa saldo');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const off = rows.filter((row) => row.difference !== 0);

  return (
    <PageContainer>
      <PageHeader title="Periksa saldo" backTo="/config" />
      <div className="mx-auto w-full max-w-xl space-y-3">
        <p className="text-sm font-medium text-muted">
          Membandingkan saldo tersimpan tiap akun dengan jumlah semua transaksinya. Selisih berarti akun punya saldo awal saat dibuat, atau saldo tidak lagi cocok dengan transaksi.
        </p>
        {loading && <p className="p-10 text-center text-muted">Memuat…</p>}
        {error && <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">{error}</div>}
        {!loading && !error && off.length === 0 && (
          <div role="status" className="rounded-xl bg-income-soft px-3.5 py-2.5 text-sm font-medium text-income">
            Semua {rows.length} akun cocok dengan transaksinya.
          </div>
        )}
        {off.map((row) => (
          <div key={row.id} className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
            <p className="text-sm font-bold text-ink">{row.name}</p>
            <p className="mt-1 text-xs font-medium text-muted tabular-nums">
              Saldo Rp {statFmt(row.balance)} · dari transaksi Rp {statFmt(row.ledger)}
            </p>
            <p className="mt-1 text-sm font-extrabold text-expense tabular-nums">
              Selisih {row.difference > 0 ? '+' : '−'}Rp {statFmt(Math.abs(row.difference))}
            </p>
          </div>
        ))}
      </div>
    </PageContainer>
  );
}
