import type { ReactNode } from 'react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import StyledSelect from '../../components/StyledSelect';
import ToggleSwitch from '../../components/ToggleSwitch';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import Button from '../../components/Button';
import Field from '../../components/Field';
import { inputClass } from '../../components/fieldClass';
import { ApiError, apiFetch } from '../../lib/api';
import AccountTypeIcon from '../../components/AccountTypeIcon';
import AccountBadge from '../../components/AccountBadge';
import IconPicker from '../../components/IconPicker';
import { BRAND_PRESETS, GENERIC_PRESETS } from '../../lib/accountIcons';
import { ACCOUNT_TYPE_LABEL } from '../../lib/accountGroups';
import { ACCOUNT_TYPES, type Account, type AccountInput, type AccountType } from '../../lib/types';

function formatNumberInput(raw: string): string {
  if (raw === '' || raw === '-') return raw;
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [intPart, decPart] = unsigned.split('.');
  const cleanInt = (intPart || '0').replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '') || '0';
  const grouped  = cleanInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const display  = decPart !== undefined ? `${grouped},${decPart.replace(/[^0-9]/g, '')}` : grouped;
  return negative ? `-${display}` : display;
}

function unformatNumberInput(display: string): string {
  if (display === '' || display === '-') return display;
  const negative = display.startsWith('-');
  const unsigned = negative ? display.slice(1) : display;
  const [intPart, decPart] = unsigned.split(',');
  const cleanInt = intPart.replace(/[^0-9]/g, '');
  const raw = decPart !== undefined ? `${cleanInt}.${decPart.replace(/[^0-9]/g, '')}` : cleanInt;
  return negative ? `-${raw}` : raw;
}

