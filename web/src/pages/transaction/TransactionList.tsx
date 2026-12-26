import type { PointerEvent as ReactPointerEvent } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { categoryVisual } from '../../lib/categories';
import MaskIcon from '../../components/MaskIcon';
import { categoryIconUrl } from '../../lib/categoryIcons';
import { ApiError, apiFetch, getUser } from '../../lib/api';
import { clampPct, signedFmt, totalFmt, truncateNote, maskAmount, isInflow } from '../../lib/format';
import ReturnBadge from '../../components/ReturnBadge';
import type { Account, Category, Transaction } from '../../lib/types';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import StyledSelect from '../../components/StyledSelect';
import Button from '../../components/Button';
import TileLookup from '../../components/TileLookup';
import CategoryBadge from '../../components/CategoryBadge';
import AccountBadge from '../../components/AccountBadge';
import { accountGroup } from '../../lib/accountGroups';
import { ChevronLeftIcon, ChevronRightIcon, EyeIcon } from '../../components/compactIcons';
import { CalendarView, MonthlyView } from '../../components/ledger/LedgerViews';
import { useAmountVisibility } from '../../lib/amountVisibility';
import {
  DAY_MS, startOfDay, sameDay, weekStart,
  fmtMD, toDatetimePreset, dateKey,
} from '../../lib/dateUtils';

function SearchIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>;
}
function XIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>;
}
function CheckIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 12.75l6 6 9-13.5" /></svg>;
}

// ── Formatters ─────────────────────────────────────────────────────
const monthFmt = new Intl.DateTimeFormat('id-ID', {
  month: 'long', year: 'numeric',
});

