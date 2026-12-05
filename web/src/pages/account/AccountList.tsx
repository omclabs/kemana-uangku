import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRightIcon, EyeIcon } from '../../components/compactIcons';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import { LinkButton } from '../../components/Button';
import { ApiError, apiFetch, getUser } from '../../lib/api';
import { categoryVisual, initial } from '../../lib/categories';
import { trimCompactDecimals } from '../../lib/format';
import { ACCOUNT_TYPES, type Account, type AccountType } from '../../lib/types';

const fmt = new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
});

const VISIBLE_ONLY_KEY = 'ku-account-list-visible-only';

function shortFmt(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 1_000_000) return `${sign}Rp ${trimCompactDecimals(abs / 1_000_000, 2)} jt`;
  if (abs >= 1_000)     return `${sign}Rp ${Math.round(abs / 1_000)} rb`;
  return fmt.format(value);
}

const TYPE_META: Record<AccountType, { label: string; icon: ReactNode }> = {
  bank: {
    label: 'Bank',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 10h16M5 10l7-5 7 5M6 10v8M10 10v8M14 10v8M18 10v8M4 18h16"/>
      </svg>
    ),
  },
  cash: {
    label: 'Tunai',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="6" width="20" height="12" rx="2"/>
        <circle cx="12" cy="12" r="2.5"/>
      </svg>
    ),
  },
  autodebet: {
    label: 'Auto Debet',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12a9 9 0 0 1 15-6.7L21 8M3 12l3-2.7A9 9 0 0 0 21 12"/>
      </svg>
    ),
  },
  credit_card: {
    label: 'Kartu Kredit',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="5" width="20" height="14" rx="2"/>
        <path d="M2 10h20"/>
      </svg>
    ),
  },
  prepaid: {
    label: 'Prabayar',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="5" width="20" height="14" rx="2"/>
        <path d="M12 10v4M10 12h4"/>
      </svg>
    ),
  },
  savings: {
    label: 'Tabungan',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2a7 7 0 0 1 7 7c0 4.4-7 13-7 13S5 13.4 5 9a7 7 0 0 1 7-7z"/>
        <circle cx="12" cy="9" r="2.5"/>
      </svg>
    ),
  },
  investment: {
    label: 'Investasi',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/>
        <polyline points="16 7 22 7 22 13"/>
      </svg>
    ),
  },
  loan: {
    label: 'Pinjaman',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
      </svg>
    ),
  },
};


