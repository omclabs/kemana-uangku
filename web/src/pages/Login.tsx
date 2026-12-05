import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ApiError, apiFetch, setSession } from '../lib/api';
import type { SessionUser } from '../lib/types';
import { EyeIcon } from '../components/compactIcons';

interface LoginResponse {
  token: string;
  must_change_password: boolean;
  user: SessionUser;
}

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const passwordChanged = location.state && typeof location.state === 'object' && 'passwordChanged' in location.state;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setSession(res.token, res.user);
      navigate(res.must_change_password ? '/config/change-password' : '/dashboard', {
        replace: true,
        state: res.must_change_password ? { mustChangePassword: true } : undefined,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    'w-full rounded-[14px] border border-line bg-surface-2 py-3 pl-11 text-[15px] text-ink placeholder:text-muted outline-none transition-colors focus:border-accent focus:bg-surface';

  return (
    <div className="flex min-h-dvh bg-bg lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-2 via-brand to-accent-2 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-20 h-[28rem] w-[28rem] rounded-full bg-sky-300/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <img src="/icon.svg" alt="" className="h-11 w-11 rounded-2xl bg-white p-1.5" />
          <div className="leading-none">
            <div className="text-xs font-medium uppercase tracking-[0.22em] text-white/80">kemana</div>
            <div className="text-2xl font-extrabold tracking-tight">uangku</div>
          </div>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">catet, biar nggak boncos.</h2>
          <p className="mt-4 text-base text-white/85">
            Track every account, transaction and budget in one calm place.
          </p>
        </div>
        <p className="relative text-sm text-white/70">Personal finance tracker</p>
      </aside>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex flex-col items-center text-center lg:hidden">
            <img src="/icon.svg" alt="kemana uangku logo" className="h-16 w-16 rounded-2xl bg-surface p-2 shadow-[var(--shadow-card)]" />
            <div className="mt-4 leading-none">
              <div className="text-xs font-medium uppercase tracking-[0.22em] text-muted">kemana</div>
              <div className="text-3xl font-extrabold tracking-tight text-ink">uangku</div>
            </div>
            <p className="mt-2 text-sm text-muted">catet, biar nggak boncos</p>
          </div>

          <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-[var(--shadow-card)] sm:p-8">
            <h1 className="text-xl font-extrabold tracking-tight text-ink">Welcome back</h1>
            <p className="mt-1 text-sm text-muted">Sign in to your account</p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {passwordChanged && (
                <div role="status" className="rounded-xl border border-income/30 bg-income-soft px-3 py-2.5 text-sm font-semibold text-income">
                  Password updated. Sign in again with the new password.
                </div>
              )}

              <div>
                <label htmlFor="username" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">
                  Username
                </label>
                <div className="relative">
                  <svg className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
                  </svg>
                  <input
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    required
                    placeholder="Enter your username"
                    className={`${inputClass} pr-4`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">
                  Password
                </label>
                <div className="relative">
                  <svg className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                    placeholder="••••••••"
                    className={`${inputClass} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-xl text-muted transition-colors hover:text-ink"
                  >
                    <EyeIcon open={showPassword} />
                  </button>
                </div>
              </div>

              {error && (
                <div role="alert" className="rounded-xl border border-expense/30 bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="min-h-12 w-full cursor-pointer rounded-[14px] bg-gradient-to-br from-brand to-brand-2 text-[15px] font-extrabold text-white shadow-[0_10px_24px_-10px_var(--brand)] transition-[opacity,transform] active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? 'Logging in…' : 'Log in'}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
