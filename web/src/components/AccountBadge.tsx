import AccountTypeIcon from './AccountTypeIcon';
import { accountBrand } from '../lib/accountBrands';
import type { AccountType } from '../lib/types';

// Small square mark for an account: brand-coloured code for known banks and
// wallets, otherwise the account-type icon.
export default function AccountBadge({ name, type }: { name: string; type: AccountType }) {
  const brand = accountBrand(name);
  if (brand) {
    return (
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold leading-none tracking-tight text-white"
        style={{ background: brand.color }}
      >
        {brand.code}
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface text-accent">
      <AccountTypeIcon type={type} />
    </span>
  );
}
