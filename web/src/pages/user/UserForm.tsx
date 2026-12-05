import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import StyledSelect from '../../components/StyledSelect';
import ToggleSwitch from '../../components/ToggleSwitch';
import Button from '../../components/Button';
import Field from '../../components/Field';
import { inputClass } from '../../components/fieldClass';
import { ApiError, apiFetch, getUser, setStoredUser } from '../../lib/api';
import type { Account, Role, User, UserInput } from '../../lib/types';

const roleOptions = [
  { value: 'admin', label: 'Admin', hint: 'Bisa mengelola pengguna dan semua data aplikasi' },
  { value: 'user', label: 'Pengguna', hint: 'Bisa memakai aplikasi tetapi tidak bisa mengelola pengguna' },
  { value: 'reimbursement', label: 'Reimbursement', hint: 'Terbatas ke dashboard, transaksi, kata sandi, dan keluar' },
];

export default function UserForm() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('user');
  const [password, setPassword] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [creditCards, setCreditCards] = useState<Account[]>([]);
  const [assignedAccountIds, setAssignedAccountIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [user, cards] = await Promise.all([
          id ? apiFetch<User>(`/users/${id}`) : Promise.resolve(null),
          apiFetch<Account[]>('/accounts?type=credit_card&include_inactive=true'),
        ]);
        if (cancelled) return;
        setCreditCards(cards);
        if (user) {
          setUsername(user.username);
          setEmail(user.email);
          setRole(user.role);
          setIsActive(user.is_active === 1);
          setAssignedAccountIds(user.assigned_account_ids ?? []);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat pengguna');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);

    const body: UserInput = {
      username,
      email,
      role,
      assigned_account_ids: role === 'reimbursement' ? assignedAccountIds : [],
      is_active: isActive,
    };

    if (password.trim()) {
      body.password = password.trim();
    }

    try {
      if (isEdit) {
        await apiFetch(`/users/${id}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });

        const currentUser = getUser();
        if (currentUser && currentUser.id === id) {
          setStoredUser({
            ...currentUser,
            username,
            role,
            assigned_account_ids: role === 'reimbursement' ? assignedAccountIds : [],
          });
        }
      } else {
        const createBody: UserInput & { password: string } = {
          username,
          email,
          role,
          assigned_account_ids: role === 'reimbursement' ? assignedAccountIds : [],
          password: password.trim(),
        };
        await apiFetch('/users', {
          method: 'POST',
          body: JSON.stringify(createBody),
        });
      }
      navigate('/config/users');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan pengguna');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="p-10 text-center text-muted">Memuat…</p>;
  }

  const visibleCreditCards = creditCards.filter((account) => account.is_active === 1);

  return (
    <PageContainer wide>
      <PageHeader
        title={isEdit ? 'Ubah Pengguna' : 'Tambah Pengguna'}
        backTo="/config/users"
        info={isEdit ? 'Ubah akses dan peran pengguna.' : 'Buat pengguna aplikasi baru.'}
      />

      <div className="mx-auto w-full max-w-xl">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <Field label="Username" htmlFor="username">
            <input id="username" className={inputClass} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" required />
          </Field>

          <Field label="Email" htmlFor="email">
            <input id="email" type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required />
          </Field>

          <Field label="Peran">
            <StyledSelect value={role} options={roleOptions} onChange={(value) => setRole(value as Role)} />
          </Field>

          {role === 'reimbursement' && (
            <Field label="Kartu kredit yang ditugaskan" hint="Kartu ini menentukan satu-satunya akun yang bisa diakses pengguna.">
              <div className="flex flex-col gap-2">
                {visibleCreditCards.map((account) => {
                  const checked = assignedAccountIds.includes(account.id);
                  return (
                    <label
                      key={account.id}
                      className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-4 py-2.5 transition-colors ${
                        checked ? 'border-accent bg-surface-2' : 'border-line bg-surface hover:border-accent'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="h-5 w-5 shrink-0 accent-[var(--brand)]"
                        checked={checked}
                        onChange={(event) => {
                          setAssignedAccountIds((current) => (
                            event.target.checked
                              ? [...current, account.id]
                              : current.filter((value) => value !== account.id)
                          ));
                        }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-ink">{account.name}</span>
                        <span className="block text-xs font-medium text-muted">Tanggal tagihan {account.billing_date ?? '-'}</span>
                      </span>
                    </label>
                  );
                })}
                {visibleCreditCards.length === 0 && (
                  <p className="text-sm text-muted">Belum ada akun kartu kredit aktif.</p>
                )}
              </div>
            </Field>
          )}

          <Field
            label={isEdit ? 'Kata sandi baru' : 'Kata sandi'}
            htmlFor="user-password"
            hint={isEdit ? 'Kosongkan jika tidak ingin mengubah kata sandi.' : 'Minimal 8 karakter.'}
          >
            <input
              id="user-password"
              type="password"
              autoComplete="new-password"
              className={inputClass}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required={!isEdit}
              minLength={8}
            />
          </Field>

          {isEdit && (
            <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-surface-2 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">Aktif</p>
                <p className="mt-1 text-xs font-medium text-muted">Pengguna nonaktif tidak bisa masuk ke aplikasi.</p>
              </div>
              <ToggleSwitch checked={isActive} onChange={setIsActive} />
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">{error}</div>
          )}

          <div className="flex flex-col gap-3 pt-1 sm:flex-row-reverse">
            <Button type="submit" block disabled={saving}>
              {saving ? 'Menyimpan…' : isEdit ? 'Simpan perubahan' : 'Tambah pengguna'}
            </Button>
            <Button variant="secondary" block onClick={() => navigate('/config/users')}>
              Batal
            </Button>
          </div>
        </form>
      </div>
    </PageContainer>
  );
}