function toMonthPreset(unix: number): string {
  const d = new Date(unix * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function groupByDate(txs: Transaction[]) {
  const groups: { key: string; date: number; items: Transaction[] }[] = [];
  for (const t of txs) {
    const key  = dateKey(t.date);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(t);
    else groups.push({ key, date: t.date, items: [t] });
  }
  return groups;
}

// Folded days are kept for the browser session, so they stay folded after
// opening a transaction and coming back.
const COLLAPSED_DAYS_KEY = 'ku-collapsed-days';

function loadCollapsedDays(): Set<string> {
  return new Set((sessionStorage.getItem(COLLAPSED_DAYS_KEY) ?? '').split(',').filter(Boolean));
}

function DayLabel({ date, hideMonthOnPhone = false }: { date: Date; hideMonthOnPhone?: boolean }) {
  return (
    <>
      <span className="min-w-7 text-lg font-extrabold leading-none tabular-nums text-ink">{String(date.getDate()).padStart(2, '0')}</span>
      <span className="shrink-0 rounded-md bg-brand px-2 py-0.5 text-xs font-bold text-white">{date.toLocaleString('id-ID', { weekday: 'short' })}</span>
      <span className={`flex-1 text-xs font-medium tabular-nums text-muted ${hideMonthOnPhone ? 'hidden sm:block' : ''}`}>{`${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`}</span>
    </>
  );
}

function excerptAroundMatch(note: string | null | undefined, query: string, radius = 28): string {
  const text = (note ?? '').split('\n')[0] ?? '';
  if (text.length <= radius * 2 + query.length) return truncateNote(text, radius * 2 + query.length);
  const matchIndex = text.toLowerCase().indexOf(query.toLowerCase());
  if (matchIndex === -1) return truncateNote(text, radius * 2);
  const start = Math.max(0, matchIndex - radius);
  const end = Math.min(text.length, matchIndex + query.length + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).trim()}${suffix}`;
}

function summarizeTransactions(transactions: Transaction[], flaggedAccountIds: Set<string>) {
  return transactions.reduce(
    (acc, transaction) => {
      acc.income += txIncome(transaction);
      acc.expense += txExpense(transaction, flaggedAccountIds);
      acc.total = acc.income - acc.expense;
      return acc;
    },
    { income: 0, expense: 0, total: 0 },
  );
}

type Tab = 'daily' | 'calendar' | 'monthly';

interface DayCell {
  date: Date;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  income: number;
  expense: number;
}

interface WeekRange {
  key: string;
  label: string;
  start: Date;
  end: Date;
  income: number;
  expense: number;
}

interface YearMonth {
  year: number;
  month: number;
  label: string;
  range: string;
  income: number;
  expense: number;
  weeks: WeekRange[];
}

const LONG_PRESS_MS = 420;

function txIncome(transaction: Transaction): number {
  return transaction.type === 'income' && transaction.transfer_to === null ? transaction.amount : 0;
}

function txExpense(transaction: Transaction, flaggedAccountIds: Set<string>): number {
  return transaction.type === 'expense' && (transaction.transfer_to === null || flaggedAccountIds.has(transaction.transfer_to)) ? transaction.amount : 0;
}

export default function TransactionList() {
  const navigate = useNavigate();
  const user = getUser();
  const { visible: amountsVisible, toggle: toggleAmounts } = useAmountVisibility();
  const isReimbursement = user?.role === 'reimbursement';
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts,     setAccounts]     = useState<Account[]>([]);
  const [categories,   setCategories]   = useState<Category[]>([]);
  const [tab, setTab] = useState<Tab>('daily');
  const [selection, setSelection] = useState<{ groupKey: string | null; ids: string[] }>({
    groupKey: null,
    ids: [],
  });
  const [collapsedDays, setCollapsedDays] = useState(loadCollapsedDays);
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [merchantFilter, setMerchantFilter] = useState('');
  const [noteQuery, setNoteQuery] = useState('');
  const [fabOpen, setFabOpen] = useState(false);
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
  const [bulkPicker, setBulkPicker] = useState<'category' | 'account' | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkNotice, setBulkNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiFetch<Transaction[]>('/transactions'),
      apiFetch<Account[]>('/accounts?include_inactive=true'),
      apiFetch<Category[]>('/categories?include_inactive=true'),
    ])
      .then(([txs, accts, cats]) => {
        if (cancelled) return;
        setTransactions(txs); setAccounts(accts); setCategories(cats);
      })
      .catch((err) => { if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat transaksi'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const categoryMeta = (id: string | null) => {
    const c = categories.find((x) => x.id === id);
    return { icon: c?.icon ?? null, parentName: categories.find((p) => p.id === c?.parent_id)?.name ?? null };
  };
  const accountName  = (id: string | null) => id ? (accounts.find((a) => a.id === id)?.name ?? 'Tidak diketahui') : '';
  const categoryName = (id: string | null) => id ? (categories.find((c) => c.id === id)?.name ?? 'Tidak diketahui') : '';

  function markPaid(transaction: Transaction) {
    if (isReimbursement) return;
    navigate(`/account/${transaction.account_id}/payment?month=${encodeURIComponent(toMonthPreset(transaction.date))}`);
  }

  function clearSelection() {
    setSelection({ groupKey: null, ids: [] });
  }

  function setTabAndReset(nextTab: Tab) {
    clearSelection();
    setMerchantFilter('');
    setTab(nextTab);
  }

  function setSelectedMonthAndReset(nextMonth: Date) {
    clearSelection();
    setSelectedMonth(nextMonth);
  }

  function toggleDay(dayKey: string) {
    const next = new Set(collapsedDays);
    if (!next.delete(dayKey)) next.add(dayKey);
    sessionStorage.setItem(COLLAPSED_DAYS_KEY, [...next].join(','));
    setCollapsedDays(next);
  }

  function startSelection(groupKey: string, transactionId: string) {
    setSelection({ groupKey, ids: [transactionId] });
  }

  function toggleTransactionSelection(groupKey: string, transactionId: string) {
    setSelection((current) => {
      if (current.groupKey && current.groupKey !== groupKey) return current;

      const exists = current.ids.includes(transactionId);
      const nextIds = exists
        ? current.ids.filter((item) => item !== transactionId)
        : [...current.ids, transactionId];

      return {
        groupKey: nextIds.length > 0 ? groupKey : null,
        ids: nextIds,
      };
    });
  }

  // ── Derived ──────────────────────────────────────────────────────
  const flaggedAccountIds = useMemo(
    () => new Set(accounts.filter((a) => a.count_transfer_as_expense === 1).map((a) => a.id)),
    [accounts],
  );
  const merchantOptions = useMemo(() => {
    const set = new Set(transactions.map((t) => t.merchant).filter((m): m is string => Boolean(m)));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [transactions]);
  const visible = useMemo(() => transactions.filter((t) => {
    const d = new Date(t.date * 1000);
    const inMonth = d.getMonth() === selectedMonth.getMonth() && d.getFullYear() === selectedMonth.getFullYear();
    const matchesMerchant = merchantFilter === '' || t.merchant === merchantFilter;
    return inMonth && matchesMerchant;
  }), [transactions, selectedMonth, merchantFilter]);
  const groups = useMemo(() => groupByDate(visible), [visible]);
  const isSearching = noteQuery.trim() !== '';
  const searchResults = useMemo(() => {
    const query = noteQuery.trim().toLowerCase();
    if (query === '') return [];
    return transactions
      .filter((t) => (t.note ?? '').toLowerCase().includes(query))
      .sort((a, b) => b.date - a.date);
  }, [transactions, noteQuery]);
  const searchGroups = useMemo(() => groupByDate(searchResults), [searchResults]);
  const searchSummary = useMemo(() => summarizeTransactions(searchResults, flaggedAccountIds), [searchResults, flaggedAccountIds]);
  const normalizedSelection = useMemo(() => {
    if (tab !== 'daily' || selection.groupKey === null || selection.ids.length === 0) {
      return { groupKey: null, ids: [] as string[] };
    }

    const validIds = selection.ids.filter((transactionId) => {
      const transaction = visible.find((item) => item.id === transactionId);
      return transaction && dateKey(transaction.date) === selection.groupKey;
    });

    return {
      groupKey: validIds.length > 0 ? selection.groupKey : null,
      ids: validIds,
    };
  }, [selection, tab, visible]);
  const selectedIds = normalizedSelection.ids;
  const selectedGroupKey = normalizedSelection.groupKey;
  const selectionMode = tab === 'daily' && selectedIds.length > 0 && selectedGroupKey !== null;
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedRows = useMemo(() => {
    if (!selectionMode) return [];
    const rowMap = new Map(visible.map((transaction) => [transaction.id, transaction]));
    return selectedIds
      .map((transactionId) => rowMap.get(transactionId))
      .filter((transaction): transaction is Transaction => Boolean(transaction));
  }, [selectionMode, selectedIds, visible]);
  const visibleSummary = useMemo(() => summarizeTransactions(visible, flaggedAccountIds), [visible, flaggedAccountIds]);
  const summary = isSearching ? searchSummary : selectionMode ? summarizeTransactions(selectedRows, flaggedAccountIds) : visibleSummary;
  const now          = new Date();
  const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const canGoNext = tab === 'monthly'
    ? selectedMonth.getFullYear() < currentMonth.getFullYear()
    : selectedMonth.getTime() < currentMonth.getTime();
  const calendar = useMemo(() => {
    const year = selectedMonth.getFullYear();
    const month = selectedMonth.getMonth();
    const today = new Date();
    const dayMap = new Map<string, { income: number; expense: number }>();
    let income = 0;
    let expense = 0;

    for (const transaction of visible) {
      const date = new Date(transaction.date * 1000);
      const key = String(date.getDate());
      const entry = dayMap.get(key) ?? { income: 0, expense: 0 };
      entry.income += txIncome(transaction);
      entry.expense += txExpense(transaction, flaggedAccountIds);
      income += txIncome(transaction);
      expense += txExpense(transaction, flaggedAccountIds);
      dayMap.set(key, entry);
    }

    const first = weekStart(new Date(year, month, 1));
    const cells: DayCell[] = [];
    for (let index = 0; index < 42; index += 1) {
      const date = new Date(first.getTime() + index * DAY_MS);
      const inMonth = date.getMonth() === month && date.getFullYear() === year;
      const entry = inMonth ? dayMap.get(String(date.getDate())) ?? { income: 0, expense: 0 } : { income: 0, expense: 0 };
      cells.push({
        date,
        day: date.getDate(),
        inMonth,
        isToday: sameDay(date, today),
        income: entry.income,
        expense: entry.expense,
      });
    }

    const trimmed = cells.length === 42 && cells.slice(35).every((cell) => !cell.inMonth) ? cells.slice(0, 35) : cells;
    return { cells: trimmed, summary: { income, expense } };
  }, [visible, selectedMonth, flaggedAccountIds]);
  const yearMonths = useMemo<YearMonth[]>(() => {
    const year = selectedMonth.getFullYear();
    const buckets: YearMonth[] = Array.from({ length: 12 }, (_, month) => ({
      year,
      month,
      label: new Date(year, month, 1).toLocaleString('id-ID', { month: 'short' }),
      range: `${month + 1}.1 ~ ${month + 1}.${new Date(year, month + 1, 0).getDate()}`,
      income: 0,
      expense: 0,
      weeks: [],
    }));

    for (const transaction of transactions) {
      const date = new Date(transaction.date * 1000);
      if (date.getFullYear() !== year) continue;
      const bucket = buckets[date.getMonth()];
      bucket.income += txIncome(transaction);
      bucket.expense += txExpense(transaction, flaggedAccountIds);
    }

    const month = selectedMonth.getMonth();
    const monthStartDate = new Date(year, month, 1);
    const monthEndDate = new Date(year, month + 1, 0);
    const weeks: WeekRange[] = [];
    let cursor = weekStart(monthStartDate);
    while (cursor <= monthEndDate) {
      const end = new Date(cursor.getTime() + 6 * DAY_MS);
      weeks.push({
        key: cursor.toISOString(),
        label: `${fmtMD(cursor)} ~ ${fmtMD(end)}`,
        start: startOfDay(cursor),
        end: new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59),
        income: 0,
        expense: 0,
      });
      cursor = new Date(cursor.getTime() + 7 * DAY_MS);
    }

    for (const transaction of transactions) {
      const date = new Date(transaction.date * 1000);
      const week = weeks.find((entry) => date >= entry.start && date <= entry.end);
      if (!week || date.getFullYear() !== year) continue;
      week.income += txIncome(transaction);
      week.expense += txExpense(transaction, flaggedAccountIds);
    }

    buckets[month].weeks = weeks.reverse();
    return buckets
      .filter((bucket) => bucket.month <= month || bucket.income > 0 || bucket.expense > 0)
      .sort((left, right) => right.month - left.month);
  }, [transactions, selectedMonth, flaggedAccountIds]);
  const statementLabel = useMemo(() => {
    const year = selectedMonth.getFullYear();
    const month = selectedMonth.getMonth();
    const yearShort = String(year).slice(2);
    const monthPadded = String(month + 1).padStart(2, '0');
    const lastDay = new Date(year, month + 1, 0).getDate();
    if (tab === 'daily' || tab === 'calendar') return `${monthPadded}.1.${yearShort} ~ ${monthPadded}.${lastDay}.${yearShort}`;
    return String(year);
  }, [selectedMonth, tab]);
  const periodTitle = tab === 'monthly'
    ? String(selectedMonth.getFullYear())
    : monthFmt.format(selectedMonth);
  const spentPct = summary.income > 0
    ? (summary.expense / summary.income) * 100
    : (summary.expense > 0 ? 100 : 0);
  const spentPctClamped = clampPct(spentPct);
  const sharedCells = calendar.cells.map((cell) => ({ ...cell, deposit: cell.income, withdrawal: cell.expense }));
  const sharedMonths = yearMonths.map((month) => ({
    ...month,
    deposit: month.income,
    withdrawal: month.expense,
    weeks: month.weeks.map((week) => ({ ...week, deposit: week.income, withdrawal: week.expense })),
  }));
  // Bulk edit: one PUT per selected row, using the existing API. Transfer and
  // fee rows, returns and returned rows cannot change category or account. A category must match the row
  // type, so a category change needs an all-income or all-expense selection.
  // A row already paid by a card payment cannot change account.
  const isPlainRow = (row: Transaction) => row.type !== 'transfer' && row.transfer_to === null && row.parent_transaction_id === null
    && !row.return_of_transaction_id && !row.returned_by_transaction_id;

  function openBulkPicker(kind: 'category' | 'account') {
    setBulkMenuOpen(false);
    const eligible = selectedRows.filter((row) => isPlainRow(row) && (kind === 'category' || row.payment_transaction_id === null));
    if (eligible.length === 0) {
      setBulkNotice({
        tone: 'error',
        text: kind === 'category'
          ? 'Transfer, biaya admin, dan transaksi retur tidak bisa diubah kategorinya.'
          : 'Transfer, biaya admin, transaksi retur, dan transaksi yang sudah dibayar kartu tidak bisa dipindah akun.',
      });
      return;
    }
    if (kind === 'category' && new Set(eligible.map((row) => row.type)).size > 1) {
      setBulkNotice({ tone: 'error', text: 'Pilih transaksi dengan jenis yang sama: pengeluaran saja atau pemasukan saja.' });
      return;
    }
    setBulkNotice(null);
    setBulkPicker(kind);
  }

  async function applyBulk(kind: 'category' | 'account', targetId: string) {
    const targets = selectedRows.filter((row) => (
      isPlainRow(row)
      && (kind === 'category' ? row.category_id !== targetId : row.account_id !== targetId && row.payment_transaction_id === null)
    ));
    const skipped = selectedRows.length - targets.length;
    setBulkPicker(null);
    setBulkBusy(true);
    setBulkNotice(null);
    let done = 0;
    const failures: string[] = [];
    for (const row of targets) {
      try {
        await apiFetch(`/transactions/${row.id}`, {
          method: 'PUT',
          body: JSON.stringify(kind === 'category' ? { category_id: targetId } : { account_id: targetId }),
        });
        done += 1;
      } catch (err) {
        failures.push(err instanceof ApiError ? err.message : 'Gagal mengubah');
      }
    }
    try {
      setTransactions(await apiFetch<Transaction[]>('/transactions'));
    } catch {
      /* the list refreshes on next load */
    }
    clearSelection();
    setBulkBusy(false);
    const label = kind === 'category' ? categoryName(targetId) : accountName(targetId);
    const parts = [`${done} transaksi diubah ke ${label}.`];
    if (skipped > 0) parts.push(`${skipped} dilewati (sudah sama atau tidak bisa diubah).`);
    if (failures.length > 0) parts.push(`${failures.length} gagal: ${failures[0]}`);
    setBulkNotice({ tone: failures.length > 0 ? 'error' : 'ok', text: parts.join(' ') });
  }

  const stepBtn =
    'flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-35';
  const cardClass = 'rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]';
  const TAB_LABEL: Record<Tab, string> = { daily: 'Harian', calendar: 'Kalender', monthly: 'Bulanan' };

  return (
    <PageContainer wide>
      <PageHeader
        title="Transaksi"
        actions={
          selectionMode ? (
            <>
              <Button variant="secondary" onClick={clearSelection}>Batal</Button>
              {!isReimbursement && (
                <div className="relative">
                  <Button aria-haspopup="menu" aria-expanded={bulkMenuOpen} disabled={bulkBusy} onClick={() => setBulkMenuOpen((open) => !open)}>
                    {bulkBusy ? 'Menyimpan…' : 'Ubah'}
                  </Button>
                  {bulkMenuOpen && (
                    <div role="menu" className="absolute right-0 top-[calc(100%+8px)] z-20 flex w-44 flex-col gap-1 rounded-2xl border border-line bg-surface p-2 shadow-[var(--shadow-card)]">
                      <button type="button" role="menuitem" onClick={() => openBulkPicker('category')} className="min-h-11 cursor-pointer rounded-xl px-3 py-2.5 text-left text-sm font-bold text-ink transition-colors hover:bg-surface-2">
                        Ubah kategori
                      </button>
                      <button type="button" role="menuitem" onClick={() => openBulkPicker('account')} className="min-h-11 cursor-pointer rounded-xl px-3 py-2.5 text-left text-sm font-bold text-ink transition-colors hover:bg-surface-2">
                        Ubah akun
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="relative">
              <Button aria-haspopup="menu" aria-expanded={fabOpen} onClick={() => setFabOpen((open) => !open)}>
                {fabOpen ? 'Tutup' : 'Tambah'}
              </Button>
              {fabOpen && (
                <div role="menu" className="absolute right-0 top-[calc(100%+8px)] z-20 flex w-48 flex-col gap-1 rounded-2xl border border-line bg-surface p-2 shadow-[var(--shadow-card)]">
                  <Link role="menuitem" to="/transactions/new" onClick={() => setFabOpen(false)} className="min-h-11 rounded-xl px-3 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-surface-2">
                    Tambah transaksi
                  </Link>
                  {!isReimbursement && (
                    <Link role="menuitem" to="/transactions/import-csv" onClick={() => setFabOpen(false)} className="min-h-11 rounded-xl px-3 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-surface-2">
                      Impor CSV
                    </Link>
                  )}
                  {!isReimbursement && (
                    <Link role="menuitem" to="/transactions/imports" onClick={() => setFabOpen(false)} className="min-h-11 rounded-xl px-3 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-surface-2">
                      Riwayat impor
                    </Link>
                  )}
                </div>
              )}
            </div>
          )
        }
      />
      {fabOpen && <div onClick={() => setFabOpen(false)} aria-hidden="true" className="fixed inset-0 z-10" />}
      {bulkMenuOpen && <div onClick={() => setBulkMenuOpen(false)} aria-hidden="true" className="fixed inset-0 z-10" />}

      <div className="relative mb-4">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"><SearchIcon /></span>
        <input
          type="text"
          value={noteQuery}
          onChange={(e) => setNoteQuery(e.target.value)}
          placeholder="Cari catatan"
          aria-label="Cari catatan"
          className="min-h-12 w-full rounded-xl border border-line bg-surface pl-11 pr-12 text-[15px] text-ink outline-none transition-colors placeholder:text-muted focus:border-accent"
        />
        {noteQuery !== '' && (
          <button
            type="button"
            onClick={() => setNoteQuery('')}
            aria-label="Hapus pencarian"
            className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:text-ink"
          >
            <XIcon />
          </button>
        )}
      </div>

      {!isSearching && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div role="tablist" aria-label="Tampilan" className="inline-flex gap-1 rounded-full border border-line bg-surface-2 p-1">
            {(['daily', 'calendar', 'monthly'] as Tab[]).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTabAndReset(t)}
                className={`min-h-10 cursor-pointer rounded-full px-4 text-sm font-bold transition-colors ${tab === t ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}
              >
                {TAB_LABEL[t]}
              </button>
            ))}
          </div>
          <div className="flex items-center rounded-xl border border-line bg-surface p-0.5">
            <button
              type="button"
              aria-label={tab === 'monthly' ? 'Tahun sebelumnya' : 'Bulan sebelumnya'}
              onClick={() => setSelectedMonthAndReset(tab === 'monthly' ? new Date(selectedMonth.getFullYear() - 1, selectedMonth.getMonth(), 1) : new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() - 1, 1))}
              className={stepBtn}
            >
              <ChevronLeftIcon />
            </button>
            <span className="min-w-32 text-center text-sm font-bold capitalize text-ink">{periodTitle}</span>
            <button
              type="button"
              aria-label={tab === 'monthly' ? 'Tahun berikutnya' : 'Bulan berikutnya'}
              disabled={!canGoNext}
              onClick={() => setSelectedMonthAndReset(tab === 'monthly' ? new Date(selectedMonth.getFullYear() + 1, selectedMonth.getMonth(), 1) : new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 1))}
              className={stepBtn}
            >
              <ChevronRightIcon />
            </button>
          </div>
        </div>
      )}

      <section aria-label="Ringkasan" className={`mb-4 p-5 ${cardClass}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">{isSearching ? 'Hasil pencarian' : selectionMode ? 'Dipilih' : 'Periode'}</p>
            <p className="truncate text-sm font-extrabold tabular-nums text-ink">
              {isSearching ? `${searchResults.length} transaksi` : selectionMode ? `${selectedIds.length} transaksi` : statementLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleAmounts}
            aria-label={amountsVisible ? 'Sembunyikan nominal' : 'Tampilkan nominal'}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-ink"
          >
            <EyeIcon open={amountsVisible} size={18} />
          </button>
        </div>
        <div className="mt-3 flex flex-col gap-2.5 sm:grid sm:grid-cols-3 sm:gap-3">
          <div className="flex items-baseline justify-between gap-3 sm:block">
            <p className="text-xs font-medium text-muted">Masuk</p>
            <p className="text-base font-extrabold tabular-nums text-income">{maskAmount(`Rp ${totalFmt(summary.income)}`, amountsVisible)}</p>
          </div>
          <div className="flex items-baseline justify-between gap-3 sm:block">
            <p className="text-xs font-medium text-muted">Keluar</p>
            <p className="text-base font-extrabold tabular-nums text-expense">{maskAmount(`Rp ${totalFmt(summary.expense)}`, amountsVisible)}</p>
          </div>
          <div className="flex items-baseline justify-between gap-3 sm:block">
            <p className="text-xs font-medium text-muted">Selisih</p>
            <p className={`truncate text-base font-extrabold tabular-nums ${summary.total >= 0 ? 'text-income' : 'text-expense'}`}>{maskAmount(signedFmt(summary.total), amountsVisible)}</p>
          </div>
        </div>
        {(summary.income > 0 || summary.expense > 0) && spentPct <= 200 && (
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between gap-3 text-sm">
              <span className="font-semibold text-muted">Pengeluaran dari pemasukan</span>
              <span className="font-bold tabular-nums text-ink">{Math.round(spentPct)}%</span>
            </div>
            <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(spentPctClamped)} aria-label="Pengeluaran dibanding pemasukan" className="h-2.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full" style={{ width: `${spentPctClamped}%`, background: summary.total >= 0 ? 'var(--accent)' : 'var(--expense)' }} />
            </div>
          </div>
        )}
      </section>

      {!isSearching && tab === 'daily' && merchantOptions.length > 0 && (
        <div className="mb-4 max-w-sm">
          <StyledSelect
            value={merchantFilter}
            onChange={setMerchantFilter}
            placeholder="Semua merchant"
            options={[
              { value: '', label: 'Semua merchant' },
              ...merchantOptions.map((m) => ({ value: m, label: m })),
            ]}
          />
        </div>
      )}

      {loading && <p className="py-10 text-center text-muted">Memuat…</p>}
      {bulkNotice && (
        <div role={bulkNotice.tone === 'error' ? 'alert' : 'status'} className={`mb-4 rounded-xl px-3.5 py-2.5 text-sm font-medium ${bulkNotice.tone === 'error' ? 'bg-expense-soft text-expense' : 'bg-income-soft text-income'}`}>
          {bulkNotice.text}
        </div>
      )}
      {error && <p role="alert" className="py-10 text-center text-expense">{error}</p>}

      {!loading && !error && isSearching && (
        <div className="flex flex-col gap-3">
          {searchGroups.map((group) => {
            const groupDate = new Date(group.date * 1000);
            return (
              <section key={group.key} className={`overflow-hidden ${cardClass}`}>
                <div className="flex items-center gap-2.5 border-b border-line bg-surface-2 px-4 py-2.5">
                  <DayLabel date={groupDate} />
                </div>
                <ul>
                  {group.items.map((t) => (
                    <TransactionRow
                      key={t.id}
                      transaction={t}
                      accountName={accountName}
                      categoryName={categoryName}
                      categoryMeta={categoryMeta}
                      selected={false}
                      selectionMode={false}
                      selectable={false}
                      onOpen={() => navigate(`/transactions/${t.id}/edit`)}
                      onLongPress={() => {}}
                      onToggleSelect={() => {}}
                      onMarkPaid={markPaid}
                      showPaymentAction={!isReimbursement}
                      noteOverride={excerptAroundMatch(t.note, noteQuery.trim())}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
          {searchResults.length === 0 && (
            <div className={`mx-auto max-w-md p-8 text-center ${cardClass}`}>
              <h2 className="text-lg font-extrabold text-ink">Tidak ada hasil</h2>
              <p className="mt-2 text-sm text-muted">Tidak ada transaksi yang cocok dengan “{noteQuery.trim()}”.</p>
            </div>
          )}
        </div>
      )}

      {!loading && !error && !isSearching && tab === 'daily' && (
        <div className="flex flex-col gap-3">
          {groups.map((group) => {
            const groupDate = new Date(group.date * 1000);
            const latestGroupDate = group.items.reduce(
              (latest, transaction) => Math.max(latest, transaction.date),
              group.date
            );
            const collapsed = collapsedDays.has(group.key);
            const selectableGroup = !selectionMode || selectedGroupKey === group.key;
            const selectedGroupItems = selectionMode && selectedGroupKey === group.key
              ? group.items.filter((transaction) => selectedIdSet.has(transaction.id))
              : group.items;
            const totalsSource = selectionMode && selectedGroupKey === group.key
              ? selectedGroupItems
              : group.items;
            const depositTotal = totalsSource.reduce((sum, transaction) => sum + txIncome(transaction), 0);
            const withdrawalTotal = totalsSource.reduce((sum, transaction) => sum + txExpense(transaction, flaggedAccountIds), 0);
            return (
              <section key={group.key} className={`overflow-hidden ${cardClass}`}>
                <div className={`flex bg-surface-2 ${collapsed ? '' : 'border-b border-line'}`}>
                  <button
                    type="button"
                    aria-expanded={!collapsed}
                    // Folding would hide selected rows that a bulk change still applies to.
                    disabled={selectedGroupKey === group.key}
                    onClick={() => toggleDay(group.key)}
                    className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-2.5 pl-3 pr-2 text-left transition-colors hover:bg-line/40"
                  >
                    <span className={`shrink-0 text-muted transition-transform duration-150 ${collapsed ? '' : 'rotate-90'}`}>
                      <ChevronRightIcon size={14} />
                    </span>
                    <DayLabel date={groupDate} hideMonthOnPhone />
                    <span className="ml-auto flex shrink-0 flex-col items-end sm:flex-row sm:gap-2.5">
                      {depositTotal !== 0 && <span className="whitespace-nowrap text-sm font-bold tabular-nums text-income">Rp {new Intl.NumberFormat('id-ID').format(depositTotal)}</span>}
                      {withdrawalTotal !== 0 && <span className="whitespace-nowrap text-sm font-bold tabular-nums text-expense">Rp {new Intl.NumberFormat('id-ID').format(withdrawalTotal)}</span>}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Tambah transaksi tanggal ${groupDate.getDate()}`}
                    onClick={() => navigate(`/transactions/new?date=${encodeURIComponent(toDatetimePreset(latestGroupDate))}`)}
                    className="shrink-0 cursor-pointer pl-2 pr-4 text-xs font-bold text-accent transition-colors hover:bg-line/40"
                  >
                    Tambah
                  </button>
                </div>
                {!collapsed && (
                  <ul>
                    {group.items.map((t) => (
                      <TransactionRow
                        key={t.id}
                        transaction={t}
                        accountName={accountName}
                        categoryName={categoryName}
                        categoryMeta={categoryMeta}
                        selected={selectedIdSet.has(t.id)}
                        selectionMode={selectionMode}
                        selectable={selectableGroup}
                        onOpen={() => navigate(`/transactions/${t.id}/edit`)}
                        onLongPress={() => startSelection(group.key, t.id)}
                        onToggleSelect={() => toggleTransactionSelection(group.key, t.id)}
                        onMarkPaid={markPaid}
                        showPaymentAction={!isReimbursement}
                      />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
          {groups.length === 0 && (
            <div className={`mx-auto max-w-md p-8 text-center ${cardClass}`}>
              <h2 className="text-lg font-extrabold text-ink">Belum ada transaksi</h2>
              <p className="mt-2 text-sm text-muted">Tidak ada transaksi di bulan ini. Coba bulan lain atau tambahkan yang baru.</p>
              <Button className="mt-5" onClick={() => navigate('/transactions/new')}>Tambah transaksi</Button>
            </div>
          )}
        </div>
      )}

      {!loading && !error && !isSearching && tab === 'calendar' && (
        <div className={`overflow-hidden ${cardClass}`}>
          <CalendarView cells={sharedCells} summary={calendar.summary} />
        </div>
      )}
      {!loading && !error && !isSearching && tab === 'monthly' && (
        <div className={`overflow-hidden ${cardClass}`}>
          <MonthlyView months={sharedMonths} expandedMonth={selectedMonth.getMonth()} />
        </div>
      )}

      {bulkPicker === 'category' && (
        <TileLookup
          items={categories.filter((c) => c.type === (selectedRows.find((row) => row.type !== 'transfer')?.type ?? 'expense'))}
          value={null}
          onSelect={(id) => { void applyBulk('category', id); }}
          onClose={() => setBulkPicker(null)}
          allowParentSelection={false}
          inlineChildren
          icon={(c) => <CategoryBadge name={c.name} icon={c.icon} parentName={categories.find((p) => p.id === c.parent_id)?.name} />}
          title="Kategori baru"
        />
      )}
      {bulkPicker === 'account' && (
        <TileLookup
          items={accounts.filter((a) => a.is_active === 1)}
          value={null}
          onSelect={(id) => { void applyBulk('account', id); }}
          onClose={() => setBulkPicker(null)}
          allowParentSelection
          parentSelectable={(a) => a.visible === 1}
          groupBy={(a) => accountGroup(a.type)}
          icon={(a) => <AccountBadge name={a.name} type={a.type} icon={a.icon} />}
          title="Akun baru"
        />
      )}
    </PageContainer>
  );
}

function TransactionRow({
  transaction: t, accountName, categoryName, categoryMeta, onMarkPaid,
  selected,
  selectionMode,
  selectable,
  onOpen,
  onLongPress,
  onToggleSelect,
  showPaymentAction,
  noteOverride,
}: {
  transaction: Transaction;
  accountName: (id: string | null) => string;
  categoryName: (id: string | null) => string;
  categoryMeta: (id: string | null) => { icon: string | null; parentName: string | null };
  selected: boolean;
  selectionMode: boolean;
  selectable: boolean;
  onOpen: () => void;
  onLongPress: () => void;
  onToggleSelect: () => void;
  onMarkPaid: (transaction: Transaction) => void;
  showPaymentAction: boolean;
  noteOverride?: string;
}) {
  const isTransfer = t.transfer_to !== null;
  const isDeposit = isInflow(t.type === 'income', t.amount);
  const categoryLabel = categoryName(t.category_id);
  const meta = categoryMeta(t.category_id);
  const visual = categoryVisual(isTransfer ? 'transfer' : (meta.parentName ?? categoryLabel));
  const label = noteOverride ?? truncateNote(t.note);
  const sublabel = isTransfer
    ? `Transfer · ${accountName(t.account_id)}`
    : `${categoryLabel} · ${accountName(t.account_id)}`;
  const timerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (selectionMode || !selectable || event.button !== 0) return;

    suppressClickRef.current = false;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      suppressClickRef.current = true;
      onLongPress();
      clearTimer();
    }, LONG_PRESS_MS);
  }

  function handlePointerEnd() {
    clearTimer();
  }

  function handleClick() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }

    if (selectionMode) {
      if (selectable) onToggleSelect();
      return;
    }

    onOpen();
  }

  useEffect(() => () => {
    clearTimer();
  }, []);

  const selectionAffordance = selectionMode && selectable;
  const amountCls = t.type === 'transfer' ? 'text-ink' : isDeposit ? 'text-income' : 'text-expense';

  return (
    <li className="border-b border-line last:border-b-0">
      <div
        role="button"
        tabIndex={selectable || !selectionMode ? 0 : -1}
        aria-pressed={selectionAffordance ? selected : undefined}
        onClick={handleClick}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            handleClick();
          }
        }}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className={`flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2 ${selected ? 'bg-surface-2' : ''} ${!selectionMode || selectable ? '' : 'opacity-60'}`}
      >
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold ${
            selectionAffordance ? `border ${selected ? 'border-brand bg-brand text-white' : 'border-line bg-surface-2 text-muted'}` : ''
          }`}
          style={selectionAffordance ? undefined : { background: visual.soft, color: visual.color }}
        >
          {selectionAffordance ? (
            selected ? <CheckIcon /> : ''
          ) : isTransfer ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={isDeposit ? 'M5 12h14M15 6l6 6-6 6' : 'M19 12H5M9 6l-6 6 6 6'} />
            </svg>
          ) : (
            <MaskIcon src={categoryIconUrl(categoryLabel, meta.parentName, meta.icon)} size={20} />
          )}
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-ink">{label || categoryLabel || 'Transaksi'}</span>
          <span className="flex items-center gap-2">
            <ReturnBadge transaction={t} />
            {sublabel && <span className="min-w-0 truncate text-xs font-medium text-muted">{sublabel}</span>}
          </span>
        </span>

        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className={`text-sm font-extrabold tabular-nums ${amountCls}`}>
            {t.type === 'transfer' ? '' : isDeposit ? '+' : '−'}Rp {new Intl.NumberFormat('id-ID').format(Math.abs(t.amount))}
          </span>
          {showPaymentAction && t.paid_status === 'settle' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMarkPaid(t);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="min-h-8 cursor-pointer rounded-full bg-warn-soft px-3 text-xs font-bold text-warn transition-opacity hover:opacity-80"
            >
              Bayar
            </button>
          )}
        </span>
      </div>
    </li>
  );
}
