import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, apiFetch, getUser, logout } from '../lib/api';
import type { Config as ConfigType } from '../lib/types';
import { WEB_BUILD } from '../lib/version';
import PageContainer from '../components/PageContainer';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import Field from '../components/Field';
import { inputClass } from '../components/fieldClass';
import { BellIcon, ChevronRightIcon, LockIcon, LogoutIcon, TagIcon, WalletIcon } from '../components/compactIcons';

const svgProps = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

function BudgetIcon() {
  return <svg {...svgProps}><path d="M21.21 15.89A10 10 0 1 1 8 2.83" /><path d="M22 12A10 10 0 0 0 12 2v10z" /></svg>;
}
function UserIcon() {
  return <svg {...svgProps}><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" /></svg>;
}
function TrashIcon() {
  return <svg {...svgProps}><path d="M3 6h18" /><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /></svg>;
}
function UploadIcon() {
  return <svg {...svgProps}><path d="M12 16V4" /><path d="M6 10l6-6 6 6" /><path d="M4 20h16" /></svg>;
}
function DownloadIcon() {
  return <svg {...svgProps}><path d="M12 4v12" /><path d="M6 10l6 6 6-6" /><path d="M4 20h16" /></svg>;
}
function downloadCsvTemplate() {
  const csv = 'amount,description\n45000,Lunch at warteg\n';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'transactions-import-template.csv';
  link.click();
  URL.revokeObjectURL(url);
}

const ROLE_LABEL: Record<string, string> = { admin: 'Admin', user: 'Pengguna', reimbursement: 'Reimbursement' };

type MenuRowProps = {
  icon: ReactNode;
  title: string;
  subtitle: string;
  to?: string;
  onClick?: () => void;
  danger?: boolean;
};

