import { useState, type FormEvent } from 'react';
import Button from '../../components/Button';
import Field from '../../components/Field';
import RpInput from '../../components/RpInput';
import { ApiError, apiFetch } from '../../lib/api';
import type { BudgetLine } from '../../lib/budget';
import { totalFmt } from '../../lib/format';
import type { Transaction } from '../../lib/types';
import { useDialogFocus } from '../../lib/useDialogFocus';
import BudgetContents from './BudgetContents';

export interface BudgetSuggestion {
  label: string;
  amount: number;
}

const MAX_BUDGET = 999_999_999;
const AMOUNT_ID = 'budget-amount';
const TITLE_ID = 'budget-title';

export default function BudgetEditDialog({
  line,
  monthKey,
  monthName,
  suggestions,
  transactions,
  categoryName,
  onSaved,
  onShowYear,
  onClose,
}: {
  line: BudgetLine;
  monthKey: string;
  monthName: string;
  suggestions: BudgetSuggestion[];
  transactions: Transaction[];
  categoryName?: (id: string | null) => string;
  onSaved: (message: string) => void;
  onShowYear: () => void;
  onClose: () => void;
}) {
  const year = monthKey.slice(0, 4);
  const savedAmount = line.budget > 0 ? String(line.budget) : '';
  const [amount, setAmount] = useState(savedAmount);
  const [scope, setScope] = useState<'month' | 'year'>('month');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The title, not the amount: a phone keyboard would cover the transactions.
  useDialogFocus(TITLE_ID);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const value = Number(amount || 0);
    if (!Number.isFinite(value) || value < 0 || value > MAX_BUDGET) {
      setError(`Isi angka antara 0 dan ${totalFmt(MAX_BUDGET)}.`);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (scope === 'year') {
        await apiFetch(`/budgets/category/${line.id}/year/${year}`, { method: 'PUT', body: JSON.stringify({ amount: value }) });
      } else {
        await apiFetch(`/budgets/${monthKey}`, { method: 'PUT', body: JSON.stringify({ items: [{ category_id: line.id, amount: value }] }) });
      }
      const when = scope === 'year' ? `semua bulan ${year}` : monthName;
      onSaved(value > 0 ? `Anggaran ${line.name} untuk ${when}: Rp ${totalFmt(value)}` : `Anggaran ${line.name} untuk ${when} dihapus`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Anggaran belum tersimpan. Coba lagi.');
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Anggaran ${line.name}`}
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4"
      onClick={() => { if (!saving) onClose(); }}
      onKeyDown={(event) => { if (event.key === 'Escape' && !saving) onClose(); }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:rounded-3xl"
      >
        <h2 id={TITLE_ID} tabIndex={-1} className="text-lg font-extrabold text-ink">Anggaran {line.name}</h2>
        <p className="mt-1 text-sm tabular-nums text-muted">Terpakai {monthName}: Rp {totalFmt(line.spent)}</p>
        <BudgetContents transactions={transactions} backTo={`/config/budgets?month=${monthKey}`} locked={amount !== savedAmount} categoryName={categoryName} />

        <div className="mt-4">
          <Field label="Batas per bulan" htmlFor={AMOUNT_ID} hint="Isi 0 untuk menghapus anggaran." error={error}>
            <RpInput id={AMOUNT_ID} value={amount} onChange={setAmount} required={false} />
          </Field>
        </div>

        {suggestions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion.label}
                type="button"
                onClick={() => setAmount(String(suggestion.amount))}
                className="min-h-11 cursor-pointer rounded-xl border border-line bg-surface-2 px-3.5 text-left text-xs font-semibold text-muted transition-colors hover:border-accent"
              >
                {suggestion.label} <span className="font-bold tabular-nums text-ink">Rp {totalFmt(suggestion.amount)}</span>
              </button>
            ))}
          </div>
        )}

        <fieldset className="mt-4">
          <legend className="mb-1.5 text-sm font-bold text-ink">Berlaku untuk</legend>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-2 p-1">
            {([['month', monthName], ['year', `Semua bulan ${year}`]] as const).map(([value, label]) => (
              <label
                key={value}
                className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-sm font-bold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${scope === value ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}
              >
                <input type="radio" name="budget-scope" value={value} checked={scope === value} onChange={() => setScope(value)} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
          {scope === 'year' && (
            <p className="mt-1.5 text-xs font-medium text-muted">Mengganti angka Januari sampai Desember, termasuk bulan yang sudah diatur.</p>
          )}
        </fieldset>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row-reverse">
          <Button type="submit" block disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</Button>
          <Button variant="secondary" block disabled={saving} onClick={onClose}>Batal</Button>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={onShowYear}
          className="mt-2 min-h-11 w-full cursor-pointer text-sm font-bold text-accent hover:underline"
        >
          Atur tiap bulan di {year}
        </button>
      </form>
    </div>
  );
}
