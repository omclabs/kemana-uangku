import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import StyledSelect from '../../components/StyledSelect';
import PageHeader from '../../components/PageHeader';
import ToggleSwitch from '../../components/ToggleSwitch';
import { ApiError, apiFetch } from '../../lib/api';
import { categoryVisual, initial } from '../../lib/categories';
import { CATEGORY_TYPES, type Category, type CategoryInput, type CategoryType } from '../../lib/types';
import PageContainer from '../../components/PageContainer';
import Button from '../../components/Button';
import Field from '../../components/Field';
import { inputClass } from '../../components/fieldClass';
import CategoryBadge from '../../components/CategoryBadge';
import IconPicker from '../../components/IconPicker';
import { CATEGORY_ICON_LABEL, CATEGORY_ICON_NAMES, categoryIconPath } from '../../lib/categoryIcons';

export default function CategoryForm() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const prefillParentId = !isEdit ? searchParams.get('parent_id') ?? '' : '';
  const prefillType = !isEdit && searchParams.get('type') === 'income' ? 'income' : 'expense';

  const [name, setName] = useState('');
  const [type, setType] = useState<CategoryType>(prefillType);
  const [parentId, setParentId] = useState(prefillParentId);
  const [budgetMonthly, setBudgetMonthly] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [icon, setIcon] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const categoryList = await apiFetch<Category[]>('/categories?include_inactive=true');
        if (cancelled) return;
        setCategories(categoryList);

        if (id) {
          const category = await apiFetch<Category>(`/categories/${id}`);
          if (cancelled) return;
          setName(category.name);
          setType(category.type);
          setParentId(category.parent_id ?? '');
          setBudgetMonthly(String(category.budget_monthly ?? 0));
          setIsActive(category.is_active === 1);
          setIcon(category.icon ?? null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat kategori');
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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const body: CategoryInput = {
      name,
      type,
      parent_id: parentId || null,
      budget_monthly: type === 'expense' ? Number(budgetMonthly || '0') : 0,
      icon,
      is_active: isActive,
    };

    try {
      if (isEdit) {
        await apiFetch(`/categories/${id}`, { method: 'PUT', body: JSON.stringify(body) });
      } else {
        await apiFetch('/categories', { method: 'POST', body: JSON.stringify(body) });
      }
      navigate('/config/categories');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan kategori');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="p-10 text-center text-muted">Memuat…</p>;
  }

  const byName = (left: Category, right: Category) => left.name.localeCompare(right.name, 'id', { sensitivity: 'base' });
  const visibleCategories = categories.filter(
    (c) => c.id !== 'cat-transfer' && c.id !== 'cat-admin'
  );
  const topLevelCategories = visibleCategories.filter(
    (c) => c.parent_id === null && c.id !== id && c.is_active === 1
  ).sort(byName);
  const parentOptions = topLevelCategories.filter((c) => c.type === type).sort(byName);
  const typeLabel = (categoryType: CategoryType) => (categoryType === 'income' ? 'Pemasukan' : 'Pengeluaran');
  const typeOptions = CATEGORY_TYPES.map((categoryType) => ({
    value: categoryType,
    label: typeLabel(categoryType),
    hint: categoryType === 'income' ? 'Uang masuk' : 'Uang keluar',
  }));
  const parentSelectOptions = [
    { value: '', label: 'Tanpa induk (kategori utama)', hint: 'Buat sebagai kategori utama' },
    ...parentOptions.map((category) => ({
      value: category.id,
      label: category.name,
      hint: typeLabel(category.type),
    })),
  ];
  const children = visibleCategories.filter((c) => c.parent_id === id).sort(byName);
  const hasActiveChildren = children.some((c) => c.is_active === 1);
  const parentName = categories.find((c) => c.id === parentId)?.name ?? null;
  const previewVisual = categoryVisual(parentName ?? (name || type));

  return (
    <PageContainer wide>
      <PageHeader
        title={isEdit ? 'Ubah Kategori' : 'Tambah Kategori'}
        backTo="/config/categories"
      />

      <div className="mx-auto w-full max-w-xl">
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-extrabold"
            style={{ background: previewVisual.soft, color: previewVisual.color }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={categoryIconPath(name || type, parentName, icon)} />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-ink">{name || 'Kategori baru'}</p>
            <p className="text-xs font-medium text-muted">{typeLabel(type)}</p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <Field label="Nama" htmlFor="name">
            <input
              id="name"
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="contoh: Makan siang"
              required
            />
          </Field>

          <Field label="Ikon" hint="Pilih ikon kategori, atau biarkan otomatis berdasarkan nama.">
            <IconPicker
              label="Ikon kategori"
              value={icon}
              onChange={setIcon}
              autoNode={<CategoryBadge name={name || type} parentName={parentName} />}
              options={CATEGORY_ICON_NAMES.map((key) => ({
                key,
                label: CATEGORY_ICON_LABEL[key],
                node: <CategoryBadge name={name || type} parentName={parentName} icon={key} />,
              }))}
            />
          </Field>

          <Field label="Jenis" hint={parentId ? 'Mengikuti jenis kategori induk.' : undefined}>
            <StyledSelect
              value={type}
              options={typeOptions}
              disabled={Boolean(parentId)}
              onChange={(nextValue) => setType(nextValue as CategoryType)}
            />
          </Field>

          <Field label="Kategori induk (opsional)">
            <StyledSelect value={parentId} options={parentSelectOptions} onChange={setParentId} />
          </Field>

          {type === 'expense' && (
            <Field
              label="Anggaran bulanan bawaan"
              htmlFor="budget-monthly"
              hint="Dipakai sebagai nilai awal saat sebuah bulan belum punya anggaran."
            >
              <input
                id="budget-monthly"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                className={`${inputClass} tabular-nums`}
                value={budgetMonthly}
                onChange={(e) => setBudgetMonthly(e.target.value)}
              />
            </Field>
          )}

          {isEdit && (
            <div className="rounded-xl border border-line bg-surface-2 px-4 py-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">Aktif</p>
                  <p className="mt-1 text-xs font-medium text-muted">
                    Kategori nonaktif tetap ada di riwayat tetapi tidak bisa dipakai untuk transaksi baru.
                  </p>
                </div>
                <ToggleSwitch checked={isActive} onChange={setIsActive} disabled={hasActiveChildren} />
              </div>
              {hasActiveChildren && (
                <p className="mt-2 text-xs font-medium text-muted">
                  Tidak bisa diubah: kategori ini masih punya sub-kategori aktif.
                </p>
              )}
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-3 pt-1 sm:flex-row-reverse">
            <Button type="submit" block disabled={saving}>
              {saving ? 'Menyimpan…' : isEdit ? 'Simpan perubahan' : 'Tambah kategori'}
            </Button>
            <Button variant="secondary" block onClick={() => navigate('/config/categories')}>
              Batal
            </Button>
          </div>
        </form>

        {isEdit && children.length > 0 && (
          <section className="mt-6" aria-label="Sub-kategori">
            <h2 className="mb-3 text-base font-extrabold text-ink">Sub-kategori</h2>
            <ul className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]">
              {children.map((child) => {
                const visual = categoryVisual(child.name);
                return (
                  <li key={child.id} className="border-b border-line last:border-b-0">
                    <Link
                      to={`/config/categories/${child.id}/edit`}
                      className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-2"
                    >
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold"
                        style={{ background: visual.soft, color: visual.color }}
                      >
                        {initial(child.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-ink">{child.name}</span>
                        {child.is_active === 0 && <span className="block text-xs font-medium text-muted">Nonaktif</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </PageContainer>
  );
}