/** Settings list entry: a link when `to` is set, otherwise a button. */
function MenuRow({ icon, title, subtitle, to, onClick, danger = false }: MenuRowProps) {
  const cls = `flex min-h-16 w-full items-center gap-3 rounded-2xl border p-4 text-left shadow-[var(--shadow-card)] transition-colors hover:border-accent ${
    danger ? 'border-expense/30 bg-expense-soft' : 'border-line bg-surface'
  }`;
  const body = (
    <>
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${danger ? 'bg-surface text-expense' : 'bg-surface-2 text-accent'}`}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-ink">{title}</span>
        <span className="block truncate text-xs font-medium text-muted">{subtitle}</span>
      </span>
      <span className="flex shrink-0 text-muted"><ChevronRightIcon size={16} strokeWidth={2} /></span>
    </>
  );
  return to ? (
    <Link to={to} className={cls}>{body}</Link>
  ) : (
    <button type="button" onClick={onClick} className={`${cls} cursor-pointer`}>{body}</button>
  );
}

function Section({ title, danger = false, children }: { title: string; danger?: boolean; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className={`mb-3 text-xs font-bold uppercase tracking-wider ${danger ? 'text-expense' : 'text-muted'}`}>{title}</h2>
      <div className="grid gap-3 md:grid-cols-2">{children}</div>
    </section>
  );
}

export default function Config() {
  const navigate = useNavigate();
  const user = getUser();
  const isReimbursement = user?.role === 'reimbursement';
  const [currency, setCurrency] = useState('');
  const [timezone, setTimezone] = useState('');
  const [version, setVersion] = useState('');
  const [apiBuildVersion, setApiBuildVersion] = useState('dev');
  const [apiCommitSha, setApiCommitSha] = useState('dev');
  const [apiDeployedAt, setApiDeployedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearValue, setClearValue] = useState('');
  const [clearPassword, setClearPassword] = useState('');
  const [clearError, setClearError] = useState<string | null>(null);
  const [clearMessage, setClearMessage] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiFetch<ConfigType>('/config')
      .then((config) => {
        if (cancelled) return;
        setCurrency(config.currency);
        setTimezone(config.default_timezone);
        setVersion(config.version);
        setApiBuildVersion(config.api_build?.version ?? 'dev');
        setApiCommitSha(config.api_build?.commit_sha ?? 'dev');
        setApiDeployedAt(config.api_build?.deployed_at ?? null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat pengaturan');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function handleClearData() {
    if (clearValue.trim().toLowerCase() !== 'confirm') {
      setClearError('Ketik confirm untuk melanjutkan.');
      return;
    }
    if (!clearPassword) {
      setClearError('Masukkan kata sandi saat ini untuk melanjutkan.');
      return;
    }

    setClearing(true);
    setClearError(null);

    try {
      const result = await apiFetch<{
        ok: boolean;
        cleared: { transactions: number; budgets: number; monthly_balances: number; accounts: number };
      }>('/config/clear-data', {
        method: 'POST',
        body: JSON.stringify({
          confirmation: 'CLEAR ALL DATA',
          current_password: clearPassword,
        }),
      });

      if (result.ok) {
        setClearMessage(
          `Data dihapus: ${result.cleared.transactions} transaksi, ${result.cleared.budgets} anggaran, ${result.cleared.monthly_balances} ringkasan bulanan, ${result.cleared.accounts} akun.`
        );
        setClearOpen(false);
        setClearValue('');
        setClearPassword('');
      }
    } catch (err) {
      setClearError(err instanceof ApiError ? err.message : 'Gagal menghapus data');
    } finally {
      setClearing(false);
    }
  }

  return (
    <PageContainer wide>
      <PageHeader title="Pengaturan" info="Pengaturan aplikasi, akses, dan sesi." />

      {error && <p role="alert" className="mb-4 text-sm font-medium text-expense">{error}</p>}
      {clearMessage && (
        <p role="status" className="mb-4 rounded-xl bg-income-soft px-4 py-3 text-sm font-semibold text-income">{clearMessage}</p>
      )}

      {loading ? (
        <p className="py-10 text-center text-muted">Memuat…</p>
      ) : (
        <div className="flex flex-col gap-8">
          {user && (
            <div className="flex items-center gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)]">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand text-xl font-extrabold uppercase text-white">
                {user.username.slice(0, 1)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-lg font-extrabold text-ink">{user.username}</p>
                <span className="mt-1 inline-block rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-bold text-muted">
                  {ROLE_LABEL[user.role] ?? user.role}
                </span>
              </div>
            </div>
          )}

          {!isReimbursement && (
            <Section title="Preferensi">
              <MenuRow to="/config/preferences" icon={<WalletIcon size={20} />} title="Pengaturan umum" subtitle={`${currency} · ${timezone}`} />
              {user?.role === 'admin' && (
                <MenuRow to="/config/balance-check" icon={<WalletIcon size={20} />} title="Periksa saldo" subtitle="Cocokkan saldo akun dengan transaksinya" />
              )}
              <MenuRow to="/config/change-password" icon={<LockIcon size={20} />} title="Ubah kata sandi" subtitle="Perbarui kredensial login kamu" />
            </Section>
          )}

          {!isReimbursement && (
            <Section title="Data & perencanaan">
              <MenuRow to="/config/categories" icon={<TagIcon size={20} />} title="Kategori" subtitle="Kelola kategori pemasukan dan pengeluaran" />
              <MenuRow to="/config/budgets" icon={<BudgetIcon />} title="Anggaran" subtitle="Atur target anggaran per bulan" />
              <MenuRow to="/config/tracked-items" icon={<BellIcon />} title="Barang pantau" subtitle="Kelola perkiraan stok dan peringatan" />
            </Section>
          )}

          {!isReimbursement && (
            <Section title="Impor">
              <MenuRow to="/transactions/import-csv" icon={<UploadIcon />} title="Impor transaksi (CSV)" subtitle="Impor banyak pengeluaran dari file CSV" />
              <MenuRow onClick={downloadCsvTemplate} icon={<DownloadIcon />} title="Unduh template CSV" subtitle="Template kosong untuk impor massal" />
            </Section>
          )}

          {user?.role === 'admin' && (
            <Section title="Admin">
              <MenuRow to="/config/users" icon={<UserIcon />} title="Pengguna" subtitle="Kelola akses dan peran pengguna" />
            </Section>
          )}

          {user?.role === 'admin' && (
            <Section title="Zona berbahaya" danger>
              <MenuRow
                danger
                icon={<TrashIcon />}
                title="Hapus data"
                subtitle="Hapus transaksi, anggaran, ringkasan bulanan, dan akun"
                onClick={() => {
                  setClearMessage(null);
                  setClearError(null);
                  setClearValue('');
                  setClearPassword('');
                  setClearOpen(true);
                }}
              />
            </Section>
          )}

          <Section title="Sesi">
            <MenuRow onClick={() => logout(navigate)} icon={<LogoutIcon />} title="Keluar" subtitle="Akhiri sesi di perangkat ini" />
          </Section>

          <div className="space-y-0.5 text-xs font-medium text-muted">
            <p>Versi skema: {version}</p>
            <p>
              Build web: {WEB_BUILD.version} ({WEB_BUILD.commitSha})
              {WEB_BUILD.builtAt ? ` · ${WEB_BUILD.builtAt}` : ''}
            </p>
            <p>
              Build API: {apiBuildVersion} ({apiCommitSha})
              {apiDeployedAt ? ` · ${apiDeployedAt}` : ''}
            </p>
          </div>
        </div>
      )}

      {clearOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hapus data"
          className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-4"
          onClick={() => { if (!clearing) setClearOpen(false); }}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-lg font-extrabold text-ink">Hapus data</h2>
            <p className="mt-2 text-sm text-muted">
              Ini menghapus semua transaksi, anggaran, ringkasan bulanan, dan setiap akun. Tindakan ini tidak bisa dibatalkan dari aplikasi.
            </p>

            <div className="mt-5 space-y-4">
              <Field label="Ketik confirm untuk melanjutkan" htmlFor="clear-confirm">
                <input
                  id="clear-confirm"
                  className={inputClass}
                  value={clearValue}
                  onChange={(event) => {
                    setClearValue(event.target.value);
                    if (clearError) setClearError(null);
                  }}
                  placeholder="confirm"
                  autoFocus
                />
              </Field>
              <Field label="Kata sandi saat ini" htmlFor="clear-password">
                <input
                  id="clear-password"
                  type="password"
                  className={inputClass}
                  value={clearPassword}
                  onChange={(event) => {
                    setClearPassword(event.target.value);
                    if (clearError) setClearError(null);
                  }}
                  autoComplete="current-password"
                />
              </Field>
            </div>

            {clearError && (
              <p role="alert" className="mt-3 text-sm font-medium text-expense">{clearError}</p>
            )}

            <div className="mt-6 flex gap-3">
              <Button
                variant="secondary"
                block
                onClick={() => {
                  if (clearing) return;
                  setClearOpen(false);
                  setClearValue('');
                  setClearPassword('');
                  setClearError(null);
                }}
              >
                Batal
              </Button>
              <Button variant="danger" block disabled={clearing} onClick={handleClearData}>
                {clearing ? 'Menghapus…' : 'Hapus data'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
