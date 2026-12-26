import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { categoryVisual } from '../../lib/categories';
import MaskIcon from '../../components/MaskIcon';
import { categoryIconUrl } from '../../lib/categoryIcons';
import { ApiError, apiFetch } from '../../lib/api';
import { isInflow, statFmt, totalFmt, truncateNote } from '../../lib/format';
import ReturnBadge from '../../components/ReturnBadge';
import { ChevronLeftIcon, ChevronRightIcon } from '../../components/compactIcons';
import type { Account, Category, Transaction } from '../../lib/types';
import {
  DAY_MS, startOfDay, sameDay, weekStart,
  fmtMD, fmtMDY, monthKey, toDatetimePreset, dateKey,
  statementCycleStart, nextStatementCycleStart, statementCycleEndInclusive,
} from '../../lib/dateUtils';
import Button from '../../components/Button';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import { BarChart, CalendarView, LineChart, MonthlyView, type DayCell, type MonthStat, type WeekRange, type YearMonth } from '../../components/ledger/LedgerViews';

type Tab = 'daily' | 'calendar' | 'monthly';
type View = 'chart' | 'list';

interface DayGroup {
  key: string;
  date: Date;
  day: number;
  dayLabel: string;
  dateStr: string;
  deposit: number;
  withdrawal: number;
  items: Transaction[];
}

function classifyTx(transaction: Transaction, accountId: string): 'deposit' | 'withdrawal' {
  if (
    (transaction.type === 'income' && transaction.account_id === accountId) ||
    transaction.transfer_to === accountId
  ) {
    return 'deposit';
  }
  return 'withdrawal';
}

function periodTitleRange(start: Date, endExclusive: Date): string {
  const endInclusive = statementCycleEndInclusive(endExclusive);
  return `${start.toLocaleString('id-ID', { month: 'short' })} ${start.getDate()} - ${endInclusive.toLocaleString('id-ID', { month: 'short' })} ${endInclusive.getDate()}`;
}

