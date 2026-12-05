import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import StyledSelect from '../../components/StyledSelect';
import Field from '../../components/Field';
import { inputClass } from '../../components/fieldClass';
import { ApiError, apiFetch } from '../../lib/api';
import { byName, isLeafExpenseCategory } from '../../lib/transaction-import-helpers';
import { fromDateInput, toDateInput } from '../../lib/date';
import type {
  Account,
  Category,
  ReceiptImportCommitInput,
  ReceiptImportDraft,
  ReceiptImportDraftItem,
} from '../../lib/types';
import Button from '../../components/Button';

const formatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

function rowIsValid(row: ReceiptImportDraftItem): boolean {
  if (!row.included) return true;
  return Boolean(row.note.trim()) && Number.isFinite(row.amount) && row.amount !== 0 && Boolean(row.category_id) && row.date > 0;
}

export default function TransactionReceiptImport() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accountId, setAccountId] = useState('');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [draft, setDraft] = useState<ReceiptImportDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    () => categories.filter((category) => isLeafExpenseCategory(categories, category)).sort(byName),
    [categories]
  );
  const includedTotal = (draft?.draft_items ?? [])
    .filter((row) => row.included)
    .reduce((sum, row) => sum + row.amount, 0);
  const hasMismatch = draft?.receipt_total !== null && draft?.receipt_total !== includedTotal;
  const hasInvalidIncludedRow = (draft?.draft_items ?? []).some((row) => !rowIsValid(row));
  const includedCount = (draft?.draft_items ?? []).filter((row) => row.included).length;

  function updateRow(rowId: string, patch: Partial<ReceiptImportDraftItem>) {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        draft_items: current.draft_items.map((row) => (row.id === rowId ? { ...row, ...patch } : row)),
      };
    });
  }

  function removeRow(rowId: string) {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        draft_items: current.draft_items.filter((row) => row.id !== rowId),
      };
    });
  }

  function addManualRow() {
    setDraft((current) => {
      if (!current) return current;
      const fallbackDate = current.detected_date ?? Math.floor(Date.now() / 1000);
      return {
        ...current,
        draft_items: [
          ...current.draft_items,
          {
            id: crypto.randomUUID(),
            kind: 'manual',
            note: '',
            amount: 0,
            date: fallbackDate,
            category_id: null,
            included: true,
            origin: 'manual',
            confidence: 1,
            warnings: [],
            raw_line: null,
          },
        ],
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
    if (!csvFile) {
      setError('Pilih satu file CSV.');
      return;
    }

    setUploading(true);
    try {
      const form = new FormData();
      form.set('account_id', accountId);
      form.set('file', csvFile);
      const result = await apiFetch<ReceiptImportDraft>('/transactions/import-receipt/parse', {
        method: 'POST',
        body: form,
      });
      setDraft(result);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal membaca struk');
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
      const body: ReceiptImportCommitInput = {
        account_id: accountId,
        draft_items: draft.draft_items,
      };
      await apiFetch('/transactions/import-receipt/commit', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      navigate('/transactions');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengimpor struk');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="p-10 text-center text-muted">Memuat…</p>;
  }

  const KIND_LABEL: Record<string, string> = { item: 'Barang', voucher: 'Voucher', manual: 'Manual' };
  const accountOptions = sortedAccounts.map((account) => ({ value: account.id, label: account.name }));
  const categoryOptions = expenseCategories.map((category) => ({ value: category.id, label: category.name }));

  return (
    <PageContainer wide>
      <PageHeader
        title="Impor Struk"
        backTo="/transactions"
        info="Unggah satu file CSV hasil struk, periksa barisnya, lalu simpan sebagai pengeluaran."
      />

      <div className="mx-auto w-full max-w-xl space-y-5">
        <form
          onSubmit={handleParse}
          className="space-y-5 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <Field label="Akun">
            <StyledSelect
              value={accountId}
              options={accountOptions}
              placeholder="Pilih akun"
              onChange={(value) => setAccountId(value)}
            />
          </Field>

          <Field label="File CSV" htmlFor="receipt">
            <input
              id="receipt"
              type="file"
              accept=".csv,text/csv"
              onChange={(event: ChangeEvent<HTMLInputElement>) => setCsvFile(event.target.files?.[0] ?? null)}
              className="block min-h-12 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink file:mr-3 file:min-h-8 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand file:px-3 file:py-1.5 file:text-sm file:font-bold file:text-white"
            />
          </Field>

          <div>
            <p className="text-sm font-bold text-ink">Format CSV</p>
            <pre className="mt-2 overflow-x-auto rounded-xl border border-line bg-surface-2 p-3 text-xs text-ink">{`note,amount,date,category_id,included,kind
Nasi goreng,30000,2026-06-16,,true,item
Voucher member,-5000,2026-06-16,,true,voucher`}</pre>
            <p className="mt-1.5 text-xs font-medium text-muted">
              Kolom wajib: <code>note</code>, <code>amount</code>, <code>date</code>. Opsional: <code>category_id</code>, <code>included</code>, <code>kind</code>.
              Tanggal berformat seperti <code>2026-06-16</code>.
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
          <div className="grid grid-cols-1 divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <p className="text-xs font-medium text-muted">Total di struk</p>
              <p className="mt-1 text-base font-extrabold tabular-nums text-ink">
                {draft.receipt_total === null ? 'Tidak terbaca' : formatter.format(draft.receipt_total)}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-muted">Total baris disertakan</p>
              <p className="mt-1 text-base font-extrabold tabular-nums text-ink">{formatter.format(includedTotal)}</p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-muted">Status</p>
              <p className={`mt-1 text-base font-extrabold ${hasMismatch ? 'text-expense' : 'text-income'}`}>
                {hasMismatch ? 'Tidak cocok' : 'Siap'}
              </p>
            </div>
          </div>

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

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-extrabold text-ink">Periksa baris</h2>
              <p className="text-sm text-muted">Ubah baris, tambah yang kurang, atau keluarkan yang tidak ingin diimpor.</p>
            </div>
            <Button variant="secondary" onClick={addManualRow}>
              Tambah baris
            </Button>
          </div>

          <ul className="space-y-3">
            {draft.draft_items.map((row) => {
              const noteBad = row.included && !row.note.trim();
              const amountBad = row.included && row.amount === 0;
              const categoryBad = row.included && !row.category_id;
              return (
                <li
                  key={row.id}
                  className={`space-y-3 rounded-[var(--radius-card)] border bg-surface p-4 shadow-[var(--shadow-card)] ${row.included ? 'border-line' : 'border-line opacity-60'}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-bold text-ink">
                      <input
                        type="checkbox"
                        checked={row.included}
                        onChange={(event) => updateRow(row.id, { included: event.target.checked })}
                        className="h-5 w-5 accent-[var(--brand)]"
                      />
                      Sertakan
                      <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-bold text-muted">{KIND_LABEL[row.kind] ?? row.kind}</span>
                    </label>
                    <Button variant="danger" onClick={() => removeRow(row.id)}>
                      Hapus
                    </Button>
                  </div>

                  <Field label="Catatan">
                    <input
                      value={row.note}
                      onChange={(event) => updateRow(row.id, { note: event.target.value })}
                      aria-invalid={noteBad}
                      className={`${inputClass} ${noteBad ? 'border-expense' : ''}`}
                    />
                    {row.raw_line && <p className="mt-1 text-xs font-medium text-muted">OCR: {row.raw_line}</p>}
                  </Field>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Nominal">
                      <input
                        type="number"
                        step="1"
                        value={row.amount}
                        onChange={(event) => updateRow(row.id, { amount: Number(event.target.value) })}
                        aria-invalid={amountBad}
                        className={`${inputClass} tabular-nums ${amountBad ? 'border-expense' : ''}`}
                      />
                    </Field>
                    <Field label="Tanggal">
                      <input
                        type="date"
                        value={toDateInput(row.date)}
                        onChange={(event) => updateRow(row.id, { date: fromDateInput(event.target.value) })}
                        className={inputClass}
                      />
                    </Field>
                  </div>

                  <Field label="Kategori">
                    <div className={categoryBad ? 'rounded-xl ring-1 ring-expense' : ''}>
                      <StyledSelect
                        value={row.category_id ?? ''}
                        options={categoryOptions}
                        placeholder="Pilih kategori"
                        onChange={(value) => updateRow(row.id, { category_id: value || null })}
                      />
                    </div>
                  </Field>

                  {row.warnings.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {row.warnings.map((warning, index) => (
                        <p key={`${warning.code}-${index}`} className="rounded-full bg-warn-soft px-2.5 py-1 text-xs font-bold text-warn">
                          {warning.message}
                        </p>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {error && (
            <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">{error}</div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className={`text-sm ${hasInvalidIncludedRow || hasMismatch ? 'text-expense' : 'text-muted'}`}>
              {hasInvalidIncludedRow
                ? 'Impor diblokir sampai setiap baris yang disertakan punya catatan, nominal, kategori, dan tanggal.'
                : hasMismatch
                  ? 'Total baris yang disertakan tidak cocok dengan total di struk.'
                  : 'Semua baris yang disertakan sudah valid.'}
            </p>
            <Button disabled={saving || includedCount === 0 || hasInvalidIncludedRow} onClick={handleCommit}>
              {saving ? 'Mengimpor…' : 'Impor struk'}
            </Button>
          </div>
        </section>
      )}
    </PageContainer>
  );
}
