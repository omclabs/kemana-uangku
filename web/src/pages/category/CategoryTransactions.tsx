import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { categoryVisual } from '../../lib/categories';
import { ApiError, apiFetch } from '../../lib/api';
import { statFmt, trimCompactDecimals, truncateNote } from '../../lib/format';
import PageContainer from '../../components/PageContainer';
import { ChevronLeftIcon, ChevronRightIcon } from '../../components/compactIcons';
import type { Account, Category, Transaction } from '../../lib/types';

function chartLabel(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${trimCompactDecimals(abs / 1_000_000, 1)} jt`;
  if (abs >= 1_000) return `${Math.round(abs / 1_000)} rb`;
  return String(Math.round(abs));
}

interface MonthStat {
  year: number;
  month: number;
  label: string;
  total: number;
}

interface DayGroup {
  key: string;
  date: Date;
  day: number;
  dayLabel: string;
  dateStr: string;
  total: number;
  items: Transaction[];
}

const CHART_LEFT = 36;
const CHART_WIDTH = 264;
const CHART_HEIGHT = 110;
const CHART_BOTTOM = 30;
const MONTH_WINDOW = 5;

function niceScale(max: number): number {
  if (max <= 0) return 1_000_000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(max)));
  const normalized = max / magnitude;
  return (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude;
}

function CategoryBarChart({ stats, color }: { stats: MonthStat[]; color: string }) {
  if (stats.length === 0) return null;

  const selectedIndex = stats.length - 1;

  const maxValue = Math.max(...stats.map((stat) => stat.total), 0);
  const scale = niceScale(maxValue);
  const groupWidth = CHART_WIDTH / stats.length;
  const barWidth = Math.min(26, groupWidth * 0.56);
  const yTicks = [0, 0.5, 1];

  return (
    <svg viewBox={`0 0 ${CHART_LEFT + CHART_WIDTH} ${CHART_HEIGHT + CHART_BOTTOM}`} style={{ width: '100%', overflow: 'visible' }}>
      {yTicks.map((fraction, index) => (
        <g key={index}>
          <line
            x1={CHART_LEFT}
            y1={CHART_HEIGHT - fraction * CHART_HEIGHT}
            x2={CHART_LEFT + CHART_WIDTH}
            y2={CHART_HEIGHT - fraction * CHART_HEIGHT}
            stroke="var(--line)"
            strokeWidth="1"
          />
          <text
            x={CHART_LEFT - 4}
            y={CHART_HEIGHT - fraction * CHART_HEIGHT + 4}
            textAnchor="end"
            fontSize="9.5"
            fill="var(--muted)"
            fontFamily="inherit"
          >
            {chartLabel(scale * fraction)}
          </text>
        </g>
      ))}
      {stats.map((stat, index) => {
        const centerX = CHART_LEFT + index * groupWidth + groupWidth / 2;
        const barHeight = Math.max(0, (stat.total / scale) * CHART_HEIGHT);
        const active = index === selectedIndex;

        return (
          <g key={index}>
            <rect
              x={centerX - barWidth / 2}
              y={CHART_HEIGHT - barHeight}
              width={barWidth}
              height={barHeight}
              rx="6"
              fill={color}
              opacity={active ? 1 : 0.32}
            />
            <text
              x={centerX}
              y={CHART_HEIGHT + 19}
              textAnchor="middle"
              fontSize={active ? 10.5 : 10}
              fontWeight={active ? 800 : 600}
              fill={active ? 'var(--ink)' : 'var(--muted)'}
              fontFamily="inherit"
            >
              {stat.label}
            </text>
            {active && (
              <text x={centerX} y={CHART_HEIGHT - barHeight - 7} textAnchor="middle" fontSize="10.5" fill={color} fontFamily="inherit" fontWeight="800">
                {chartLabel(stat.total)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default function CategoryTransactions() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [category, setCategory] = useState<Category | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  useEffect(() => {
    if (!id) return;

    let cancelled = false;

    Promise.all([
      apiFetch<Category>(`/categories/${id}`),
      apiFetch<Transaction[]>(`/transactions?category_id=${id}`),
      apiFetch<Account[]>('/accounts?include_inactive=true'),
    ])
      .then(([nextCategory, nextTransactions, nextAccounts]) => {
        if (cancelled) return;
        setCategory(nextCategory);
        setTransactions(nextTransactions);
        setAccounts(nextAccounts);
      })
      .catch((nextError) => {
        if (!cancelled) {
          setError(nextError instanceof ApiError ? nextError.message : 'Gagal memuat kategori');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const accountName = (accountId: string) => accounts.find((account) => account.id === accountId)?.name ?? 'Akun tidak diketahui';

  const monthTxs = useMemo(
    () =>
      transactions
        .filter((transaction) => {
          const date = new Date(transaction.date * 1000);
          return date.getFullYear() === selectedMonth.getFullYear()
            && date.getMonth() === selectedMonth.getMonth();
        })
        .sort((left, right) => right.date - left.date),
    [transactions, selectedMonth],
  );

  const monthStats = useMemo<MonthStat[]>(() => {
    const slots: MonthStat[] = Array.from({ length: MONTH_WINDOW }, (_, index) => {
      const date = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() - (MONTH_WINDOW - 1 - index), 1);
      return {
        year: date.getFullYear(),
        month: date.getMonth(),
        label: date.toLocaleString('id-ID', { month: 'short' }),
        total: 0,
      };
    });

    for (const transaction of transactions) {
      const date = new Date(transaction.date * 1000);
      const slot = slots.find((item) => item.year === date.getFullYear() && item.month === date.getMonth());
      if (!slot) continue;
      slot.total += transaction.amount;
    }

    return slots;
  }, [transactions, selectedMonth]);

  const selectedMonthTotal = monthStats[MONTH_WINDOW - 1]?.total ?? 0;
  const previousMonthTotal = monthStats[MONTH_WINDOW - 2]?.total ?? 0;
  const hasPreviousBaseline = previousMonthTotal !== 0;
  const trendPct = hasPreviousBaseline
    ? ((selectedMonthTotal - previousMonthTotal) / Math.abs(previousMonthTotal)) * 100
    : 0;
  const trendUp = trendPct > 0;
  const trendFlat = !hasPreviousBaseline || trendPct === 0;

  const dayGroups = useMemo<DayGroup[]>(() => {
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
          total: 0,
          items: [],
        });
      }

      const group = groups.get(key)!;
      group.total += transaction.amount;
      group.items.push(transaction);
    }

    return [...groups.values()].sort((left, right) => right.date.getTime() - left.date.getTime());
  }, [monthTxs]);

  const periodTitle = selectedMonth.toLocaleString('id-ID', { month: 'long', year: 'numeric' });
  const visual = categoryVisual(category?.name);
  const trendColor = category?.type === 'income' ? 'var(--income)' : 'var(--expense)';

  if (loading) {
    return <p className="py-20 text-center text-muted">Memuat…</p>;
  }

  if (error || !category) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6">
        <p role="alert" className="text-center text-sm text-expense">{error ?? 'Kategori tidak ditemukan'}</p>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="min-h-11 cursor-pointer rounded-xl bg-brand px-5 text-sm font-bold text-white transition-opacity hover:opacity-90"
        >
          Kembali
        </button>
      </div>
    );
  }

  const sign = category.type === 'income' ? '+' : '−';
  const stepBtn =
    'flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink';

  return (
    <PageContainer wide>
      <header className="mb-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Kembali"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-ink transition-colors hover:border-accent"
        >
          <ChevronLeftIcon size={20} />
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-base font-extrabold"
            style={{ background: visual.soft, color: visual.color }}
          >
            {category.name.trim()[0]?.toUpperCase() ?? 'T'}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-extrabold tracking-tight text-ink">{category.name}</h1>
            <p className="text-sm font-medium text-muted">{category.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}</p>
          </div>
        </div>
        <div className="flex items-center rounded-xl border border-line bg-surface p-0.5">
          <button
            type="button"
            aria-label="Bulan sebelumnya"
            onClick={() => setSelectedMonth((date) => new Date(date.getFullYear(), date.getMonth() - 1, 1))}
            className={stepBtn}
          >
            <ChevronLeftIcon />
          </button>
          <span className="min-w-32 text-center text-sm font-bold capitalize text-ink">{periodTitle}</span>
          <button
            type="button"
            aria-label="Bulan berikutnya"
            onClick={() => setSelectedMonth((date) => new Date(date.getFullYear(), date.getMonth() + 1, 1))}
            className={stepBtn}
          >
            <ChevronRightIcon />
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        <section aria-label="Tren bulanan" className="rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)] lg:sticky lg:top-4 lg:col-span-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted">Tren bulanan</h2>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="text-3xl font-extrabold tracking-tight tabular-nums text-ink">Rp {statFmt(selectedMonthTotal)}</span>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                trendFlat ? 'bg-surface-2 text-muted' : trendUp ? 'bg-income-soft text-income' : 'bg-expense-soft text-expense'
              }`}
            >
              {trendFlat ? '—' : `${trendUp ? '+' : '−'}${Math.round(Math.abs(trendPct))}%`}
            </span>
          </div>
          <p className="text-xs font-medium text-muted">dibanding bulan lalu</p>
          <div className="mt-4">
            <CategoryBarChart stats={monthStats} color={trendColor} />
          </div>
        </section>

        <section aria-label="Transaksi" className="flex flex-col gap-3 lg:col-span-7">
          {dayGroups.length === 0 ? (
            <div className="rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center shadow-[var(--shadow-card)]">
              <h2 className="text-lg font-extrabold text-ink">Belum ada transaksi</h2>
              <p className="mt-2 text-sm text-muted">Tidak ada transaksi {category.name} di bulan ini. Coba bulan lain.</p>
            </div>
          ) : (
            dayGroups.map((group) => (
              <div key={group.key} className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]">
                <div className="flex items-center gap-2.5 border-b border-line bg-surface-2 px-4 py-2.5">
                  <span className="min-w-7 text-lg font-extrabold leading-none tabular-nums text-ink">{String(group.day).padStart(2, '0')}</span>
                  <span className="shrink-0 rounded-md bg-brand px-2 py-0.5 text-xs font-bold text-white">{group.dayLabel}</span>
                  <span className="flex-1 text-xs font-medium text-muted tabular-nums">{group.dateStr}</span>
                  <span className="whitespace-nowrap text-sm font-bold tabular-nums" style={{ color: trendColor }}>
                    {sign}Rp {statFmt(group.total)}
                  </span>
                </div>

                <ul>
                  {group.items.map((transaction) => {
                    const label = truncateNote(transaction.note) || transaction.merchant || category.name;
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
                            {category.name.trim()[0]?.toUpperCase() ?? 'T'}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold text-ink">{label}</span>
                            <span className="block truncate text-xs font-medium text-muted">{accountName(transaction.account_id)}</span>
                          </span>
                          <span className="shrink-0 text-sm font-extrabold tabular-nums" style={{ color: trendColor }}>
                            {sign}Rp {statFmt(transaction.amount)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </section>
      </div>
    </PageContainer>
  );
}
