import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import { ChevronRightIcon } from '../../components/compactIcons';
import { LinkButton } from '../../components/Button';
import { ApiError, apiFetch } from '../../lib/api';
import type { User } from '../../lib/types';

const ROLE_LABEL: Record<string, string> = { admin: 'Admin', user: 'Pengguna', reimbursement: 'Reimbursement' };

export default function UserList() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    apiFetch<User[]>('/users?include_inactive=true')
      .then((list) => {
        if (!cancelled) setUsers(list);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat pengguna');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const sortedUsers = [...users].sort((left, right) => {
    if (left.is_active !== right.is_active) return right.is_active - left.is_active;
    if (left.role !== right.role) return left.role === 'admin' ? -1 : 1;
    return left.username.localeCompare(right.username, 'id');
  });

  return (
    <PageContainer wide>
      <PageHeader
        title="Pengguna"
        backTo="/config"
        info="Kelola akses aplikasi dan peran pengguna."
        actions={<LinkButton to="/config/users/new">Tambah pengguna</LinkButton>}
      />

      {loading && <p className="py-10 text-center text-muted">Memuat…</p>}
      {error && <p role="alert" className="py-10 text-center text-expense">{error}</p>}

      {!loading && !error && sortedUsers.length === 0 && (
        <div className="mx-auto max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center shadow-[var(--shadow-card)]">
          <h2 className="text-lg font-extrabold text-ink">Belum ada pengguna</h2>
          <p className="mt-2 text-sm text-muted">Tambahkan pengguna agar orang lain bisa masuk ke aplikasi.</p>
          <LinkButton to="/config/users/new" className="mt-5">Tambah pengguna</LinkButton>
        </div>
      )}

      {!loading && !error && sortedUsers.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {sortedUsers.map((user) => {
            const isAdmin = user.role === 'admin';
            return (
              <Link
                key={user.id}
                to={`/config/users/${user.id}/edit`}
                className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)] transition-colors hover:border-accent"
              >
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-extrabold uppercase ${isAdmin ? 'bg-brand text-white' : 'bg-surface-2 text-muted'}`}>
                  {user.username.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-bold text-ink">{user.username}</span>
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-bold text-muted">
                      {ROLE_LABEL[user.role] ?? user.role}
                    </span>
                    {user.is_active === 0 && (
                      <span className="rounded-full bg-expense-soft px-2 py-0.5 text-xs font-bold text-expense">Nonaktif</span>
                    )}
                  </div>
                  <p className="truncate text-xs font-medium text-muted">{user.email}</p>
                </div>
                <span className="flex shrink-0 text-muted"><ChevronRightIcon size={16} /></span>
              </Link>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
