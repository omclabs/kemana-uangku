import { useEffect, useState } from 'react';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import Button from '../../components/Button';
import AccountBadge from '../../components/AccountBadge';
import { ApiError, apiFetch } from '../../lib/api';
import type { Account, CsvImportRecord } from '../../lib/types';

const dateFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const shortDate = (unixSeconds: number) => dateFmt.format(new Date(unixSeconds * 1000));

async function fetchAll() {
  const [list, accountList] = await Promise.all([
    apiFetch<CsvImportRecord[]>('/transactions/csv-imports'),
    apiFetch<Account[]>('/accounts?include_inactive=true'),
  ]);
  return { list, accountList };
}

export default function TransactionImports() {
  const [imports, setImports] = useState<CsvImportRecord[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [target, setTarget] = useState<CsvImportRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchAll()
      .then((data) => {
        if (cancelled) return;
        setImports(data.list);
        setAccounts(data.accountList);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat riwayat impor');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function remove(withTransactions: boolean) {
    if (!target) return;
    setDeleting(true);
    setError(null);
    try {
      const result = await apiFetch<{ transactions_removed: number }>(
        `/transactions/csv-imports/${target.id}${withTransactions ? '?with_transactions=true' : ''}`,
        { method: 'DELETE' }
      );
      setNotice(
        withTransactions
          ? `File dihapus beserta ${result.transactions_removed} transaksi. File yang sama bisa diimpor lagi.`
          : 'File dihapus. File yang sama bisa diimpor lagi.'
      );
      setTarget(null);
      const data = await fetchAll();
      setImports(data.list);
      setAccounts(data.accountList);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menghapus impor');
    } finally {
      setDeleting(false);
    }
  }

  const accountOf = (id: string) => accounts.find((a) => a.id === id);

  return (
    <PageContainer wide>
      <PageHeader title="Riwayat impor" backTo="/transactions" />

      <div className="mx-auto w-full max-w-xl space-y-3">
        <p className="text-sm font-medium text-muted">
          File CSV yang sudah diimpor. File yang sama tidak bisa diimpor dua kali; hapus catatannya di sini bila perlu mengimpor ulang.
        </p>

        {notice && (
          <div role="status" className="rounded-xl bg-income-soft px-3.5 py-2.5 text-sm font-medium text-income">{notice}</div>
        )}
        {error && !target && (
          <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">{error}</div>
        )}

        {loading && <p className="p-10 text-center text-muted">Memuat…</p>}
        {!loading && imports.length === 0 && !error && (
          <p className="rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center text-sm font-medium text-muted">
            Belum ada file yang diimpor.
          </p>
        )}

        {imports.map((item) => {
          const account = accountOf(item.account_id);
          return (
            <div key={item.id} className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
              <div className="flex items-start gap-3">
                {account && <AccountBadge name={account.name} type={account.type} icon={account.icon} />}
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-bold text-ink">{item.file_name ?? 'Tanpa nama file'}</p>
                  <p className="mt-0.5 text-xs font-medium text-muted">
                    {item.account_name ?? 'Akun tidak diketahui'} · {item.row_count} baris · tanggal {shortDate(item.date)}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-muted">
                    Diimpor {shortDate(item.created_at)}{item.created_by_name ? ` oleh ${item.created_by_name}` : ''}
                    {item.linked_count > 0 ? ` · ${item.active_count} transaksi aktif` : ''}
                  </p>
                </div>
                <Button variant="danger" onClick={() => { setError(null); setTarget(item); }}>Hapus</Button>
              </div>
            </div>
          );
        })}
      </div>

      {target && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hapus impor"
          className="fixed inset-0 z-30 flex items-center justify-center bg-ink/30 p-4"
          onClick={() => { if (!deleting) setTarget(null); }}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-extrabold text-ink">Hapus impor</h2>
            <p className="mt-2 break-words text-sm font-medium text-muted">{target.file_name ?? 'Tanpa nama file'}</p>
            <p className="mt-3 text-sm font-medium text-muted">
              {target.active_count > 0
                ? `Impor ini membuat ${target.active_count} transaksi yang masih aktif. Pilih apakah transaksinya ikut dihapus.`
                : target.linked_count === 0
                  ? 'Impor ini dibuat sebelum transaksi terhubung ke file, jadi transaksinya tidak ikut terhapus. Hapus transaksi lewat daftar Transaksi bila perlu.'
                  : 'Semua transaksi dari impor ini sudah dihapus. Catatan file akan dibuang agar bisa diimpor lagi.'}
            </p>
            {error && (
              <div role="alert" className="mt-3 rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">{error}</div>
            )}
            <div className="mt-5 flex flex-col gap-3">
              {target.active_count > 0 && (
                <Button variant="danger" block disabled={deleting} onClick={() => remove(true)}>
                  {deleting ? 'Menghapus…' : `Hapus file dan ${target.active_count} transaksi`}
                </Button>
              )}
              <Button variant={target.active_count > 0 ? 'secondary' : 'danger'} block disabled={deleting} onClick={() => remove(false)}>
                {deleting ? 'Menghapus…' : 'Hapus catatan file saja'}
              </Button>
              <Button variant="secondary" block disabled={deleting} onClick={() => setTarget(null)}>Batal</Button>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
