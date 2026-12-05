import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ApiError, apiFetch, clearSession, getUser } from '../lib/api';
import PageContainer from '../components/PageContainer';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import Field from '../components/Field';
import { inputClass } from '../components/fieldClass';

export default function ChangePassword() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = getUser();
  const mustRotateDefaultPassword = location.state && typeof location.state === 'object' && 'mustChangePassword' in location.state;

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError('Kata sandi minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    if (!user) {
      setError('Kamu belum masuk.');
      return;
    }

    setSaving(true);
    try {
      await apiFetch(`/users/${user.id}/change-password`, {
        method: 'POST',
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      clearSession();
      navigate('/login', {
        replace: true,
        state: { passwordChanged: true },
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengubah kata sandi');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageContainer wide>
      <PageHeader title="Ubah Kata Sandi" backTo="/config" />

      <div className="mx-auto w-full max-w-xl">
        {mustRotateDefaultPassword && (
          <div role="status" className="mb-4 rounded-xl border border-accent/30 bg-surface-2 px-4 py-3 text-sm font-semibold text-ink">
            Kata sandi admin bawaan masih aktif. Ganti sekarang agar aplikasi lebih aman.
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <Field label="Kata sandi saat ini" htmlFor="current-password">
            <input id="current-password" type="password" autoComplete="current-password" className={inputClass} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
          </Field>

          <Field label="Kata sandi baru" htmlFor="new-password" hint="Minimal 8 karakter.">
            <input id="new-password" type="password" autoComplete="new-password" className={inputClass} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={8} required />
          </Field>

          <Field label="Ulangi kata sandi baru" htmlFor="confirm-password">
            <input id="confirm-password" type="password" autoComplete="new-password" className={inputClass} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} minLength={8} required />
          </Field>

          {error && (
            <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">{error}</div>
          )}

          <div className="flex flex-col gap-3 pt-1 sm:flex-row-reverse">
            <Button type="submit" block disabled={saving}>
              {saving ? 'Menyimpan…' : 'Ubah kata sandi'}
            </Button>
            <Button variant="secondary" block onClick={() => navigate('/config')}>
              Batal
            </Button>
          </div>
        </form>
      </div>
    </PageContainer>
  );
}