export default function AccountList() {
  const user = getUser();
  const isReimbursement = user?.role === 'reimbursement';
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);
  const [visibleOnly, setVisibleOnly] = useState<boolean>(
    () => localStorage.getItem(VISIBLE_ONLY_KEY) === 'true'
  );

  function toggleVisibleOnly() {
    setVisibleOnly((prev) => {
      const next = !prev;
      localStorage.setItem(VISIBLE_ONLY_KEY, String(next));
      return next;
    });
  }

  useEffect(() => {
    let cancelled = false;
    apiFetch<Account[]>('/accounts')
      .then((list) => { if (!cancelled) setAccounts(list); })
      .catch((err) => { if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat akun'); })
      .finally(()  => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const byName = (left: Account, right: Account) => left.name.localeCompare(right.name, 'id', { sensitivity: 'base' });
  const childrenOf = (parentId: string) => accounts.filter((a) => a.parent_id === parentId).sort(byName);
  const visibleChildrenOf = (parentId: string) => childrenOf(parentId).filter((c) => c.visible === 1);

  const topLevelAll = accounts.filter((a) => a.parent_id === null).sort(byName);
  const topLevel = visibleOnly
    ? topLevelAll.filter((a) => a.visible === 1 || visibleChildrenOf(a.id).length > 0)
    : topLevelAll;
  const groups = ACCOUNT_TYPES
    .map((type) => ({ type, items: topLevel.filter((a) => a.type === type).sort(byName) }))
    .filter((g) => g.items.length > 0);

  const included = topLevelAll.filter((a) => a.include_in_total === 1);
  const totalAssets = included
    .filter((a) => a.type !== 'credit_card' && a.type !== 'loan')
    .reduce((sum, a) => sum + a.computed_balance, 0);
  const totalLiabilities = included.reduce((sum, a) => {
    if (a.type === 'credit_card') return sum + ((a.credit_limit ?? 0) - a.computed_balance);
    if (a.type === 'loan')        return sum + Math.abs(a.computed_balance);
    return sum;
  }, 0);

  const netWorth = totalAssets - totalLiabilities;

  const badgeClass = 'shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-bold text-muted';

  return (
    <PageContainer wide>
      <PageHeader
        title="Akun"
        actions={(
          <>
            <button
              type="button"
              onClick={toggleVisibleOnly}
              aria-label={visibleOnly ? 'Tampilkan semua akun' : 'Tampilkan akun yang terlihat saja'}
              aria-pressed={visibleOnly}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-ink"
            >
              <EyeIcon open={!visibleOnly} size={20} strokeWidth={1.8} />
            </button>
            {!isReimbursement && <LinkButton to="/accounts/new">Tambah akun</LinkButton>}
          </>
        )}
      />

      {loading && <p className="py-10 text-center text-muted">Memuat…</p>}
      {error && <p role="alert" className="py-10 text-center text-expense">{error}</p>}

      {!loading && !error && (
        <div className="flex flex-col gap-8">
          <section aria-label="Ringkasan" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
              <p className="text-xs font-medium text-muted">Aset</p>
              <p className="text-xl font-extrabold tabular-nums text-ink">{fmt.format(totalAssets)}</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
              <p className="text-xs font-medium text-muted">Kewajiban</p>
              <p className="text-xl font-extrabold tabular-nums text-expense">{fmt.format(totalLiabilities)}</p>
            </div>
            <div className="rounded-2xl bg-brand p-4 text-white shadow-[var(--shadow-card)]">
              <p className="text-xs font-medium text-white/90">Saldo bersih</p>
              <p className="text-xl font-extrabold tabular-nums">{fmt.format(netWorth)}</p>
            </div>
          </section>

          {groups.map(({ type, items }) => {
            const meta = TYPE_META[type];
            return (
              <section key={type} aria-label={meta.label}>
                <div className="mb-3 flex items-center gap-2 text-muted">
                  <span className="opacity-80">{meta.icon}</span>
                  <h2 className="text-xs font-bold uppercase tracking-wider">{meta.label}</h2>
                  <span className="rounded-full bg-line px-2 py-0.5 text-xs font-bold">{items.length}</span>
                </div>

                <div className="grid items-start gap-4 md:grid-cols-2">
                  {items.map((account) => {
                    const children = childrenOf(account.id);
                    const renderedChildren = visibleOnly ? visibleChildrenOf(account.id) : children;
                    const hasKids = children.length > 0;
                    const totalBal = account.balance + children.reduce((sum, c) => sum + c.computed_balance, 0);
                    const visual = categoryVisual(account.name);
                    const isNeg = totalBal < 0;
                    const hidden = account.visible !== 1;
                    const shownBalance = hasKids ? totalBal : account.computed_balance;
                    const negative = hasKids ? isNeg : account.computed_balance < 0;

                    return (
                      <article
                        key={account.id}
                        className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]"
                      >
                        <Link
                          to={`/account/${account.id}/transaction`}
                          className="flex items-center gap-3 p-4 transition-colors hover:bg-surface-2"
                        >
                          <span
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold"
                            style={{ background: visual.soft, color: visual.color }}
                          >
                            {initial(account.name)}
                          </span>

                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-ink">{account.name}</span>
                              {hasKids && <span className={badgeClass}>{children.length} sub</span>}
                              {!account.include_in_total && <span className={badgeClass}>dikecualikan</span>}
                              {!visibleOnly && hidden && <span className={badgeClass}>tersembunyi</span>}
                            </span>
                            {(account.type === 'credit_card' || hasKids) && (
                              <span className="block text-xs font-medium text-muted">
                                {account.type === 'credit_card' && account.credit_limit != null
                                  ? `tersedia ${shortFmt(account.credit_limit + account.computed_balance)}`
                                  : `milik sendiri ${shortFmt(account.balance)}`}
                              </span>
                            )}
                          </span>

                          <span className={`shrink-0 text-sm font-extrabold tabular-nums ${negative ? 'text-expense' : 'text-ink'}`}>
                            {shortFmt(shownBalance)}
                          </span>
                          <span className="flex shrink-0 text-muted"><ChevronRightIcon size={14} /></span>
                        </Link>

                        {renderedChildren.length > 0 && (
                          <ul className="border-t border-line bg-surface-2">
                            {renderedChildren.map((child) => (
                              <li key={child.id} className="border-b border-line last:border-b-0">
                                <Link
                                  to={`/account/${child.id}/transaction`}
                                  className="flex min-h-11 items-center gap-3 py-2 pl-8 pr-4 transition-colors hover:bg-line/40"
                                >
                                  <span className="flex-1 truncate text-sm font-semibold text-ink">{child.name}</span>
                                  <span className={`shrink-0 text-sm font-bold tabular-nums ${child.computed_balance < 0 ? 'text-expense' : 'text-ink'}`}>
                                    {fmt.format(child.computed_balance)}
                                  </span>
                                  <span className="flex shrink-0 text-muted"><ChevronRightIcon size={12} /></span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {groups.length === 0 && (
            <div className="mx-auto max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center shadow-[var(--shadow-card)]">
              <h2 className="text-lg font-extrabold text-ink">Belum ada akun</h2>
              <p className="mt-2 text-sm text-muted">Tambahkan akun bank, dompet atau kartu kredit untuk mulai mencatat.</p>
              {!isReimbursement && <LinkButton to="/accounts/new" className="mt-5">Tambah akun</LinkButton>}
            </div>
          )}
        </div>
      )}
    </PageContainer>
  );
}
