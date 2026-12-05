import type { ReactElement } from 'react';
import type { Role } from './types';

export type NavGroup = 'utama' | 'atur';

type NavItem = {
  to: string;
  label: string;
  /** Shorter or different label for the phone bottom bar. */
  mobileLabel?: string;
  icon: ReactElement;
  group: NavGroup;
  roles?: Role[];
  /** Shown in the sidebar only; the phone bottom bar keeps four tabs. */
  desktopOnly?: boolean;
  /** Match the path exactly, so /config does not light up on /config/budgets. */
  end?: boolean;
};

export const NAV_GROUP_LABEL: Record<NavGroup, string> = {
  utama: 'Utama',
  atur: 'Atur',
};

const ALL_NAV_ITEMS: NavItem[] = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    group: 'utama',
    icon: (
      <>
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </>
    ),
  },
  {
    to: '/transactions',
    label: 'Transaksi',
    group: 'utama',
    icon: (
      <>
        <path d="M8 3 4 7l4 4" />
        <path d="M4 7h16" />
        <path d="m16 21 4-4-4-4" />
        <path d="M20 17H4" />
      </>
    ),
  },
  {
    to: '/accounts',
    label: 'Akun',
    group: 'utama',
    icon: (
      <>
        <rect x="3" y="6" width="18" height="12" rx="3" />
        <path d="M16 11h3v4h-3a2 2 0 0 1 0-4z" />
      </>
    ),
  },
  {
    to: '/config/budgets',
    label: 'Anggaran',
    group: 'atur',
    roles: ['admin', 'user'],
    desktopOnly: true,
    icon: (
      <>
        <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
        <path d="M22 12A10 10 0 0 0 12 2v10z" />
      </>
    ),
  },
  {
    to: '/config/categories',
    label: 'Kategori',
    group: 'atur',
    roles: ['admin', 'user'],
    desktopOnly: true,
    icon: (
      <>
        <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" />
        <circle cx="7.5" cy="7.5" r=".6" fill="currentColor" />
      </>
    ),
  },
  {
    to: '/config/tracked-items',
    label: 'Barang Pantau',
    group: 'atur',
    roles: ['admin', 'user'],
    desktopOnly: true,
    icon: (
      <>
        <path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" />
        <path d="M12 22V12" />
        <path d="m3.3 7 8.7 5 8.7-5" />
      </>
    ),
  },
  {
    to: '/config',
    label: 'Pengaturan',
    mobileLabel: 'Lainnya',
    group: 'atur',
    end: true,
    icon: (
      <>
        <path d="M21 4h-7" />
        <path d="M10 4H3" />
        <path d="M21 12h-9" />
        <path d="M8 12H3" />
        <path d="M21 20h-5" />
        <path d="M12 20H3" />
        <path d="M14 2v4" />
        <path d="M8 10v4" />
        <path d="M16 18v4" />
      </>
    ),
  },
];

export function navItemsForRole(role: Role | undefined, options: { desktopOnly?: boolean } = {}) {
  return ALL_NAV_ITEMS.filter((item) => {
    if (item.roles && !item.roles.includes(role as Role)) return false;
    if (item.desktopOnly && !options.desktopOnly) return false;
    return true;
  });
}

export function groupedNavForRole(role: Role | undefined) {
  const items = navItemsForRole(role, { desktopOnly: true });
  return (['utama', 'atur'] as NavGroup[])
    .map((group) => ({ group, label: NAV_GROUP_LABEL[group], items: items.filter((i) => i.group === group) }))
    .filter((g) => g.items.length > 0);
}
