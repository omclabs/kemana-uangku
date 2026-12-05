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

  const today = new Date().toLocaleDateString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
  const rowClass = 'flex items-center gap-4 border-b border-line py-1 focus-within:border-accent';
  const labelClass = 'w-24 shrink-0 text-xs font-bold uppercase tracking-wider text-muted';
  const inputClass =
    'min-h-12 w-full min-w-0 bg-transparent py-3 text-[15px] text-ink placeholder:text-muted outline-none';

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-5 py-10">
      <div className="w-full max-w-md">
        <header className="flex items-center justify-between border-b-2 border-ink pb-3">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="kemana uangku logo" className="h-8 w-8 rounded-lg" />
            <span className="text-sm font-extrabold tracking-tight text-ink">kemana uangku</span>
          </div>
          <time className="text-xs font-medium text-muted tabular-nums">{today}</time>
        </header>

        <h1 className="mt-10 text-4xl font-extrabold leading-[1.05] tracking-tight text-ink sm:text-5xl">
          catet, biar
          <br />
          nggak boncos.
        </h1>
        <p className="mt-3 text-sm text-muted">Sign in to open your ledger.</p>

        <form onSubmit={handleSubmit} className="mt-8">
          {passwordChanged && (
            <div role="status" className="mb-4 border-l-2 border-income bg-income-soft px-3 py-2.5 text-sm font-semibold text-income">
              Password updated. Sign in again with the new password.
            </div>
          )}

          <div className="border-t border-line">
            <label htmlFor="username" className={rowClass}>
              <span className={labelClass}>Username</span>
              <input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
                placeholder="your username"
                className={inputClass}
              />
            </label>
            <label htmlFor="password" className={rowClass}>
              <span className={labelClass}>Password</span>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                placeholder="••••••••"
                className={inputClass}
              />
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); setShowPassword((v) => !v); }}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:text-ink"
              >
                <EyeIcon open={showPassword} />
              </button>
            </label>
          </div>

          {error && (
            <div role="alert" className="mt-4 border-l-2 border-expense bg-expense-soft px-3 py-2.5 text-sm font-medium text-expense">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-6 min-h-12 w-full cursor-pointer rounded-lg bg-brand text-[15px] font-bold text-white transition-[opacity,transform] hover:opacity-90 active:scale-[.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Logging in…' : 'Log in'}
          </button>
        </form>
      </div>
    </main>
  );
}
