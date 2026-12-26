import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageContainer from '../components/PageContainer';
import { ApiError, apiFetch, getUser } from '../lib/api';
import CategoryBadge from '../components/CategoryBadge';
import { ChevronLeftIcon, ChevronRightIcon, EyeIcon } from '../components/compactIcons';
import { isInflow, maskAmount, trimCompactDecimals } from '../lib/format';
import { useTheme } from '../lib/theme';
import { useAmountVisibility } from '../lib/amountVisibility';
import { buildHeadline, monthKeyOf, pctChange, previousMonthKey, summarizeMonth } from '../lib/monthSummary';
import type { Account, BudgetMonth, Category, MonthlyBalance, TrackedItem, Transaction } from '../lib/types';

const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

const DONUT_COLORS = ['#F2B66D', '#7FA6F0', '#A78BDA', '#EE8FA0', '#6FCBA2'];

function shortCurrency(value: number): string {
  if (value >= 1_000_000) return `Rp ${trimCompactDecimals(value / 1_000_000, 1)} jt`;
  if (value >= 1_000)     return `Rp ${Math.round(value / 1_000)} rb`;
  return idr.format(value);
}

function monthLabel(year: number, monthNumber: number): string {
  return new Date(year, monthNumber - 1, 1).toLocaleString('id-ID', { month: 'long', year: 'numeric' });
}

