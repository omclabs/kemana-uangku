import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import { ApiError, apiFetch } from '../../lib/api';
import { categoryVisual, initial } from '../../lib/categories';
import { statFmt } from '../../lib/format';
import { ChevronRightIcon } from '../../components/compactIcons';
import { LinkButton } from '../../components/Button';
import type { Category, CategoryType } from '../../lib/types';

const TAB_LABEL: Record<CategoryType, string> = { expense: 'Pengeluaran', income: 'Pemasukan' };

export default function CategoryList() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<CategoryType>('expense');

  useEffect(() => {
    let cancelled = false;

    apiFetch<Category[]>('/categories')
      .then((list) => {
        if (!cancelled) setCategories(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat kategori');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const byName = (left: Category, right: Category) => left.name.localeCompare(right.name, 'id', { sensitivity: 'base' });
  const visibleCategories = categories.filter(
    (category) => category.id !== 'cat-transfer' && category.id !== 'cat-admin'
  );
  const childrenOf = (parentId: string) => visibleCategories.filter((category) => category.parent_id === parentId).sort(byName);

  const topLevel = visibleCategories.filter((category) => category.parent_id === null).sort(byName);
  const incomeCount = visibleCategories.filter((category) => category.type === 'income').length;
  const expenseCount = visibleCategories.filter((category) => category.type === 'expense').length;

  const tabItems = topLevel.filter((category) => category.type === tab);
  const tabCount = tab === 'income' ? incomeCount : expenseCount;

  return (
    <PageContainer wide>
      <PageHeader
        title="Kategori"
        backTo="/config"
        actions={<LinkButton to="/config/categories/new">Tambah kategori</LinkButton>}
      />

      {loading && <p className="py-10 text-center text-muted">Memuat…</p>}
      {error && <p role="alert" className="py-10 text-center text-expense">{error}</p>}

      {!loading && !error && (
        <div className="flex flex-col gap-5">
          <section aria-label="Ringkasan" className="grid grid-cols-2 gap-3 sm:max-w-md">
            <div className="rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
              <p className="text-xs font-medium text-muted">Pengeluaran</p>
              <p className="text-2xl font-extrabold tabular-nums text-expense">{expenseCount}</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
              <p className="text-xs font-medium text-muted">Pemasukan</p>
              <p className="text-2xl font-extrabold tabular-nums text-income">{incomeCount}</p>
            </div>
          </section>

          <div role="tablist" aria-label="Jenis kategori" className="inline-flex gap-1 self-start rounded-full border border-line bg-surface-2 p-1">
            {(['expense', 'income'] as CategoryType[]).map((type) => {
              const active = tab === type;
              return (
                <button
                  key={type}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(type)}
                  className={`min-h-10 cursor-pointer rounded-full px-5 text-sm font-bold transition-colors ${active ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}
                >
                  {TAB_LABEL[type]}
                </button>
              );
            })}
          </div>

          {tabItems.length === 0 ? (
            <div className="mx-auto max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center shadow-[var(--shadow-card)]">
              <h2 className="text-lg font-extrabold text-ink">Belum ada kategori {TAB_LABEL[tab].toLowerCase()}</h2>
              <p className="mt-2 text-sm text-muted">Tambahkan kategori agar transaksi bisa dikelompokkan.</p>
              <LinkButton to="/config/categories/new" className="mt-5">Tambah kategori</LinkButton>
            </div>
          ) : (
            <>
              <p className="text-sm font-medium text-muted">{tabCount} kategori {TAB_LABEL[tab].toLowerCase()}</p>
              <div className="grid items-start gap-4 md:grid-cols-2">
                {tabItems.map((category) => {
                  const children = childrenOf(category.id);
                  const visual = categoryVisual(category.name);

                  return (
                    <section
                      key={category.id}
                      aria-label={category.name}
                      className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]"
                    >
                      <Link
                        to={`/config/categories/${category.id}/edit`}
                        className="flex items-center gap-3 p-4 transition-colors hover:bg-surface-2"
                      >
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold"
                          style={{ background: visual.soft, color: visual.color }}
                        >
                          {initial(category.name)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-bold text-ink">{category.name}</span>
                            {children.length > 0 && (
                              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-bold text-muted">
                                {children.length} sub
                              </span>
                            )}
                          </span>
                          {category.type === 'expense' && (
                            <span className="block text-xs font-medium text-muted">
                              {category.budget_monthly > 0
                                ? `Anggaran Rp ${statFmt(category.budget_monthly)} per bulan`
                                : 'Belum ada anggaran'}
                            </span>
                          )}
                        </span>
                        <span className="flex shrink-0 text-muted"><ChevronRightIcon size={16} /></span>
                      </Link>

                      {children.length > 0 && (
                        <ul className="border-t border-line bg-surface-2">
                          {children.map((child) => (
                            <li key={child.id} className="border-b border-line last:border-b-0">
                              <Link
                                to={`/config/categories/${child.id}/edit`}
                                className="flex min-h-11 items-center gap-3 py-2 pl-8 pr-4 transition-colors hover:bg-line/40"
                              >
                                <span className="flex-1 truncate text-sm font-semibold text-ink">{child.name}</span>
                                <span className="flex shrink-0 text-muted"><ChevronRightIcon size={14} /></span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="border-t border-line p-3">
                        <LinkButton
                          variant="secondary"
                          block
                          to={`/config/categories/new?parent_id=${category.id}&type=${category.type}`}
                        >
                          Tambah sub-kategori
                        </LinkButton>
                      </div>
                    </section>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </PageContainer>
  );
}
