import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import StyledSelect from '../../components/StyledSelect';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import ToggleSwitch from '../../components/ToggleSwitch';
import Button from '../../components/Button';
import Field from '../../components/Field';
import { inputClass } from '../../components/fieldClass';
import { ApiError, apiFetch } from '../../lib/api';
import { categoryVisual, initial } from '../../lib/categories';
import type { Category, TrackedItem, TrackedItemInput, TrackedItemRefill } from '../../lib/types';

const UNIT_SUGGESTIONS = ['kWh', 'botol', 'kg', 'pak', 'galon', 'tabung'];

export default function TrackedItemForm() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unit, setUnit] = useState('');
  const [warningDays, setWarningDays] = useState('3');
  const [isActive, setIsActive] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [refills, setRefills] = useState<TrackedItemRefill[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const categoryList = await apiFetch<Category[]>('/categories?type=expense&include_inactive=true');
        if (cancelled) return;
        setCategories(categoryList.filter((category) => category.parent_id !== null));

        if (id) {
          const [item, refillList] = await Promise.all([
            apiFetch<TrackedItem>(`/tracked-items/${id}`),
            apiFetch<TrackedItemRefill[]>(`/tracked-items/${id}/refills`),
          ]);
          if (cancelled) return;
          setName(item.name);
          setCategoryId(item.category_id);
          setUnit(item.unit);
          setWarningDays(String(item.warning_days));
          setIsActive(item.is_active === 1);
          setRefills(refillList);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat barang pantau');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  function stepWarning(delta: number) {
    setWarningDays((prev) => String(Math.max(1, (Number(prev) || 0) + delta)));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const body: TrackedItemInput = {
      name,
      category_id: categoryId,
      unit,
      warning_days: Number(warningDays),
      is_active: isActive,
    };

    try {
      if (isEdit) {
        await apiFetch(`/tracked-items/${id}`, { method: 'PUT', body: JSON.stringify(body) });
      } else {
        await apiFetch('/tracked-items', { method: 'POST', body: JSON.stringify(body) });
      }
      navigate('/config/tracked-items');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan barang pantau');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="p-10 text-center text-muted">Memuat…</p>;
  }

  const activeCategory = categories.find((category) => category.id === categoryId) ?? null;
  const previewVisual = categoryVisual(activeCategory?.name || name || unit || 'Barang');
  const categoryOptions = categories.map((category) => ({
    value: category.id,
    label: category.name,
    hint: category.parent_id ? 'Sub-kategori' : 'Kategori utama',
  }));
  const visibleRefills = refills.slice(0, 5);
  const stepBtn =
    'flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-lg font-bold text-ink transition-colors hover:border-accent';

  return (
    <PageContainer wide>
      <PageHeader
        title={isEdit ? 'Ubah Barang Pantau' : 'Tambah Barang Pantau'}
        backTo="/config/tracked-items"
        info={isEdit ? 'Ubah pengaturan barang dan aturan perkiraan.' : 'Tambah barang agar kamu diingatkan sebelum habis.'}
      />

      <div className="mx-auto w-full max-w-xl">
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-extrabold"
            style={{ background: previewVisual.soft, color: previewVisual.color }}
          >
            {initial(name || unit || 'Barang')}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-ink">{name || 'Barang baru'}</p>
            <p className="truncate text-xs font-medium text-muted">
              {activeCategory?.name ?? 'Pilih kategori'}{unit ? ` · ${unit}` : ''}
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <Field label="Nama" htmlFor="tracked-item-name">
            <input
              id="tracked-item-name"
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="contoh: Gas LPG"
              required
            />
          </Field>

          <Field label="Kategori">
            <StyledSelect
              value={categoryId}
              onChange={setCategoryId}
              placeholder="Pilih kategori pengeluaran"
              options={categoryOptions}
            />
          </Field>

          <Field label="Satuan" htmlFor="tracked-item-unit">
            <input
              id="tracked-item-unit"
              className={inputClass}
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="kWh, botol, kg"
              required
            />
            <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label="Saran satuan">
              {UNIT_SUGGESTIONS.map((suggestion) => {
                const active = unit === suggestion;
                return (
                  <button
                    key={suggestion}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setUnit(suggestion)}
                    className={`min-h-9 cursor-pointer rounded-full border px-3.5 text-sm font-semibold transition-colors ${
                      active ? 'border-brand bg-brand text-white' : 'border-line bg-surface-2 text-muted hover:text-ink'
                    }`}
                  >
                    {suggestion}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Ingatkan sebelum habis" htmlFor="tracked-item-warning" hint="Jumlah hari sebelum perkiraan tanggal habis untuk mengirim pengingat.">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => stepWarning(-1)} aria-label="Kurangi hari" className={stepBtn}>−</button>
              <input
                id="tracked-item-warning"
                type="number"
                min="1"
                inputMode="numeric"
                className={`${inputClass} text-center font-bold tabular-nums`}
                value={warningDays}
                onChange={(e) => setWarningDays(e.target.value)}
                required
              />
              <button type="button" onClick={() => stepWarning(1)} aria-label="Tambah hari" className={stepBtn}>+</button>
              <span className="shrink-0 text-sm font-medium text-muted">hari</span>
            </div>
          </Field>

          {isEdit && (
            <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-surface-2 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">Aktif</p>
                <p className="mt-1 text-xs font-medium text-muted">Ikut dihitung dalam perkiraan dan peringatan.</p>
              </div>
              <ToggleSwitch checked={isActive} onChange={setIsActive} />
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-3 pt-1 sm:flex-row-reverse">
            <Button type="submit" block disabled={saving}>
              {saving ? 'Menyimpan…' : isEdit ? 'Simpan perubahan' : 'Tambah barang'}
            </Button>
            <Button variant="secondary" block onClick={() => navigate('/config/tracked-items')}>
              Batal
            </Button>
          </div>
        </form>

        {isEdit && (
          <section className="mt-6" aria-label="Riwayat isi ulang">
            <h2 className="mb-3 text-base font-extrabold text-ink">Riwayat isi ulang</h2>
            {refills.length === 0 ? (
              <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">Belum ada isi ulang.</p>
            ) : (
              <ul className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]">
                {visibleRefills.map((refill) => (
                  <li key={refill.id} className="border-b border-line px-4 py-3 last:border-b-0">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-bold text-ink">
                        {new Date(refill.date * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                      <span className="text-sm font-extrabold tabular-nums text-income">
                        +{refill.quantity_added} {unit}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-muted">
                      Sisa sebelum isi ulang: {refill.remaining_qty_before_refill ?? '-'}
                    </p>
                    {refill.transaction_id && (
                      <Link
                        to={`/transactions/${refill.transaction_id}/edit`}
                        className="mt-1.5 inline-block text-sm font-bold text-accent hover:underline"
                      >
                        Buka transaksi terkait
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {refills.length > 5 && (
              <p className="mt-2 text-xs font-medium text-muted">Menampilkan 5 isi ulang terakhir.</p>
            )}
          </section>
        )}
      </div>
    </PageContainer>
  );
}