function ChartSeriesPoint({
  x, y, xAnchor, anchorAbove, color, value, isSelected,
}: {
  x: number; y: number; xAnchor: number; anchorAbove: boolean;
  color: string; value: number; isSelected: boolean;
}) {
  return (
    <>
      <span style={{
        position: 'absolute', left: `${x}%`, top: `${y}%`,
        transform: anchorAbove ? `translate(${xAnchor}%, calc(-100% - 5px))` : `translate(${xAnchor}%, 5px)`,
        fontSize: 10, fontWeight: 700, color, whiteSpace: 'nowrap',
      }}>
        {shortCurrency(value)}
      </span>
      <span style={{
        position: 'absolute', left: `${x}%`, top: `${y}%`,
        transform: 'translate(-50%, -50%)', width: isSelected ? 8 : 6, height: isSelected ? 8 : 6,
        borderRadius: '50%', background: color, border: '2px solid var(--surface)',
      }} />
    </>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();
  const { visible, toggle: toggleAmounts } = useAmountVisibility();
  const [budgetMonth, setBudgetMonth] = useState<BudgetMonth | null>(null);
  const [monthlyBalances, setMonthlyBalances] = useState<MonthlyBalance[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories,   setCategories]   = useState<Category[]>([]);
  const [accounts,     setAccounts]     = useState<Account[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState<string | null>(null);
  const [selectedMonthKey, setSelectedMonthKey] = useState('');
  const [categoryTab, setCategoryTab] = useState<'income' | 'expense'>('expense');
  const [alertCount, setAlertCount] = useState(0);
  const [lastBudget, setLastBudget] = useState<BudgetMonth | null>(null);

  const user = getUser();

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiFetch<MonthlyBalance[]>('/balances?limit=24'),
      apiFetch<Transaction[]>('/transactions'),
      apiFetch<Category[]>('/categories?include_inactive=true'),
      apiFetch<Account[]>('/accounts?include_inactive=true'),
    ])
      .then(([monthlyBalanceList, transactionList, categoryList, accountList]) => {
        if (cancelled) return;
        setMonthlyBalances(monthlyBalanceList);
        setTransactions(transactionList);
        setCategories(categoryList);
        setAccounts(accountList);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof ApiError ? err.message : 'Failed to load dashboard');
      })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (user?.role === 'reimbursement') return;

    let cancelled = false;
    apiFetch<TrackedItem[]>('/tracked-items/alerts')
      .then((items) => {
        if (!cancelled) setAlertCount(items.length);
      })
      .catch(() => {
        if (!cancelled) setAlertCount(0);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.role]);

  const now = new Date();
  const fallbackMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const availableMonthKeys = monthlyBalances.map((row) => row.month_key);
  const selectedMonthKeyValue = availableMonthKeys.includes(selectedMonthKey) ? selectedMonthKey : '';
  const effectiveMonthKey = selectedMonthKeyValue || availableMonthKeys[0] || fallbackMonthKey;
  const [selectedYear, selectedMonthNumber] = effectiveMonthKey.split('-').map(Number);
  const selectedMonth = selectedMonthNumber - 1;
  const effectiveMonthIndex = availableMonthKeys.indexOf(effectiveMonthKey);
  const canGoOlderMonth = effectiveMonthIndex >= 0 && effectiveMonthIndex < availableMonthKeys.length - 1;
  const canGoNewerMonth = effectiveMonthIndex > 0;

  useEffect(() => {
    let cancelled = false;

    apiFetch<BudgetMonth>(`/budgets?month=${effectiveMonthKey}`)
      .then((payload) => {
        if (!cancelled) setBudgetMonth(payload);
      })
      .catch(() => {
        if (!cancelled) setBudgetMonth(null);
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveMonthKey]);

  const lastMonthKey = previousMonthKey(monthKeyOf(now));

  useEffect(() => {
    if (user?.role === 'reimbursement') return;

    let cancelled = false;
    apiFetch<BudgetMonth>(`/budgets?month=${lastMonthKey}`)
      .then((payload) => {
        if (!cancelled) setLastBudget(payload);
      })
      .catch(() => {
        if (!cancelled) setLastBudget(null);
      });

    return () => {
      cancelled = true;
    };
  }, [lastMonthKey, user?.role]);

  const flaggedAccountIds = useMemo(
    () => new Set(accounts.filter((a) => a.count_transfer_as_expense === 1).map((a) => a.id)),
    [accounts],
  );

  const monthTx = transactions.filter((t) => {
    const d = new Date(t.date * 1000);
    return d.getMonth() === selectedMonth && d.getFullYear() === selectedYear;
  });
  const selectedMonthlyBalance = monthlyBalances.find((row) => row.month_key === effectiveMonthKey) ?? null;
  const income = selectedMonthlyBalance?.income
    ?? monthTx.filter((t) => t.type === 'income' && t.transfer_to === null).reduce((s, t) => s + t.amount, 0);
  const expense = selectedMonthlyBalance?.expense
    ?? monthTx.filter((t) => t.type === 'expense' && (t.transfer_to === null || flaggedAccountIds.has(t.transfer_to))).reduce((s, t) => s + t.amount, 0);

  const categoryName = (id: string | null) =>
    categories.find((c) => c.id === id)?.name ?? 'Lainnya';

  const categoryTransactions = monthTx.filter(
    (transaction): transaction is Transaction & { type: 'income' | 'expense' } =>
      (transaction.type === 'income' || transaction.type === 'expense')
      && (transaction.transfer_to === null || flaggedAccountIds.has(transaction.transfer_to)),
  );
  const incomeByCategory = new Map<string, number>();
  const expenseByCategory = new Map<string, number>();
  categoryTransactions.forEach((transaction) => {
    const name = categoryName(transaction.category_id);
    const target = transaction.type === 'income' ? incomeByCategory : expenseByCategory;
    target.set(name, (target.get(name) ?? 0) + transaction.amount);
  });

  const donutSource = categoryTab === 'income' ? incomeByCategory : expenseByCategory;
  const donutOwnTotal = [...donutSource.values()].reduce((sum, amount) => sum + amount, 0);
  // A category can net to zero or below after a return. The ring only draws
  // positive shares, so they are measured against at least their own sum.
  const donutEntries = [...donutSource.entries()].filter(([, amount]) => amount > 0);
  const donutTotal = user?.role === 'reimbursement'
    ? donutOwnTotal
    : (categoryTab === 'income' ? income : expense);
  const donutBase = Math.max(donutTotal, donutEntries.reduce((sum, [, amount]) => sum + amount, 0));
  const donutTitle = categoryTab === 'income' ? 'Incoming' : 'Spending';
  const DONUT_TOP_N = DONUT_COLORS.length - 1;
  const sortedDonutEntries = donutEntries.sort(([, left], [, right]) => right - left);
  const topDonutEntries = sortedDonutEntries.slice(0, DONUT_TOP_N);
  const otherDonutTotal = sortedDonutEntries.slice(DONUT_TOP_N).reduce((sum, [, amount]) => sum + amount, 0);
  const donutCategories = [
    ...topDonutEntries.map(([name, amount], index) => ({
      name,
      amount,
      pct: (amount / donutBase) * 100,
      color: DONUT_COLORS[index],
    })),
    ...(otherDonutTotal > 0 ? [{
      name: 'Lainnya',
      amount: otherDonutTotal,
      pct: (otherDonutTotal / donutBase) * 100,
      color: DONUT_COLORS[DONUT_COLORS.length - 1],
    }] : []),
  ];
  const totalBudget = budgetMonth?.total_budget ?? categories
    .filter((category) => category.type === 'expense' && category.is_active === 1)
    .reduce((sum, category) => sum + category.budget_monthly, 0);
  const budgetUsagePct = totalBudget > 0 ? Math.min(Math.max((expense / totalBudget) * 100, 0), 100) : 0;
  const budgetDelta = totalBudget - expense;
  const categorySummaries = categoryTransactions
    .reduce<Array<{ key: string; id: string | null; name: string; total: number; type: 'income' | 'expense' }>>((groups, transaction) => {
      const groupKey = transaction.category_id ?? 'uncategorized';
      const groupName = categoryName(transaction.category_id);
      const existing = groups.find((group) => group.key === groupKey);
      const delta = transaction.amount;
      if (existing) {
        existing.total += delta;
        return groups;
      }
      return [...groups, { key: groupKey, id: transaction.category_id, name: groupName, total: delta, type: transaction.type }];
    }, [])
    .sort((left, right) => right.total - left.total);
  const visibleCategorySummaries = categorySummaries.filter((group) => group.type === categoryTab);
  const categoryBudgetMap = new Map(
    (budgetMonth?.items ?? []).map((item) => [item.category_id, item.effective_amount])
  );

  const chartMonths = useMemo(
    () => [...monthlyBalances].sort((a, b) => a.month_start - b.month_start).slice(-6),
    [monthlyBalances],
  );
  const chartMax = Math.max(1, ...chartMonths.flatMap((m) => [m.income, m.expense]));
  const chartMonthLabel = (key: string) => {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleString('id-ID', { month: 'short' });
  };
  const CHART_TOP_MARGIN = 18;
  const CHART_BOTTOM_MARGIN = 40;
  const chartValueY = (value: number) =>
    100 - CHART_BOTTOM_MARGIN - (value / chartMax) * (100 - CHART_TOP_MARGIN - CHART_BOTTOM_MARGIN);
  const chartLinePoints = (accessor: (m: MonthlyBalance) => number) =>
    chartMonths
      .map((m, i) => {
        const x = chartMonths.length > 1 ? (i / (chartMonths.length - 1)) * 100 : 50;
        return `${x},${chartValueY(accessor(m))}`;
      })
      .join(' ');

  const segments = donutCategories.reduce<{
    offset: number;
    items: { color: string; dash: string; offset: number }[];
  }>(
    (state, cat) => ({
      offset: state.offset + cat.pct,
      items: [...state.items, {
        color: cat.color,
        dash:  `${cat.pct} ${100 - cat.pct}`,
        offset: 25 - state.offset,
      }],
    }),
    { offset: 0, items: [] },
  ).items;

  const activeTopAccounts = accounts.filter(
    (a) => a.parent_id === null && a.is_active === 1 && a.include_in_total === 1,
  );
  const totalAssets = activeTopAccounts
    .filter((a) => a.type !== 'credit_card' && a.type !== 'loan')
    .reduce((sum, a) => sum + a.computed_balance, 0);
  const totalLiabilities = activeTopAccounts.reduce((sum, a) => {
    if (a.type === 'credit_card') return sum + ((a.credit_limit ?? 0) - a.computed_balance);
    if (a.type === 'loan') return sum + Math.abs(a.computed_balance);
    return sum;
  }, 0);
  const netWorth = totalAssets - totalLiabilities;
  const monthNet = income - expense;

  const balanceFor = (key: string) => {
    const row = monthlyBalances.find((b) => b.month_key === key);
    return row ? { income: row.income, expense: row.expense } : null;
  };
  const lastSummary = summarizeMonth(transactions, flaggedAccountIds, lastMonthKey, balanceFor(lastMonthKey));
  const priorKey = previousMonthKey(lastMonthKey);
  const priorSummary = summarizeMonth(transactions, flaggedAccountIds, priorKey, balanceFor(priorKey));
  const lastExpenseDelta = priorSummary.txCount > 0 ? pctChange(lastSummary.expense, priorSummary.expense) : null;
  const lastIncomeDelta = priorSummary.txCount > 0 ? pctChange(lastSummary.income, priorSummary.income) : null;
  const lastBudgetTotal = lastBudget?.total_budget ?? 0;
  const lastBudgetUsedPct = lastBudgetTotal > 0 ? (lastSummary.expense / lastBudgetTotal) * 100 : null;
  const lastSavingsRate = lastSummary.income > 0 ? (lastSummary.net / lastSummary.income) * 100 : null;
  const lastHeadline = buildHeadline(lastSummary, lastExpenseDelta, lastBudgetUsedPct, (n) => idr.format(n));
  const headlineBadge = {
    good: 'bg-income-soft text-income',
    bad: 'bg-expense-soft text-expense',
    warn: 'bg-warn-soft text-warn',
    neutral: 'bg-surface-2 text-muted',
  }[lastHeadline.tone];
  const headlineIcon = {
    good: 'M3 17l6-6 4 4 8-8M15 7h6v6',
    bad: 'M3 7l6 6 4-4 8 8M15 17h6v-6',
    warn: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
    neutral: 'M5 12l5 5L20 7',
  }[lastHeadline.tone];
  const deltaText = (pct: number | null, upIsBad: boolean) => {
    if (pct === null) return null;
    const rounded = Math.round(Math.abs(pct));
    if (rounded === 0) return { text: 'sama seperti bulan sebelumnya', cls: 'text-muted' };
    const up = pct > 0;
    return {
      text: `${up ? 'naik' : 'turun'} ${rounded}% dari bulan sebelumnya`,
      cls: up === upIsBad ? 'text-expense' : 'text-income',
    };
  };
  const lastExpenseDeltaText = deltaText(lastExpenseDelta, true);
  const lastIncomeDeltaText = deltaText(lastIncomeDelta, false);
  const todayLabel = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
  const cardClass = 'rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)]';
  const iconBtnClass =
    'relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-ink';
  const stepBtnClass =
    'flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-35';

  return (
    <PageContainer wide>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium capitalize text-muted">{todayLabel}</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Halo, {user?.username ?? 'kamu'}</h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl border border-line bg-surface p-0.5">
            <button
              type="button"
              aria-label="Bulan sebelumnya"
              onClick={() => canGoOlderMonth && setSelectedMonthKey(availableMonthKeys[effectiveMonthIndex + 1])}
              disabled={!canGoOlderMonth}
              className={stepBtnClass}
            >
              <ChevronLeftIcon />
            </button>
            <span className="min-w-32 text-center text-sm font-bold text-ink">
              {monthLabel(selectedYear, selectedMonthNumber)}
            </span>
            <button
              type="button"
              aria-label="Bulan berikutnya"
              onClick={() => canGoNewerMonth && setSelectedMonthKey(availableMonthKeys[effectiveMonthIndex - 1])}
              disabled={!canGoNewerMonth}
              className={stepBtnClass}
            >
              <ChevronRightIcon />
            </button>
          </div>
          <button type="button" onClick={toggle} aria-label={theme === 'dark' ? 'Mode terang' : 'Mode gelap'} className={iconBtnClass}>
            {theme === 'dark' ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              </svg>
            )}
          </button>
          <button type="button" onClick={toggleAmounts} aria-label={visible ? 'Sembunyikan nominal' : 'Tampilkan nominal'} className={iconBtnClass}>
            <EyeIcon open={visible} size={20} strokeWidth={1.8} />
          </button>
        </div>
      </header>

      {loading && <p className="py-10 text-center text-muted">Memuat…</p>}
      {error && <p role="alert" className="py-10 text-center text-expense">{error}</p>}

      {!loading && !error && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {alertCount > 0 && user?.role !== 'reimbursement' && (
            <button
              type="button"
              onClick={() => navigate('/tracked-items/alerts')}
              className="flex cursor-pointer items-center gap-3 rounded-[var(--radius-card)] border border-expense/30 bg-expense-soft px-5 py-3 text-left lg:col-span-12"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-expense" aria-hidden="true">
                <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
              </svg>
              <span className="flex-1 text-sm font-semibold text-ink">
                {alertCount} barang pantau perlu diisi ulang
              </span>
              <ChevronRightIcon size={16} />
            </button>
          )}

          <section aria-label="Saldo" className="flex flex-col justify-between gap-6 rounded-[var(--radius-card)] bg-brand p-6 text-white shadow-[var(--shadow-card)] lg:col-span-7">
            <div>
            <p className="text-sm font-medium text-white/90">Total saldo</p>
            <p className="mt-1 text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl">
              {maskAmount(idr.format(netWorth), visible)}
            </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-white/15 px-4 py-3">
                <p className="text-xs font-medium text-white/90">Aset</p>
                <p className="mt-0.5 text-base font-bold tabular-nums">{maskAmount(idr.format(totalAssets), visible)}</p>
              </div>
              <div className="rounded-xl bg-white/15 px-4 py-3">
                <p className="text-xs font-medium text-white/90">Kewajiban</p>
                <p className="mt-0.5 text-base font-bold tabular-nums">{maskAmount(idr.format(totalLiabilities), visible)}</p>
              </div>
            </div>
          </section>

          <section aria-label="Ringkasan bulan ini" className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
            {[
              { label: 'Pemasukan', value: income, color: 'text-income', soft: 'bg-income-soft', sign: isInflow(true, income) ? '+' : '−', path: 'M12 19V5M12 5l-7 7M12 5l7 7' },
              { label: 'Pengeluaran', value: expense, color: 'text-expense', soft: 'bg-expense-soft', sign: isInflow(false, expense) ? '+' : '−', path: 'M12 5v14M12 19l-7-7M12 19l7-7' },
              { label: 'Selisih', value: monthNet, color: monthNet >= 0 ? 'text-income' : 'text-expense', soft: 'bg-surface-2', sign: monthNet >= 0 ? '+' : '−', path: 'M5 12h14' },
            ].map((t) => (
              <div key={t.label} className={`${cardClass} flex min-w-0 flex-row items-center gap-4 p-4 sm:flex-col sm:items-start sm:justify-between sm:gap-2 lg:flex-row lg:items-center lg:gap-4`}>
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${t.soft} ${t.color}`}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={t.path} />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-muted">{t.label}</p>
                  <p className="text-sm font-extrabold tabular-nums text-ink sm:text-base">
                    {maskAmount(`${t.sign}${idr.format(Math.abs(t.value))}`, visible)}
                  </p>
                </div>
              </div>
            ))}
          </section>

          {user?.role !== 'reimbursement' && (
            <section aria-label="Ringkasan bulan lalu" className={`${cardClass} lg:col-span-12`}>
              <p className="text-xs font-bold uppercase tracking-wide text-muted">
                Ringkasan {monthLabel(Number(lastMonthKey.slice(0, 4)), Number(lastMonthKey.slice(5)))}
              </p>
              <div className="mt-2 flex items-start gap-3">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${headlineBadge}`}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={headlineIcon} />
                  </svg>
                </span>
                <h2 className="text-xl font-extrabold leading-tight tracking-tight text-ink sm:text-2xl">{lastHeadline.text}</h2>
              </div>

              {lastSummary.txCount === 0 ? (
                <p className="mt-3 text-sm text-muted">Belum ada transaksi bulan lalu. Catat transaksi untuk melihat ringkasannya.</p>
              ) : (
                <>
                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {[
                      { label: 'Pemasukan', value: lastSummary.income, color: 'text-income', delta: lastIncomeDeltaText, note: null as string | null },
                      { label: 'Pengeluaran', value: lastSummary.expense, color: 'text-expense', delta: lastExpenseDeltaText, note: null as string | null },
                      { label: 'Selisih', value: lastSummary.net, color: lastSummary.net >= 0 ? 'text-income' : 'text-expense', delta: null, note: lastSavingsRate !== null ? `${Math.round(lastSavingsRate)}% dari pemasukan` : null },
                    ].map((t) => (
                      <div key={t.label} className="rounded-xl bg-surface-2 px-4 py-3">
                        <p className="text-xs font-medium text-muted">{t.label}</p>
                        <p className={`mt-0.5 text-lg font-extrabold tabular-nums ${t.color}`}>{maskAmount(idr.format(t.value), visible)}</p>
                        {t.delta && <p className={`text-xs font-semibold ${t.delta.cls}`}>{t.delta.text}</p>}
                        {t.note && <p className="text-xs font-medium text-muted">{t.note}</p>}
                      </div>
                    ))}
                  </div>

                  {lastBudgetUsedPct !== null && (
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs font-semibold text-muted">
                        <span>Anggaran terpakai</span>
                        <span className={`tabular-nums ${lastBudgetUsedPct > 100 ? 'text-expense' : 'text-ink'}`}>{Math.round(lastBudgetUsedPct)}%</span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label="Anggaran terpakai"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.min(Math.max(Math.round(lastBudgetUsedPct), 0), 100)}
                        className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-surface-2"
                      >
                        <div
                          className={`h-full rounded-full ${lastBudgetUsedPct > 100 ? 'bg-expense' : 'bg-accent'}`}
                          style={{ width: `${Math.min(Math.max(lastBudgetUsedPct, 0), 100)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-5">
                    {lastSummary.topCategories.length > 0 && (
                      <div className="md:col-span-3">
                        <h3 className="text-sm font-extrabold text-ink">Paling banyak habis di</h3>
                        <ol className="mt-2 flex flex-col gap-3">
                          {lastSummary.topCategories.map((c, i) => (
                            <li key={c.id ?? 'uncategorized'}>
                              <div className="flex items-center justify-between gap-3 text-sm">
                                <span className="min-w-0 truncate font-semibold text-ink">
                                  <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">{i + 1}</span>
                                  {categoryName(c.id)}
                                </span>
                                <span className="shrink-0 font-bold tabular-nums text-ink">{maskAmount(idr.format(c.total), visible)}</span>
                              </div>
                              <div className="mt-1.5 flex items-center gap-2">
                                <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                                  <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(c.pct, 100)}%` }} />
                                </div>
                                <span className="w-9 text-right text-xs font-semibold tabular-nums text-muted">{Math.round(c.pct)}%</span>
                              </div>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                    {lastSummary.biggest && (
                      <div className="rounded-xl bg-surface-2 p-4 md:col-span-2">
                        <p className="text-xs font-medium text-muted">Satu transaksi terbesar</p>
                        <p className="mt-1 text-xl font-extrabold tabular-nums text-expense">{maskAmount(idr.format(lastSummary.biggest.amount), visible)}</p>
                        <p className="mt-1 truncate text-sm font-semibold text-ink">
                          {lastSummary.biggest.note || lastSummary.biggest.merchant || categoryName(lastSummary.biggest.category_id)}
                        </p>
                        <p className="text-xs font-medium text-muted">
                          {categoryName(lastSummary.biggest.category_id)} · {new Date(lastSummary.biggest.date * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                        </p>
                      </div>
                    )}
                  </div>
                </>
              )}
            </section>
          )}

          <section aria-label="Tren" className={`${cardClass} lg:col-span-7`}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-ink">Tren 6 bulan</h2>
              <div className="flex items-center gap-4 text-xs font-semibold text-muted">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-income" />Pemasukan</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-expense" />Pengeluaran</span>
              </div>
            </div>
            {chartMonths.length > 0 ? (
              <div style={{ position: 'relative', height: 200, marginTop: 20, padding: '0 14px' }}>
                {chartMonths.length > 1 && (
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden="true">
                    <polyline points={chartLinePoints((m) => m.income)} fill="none" stroke="var(--income)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    <polyline points={chartLinePoints((m) => m.expense)} fill="none" stroke="var(--expense)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </svg>
                )}
                <div style={{ display: 'flex', height: '100%', position: 'relative' }}>
                  {chartMonths.map((m, i) => {
                    const isSelected = m.month_key === effectiveMonthKey;
                    const x = chartMonths.length > 1 ? (i / (chartMonths.length - 1)) * 100 : 50;
                    const incomeIsHigher = m.income >= m.expense;
                    const xAnchor = i === 0 ? 0 : i === chartMonths.length - 1 ? -100 : -50;
                    return (
                      <button
                        key={m.month_key}
                        type="button"
                        aria-label={`Pilih ${chartMonthLabel(m.month_key)}`}
                        onClick={() => setSelectedMonthKey(m.month_key)}
                        style={{ flex: 1, height: '100%', position: 'relative', border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, opacity: isSelected ? 1 : 0.6 }}
                      >
                        <ChartSeriesPoint x={x} y={chartValueY(m.income)} xAnchor={xAnchor} anchorAbove={incomeIsHigher} color="var(--income)" value={m.income} isSelected={isSelected} />
                        <ChartSeriesPoint x={x} y={chartValueY(m.expense)} xAnchor={xAnchor} anchorAbove={!incomeIsHigher} color="var(--expense)" value={m.expense} isSelected={isSelected} />
                        <span style={{ position: 'absolute', left: `${x}%`, bottom: 0, transform: `translateX(${xAnchor}%)`, fontSize: 11, fontWeight: isSelected ? 800 : 600, color: isSelected ? 'var(--ink)' : 'var(--muted)', whiteSpace: 'nowrap' }}>
                          {chartMonthLabel(m.month_key)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-muted">Belum ada data bulanan. Catat transaksi pertamamu.</p>
            )}
          </section>

          {(donutCategories.length > 0 || (categoryTab === 'expense' && (totalBudget > 0 || expense > 0))) && (
            <section aria-label={donutTitle} className={`${cardClass} lg:col-span-5`}>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-ink">{categoryTab === 'income' ? 'Pemasukan per kategori' : 'Pengeluaran per kategori'}</h2>
              </div>

              {donutCategories.length > 0 && (
                <div className="mt-4 flex items-center gap-5">
                  <div className="relative h-32 w-32 shrink-0">
                    <svg viewBox="0 0 36 36" className="h-32 w-32" aria-hidden="true">
                      <circle cx="18" cy="18" r="15.915" fill="none" stroke="var(--line)" strokeWidth="4" />
                      {segments.map((sg, idx) => (
                        <circle key={idx} cx="18" cy="18" r="15.915" fill="none" stroke={sg.color} strokeWidth="4.4" strokeDasharray={sg.dash} strokeDashoffset={sg.offset} />
                      ))}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xs font-medium text-muted">{categoryTab === 'income' ? 'Diterima' : 'Terpakai'}</span>
                      <span className="text-sm font-extrabold tabular-nums text-ink">{maskAmount(shortCurrency(donutTotal), visible)}</span>
                    </div>
                  </div>
                  <ul className="flex flex-1 flex-col gap-2.5">
                    {donutCategories.map((cat) => (
                      <li key={cat.name} className="flex items-center gap-2 text-sm">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: cat.color }} />
                        <span className="flex-1 truncate font-semibold text-ink">{cat.name}</span>
                        <span className="font-bold tabular-nums text-muted">{Math.round(cat.pct)}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {categoryTab === 'expense' && (
                <div className="mt-5 border-t border-line pt-4">
                  <div className="mb-2 flex justify-between gap-3 text-sm">
                    <span className="font-semibold text-muted">Anggaran bulanan</span>
                    <span className="font-bold tabular-nums text-ink">
                      {totalBudget > 0 ? `${shortCurrency(expense)} / ${shortCurrency(totalBudget)}` : `${shortCurrency(expense)} / belum diatur`}
                    </span>
                  </div>
                  <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(budgetUsagePct)} aria-label="Pemakaian anggaran" className="h-2.5 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full" style={{ width: `${budgetUsagePct}%`, background: budgetDelta >= 0 ? 'var(--accent)' : 'var(--expense)' }} />
                  </div>
                </div>
              )}
            </section>
          )}

          {categorySummaries.length > 0 && (
            <section aria-label="Kategori" className={`${cardClass} lg:col-span-12`}>
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-base font-extrabold text-ink">Kategori bulan ini</h2>
                <div role="tablist" className="inline-flex gap-1 rounded-full border border-line bg-surface-2 p-1">
                  {(['expense', 'income'] as const).map((tab) => {
                    const active = categoryTab === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setCategoryTab(tab)}
                        className={`min-h-9 cursor-pointer rounded-full px-4 text-sm font-bold transition-colors ${active ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}
                      >
                        {tab === 'expense' ? 'Pengeluaran' : 'Pemasukan'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-2 md:grid-cols-2">
                {visibleCategorySummaries.map((group) => {
                  const groupCategory = categories.find((c) => c.id === group.id);
                  const groupParent = categories.find((c) => c.id === groupCategory?.parent_id);
                  const clickable = group.id !== null;
                  const categoryBudget = group.id ? categoryBudgetMap.get(group.id) ?? 0 : 0;
                  const hasBudget = group.type === 'expense' && categoryBudget > 0;
                  const overBudget = hasBudget && group.total > categoryBudget;
                  const barColor = hasBudget
                    ? (overBudget ? 'var(--expense)' : 'var(--income)')
                    : group.type === 'income' ? 'var(--income)' : 'var(--expense)';
                  const barPct = hasBudget ? Math.min(Math.max((group.total / categoryBudget) * 100, 0), 100) : 0;
                  const body = (
                    <>
                      <div className="flex items-center gap-3">
                        <CategoryBadge name={group.name} icon={groupCategory?.icon} parentName={groupParent?.name} large />
                        <div className="min-w-0 flex-1 text-left">
                          <div className="truncate text-sm font-bold text-ink">{group.name}</div>
                          {hasBudget && (
                            <div className="text-xs font-medium text-muted">dari anggaran {shortCurrency(categoryBudget)}</div>
                          )}
                        </div>
                        <span className="shrink-0 text-sm font-extrabold tabular-nums" style={{ color: barColor }}>
                          {isInflow(group.type === 'income', group.total) ? '+' : '−'}{idr.format(Math.abs(group.total))}
                        </span>
                        {clickable && <span className="flex shrink-0 text-muted"><ChevronRightIcon size={14} /></span>}
                      </div>
                      {hasBudget && (
                        <div className="ml-[52px] mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                          <div className="h-full rounded-full" style={{ width: `${barPct}%`, background: barColor, opacity: 0.8 }} />
                        </div>
                      )}
                    </>
                  );
                  const rowClass = 'w-full rounded-2xl border border-line bg-surface-2 px-3.5 py-3 text-left';
                  return clickable ? (
                    <button key={group.key} type="button" onClick={() => navigate(`/categories/${group.id}/transactions`)} className={`${rowClass} cursor-pointer transition-colors hover:border-accent`}>
                      {body}
                    </button>
                  ) : (
                    <div key={group.key} className={rowClass}>{body}</div>
                  );
                })}
                {visibleCategorySummaries.length === 0 && (
                  <p className="col-span-full py-3 text-center text-sm text-muted">
                    Belum ada {categoryTab === 'income' ? 'pemasukan' : 'pengeluaran'} bulan ini.
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </PageContainer>
  );
}