function ToggleRow({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3.5 last:border-b-0">
      <div className="min-w-0">
        <p className="text-sm font-bold text-ink">{title}</p>
        {hint && <p className="mt-0.5 text-xs font-medium text-muted">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function RpInput({ id, value, onChange, required = true }: { id: string; value: string; onChange: (raw: string) => void; required?: boolean }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-muted">Rp</span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        className={`${inputClass} pl-10 tabular-nums`}
        value={formatNumberInput(value)}
        onChange={(e) => onChange(unformatNumberInput(e.target.value))}
        required={required}
      />
    </div>
  );
}

export default function AccountForm() {
  const { id }   = useParams<{ id: string }>();
  const isEdit   = Boolean(id);
  const navigate = useNavigate();

  const [name,           setName]           = useState('');
  const [type,           setType]           = useState<AccountType>('bank');
  const [balance,        setBalance]        = useState('0');
  const [loadedBalance,  setLoadedBalance]  = useState('0');
  const [parentId,       setParentId]       = useState('');
  const [includeInTotal, setIncludeInTotal] = useState(true);
  const [countTransferAsExpense, setCountTransferAsExpense] = useState(false);
  const [isActive,       setIsActive]       = useState(true);
  const [visible,        setVisible]        = useState(true);
  const [creditLimit,    setCreditLimit]    = useState('');
  const [billingDate,    setBillingDate]    = useState('');
  const [icon,           setIcon]           = useState<string | null>(null);
  const [accounts,       setAccounts]       = useState<Account[]>([]);
  const [loading,        setLoading]        = useState(true);
  const [saving,         setSaving]         = useState(false);
  const [error,          setError]          = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const list = await apiFetch<Account[]>('/accounts?include_inactive=true');
        if (cancelled) return;
        setAccounts(list);
        if (id) {
          const acct = await apiFetch<Account>(`/accounts/${id}`);
          if (cancelled) return;
          setName(acct.name);
          setType(acct.type);
          setBalance(String(acct.balance));
          setLoadedBalance(String(acct.balance));
          setParentId(acct.parent_id ?? '');
          setIncludeInTotal(acct.include_in_total === 1);
          setCountTransferAsExpense(acct.count_transfer_as_expense === 1);
          setIsActive(acct.is_active === 1);
          setVisible(acct.visible === 1);
          setCreditLimit(acct.credit_limit !== null ? String(acct.credit_limit) : '');
          setBillingDate(acct.billing_date !== null ? String(acct.billing_date) : '');
          setIcon(acct.icon ?? null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat akun');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [id]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const body: AccountInput = {
      name, type,
      // On edit, send the balance only when it was changed, with the value the form was loaded with.
      // Otherwise saving a name or icon would overwrite the balance with an outdated number.
      ...(!isEdit ? { balance: Number(balance) } : Number(balance) !== Number(loadedBalance) ? { balance: Number(balance), balance_before: Number(loadedBalance) } : {}),
      parent_id:       parentId || null,
      include_in_total: includeInTotal,
      count_transfer_as_expense: countTransferAsExpense,
      is_active:        isActive,
      visible,
      icon,
      credit_limit:     type === 'credit_card' ? Number(creditLimit) : null,
      billing_date:     type === 'credit_card' ? Number(billingDate) : null,
    };
    try {
      if (isEdit) {
        await apiFetch(`/accounts/${id}`, { method: 'PUT',  body: JSON.stringify(body) });
      } else {
        await apiFetch('/accounts',        { method: 'POST', body: JSON.stringify(body) });
      }
      navigate('/accounts');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan akun');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="p-10 text-center text-muted">Memuat…</p>;

  const byName = (left: Account, right: Account) => left.name.localeCompare(right.name, 'id', { sensitivity: 'base' });
  const topLevelAccounts = accounts.filter(
    (a) => a.parent_id === null && a.id !== id && a.is_active === 1,
  ).sort(byName);
  const parentOptions = topLevelAccounts.filter((a) => a.type === type).sort(byName);
  const parentSelectOptions = [
    { value: '', label: 'Tanpa induk (akun utama)', hint: 'Buat sebagai akun utama' },
    ...parentOptions.map((account) => ({
      value: account.id,
      label: account.name,
      hint: ACCOUNT_TYPE_LABEL[account.type],
    })),
  ];
  const children = accounts.filter((a) => a.parent_id === id).sort(byName);
  const hasActiveKids = children.some((c) => c.is_active === 1);

  return (
    <PageContainer wide>
      <PageHeader title={isEdit ? 'Ubah Akun' : 'Tambah Akun'} backTo="/accounts" />

      <div className="mx-auto w-full max-w-xl">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <Field label="Jenis akun" hint={parentId ? 'Mengikuti jenis akun induk.' : undefined}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Jenis akun">
              {ACCOUNT_TYPES.map((t) => {
                const active = type === t;
                const disabled = Boolean(parentId) && t !== type;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={active}
                    disabled={disabled}
                    onClick={() => { if (!parentId) setType(t); }}
                    className={`flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      active ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-muted hover:border-accent hover:text-ink'
                    } ${disabled ? '' : 'cursor-pointer'}`}
                  >
                    <AccountTypeIcon type={t} size={20} />
                    <span className="text-center leading-tight">{ACCOUNT_TYPE_LABEL[t]}</span>
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Nama akun" htmlFor="name">
            <input id="name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="contoh: BCA Tabungan" required />
          </Field>

          <Field label="Ikon" hint="Pilih ikon akun, atau biarkan otomatis berdasarkan nama.">
            <IconPicker
              label="Ikon akun"
              value={icon}
              onChange={setIcon}
              autoNode={<AccountBadge name={name} type={type} />}
              options={[
                ...BRAND_PRESETS.map((p) => ({ key: p.key, label: p.label, node: <AccountBadge name="" type={type} icon={p.key} /> })),
                ...GENERIC_PRESETS.map((p) => ({ key: p.key, label: p.label, node: <AccountBadge name="" type={type} icon={p.key} /> })),
              ]}
            />
          </Field>

          <Field
            label="Saldo"
            htmlFor="balance"
            hint={(type === 'credit_card' || type === 'loan') ? 'Pakai angka negatif untuk jumlah yang terutang.' : undefined}
          >
            <RpInput id="balance" value={balance} onChange={setBalance} />
          </Field>

          <Field label="Akun induk (opsional)">
            {parentOptions.length === 0 ? (
              <div className="rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm text-muted">
                Belum ada akun {ACCOUNT_TYPE_LABEL[type].toLowerCase()} yang bisa jadi induk.
              </div>
            ) : (
              <StyledSelect
                value={parentId}
                options={parentSelectOptions}
                onChange={(nextValue) => {
                  setParentId(nextValue);
                  if (nextValue) {
                    const parent = accounts.find((a) => a.id === nextValue);
                    if (parent) setType(parent.type);
                  }
                }}
              />
            )}
          </Field>

          {type === 'credit_card' && (
            <div className="space-y-5 rounded-2xl border border-line bg-surface-2 p-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted">Detail kartu kredit</h2>
              <Field label="Limit kredit" htmlFor="creditLimit">
                <RpInput id="creditLimit" value={creditLimit} onChange={setCreditLimit} />
              </Field>
              <Field label="Tanggal tagihan" htmlFor="billingDate" hint="Tanggal dalam sebulan (1–28).">
                <input
                  id="billingDate"
                  type="number"
                  min="1"
                  max="28"
                  inputMode="numeric"
                  className={`${inputClass} tabular-nums`}
                  value={billingDate}
                  onChange={(e) => setBillingDate(e.target.value)}
                  required
                />
              </Field>
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-line bg-surface-2">
            <ToggleRow title="Hitung dalam kekayaan bersih" hint="Ikut dihitung dalam total saldo">
              <ToggleSwitch checked={includeInTotal} onChange={setIncludeInTotal} />
            </ToggleRow>
            <ToggleRow title="Terlihat" hint="Tampilkan akun ini saat memilih akun untuk transaksi">
              <ToggleSwitch checked={visible} onChange={setVisible} />
            </ToggleRow>
            {(type === 'credit_card' || type === 'loan') && (
              <ToggleRow title="Hitung pembayaran sebagai pengeluaran" hint="Transfer ke akun ini dihitung sebagai pengeluaran di total (mis. cicilan pinjaman)">
                <ToggleSwitch checked={countTransferAsExpense} onChange={setCountTransferAsExpense} />
              </ToggleRow>
            )}
            {isEdit && (
              <ToggleRow title="Aktif" hint={hasActiveKids ? 'Tidak bisa dinonaktifkan: masih punya sub-akun aktif' : undefined}>
                <ToggleSwitch checked={isActive} onChange={setIsActive} disabled={hasActiveKids} />
              </ToggleRow>
            )}
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">{error}</div>
          )}

          <div className="flex flex-col gap-3 pt-1 sm:flex-row-reverse">
            <Button type="submit" block disabled={saving}>
              {saving ? 'Menyimpan…' : isEdit ? 'Simpan perubahan' : 'Tambah akun'}
            </Button>
            <Button variant="secondary" block onClick={() => navigate('/accounts')}>
              Batal
            </Button>
          </div>
        </form>
      </div>
    </PageContainer>
  );
}
