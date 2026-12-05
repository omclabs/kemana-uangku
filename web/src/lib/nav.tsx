import type { ReactElement } from 'react';
import type { Role } from './types';

type NavItem = {
  to: string;
  label: string;
  icon: ReactElement;
  roles?: Role[];
  desktopOnly?: boolean;
};

const ALL_NAV_ITEMS: NavItem[] = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: (
      <>
        <path d="M3 11l9-7 9 7" />
        <path d="M5 10v9a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v4a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-9" />
      </>
    ),
  },
  {
    to: '/transactions',
    label: 'Transactions',
    icon: (
      <>
        <path d="M7 16V4m0 0L4 7m3-3 3 3" />
        <path d="M17 8v12m0 0 3-3m-3 3-3-3" />
      </>
    ),
  },
  {
    to: '/accounts',
    label: 'Accounts',
    icon: (
      <>
        <rect x="3" y="6" width="18" height="12" rx="3" />
        <path d="M16 11h3v4h-3a2 2 0 0 1 0-4z" />
      </>
    ),
  },
  {
    to: '/config',
    label: 'Settings',
    icon: (
      <>
        <circle cx="6" cy="12" r="1.7" fill="currentColor" />
        <circle cx="12" cy="12" r="1.7" fill="currentColor" />
        <circle cx="18" cy="12" r="1.7" fill="currentColor" />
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
