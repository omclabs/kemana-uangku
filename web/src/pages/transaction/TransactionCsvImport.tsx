import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import FieldRow from '../../components/FieldRow';
import TileLookup from '../../components/TileLookup';
import { ApiError, apiFetch } from '../../lib/api';
import { byName } from '../../lib/transaction-import-helpers';
import { toDatetimeLocal, fromDatetimeLocal } from '../../lib/date';
import { WalletIcon, TagIcon } from '../../components/compactIcons';
import { statFmt } from '../../lib/format';
import type { Account, Category, CsvImportCommitInput, CsvImportDraft, CsvImportDraftItem } from '../../lib/types';
import Button from '../../components/Button';

function CalendarIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>;
}

function StoreIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9l1-5h16l1 5M4 9v11h16V9M4 9a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0"/></svg>;
}

const bareInput = 'w-full border-0 bg-transparent p-0 text-sm font-semibold text-ink outline-none placeholder:text-muted';
const lookupButton = 'flex w-full cursor-pointer items-center justify-between border-0 bg-transparent p-0 text-left text-sm font-semibold';

function rowIsValid(row: CsvImportDraftItem): boolean {
  if (!row.included) return true;
  return Boolean(row.description.trim()) && Number.isFinite(row.amount) && row.amount !== 0 && Boolean(row.category_id);
}

