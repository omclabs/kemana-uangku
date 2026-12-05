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

function loginErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return 'Username atau kata sandi salah.';
    if (err.status === 429) return 'Terlalu banyak percobaan. Coba lagi sekitar 15 menit lagi.';
    if (err.status === 400) return 'Username dan kata sandi wajib diisi dengan benar.';
    return 'Gagal masuk. Coba lagi sebentar.';
  }
  return 'Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.';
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
      setError(loginErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    'min-h-12 w-full rounded-xl border border-line bg-surface-2 px-3.5 pr-12 text-[15px] text-ink placeholder:text-muted outline-none transition-colors focus:border-accent focus:bg-surface';
  const labelClass = 'mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted';

  return (
    <main className="relative flex min-h-dvh items-center overflow-hidden bg-bg px-5 py-10 sm:px-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 top-1/2 -translate-y-1/2 select-none text-[clamp(14rem,48vw,40rem)] font-extrabold leading-none tracking-tighter text-transparent [-webkit-text-stroke:2px_var(--line)]"
      >
        Rp
      </div>

      <div className="relative mx-auto grid w-full max-w-5xl gap-10 lg:grid-cols-[1.2fr_1fr] lg:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="kemana uangku logo" className="h-9 w-9 rounded-xl" />
            <span className="text-sm font-bold tracking-tight text-ink">kemana uangku</span>
          </div>
          <h1 className="mt-8 text-[clamp(2.4rem,6vw,4.5rem)] font-extrabold leading-[1.02] tracking-tight text-ink">
            catet, biar nggak{' '}
            <span className="underline decoration-[var(--accent-2)] decoration-[6px] underline-offset-[10px]">boncos</span>.
          </h1>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-card)] sm:p-8">
          <h2 className="text-lg font-extrabold tracking-tight text-ink">Masuk dulu</h2>
          <p className="mt-1 text-sm text-muted">Lanjut catet keuanganmu.</p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {passwordChanged && (
              <div role="status" className="rounded-xl bg-income-soft px-3 py-2.5 text-sm font-semibold text-income">
                Kata sandi sudah diganti. Masuk lagi pakai yang baru.
              </div>
            )}

            <div>
              <label htmlFor="username" className={labelClass}>Username</label>
              <input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
                placeholder="username kamu"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="password" className={labelClass}>Kata sandi</label>
              <div className="relative">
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
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:text-ink"
                >
                  <EyeIcon open={showPassword} />
                </button>
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="min-h-12 w-full cursor-pointer rounded-xl bg-brand text-[15px] font-bold text-white transition-[opacity,transform] hover:opacity-90 active:scale-[.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? 'Sebentar…' : 'Masuk'}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
