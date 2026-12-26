import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import PageContainer from '../../components/PageContainer';
import TileLookup from '../../components/TileLookup';
import AccountBadge from '../../components/AccountBadge';
import { accountGroup } from '../../lib/accountGroups';
import { ApiError, apiFetch } from '../../lib/api';
import { totalFmt } from '../../lib/format';
import ReturnBadge from '../../components/ReturnBadge';
import { ChevronLeftIcon, ChevronRightIcon, WalletIcon } from '../../components/compactIcons';
import PageHeader from '../../components/PageHeader';
import type { Account, Category, Transaction } from '../../lib/types';
import {
  fmtMDY, monthKey,
  statementCycleStart, nextStatementCycleStart, statementCycleEndInclusive,
} from '../../lib/dateUtils';
import Button from '../../components/Button';

function parseMonthKey(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return null;
  const [year, month] = value.split('-').map(Number);
  return new Date(year, month - 1, 1);
}

function buildStatementRange(anchor: Date, billingDate: number, offset: number) {
  const start = statementCycleStart(anchor.getFullYear(), anchor.getMonth() + offset, billingDate);
  const endExclusive = nextStatementCycleStart(start, billingDate);
  return { start, endExclusive };
}

// What a card transaction adds to the bill. Income such as cashback lowers it.
function owedAmount(transaction: Transaction): number {
  return transaction.type === 'income' ? -transaction.amount : transaction.amount;
}

