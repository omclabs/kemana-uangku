import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import { ChevronRightIcon } from '../../components/compactIcons';
import { ApiError, apiFetch } from '../../lib/api';
import CategoryBadge from '../../components/CategoryBadge';
import MaskIcon from '../../components/MaskIcon';
import { categoryIconUrl } from '../../lib/categoryIcons';
import { daysLabel, daysLeft, formatRunOutDate } from '../../lib/trackedItems';
import type { Category, TrackedItem } from '../../lib/types';

function ItemCard({ item, nowSec, categories }: { item: TrackedItem; nowSec: number; categories: Category[] }) {
  const category = categories.find((c) => c.id === item.category_id);
  const parent = categories.find((c) => c.id === category?.parent_id);
  const alert = Boolean(item.alert_active);
  const inactive = !item.is_active;

  const badge = inactive
    ? { text: 'Nonaktif', cls: 'bg-surface text-muted border border-line' }
    : alert
      ? { text: daysLabel(daysLeft(item, nowSec)), cls: 'bg-expense-soft text-expense' }
      : { text: daysLabel(daysLeft(item, nowSec)), cls: 'bg-surface-2 text-ink' };

  return (
    <Link
      to={`/config/tracked-items/${item.id}/edit`}
      className={`flex items-center gap-3 rounded-2xl border p-4 transition-colors hover:border-accent ${
        inactive
          ? 'border-dashed border-line bg-surface-2'
          : alert
            ? 'border-expense/40 bg-surface shadow-[var(--shadow-card)]'
            : 'border-line bg-surface shadow-[var(--shadow-card)]'
      }`}
    >
      {inactive ? (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-muted">
          <MaskIcon src={categoryIconUrl(item.category_name ?? '', parent?.name, category?.icon)} size={22} />
        </span>
      ) : (
        <CategoryBadge name={item.category_name ?? item.name} icon={category?.icon} parentName={parent?.name} large />
      )}

      <div className="min-w-0 flex-1">
        <div className={`truncate text-sm font-bold ${inactive ? 'text-muted' : 'text-ink'}`}>{item.name}</div>
        <div className="truncate text-xs font-medium text-muted">
          {item.category_name} · {item.unit}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${badge.cls}`}>{badge.text}</span>
          {!inactive && (
            <span className="text-xs font-medium text-muted">{formatRunOutDate(item.estimated_run_out_at)}</span>
          )}
        </div>
      </div>

      <span className="flex shrink-0 text-muted"><ChevronRightIcon size={16} /></span>
    </Link>
  );
}

export default function TrackedItemList() {
  const [items, setItems] = useState<TrackedItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    let cancelled = false;
    apiFetch<TrackedItem[]>('/tracked-items?include_inactive=true')
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat barang pantau');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    // Icons only: the page still works if categories fail to load.
    apiFetch<Category[]>('/categories?include_inactive=true')
      .then((list) => {
        if (!cancelled) setCategories(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const { activeCount, alertCount, inactiveCount } = useMemo(() => {
    const active = items.filter((item) => item.is_active);
    return {
      activeCount: active.length,
      alertCount: active.filter((item) => item.alert_active).length,
      inactiveCount: items.length - active.length,
    };
  }, [items]);

  const sortedItems = useMemo(() => (
    [...items].sort((left, right) => {
      if (left.alert_active !== right.alert_active) return left.alert_active ? -1 : 1;
      const leftDate = left.estimated_run_out_at ?? Number.MAX_SAFE_INTEGER;
      const rightDate = right.estimated_run_out_at ?? Number.MAX_SAFE_INTEGER;
      if (leftDate !== rightDate) return leftDate - rightDate;
      if (left.is_active !== right.is_active) return left.is_active ? -1 : 1;
      return left.name.localeCompare(right.name, 'id', { sensitivity: 'base' });
    })
  ), [items]);

  const tiles = [
    { label: 'Dipantau', value: activeCount, tone: 'text-ink' },
    { label: 'Perlu diisi ulang', value: alertCount, tone: alertCount > 0 ? 'text-expense' : 'text-ink' },
    { label: 'Nonaktif', value: inactiveCount, tone: 'text-ink' },
  ];

  return (
    <PageContainer wide>
      <PageHeader
        title="Barang Pantau"
        backTo="/config"
        actions={(
          <Link
            to="/config/tracked-items/new"
            className="flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-bold text-white transition-opacity hover:opacity-90"
          >
            Tambah barang
          </Link>
        )}
      />

      {loading && <p className="py-10 text-center text-muted">Memuat…</p>}
      {error && <p role="alert" className="py-10 text-center text-expense">{error}</p>}

      {!loading && !error && (
        <div className="flex flex-col gap-5">
          <section aria-label="Ringkasan" className="grid grid-cols-3 gap-3 sm:max-w-xl">
            {tiles.map((t) => (
              <div key={t.label} className="rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
                <p className="text-xs font-medium text-muted">{t.label}</p>
                <p className={`text-2xl font-extrabold tabular-nums ${t.tone}`}>{t.value}</p>
              </div>
            ))}
          </section>

          {alertCount > 0 && (
            <Link
              to="/tracked-items/alerts"
              className="flex items-center gap-3 rounded-[var(--radius-card)] border border-expense/30 bg-expense-soft px-5 py-3"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-expense" aria-hidden="true">
                <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
              </svg>
              <span className="flex-1 text-sm font-semibold text-ink">
                {alertCount} barang perlu diisi ulang. Lihat peringatan stok
              </span>
              <ChevronRightIcon size={16} />
            </Link>
          )}

          {items.length === 0 ? (
            <div className="mx-auto max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center shadow-[var(--shadow-card)]">
              <h2 className="text-lg font-extrabold text-ink">Belum ada barang pantau</h2>
              <p className="mt-2 text-sm text-muted">
                Tambahkan barang habis pakai seperti gas, air galon atau bensin. Kamu akan diingatkan sebelum habis.
              </p>
              <Link to="/config/tracked-items/new" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-sm font-bold text-white transition-opacity hover:opacity-90">
                Tambah barang pertama
              </Link>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {sortedItems.map((item) => (
                <ItemCard key={item.id} item={item} nowSec={nowSec} categories={categories} />
              ))}
            </div>
          )}
        </div>
      )}
    </PageContainer>
  );
}
