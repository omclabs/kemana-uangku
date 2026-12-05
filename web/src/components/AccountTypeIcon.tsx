import type { ReactNode } from 'react';
import type { AccountType } from '../lib/types';

const PATHS: Record<AccountType, ReactNode> = {
  bank: <path d="M4 10h16M5 10l7-5 7 5M6 10v8M10 10v8M14 10v8M18 10v8M4 18h16" />,
  cash: <><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></>,
  autodebet: <path d="M3 12a9 9 0 0 1 15-6.7L21 8M3 12l3-2.7A9 9 0 0 0 21 12" />,
  credit_card: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></>,
  prepaid: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M12 10v4M10 12h4" /></>,
  savings: <path d="M12 2a7 7 0 0 1 7 7c0 4.4-7 13-7 13S5 13.4 5 9a7 7 0 0 1 7-7z" />,
  investment: <><polyline points="22 7 13.5 15.5 8.5 10.5 2 17" /><polyline points="16 7 22 7 22 13" /></>,
  loan: <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />,
};

export default function AccountTypeIcon({ type, size = 16 }: { type: AccountType; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[type]}
    </svg>
  );
}