export default function TransactionCsvImport() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accountId, setAccountId] = useState('');
  const [defaultCategoryId, setDefaultCategoryId] = useState('');
  const [defaultMerchant, setDefaultMerchant] = useState('');
  const [datetimeInput, setDatetimeInput] = useState(() => toDatetimeLocal(Math.floor(Date.now() / 1000)));
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [draft, setDraft] = useState<CsvImportDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeLookup, setActiveLookup] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      apiFetch<Account[]>('/accounts?include_inactive=true'),
      apiFetch<Category[]>('/categories?include_inactive=true'),
    ])
      .then(([accountList, categoryList]) => {
        if (cancelled) return;
        setAccounts(accountList.filter((account) => account.is_active === 1));
        setCategories(categoryList);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat formulir impor');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const sortedAccounts = useMemo(() => [...accounts].sort(byName), [accounts]);
  const expenseCategories = useMemo(
    () => categories.filter((category) => category.type === 'expense' && category.is_active === 1).sort(byName),
    [categories]
  );
  const includedTotal = (draft?.draft_items ?? [])
    .filter((row) => row.included)
    .reduce((sum, row) => sum + row.amount, 0);
  const hasInvalidIncludedRow = (draft?.draft_items ?? []).some((row) => !rowIsValid(row));
  const includedCount = (draft?.draft_items ?? []).filter((row) => row.included).length;

  function updateRow(rowId: string, patch: Partial<CsvImportDraftItem>) {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        draft_items: current.draft_items.map((row) => (row.id === rowId ? { ...row, ...patch } : row)),
      };
    });
  }

  async function handleParse(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!accountId) {
      setError('Pilih akun dulu.');
      return;
    }
    if (!defaultCategoryId) {
      setError('Pilih kategori dulu.');
      return;
    }
    if (!csvFile) {
      setError('Pilih satu file CSV.');
      return;
    }

    setUploading(true);
    try {
      const form = new FormData();
      form.set('account_id', accountId);
      form.set('date', String(fromDatetimeLocal(datetimeInput)));
      form.set('file', csvFile);
      const result = await apiFetch<CsvImportDraft>('/transactions/import-csv/parse', {
        method: 'POST',
        body: form,
      });
      const trimmedDefaultMerchant = defaultMerchant.trim();
      setDraft({
        ...result,
        draft_items: result.draft_items.map((item) => ({
          ...item,
          category_id: defaultCategoryId,
          merchant: trimmedDefaultMerchant ? trimmedDefaultMerchant : item.merchant,
        })),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal membaca CSV');
    } finally {
      setUploading(false);
    }
  }

  async function handleCommit() {
    if (!draft) return;
    setError(null);

    if (includedCount === 0) {
      setError('Sertakan minimal satu baris sebelum mengimpor.');
      return;
    }
    if (hasInvalidIncludedRow) {
      setError('Perbaiki baris yang belum valid sebelum mengimpor.');
      return;
    }

    setSaving(true);
    try {
      const body: CsvImportCommitInput = {
        account_id: draft.account_id,
        date: draft.date,
        file_hash: draft.file_hash,
        file_name: draft.file_name,
        draft_items: draft.draft_items,
      };
      await apiFetch('/transactions/import-csv/commit', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      navigate('/transactions');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengimpor transaksi');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="p-10 text-center text-muted">Memuat…</p>;
  }

  return (
    <PageContainer wide>
      <PageHeader
        title="Impor CSV"
        backTo="/transactions"
        info="Unggah satu file CSV, periksa barisnya, lalu simpan sebagai pengeluaran."
      />

      <div className="mx-auto w-full max-w-xl space-y-5">
        <form
          onSubmit={handleParse}
          className="space-y-4 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <FieldRow icon={<CalendarIcon />} label="Tanggal">
            <input
              type="datetime-local"
              value={datetimeInput}
              onChange={(event) => setDatetimeInput(event.target.value)}
              required
              className={bareInput}
            />
          </FieldRow>

          <FieldRow icon={<WalletIcon />} label="Akun">
            <button type="button" onClick={() => setActiveLookup('account')} className={lookupButton}>
              <span className={accountId ? 'text-ink' : 'text-muted'}>
                {accountId ? sortedAccounts.find((a) => a.id === accountId)?.name : 'Pilih akun'}
              </span>
            </button>
          </FieldRow>

          <FieldRow icon={<TagIcon />} label="Kategori">
            <button type="button" onClick={() => setActiveLookup('defaultCategory')} className={lookupButton}>
              <span className={defaultCategoryId ? 'text-ink' : 'text-muted'}>
                {defaultCategoryId ? expenseCategories.find((c) => c.id === defaultCategoryId)?.name : 'Pilih kategori'}
              </span>
            </button>
          </FieldRow>

          <FieldRow icon={<StoreIcon />} label="Merchant">
            <input
              value={defaultMerchant}
              onChange={(event) => setDefaultMerchant(event.target.value)}
              placeholder="Opsional, berlaku untuk semua baris"
              maxLength={200}
              className={bareInput}
            />
          </FieldRow>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-ink" htmlFor="csv">
              File CSV
            </label>
            <input
              id="csv"
              type="file"
              accept=".csv,text/csv"
              onChange={(event: ChangeEvent<HTMLInputElement>) => setCsvFile(event.target.files?.[0] ?? null)}
              className="block min-h-12 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink file:mr-3 file:min-h-8 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand file:px-3 file:py-1.5 file:text-sm file:font-bold file:text-white"
            />
          </div>

          <div>
            <p className="text-sm font-bold text-ink">Format CSV</p>
            <pre className="mt-2 overflow-x-auto rounded-xl border border-line bg-surface-2 p-3 text-xs text-ink">{`amount,description
45000,Makan siang di warteg`}</pre>
            <p className="mt-1.5 text-xs font-medium text-muted">
              Kolom wajib: <code>amount</code>, <code>description</code>. Akun dan tanggal di atas berlaku untuk semua baris.
            </p>
          </div>

          {error && !draft && (
            <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">{error}</div>
          )}

          <div className="flex flex-col gap-3 pt-1 sm:flex-row-reverse">
            <Button type="submit" block disabled={uploading}>
              {uploading ? 'Memproses CSV…' : 'Pratinjau CSV'}
            </Button>
            <Button variant="secondary" block onClick={() => navigate('/transactions')}>
              Batal
            </Button>
          </div>
        </form>
      </div>

      {draft && (
        <section className="mx-auto mt-6 w-full max-w-3xl space-y-4">
          <div className="grid grid-cols-3 divide-x divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]">
            <div className="p-4">
              <p className="text-xs font-medium text-muted">Disertakan</p>
              <p className="mt-1 text-base font-extrabold tabular-nums text-ink">{includedCount} baris</p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-muted">Total</p>
              <p className="mt-1 text-base font-extrabold tabular-nums text-expense">Rp {statFmt(includedTotal)}</p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-muted">Status</p>
              <p className={`mt-1 text-base font-extrabold ${hasInvalidIncludedRow ? 'text-expense' : 'text-income'}`}>
                {hasInvalidIncludedRow ? 'Perlu dicek' : 'Siap'}
              </p>
            </div>
          </div>

          {draft.already_imported && (
            <div role="alert" className="rounded-xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn">
              File ini sudah pernah diimpor. Mengirim ulang akan ditolak.
            </div>
          )}

          {draft.warnings.length > 0 && (
            <div className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
              <p className="font-bold">Peringatan</p>
              <ul className="mt-2 list-disc pl-5 font-medium">
                {draft.warnings.map((warning, index) => (
                  <li key={`${warning.code}-${index}`}>{warning.message}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h2 className="text-base font-extrabold text-ink">Periksa baris</h2>
            <p className="text-sm text-muted">Ubah nominal atau keluarkan baris yang tidak ingin diimpor.</p>
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]">
            <table className="w-full border-collapse">
              <thead className="bg-surface-2 text-left text-xs font-bold text-muted">
                <tr>
                  <th className="px-3 py-3">Sertakan</th>
                  <th className="px-3 py-3">Deskripsi</th>
                  <th className="px-3 py-3 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody>
                {draft.draft_items.map((row) => (
                  <tr key={row.id} className="border-t border-line align-top">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Sertakan ${row.description}`}
                        checked={row.included}
                        onChange={(event) => updateRow(row.id, { included: event.target.checked })}
                        className="mt-2 h-5 w-5 accent-[var(--brand)]"
                      />
                    </td>
                    <td className="max-w-[220px] px-3 py-3">
                      <p className={`truncate pt-2 text-sm font-semibold ${row.included && !row.description.trim() ? 'text-expense' : 'text-ink'}`}>
                        {row.description}
                      </p>
                      {row.warnings.length > 0 && (
                        <div className="mt-1.5 space-y-1">
                          {row.warnings.map((warning, index) => (
                            <p key={`${warning.code}-${index}`} className="text-xs font-medium text-warn">
                              {warning.message}
                            </p>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <input
                        type="number"
                        step="1"
                        aria-label={`Nominal ${row.description}`}
                        value={row.amount}
                        onChange={(event) => updateRow(row.id, { amount: Number(event.target.value) })}
                        className={`min-h-11 w-32 rounded-xl border px-3 text-right text-sm tabular-nums text-ink focus:border-accent ${row.included && row.amount === 0 ? 'border-expense bg-expense-soft' : 'border-line bg-surface-2'}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">{error}</div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className={`text-sm ${hasInvalidIncludedRow ? 'text-expense' : 'text-muted'}`}>
              {hasInvalidIncludedRow
                ? 'Impor diblokir sampai setiap baris yang disertakan punya deskripsi dan nominal.'
                : 'Semua baris yang disertakan sudah valid.'}
            </p>
            <Button disabled={saving || includedCount === 0 || hasInvalidIncludedRow} onClick={handleCommit}>
              {saving ? 'Mengimpor…' : 'Impor transaksi'}
            </Button>
          </div>
        </section>
      )}

      {activeLookup === 'account' && (
        <TileLookup
          items={sortedAccounts}
          value={accountId}
          onSelect={(id) => { setAccountId(id); setActiveLookup(null); }}
          onClose={() => setActiveLookup(null)}
          title="Akun"
          allowParentSelection
        />
      )}

      {activeLookup === 'defaultCategory' && (
        <TileLookup
          items={expenseCategories}
          value={defaultCategoryId}
          onSelect={(id) => { setDefaultCategoryId(id); setActiveLookup(null); }}
          onClose={() => setActiveLookup(null)}
          title="Kategori"
          allowParentSelection={false}
        />
      )}
    </PageContainer>
  );
}