export default function AccountTransactions() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>('daily');
  const [view, setView] = useState<View>('list');
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  useEffect(() => {
    if (!id) return;

    let cancelled = false;

    Promise.all([
      apiFetch<Account[]>('/accounts?include_inactive=true'),
      apiFetch<Transaction[]>('/transactions'),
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
          setError(nextError instanceof ApiError ? nextError.message : 'Gagal memuat akun');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const account = useMemo(() => accounts.find((item) => item.id === id) ?? null, [accounts, id]);
  const hasChildren = useMemo(() => (id ? accounts.some((item) => item.parent_id === id) : false), [accounts, id]);
  const ownBalance = hasChildren ? account?.balance ?? 0 : account?.computed_balance ?? 0;
  const billingDay = account?.type === 'credit_card' ? account.billing_date : null;
  const isCreditCardStatement = billingDay !== null;
  const statementRange = useMemo(() => {
    if (!isCreditCardStatement || billingDay === null) return null;
    const start = statementCycleStart(selectedMonth.getFullYear(), selectedMonth.getMonth(), billingDay);
    const endExclusive = nextStatementCycleStart(start, billingDay);
    return { start, endExclusive };
  }, [billingDay, isCreditCardStatement, selectedMonth]);

  const accountTxs = useMemo(() => {
    if (!id) return [];
    return transactions
      .filter((transaction) => transaction.account_id === id || transaction.transfer_to === id)
      .sort((left, right) => right.date - left.date);
  }, [transactions, id]);

  const monthTxs = useMemo(
    () =>
      accountTxs.filter((transaction) => {
        const date = new Date(transaction.date * 1000);
        if (statementRange) {
          return date >= statementRange.start && date < statementRange.endExclusive;
        }
        return date.getFullYear() === selectedMonth.getFullYear()
          && date.getMonth() === selectedMonth.getMonth();
      }),
    [accountTxs, selectedMonth, statementRange],
  );

  const summary = useMemo(() => {
    if (!id) return { deposit: 0, withdrawal: 0, total: 0, balance: ownBalance };

    let deposit = 0;
    let withdrawal = 0;
    for (const transaction of monthTxs) {
      if (classifyTx(transaction, id) === 'deposit') deposit += transaction.amount;
      else withdrawal += transaction.amount;
    }

    return {
      deposit,
      withdrawal,
      total: deposit - withdrawal,
      balance: ownBalance,
    };
  }, [monthTxs, ownBalance, id]);

  const monthStats = useMemo<MonthStat[]>(() => {
    const slots: MonthStat[] = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() - (5 - index), 1);
      return {
        year: date.getFullYear(),
        month: date.getMonth(),
        label: date.toLocaleString('id-ID', { month: 'short' }),
        deposit: 0,
        withdrawal: 0,
        balance: 0,
      };
    });

    if (!id) return slots;

    for (const transaction of accountTxs) {
      const date = new Date(transaction.date * 1000);
      const slot = slots.find((item) => item.year === date.getFullYear() && item.month === date.getMonth());
      if (!slot) continue;
      if (classifyTx(transaction, id) === 'deposit') slot.deposit += transaction.amount;
      else slot.withdrawal += transaction.amount;
    }

    let balance = ownBalance;
    for (let index = slots.length - 1; index >= 0; index -= 1) {
      slots[index].balance = balance;
      balance -= slots[index].deposit - slots[index].withdrawal;
    }

    return slots;
  }, [accountTxs, ownBalance, id, selectedMonth]);

  const dayGroups = useMemo<DayGroup[]>(() => {
    if (!id) return [];

    const groups = new Map<string, DayGroup>();
    for (const transaction of monthTxs) {
      const date = new Date(transaction.date * 1000);
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          date,
          day: date.getDate(),
          dayLabel: date.toLocaleString('id-ID', { weekday: 'short' }),
          dateStr: `${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`,
          deposit: 0,
          withdrawal: 0,
          items: [],
        });
      }

      const group = groups.get(key)!;
      if (classifyTx(transaction, id) === 'deposit') group.deposit += transaction.amount;
      else group.withdrawal += transaction.amount;
      group.items.push(transaction);
    }

    return [...groups.values()].sort((left, right) => right.date.getTime() - left.date.getTime());
  }, [monthTxs, id]);

  const calendar = useMemo(() => {
    const today = new Date();
    const dayMap = new Map<string, { deposit: number; withdrawal: number }>();
    let income = 0;
    let expense = 0;

    if (id) {
      for (const transaction of monthTxs) {
        const key = dateKey(transaction.date);
        const entry = dayMap.get(key) ?? { deposit: 0, withdrawal: 0 };
        if (classifyTx(transaction, id) === 'deposit') {
          entry.deposit += transaction.amount;
          income += transaction.amount;
        } else {
          entry.withdrawal += transaction.amount;
          expense += transaction.amount;
        }
        dayMap.set(key, entry);
      }
    }

    const periodStart = statementRange?.start ?? new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), 1);
    const periodEndExclusive = statementRange?.endExclusive ?? new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 1);
    const first = weekStart(periodStart);
    const cells: DayCell[] = [];
    for (let index = 0; index < 42; index += 1) {
      const date = new Date(first.getTime() + index * DAY_MS);
      const inMonth = date >= periodStart && date < periodEndExclusive;
      const entry = inMonth ? dayMap.get(`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`) ?? { deposit: 0, withdrawal: 0 } : { deposit: 0, withdrawal: 0 };
      cells.push({
        date,
        day: date.getDate(),
        inMonth,
        isToday: sameDay(date, today),
        deposit: entry.deposit,
        withdrawal: entry.withdrawal,
      });
    }

    const trimmed = cells.length === 42 && cells.slice(35).every((cell) => !cell.inMonth) ? cells.slice(0, 35) : cells;
    return { cells: trimmed, summary: { income, expense } };
  }, [monthTxs, selectedMonth, id, statementRange]);

  const yearMonths = useMemo<YearMonth[]>(() => {
    const year = selectedMonth.getFullYear();
    const buckets: YearMonth[] = Array.from({ length: 12 }, (_, month) => ({
      year,
      month,
      label: new Date(year, month, 1).toLocaleString('id-ID', { month: 'short' }),
      range: isCreditCardStatement && billingDay !== null
        ? `${fmtMD(statementCycleStart(year, month, billingDay))} ~ ${fmtMD(statementCycleEndInclusive(nextStatementCycleStart(statementCycleStart(year, month, billingDay), billingDay)))}`
        : `${month + 1}.1 ~ ${month + 1}.${new Date(year, month + 1, 0).getDate()}`,
      deposit: 0,
      withdrawal: 0,
      weeks: [],
    }));

    if (id) {
      for (const transaction of accountTxs) {
        const date = new Date(transaction.date * 1000);
        const bucketIndex = isCreditCardStatement && billingDay !== null
          ? buckets.findIndex((bucket) => {
            const start = statementCycleStart(year, bucket.month, billingDay);
            const endExclusive = nextStatementCycleStart(start, billingDay);
            return date >= start && date < endExclusive;
          })
          : date.getFullYear() === year ? date.getMonth() : -1;
        if (bucketIndex < 0) continue;
        const bucket = buckets[bucketIndex];
        if (classifyTx(transaction, id) === 'deposit') bucket.deposit += transaction.amount;
        else bucket.withdrawal += transaction.amount;
      }
    }

    const month = selectedMonth.getMonth();
    const monthStartDate = isCreditCardStatement && billingDay !== null
      ? statementCycleStart(year, month, billingDay)
      : new Date(year, month, 1);
    const monthEndExclusive = isCreditCardStatement && billingDay !== null
      ? nextStatementCycleStart(monthStartDate, billingDay)
      : new Date(year, month + 1, 1);
    const weeks: WeekRange[] = [];
    let cursor = weekStart(monthStartDate);
    while (cursor < monthEndExclusive) {
      const end = new Date(cursor.getTime() + 6 * DAY_MS);
      weeks.push({
        key: cursor.toISOString(),
        label: `${fmtMD(cursor)} ~ ${fmtMD(end)}`,
        start: startOfDay(cursor),
        end: new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59),
        deposit: 0,
        withdrawal: 0,
      });
      cursor = new Date(cursor.getTime() + 7 * DAY_MS);
    }

    if (id) {
      for (const transaction of accountTxs) {
        const date = new Date(transaction.date * 1000);
        if (date < monthStartDate || date >= monthEndExclusive) continue;
        const week = weeks.find((entry) => date >= entry.start && date <= entry.end);
        if (!week) continue;
        if (classifyTx(transaction, id) === 'deposit') week.deposit += transaction.amount;
        else week.withdrawal += transaction.amount;
      }
    }

    buckets[month].weeks = weeks.reverse();
    return buckets
      .filter((bucket) => bucket.month <= month || bucket.deposit > 0 || bucket.withdrawal > 0)
      .sort((left, right) => right.month - left.month);
  }, [accountTxs, selectedMonth, id, billingDay, isCreditCardStatement]);

  const statementLabel = useMemo(() => {
    if ((tab === 'daily' || tab === 'calendar') && statementRange) {
      return `${fmtMDY(statementRange.start)} ~ ${fmtMDY(statementCycleEndInclusive(statementRange.endExclusive))}`;
    }
    const year = selectedMonth.getFullYear();
    const month = selectedMonth.getMonth();
    const yearShort = String(year).slice(2);
    const monthPadded = String(month + 1).padStart(2, '0');
    const lastDay = new Date(year, month + 1, 0).getDate();
    if (tab === 'daily' || tab === 'calendar') return `${monthPadded}.1.${yearShort} ~ ${monthPadded}.${lastDay}.${yearShort}`;
    return String(year);
  }, [selectedMonth, tab, statementRange]);

  const isYearScope = tab === 'monthly';
  const periodTitle = isYearScope
    ? String(selectedMonth.getFullYear())
    : statementRange
      ? periodTitleRange(statementRange.start, statementRange.endExclusive)
      : selectedMonth.toLocaleString('id-ID', { month: 'long', year: 'numeric' });
  const catMap = new Map(categories.map((category) => [category.id, category]));

  if (loading) {
    return <p className="py-20 text-center text-muted">Memuat…</p>;
  }

  if (error || !account) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6">
        <p role="alert" className="text-center text-sm text-expense">{error ?? 'Akun tidak ditemukan'}</p>
        <Button onClick={() => navigate(-1)}>Kembali</Button>
      </div>
    );
  }

  const isCreditCard = account.type === 'credit_card';

  const summaryItems = isCreditCard
    ? [
        { label: 'Masuk', value: totalFmt(summary.deposit), cls: 'text-income' },
        { label: 'Keluar', value: totalFmt(summary.withdrawal), cls: 'text-expense' },
        { label: 'Tersedia', value: statFmt(account.credit_limit != null ? account.credit_limit + ownBalance : summary.balance), cls: 'text-accent' },
      ]
    : [
        { label: 'Masuk', value: totalFmt(summary.deposit), cls: 'text-income' },
        { label: 'Keluar', value: totalFmt(summary.withdrawal), cls: 'text-expense' },
        { label: 'Selisih', value: statFmt(summary.total), cls: 'text-ink' },
        { label: 'Saldo', value: statFmt(summary.balance), cls: 'text-accent' },
      ];

  const showViewToggle = tab === 'daily';
  const goAdd = () => navigate(`/transactions/new?account_id=${id}&date=${encodeURIComponent(toDatetimePreset(Math.floor(Date.now() / 1000)))}`);
  const stepBtn =
    'flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink';
  const TAB_LABEL: Record<Tab, string> = { daily: 'Harian', calendar: 'Kalender', monthly: 'Bulanan' };
  const cardClass = 'rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]';

  return (
    <PageContainer wide>
      <PageHeader
        title={account.name}
        backTo="/accounts"
        actions={<Button onClick={goAdd}>Tambah transaksi</Button>}
      />

      <section aria-label="Ringkasan" className={`mb-4 grid gap-px overflow-hidden ${cardClass} ${summaryItems.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} bg-line`}>
        {summaryItems.map((item) => (
          <div key={item.label} className="min-w-0 bg-surface px-4 py-3">
            <p className="text-xs font-medium text-muted">{item.label}</p>
            <p className={`truncate text-base font-extrabold tabular-nums ${item.cls}`}>Rp {item.value}</p>
          </div>
        ))}
      </section>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Tampilan" className="inline-flex gap-1 rounded-full border border-line bg-surface-2 p-1">
          {(['daily', 'calendar', 'monthly'] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`min-h-10 cursor-pointer rounded-full px-4 text-sm font-bold transition-colors ${tab === t ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}
            >
              {TAB_LABEL[t]}
            </button>
          ))}
        </div>

        <div className="flex items-center rounded-xl border border-line bg-surface p-0.5">
          <button
            type="button"
            aria-label={isYearScope ? 'Tahun sebelumnya' : 'Bulan sebelumnya'}
            onClick={() => setSelectedMonth((date) => isYearScope ? new Date(date.getFullYear() - 1, date.getMonth(), 1) : new Date(date.getFullYear(), date.getMonth() - 1, 1))}
            className={stepBtn}
          >
            <ChevronLeftIcon />
          </button>
          <span className="min-w-28 text-center text-sm font-bold capitalize text-ink">{periodTitle}</span>
          <button
            type="button"
            aria-label={isYearScope ? 'Tahun berikutnya' : 'Bulan berikutnya'}
            onClick={() => setSelectedMonth((date) => isYearScope ? new Date(date.getFullYear() + 1, date.getMonth(), 1) : new Date(date.getFullYear(), date.getMonth() + 1, 1))}
            className={stepBtn}
          >
            <ChevronRightIcon />
          </button>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {showViewToggle && (
            <div role="group" aria-label="Mode tampilan" className="inline-flex gap-1 rounded-full border border-line bg-surface-2 p-1">
              {(['list', 'chart'] as View[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={`min-h-10 cursor-pointer rounded-full px-4 text-sm font-bold transition-colors ${view === v ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}
                >
                  {v === 'list' ? 'Daftar' : 'Grafik'}
                </button>
              ))}
            </div>
          )}
          {isCreditCard && (
            <Button variant="secondary" onClick={() => navigate(`/account/${account.id}/payment?month=${encodeURIComponent(monthKey(selectedMonth))}`)}>
              Bayar tagihan
            </Button>
          )}
          <Button variant="secondary" onClick={() => navigate(`/accounts/${account.id}/edit`)}>
            Ubah akun
          </Button>
        </div>
      </div>

      <p className="mb-3 text-sm font-medium text-muted">
        {isCreditCard && statementRange && tab !== 'monthly' ? 'Periode tagihan' : 'Periode'}: <span className="font-bold text-ink tabular-nums">{statementLabel}</span>
      </p>

      {tab === 'daily' && (
        view === 'chart' ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <section aria-label="Tren saldo" className={`${cardClass} p-5`}>
              <h2 className="mb-3 text-base font-extrabold text-ink">Tren saldo</h2>
              <LineChart stats={monthStats} />
            </section>
            <section aria-label="Masuk dan keluar" className={`${cardClass} p-5`}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-extrabold text-ink">Masuk dan keluar</h2>
                <div className="flex items-center gap-4 text-xs font-semibold text-muted">
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-income" />Masuk</span>
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-expense" />Keluar</span>
                </div>
              </div>
              <BarChart stats={monthStats} />
            </section>
          </div>
        ) : dayGroups.length === 0 ? (
          <div className={`mx-auto max-w-md p-8 text-center ${cardClass}`}>
            <h2 className="text-lg font-extrabold text-ink">Belum ada transaksi</h2>
            <p className="mt-2 text-sm text-muted">Tidak ada transaksi di periode ini. Coba periode lain atau tambahkan transaksi baru.</p>
            <Button className="mt-5" onClick={goAdd}>Tambah transaksi</Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {dayGroups.map((group) => (
              <section key={group.key} aria-label={group.dateStr} className={`overflow-hidden ${cardClass}`}>
                <button
                  type="button"
                  onClick={() => {
                    const latestGroupDate = group.items.reduce(
                      (latest, transaction) => Math.max(latest, transaction.date),
                      Math.floor(group.date.getTime() / 1000),
                    );
                    navigate(`/transactions/new?account_id=${id}&date=${encodeURIComponent(toDatetimePreset(latestGroupDate))}`);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 border-b border-line bg-surface-2 px-4 py-2.5 text-left transition-colors hover:bg-line/40"
                >
                  <span className="min-w-7 text-lg font-extrabold leading-none tabular-nums text-ink">{String(group.day).padStart(2, '0')}</span>
                  <span className="shrink-0 rounded-md bg-brand px-2 py-0.5 text-xs font-bold text-white">{group.dayLabel}</span>
                  <span className="flex-1 text-xs font-medium tabular-nums text-muted">{group.dateStr}</span>
                  {group.deposit !== 0 && <span className="whitespace-nowrap text-sm font-bold tabular-nums text-income">Rp {totalFmt(group.deposit)}</span>}
                  {group.withdrawal !== 0 && <span className="whitespace-nowrap text-sm font-bold tabular-nums text-expense">Rp {totalFmt(group.withdrawal)}</span>}
                  <span className="shrink-0 text-xs font-bold text-accent">Tambah</span>
                </button>

                <ul>
                  {group.items.map((transaction) => {
                    const category = catMap.get(transaction.category_id ?? '');
                    const isDeposit = isInflow(id ? classifyTx(transaction, id) === 'deposit' : false, transaction.amount);
                    const visual = categoryVisual(transaction.type === 'transfer' ? 'transfer' : category?.name);
                    const label = truncateNote(transaction.note);
                    const sublabel = transaction.type === 'transfer' ? 'Transfer' : category?.name ?? '';

                    return (
                      <li key={transaction.id} className="border-b border-line last:border-b-0">
                        <button
                          type="button"
                          onClick={() => navigate(`/transactions/${transaction.id}/edit`)}
                          className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2"
                        >
                          <span
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold"
                            style={{ background: visual.soft, color: visual.color }}
                          >
                            {transaction.type === 'transfer' ? (
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d={isDeposit ? 'M5 12h14M15 6l6 6-6 6' : 'M19 12H5M9 6l-6 6 6 6'} />
                              </svg>
                            ) : (
                              <MaskIcon src={categoryIconUrl(category?.name ?? '', catMap.get(category?.parent_id ?? '')?.name, category?.icon)} size={20} />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold text-ink">{label || sublabel || 'Transaksi'}</span>
                            <span className="flex items-center gap-2">
                              <ReturnBadge transaction={transaction} />
                              {sublabel && label && <span className="min-w-0 truncate text-xs font-medium text-muted">{sublabel}</span>}
                            </span>
                          </span>
                          <span className={`shrink-0 text-sm font-extrabold tabular-nums ${isDeposit ? 'text-income' : 'text-expense'}`}>
                            {isDeposit ? '+' : '−'}Rp {statFmt(transaction.amount)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )
      )}

      {tab === 'calendar' && (
        <div className={`overflow-hidden ${cardClass}`}>
          <CalendarView cells={calendar.cells} summary={calendar.summary} />
        </div>
      )}

      {tab === 'monthly' && (
        <div className={`overflow-hidden ${cardClass}`}>
          <MonthlyView months={yearMonths} expandedMonth={selectedMonth.getMonth()} />
        </div>
      )}
    </PageContainer>
  );
}