export default function AccountPayment() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedMonth, setSelectedMonth] = useState(() => parseMonthKey(searchParams.get('month')) ?? new Date(new Date().getFullYear(), new Date().getMonth(), 1));

  useEffect(() => {
    const nextMonth = monthKey(selectedMonth);
    if (searchParams.get('month') === nextMonth) return;
    const next = new URLSearchParams(searchParams);
    next.set('month', nextMonth);
    setSearchParams(next, { replace: true });
  }, [searchParams, selectedMonth, setSearchParams]);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      apiFetch<Account[]>('/accounts?include_inactive=true'),
      apiFetch<Transaction[]>('/transactions?include_inactive=true'),
      apiFetch<Category[]>('/categories?include_inactive=true'),
    ])
      .then(([nextAccounts, nextTransactions, nextCategories]) => {
        if (cancelled) return;
        setAccounts(nextAccounts);
        setTransactions(nextTransactions);
        setCategories(nextCategories);
      })
      .catch((nextError) => {
        if (!cancelled) {
          setError(nextError instanceof ApiError ? nextError.message : 'Gagal memuat data pembayaran');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const account = useMemo(() => accounts.find((item) => item.id === id) ?? null, [accounts, id]);
  const paymentAccounts = useMemo(
    () => accounts.filter((item) => item.is_active === 1 && item.id !== id && item.type !== 'credit_card' && item.type !== 'loan'),
    [accounts, id],
  );
  const billingDate = account?.type === 'credit_card' ? account.billing_date : null;
  const ranges = useMemo(() => {
    if (billingDate === null) return [];
    return [
      { key: 'previous', label: 'Sebelumnya', ...buildStatementRange(selectedMonth, billingDate, -1) },
      { key: 'current', label: 'Berjalan', ...buildStatementRange(selectedMonth, billingDate, 0) },
      { key: 'next', label: 'Berikutnya', ...buildStatementRange(selectedMonth, billingDate, 1) },
    ] as const;
  }, [billingDate, selectedMonth]);

  const accountName = (accountId: string | null) => accounts.find((item) => item.id === accountId)?.name ?? 'Tidak diketahui';
  const categoryName = (categoryId: string | null) => categories.find((item) => item.id === categoryId)?.name ?? '';

  const sections = useMemo(() => {
    if (!id) return [];
    return ranges.map((range) => {
      const items = transactions
        .filter((transaction) => (
          transaction.is_active === 1
          && transaction.account_id === id
          && transaction.paid_status === 'settle'
          && transaction.date >= Math.floor(range.start.getTime() / 1000)
          && transaction.date < Math.floor(range.endExclusive.getTime() / 1000)
        ))
        .sort((left, right) => left.date - right.date);
      return {
        ...range,
        items,
        subtotal: items.reduce((sum, item) => sum + owedAmount(item), 0),
      };
    });
  }, [id, ranges, transactions]);

  const selectedRows = useMemo(() => {
    const rowMap = new Map(transactions.map((transaction) => [transaction.id, transaction]));
    return selectedIds.map((transactionId) => rowMap.get(transactionId)).filter((transaction): transaction is Transaction => Boolean(transaction));
  }, [selectedIds, transactions]);
  const selectedTotal = Math.round(100 * selectedRows.reduce((sum, transaction) => sum + owedAmount(transaction), 0)) / 100;

  function toggleSelected(transactionId: string) {
    setSelectedIds((current) => (
      current.includes(transactionId)
        ? current.filter((item) => item !== transactionId)
        : [...current, transactionId]
    ));
  }

  function toggleSection(items: Transaction[]) {
    const ids = items.map((item) => item.id);
    setSelectedIds((current) => {
      const allSelected = ids.every((itemId) => current.includes(itemId));
      return allSelected
        ? current.filter((itemId) => !ids.includes(itemId))
        : [...current, ...ids.filter((itemId) => !current.includes(itemId))];
    });
  }

  function sectionState(items: Transaction[]): 'none' | 'some' | 'all' {
    const count = items.filter((item) => selectedIds.includes(item.id)).length;
    return count === 0 ? 'none' : count === items.length ? 'all' : 'some';
  }

  async function handleSubmit() {
    if (!id) return;
    if (!paymentAccountId) {
      setError('Pilih akun pembayaran dulu');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Pilih minimal satu transaksi');
      return;
    }
    if (selectedTotal < 0) {
      setError('Total pilihan masih minus. Tambahkan transaksi belanja supaya totalnya nol atau lebih.');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await apiFetch<{ payment: Transaction | null; total_amount: number }> (`/accounts/${id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          payment_account_id: paymentAccountId,
          transaction_ids: selectedIds,
          anchor_month: monthKey(selectedMonth),
        }),
      });
      setSelectedIds([]);
      setSuccess(`Pembayaran tersimpan: Rp ${totalFmt(response.total_amount)}`);
      setLoading(true);
      setRefreshKey((current) => current + 1);
    } catch (nextError) {
      setError(nextError instanceof ApiError ? nextError.message : 'Gagal menyimpan pembayaran');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <PageContainer><p className="py-10 text-center text-muted">Memuat…</p></PageContainer>;
  }

  if (!account || account.type !== 'credit_card' || billingDate === null) {
    return <PageContainer><p role="alert" className="py-10 text-center text-expense">Akun kartu kredit tidak ditemukan.</p></PageContainer>;
  }

  const stepClass = 'flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-ink';

  return (
    <PageContainer wide>
      <PageHeader
        title={`Bayar ${account.name}`}
        backTo={`/account/${account.id}/transaction`}
        info="Pilih transaksi kartu yang akan dilunasi, lalu pilih akun sumber pembayaran."
      />

      <div className="mx-auto grid w-full max-w-3xl gap-4">
        <div className="flex items-center justify-between gap-2">
            <button type="button" aria-label="Bulan sebelumnya" className={stepClass} onClick={() => setSelectedMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}>
              <ChevronLeftIcon />
            </button>
            <span className="flex-1 text-center text-sm font-bold text-ink">
              {selectedMonth.toLocaleString('id-ID', { month: 'short', year: 'numeric' })}
            </span>
            <button type="button" aria-label="Bulan berikutnya" className={stepClass} onClick={() => setSelectedMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}>
              <ChevronRightIcon />
            </button>
          </div>

        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
          <p className="text-sm font-bold text-ink">Akun pembayaran</p>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="mt-2 flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-3 text-left transition-colors hover:border-accent"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex shrink-0 text-muted"><WalletIcon /></span>
              <span className={`truncate text-sm font-semibold ${paymentAccountId ? 'text-ink' : 'text-muted'}`}>
                {paymentAccountId ? accountName(paymentAccountId) : 'Pilih akun pembayaran'}
              </span>
            </span>
            <span className="flex shrink-0 text-muted"><ChevronRightIcon /></span>
          </button>
        </div>

        {sections.map((section) => (
          <section key={section.key} className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-muted">{section.label}</p>
                <p className="mt-0.5 text-sm font-bold text-ink">
                  {fmtMDY(section.start)} ~ {fmtMDY(statementCycleEndInclusive(section.endExclusive))}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <div className="text-right">
                  <p className="text-xs font-medium text-muted">{section.items.length} transaksi</p>
                  <p className="mt-0.5 text-sm font-extrabold tabular-nums text-expense">Rp {totalFmt(section.subtotal)}</p>
                </div>
                {section.items.length > 0 && (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={sectionState(section.items) === 'all' ? true : sectionState(section.items) === 'some' ? 'mixed' : false}
                    aria-label={`Pilih semua transaksi ${section.label}`}
                    onClick={() => toggleSection(section.items)}
                    className="relative flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center after:absolute after:-inset-2.5 after:content-['']"
                  >
                    <Check state={sectionState(section.items)} />
                  </button>
                )}
              </div>
            </div>

            {section.items.length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-muted">Tidak ada transaksi yang menunggu pelunasan.</p>
            )}

            <ul className="divide-y divide-line">
              {section.items.map((transaction) => {
                const checked = selectedIds.includes(transaction.id);
                const categoryLabel = categoryName(transaction.category_id);
                return (
                  <li key={transaction.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggleSelected(transaction.id)}
                      className={`flex min-h-16 w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors ${checked ? 'bg-surface-2' : 'bg-surface hover:bg-surface-2'}`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-ink">
                          {transaction.note || categoryLabel || 'Transaksi kartu kredit'}
                        </span>
                        <span className="mt-0.5 flex items-center gap-2">
                          <ReturnBadge transaction={transaction} />
                          <span className="min-w-0 text-xs font-medium text-muted">
                            {categoryLabel ? `${categoryLabel} · ` : ''}{fmtMDY(new Date(transaction.date * 1000))}
                          </span>
                        </span>
                        {transaction.payment_transaction_id && (
                          <span className="mt-1 block text-xs font-bold text-accent">Dibayar oleh {transaction.payment_transaction_id}</span>
                        )}
                      </span>
                      <span className={`shrink-0 text-right text-sm font-extrabold tabular-nums ${owedAmount(transaction) < 0 ? 'text-income' : 'text-expense'}`}>
                        Rp {totalFmt(owedAmount(transaction))}
                      </span>
                      <span className="mt-0.5 flex shrink-0"><Check state={checked ? 'all' : 'none'} /></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {(error || success) && (
          <div
            role={error ? 'alert' : 'status'}
            className={`rounded-xl px-3.5 py-2.5 text-sm font-medium ${error ? 'bg-expense-soft text-expense' : 'bg-income-soft text-income'}`}
          >
            {error ?? success}
          </div>
        )}

        <div className="sticky bottom-0 z-10 flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-3 pl-4 shadow-[var(--shadow-card)]">
          <dl className="min-w-0">
            <dt className="text-xs font-medium text-muted">{selectedIds.length} transaksi dipilih</dt>
            <dd className="truncate text-base font-extrabold tabular-nums text-expense">Rp {totalFmt(selectedTotal)}</dd>
          </dl>
          <Button disabled={saving} onClick={handleSubmit} className="shrink-0">
            {saving ? 'Menyimpan…' : 'Bayar'}
          </Button>
        </div>
      </div>

      {pickerOpen && (
        <TileLookup
          items={paymentAccounts}
          value={paymentAccountId}
          onSelect={setPaymentAccountId}
          onClose={() => setPickerOpen(false)}
          allowParentSelection
          groupBy={(a) => accountGroup(a.type)}
          icon={(a) => <AccountBadge name={a.name} type={a.type} icon={a.icon} />}
          title="Akun pembayaran"
        />
      )}
    </PageContainer>
  );
}

function Check({ state }: { state: 'none' | 'some' | 'all' }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 items-center justify-center rounded-md border-2 text-white transition-colors ${state === 'none' ? 'border-line bg-surface' : 'border-brand bg-brand'}`}
    >
      {state === 'all' && (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      )}
      {state === 'some' && <span className="h-0.5 w-3 rounded-full bg-white" />}
    </span>
  );
}
