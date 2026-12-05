import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import { ChevronRightIcon } from '../../components/compactIcons';
import { ApiError, apiFetch } from '../../lib/api';
import { categoryVisual, initial } from '../../lib/categories';
import type { TrackedItem } from '../../lib/types';

type Urgency = 'habis' | 'segera' | 'mendatang';

const URGENCY_META: Record<Urgency, { title: string; hint: string; badge: string }> = {
  habis: { title: 'Sudah habis atau hari ini', hint: 'Isi ulang sekarang', badge: 'bg-expense-soft text-expense' },
  segera: { title: 'Segera habis', hint: 'Dalam 7 hari', badge: 'bg-warn-soft text-warn' },
  mendatang: { title: 'Mendatang', hint: 'Lebih dari 7 hari', badge: 'bg-surface-2 text-muted' },
};

const DAY = 86400;

function daysLeft(item: TrackedItem, nowSec: number): number | null {
  if (!item.estimated_run_out_at) return null;
  return Math.ceil((item.estimated_run_out_at - nowSec) / DAY);
}

function urgencyOf(days: number | null): Urgency {
  if (days === null) return 'mendatang';
  if (days <= 0) return 'habis';
  if (days <= 7) return 'segera';
  return 'mendatang';
}

function daysLabel(days: number | null): string {
  if (days === null) return 'Belum ada perkiraan';
  if (days < 0) return `Terlambat ${Math.abs(days)} hari`;
  if (days === 0) return 'Habis hari ini';
  return `${days} hari lagi`;
}

function formatDate(unix: number | null | undefined): string {
  if (!unix) return '-';
  return new Date(unix * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

const numberFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

function AlertCard({ item, days }: { item: TrackedItem; days: number | null }) {
  const visual = categoryVisual(item.name);
  const meta = URGENCY_META[urgencyOf(days)];
  const href = `/transactions/new?category_id=${encodeURIComponent(item.category_id)}&tracked_item_id=${encodeURIComponent(item.id)}`;

  return (
    <Link
      to={href}
      className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)] transition-colors hover:border-accent"
    >
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-extrabold"
        style={{ background: visual.soft, color: visual.color }}
      >
        {initial(item.name)}
      </span>

      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-bold text-ink">{item.name}</div>
        <div className="truncate text-xs font-medium text-muted">
          {item.category_name} · {item.unit}
        </div>
        {item.avg_daily_usage ? (
          <div className="text-xs font-medium text-muted">
            Pemakaian ±{numberFmt.format(item.avg_daily_usage)} {item.unit} per hari
          </div>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${meta.badge}`}>{daysLabel(days)}</span>
          <span className="text-xs font-medium text-muted">{formatDate(item.estimated_run_out_at)}</span>
        </div>
      </div>

      <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-accent">
        <span className="hidden sm:inline">Isi ulang</span>
        <ChevronRightIcon size={16} />
      </span>
    </Link>
  );
}

export default function TrackedItemAlerts() {
  const [items, setItems] = useState<TrackedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    let cancelled = false;
    apiFetch<TrackedItem[]>('/tracked-items/alerts')
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat peringatan stok');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = items
    .map((item) => ({ item, days: daysLeft(item, nowSec) }))
    .sort((a, b) => (a.days ?? Number.MAX_SAFE_INTEGER) - (b.days ?? Number.MAX_SAFE_INTEGER)
      || a.item.name.localeCompare(b.item.name, 'id', { sensitivity: 'base' }));

  const sections = (['habis', 'segera', 'mendatang'] as Urgency[])
    .map((key) => ({ key, ...URGENCY_META[key], rows: rows.filter((r) => urgencyOf(r.days) === key) }))
    .filter((s) => s.rows.length > 0);

  const urgentCount = rows.filter((r) => urgencyOf(r.days) !== 'mendatang').length;

  return (
    <PageContainer wide>
      <PageHeader
        title="Peringatan Stok"
        backTo="/dashboard"
        actions={(
          <Link
            to="/config/tracked-items"
            className="flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-bold text-white transition-opacity hover:opacity-90"
          >
            Kelola barang
          </Link>
        )}
      />

      {loading && <p className="py-10 text-center text-muted">Memuat…</p>}
      {error && <p role="alert" className="py-10 text-center text-expense">{error}</p>}

      {!loading && !error && items.length === 0 && (
        <div className="mx-auto max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center shadow-[var(--shadow-card)]">
          <h2 className="text-lg font-extrabold text-ink">Semua stok aman</h2>
          <p className="mt-2 text-sm text-muted">
            Belum ada barang yang perlu diisi ulang. Tambahkan barang pantau agar kamu diingatkan sebelum habis.
          </p>
          <Link to="/config/tracked-items" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-sm font-bold text-white transition-opacity hover:opacity-90">
            Buka barang pantau
          </Link>
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="flex flex-col gap-6">
          <section aria-label="Ringkasan" className="grid grid-cols-2 gap-3 sm:max-w-md">
            <div className="rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
              <p className="text-xs font-medium text-muted">Perlu diisi ulang</p>
              <p className="text-2xl font-extrabold tabular-nums text-ink">{items.length}</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
              <p className="text-xs font-medium text-muted">Mendesak (≤ 7 hari)</p>
              <p className={`text-2xl font-extrabold tabular-nums ${urgentCount > 0 ? 'text-expense' : 'text-ink'}`}>{urgentCount}</p>
            </div>
          </section>

          {sections.map((section) => (
            <section key={section.key} aria-label={section.title}>
              <div className="mb-3 flex items-baseline gap-2">
                <h2 className="text-base font-extrabold text-ink">{section.title}</h2>
                <span className="text-sm font-medium text-muted">{section.hint} · {section.rows.length}</span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {section.rows.map((r) => (
                  <AlertCard key={r.item.id} item={r.item} days={r.days} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
