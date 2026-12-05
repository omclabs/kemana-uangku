import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ApiError, apiFetch, clearSession, getUser } from '../lib/api';
import PageContainer from '../components/PageContainer';
import FieldRow from '../components/FieldRow';
import { ChevronLeftIcon, LockIcon } from '../components/compactIcons';
import Button from '../components/Button';

function ShieldIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>;
}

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
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!user) {
      setError('Not logged in.');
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
      setError(err instanceof ApiError ? err.message : 'Failed to update password');
    } finally {
      setSaving(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', background: 'none', border: 'none', padding: 0,
    fontSize: 14, fontWeight: 600, color: 'var(--ink)', fontFamily: 'inherit',
    outline: 'none',
  };

  return (
    <PageContainer>
      {/* ── Back + title ─────────────────────────────────────────── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        marginBottom: 22,
        position: 'sticky',
        top: 0,
        zIndex: 15,
        padding: '10px 0 12px',
        background: 'color-mix(in srgb, var(--bg) 84%, transparent)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        borderBottom: '1px solid color-mix(in srgb, var(--line) 75%, transparent)',
      }}>
        <button type="button" onClick={() => navigate('/config')} style={{
          width: 38, height: 38, borderRadius: 12, flexShrink: 0,
          border: '1px solid var(--line)', background: 'var(--surface)',
          color: 'var(--muted)', display: 'flex', alignItems: 'center',
          justifyContent: 'center', cursor: 'pointer',
        }}>
          <ChevronLeftIcon size={20} />
        </button>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--ink)' }}>
          Change Password
        </h1>
      </div>

      <form onSubmit={handleSubmit}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <FieldRow icon={<LockIcon />} label="Current" labelWidth={80}>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              style={inputStyle}
            />
          </FieldRow>

          <FieldRow icon={<LockIcon />} label="New" labelWidth={80}>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
              required
              style={inputStyle}
            />
          </FieldRow>

          <FieldRow icon={<ShieldIcon />} label="Confirm" labelWidth={80}>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={8}
              required
              style={inputStyle}
            />
          </FieldRow>

          {error && (
            <div style={{
              padding: '10px 14px', background: 'var(--expense-soft)',
              border: '1px solid color-mix(in srgb, var(--expense) 25%, transparent)',
              borderRadius: 12, fontSize: 13, color: 'var(--expense)', fontWeight: 500,
            }}>
              {error}
            </div>
          )}
          {mustRotateDefaultPassword && (
            <div style={{
              padding: '10px 14px',
              background: 'color-mix(in srgb, var(--accent) 12%, var(--surface))',
              border: '1px solid color-mix(in srgb, var(--accent) 28%, transparent)',
              borderRadius: 12,
              fontSize: 13,
              color: 'var(--ink)',
              fontWeight: 600,
            }}>
              Default admin password is still active. Change it now to harden the app.
            </div>
          )}

          <div className="flex flex-col gap-3 pt-1 sm:flex-row-reverse">
            <Button type="submit" block disabled={saving}>
              {saving ? 'Menyimpan…' : 'Ubah kata sandi'}
            </Button>
            <Button variant="secondary" block onClick={() => navigate('/config')}>
              Batal
            </Button>
          </div>
        </div>
      </form>
    </PageContainer>
  );
}
