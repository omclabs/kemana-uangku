import AccountTypeIcon from './AccountTypeIcon';
import MaskIcon from './MaskIcon';
import { accountIconUrl, brandKeyForName, isBrandKey, isGenericKey } from '../lib/accountIcons';
import type { AccountType } from '../lib/types';

const BOX = 'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg';

// Small square mark for an account. Order: the icon picked on the account,
// then a brand matched on the name, then the account-type icon.
export default function AccountBadge({ name, type, icon, size = 16 }: { name: string; type: AccountType; icon?: string | null; size?: number }) {
  if (isGenericKey(icon)) {
    return (
      <span aria-hidden="true" className={`${BOX} bg-surface text-accent`}>
        <MaskIcon src={accountIconUrl(icon)} size={size} />
      </span>
    );
  }
  const brandKey = isBrandKey(icon) ? icon : brandKeyForName(name);
  if (brandKey) {
    return <img src={accountIconUrl(brandKey)} alt="" aria-hidden="true" className="h-7 w-7 shrink-0 rounded-lg" />;
  }
  return (
    <span aria-hidden="true" className={`${BOX} bg-surface text-accent`}>
      <AccountTypeIcon type={type} size={size} />
    </span>
  );
}
