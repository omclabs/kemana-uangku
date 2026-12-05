import AccountTypeIcon from './AccountTypeIcon';
import { accountBrand, brandByKey, genericByKey } from '../lib/accountIcons';
import type { AccountType } from '../lib/types';

const BOX = 'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg';

// Small square mark for an account. Order: the icon picked on the account,
// then a brand matched on the name, then the account-type icon.
export default function AccountBadge({ name, type, icon, size = 16 }: { name: string; type: AccountType; icon?: string | null; size?: number }) {
  const brand = brandByKey(icon) ?? accountBrand(name);
  const picked = brandByKey(icon) ? null : genericByKey(icon);
  if (!picked && brand) {
    return (
      <span
        aria-hidden="true"
        className={`${BOX} text-[10px] font-extrabold leading-none tracking-tight text-white`}
        style={{ background: brand.color }}
      >
        {brand.code}
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={`${BOX} bg-surface text-accent`}>
      {picked && 'path' in picked ? (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d={picked.path} />
        </svg>
      ) : (
        <AccountTypeIcon type={picked && 'type' in picked ? picked.type : type} size={size} />
      )}
    </span>
  );
}
