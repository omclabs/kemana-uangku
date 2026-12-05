import AccountTypeIcon from './AccountTypeIcon';
import MaskIcon from './MaskIcon';
import { accountIconUrl, brandKeyForName, isBrandKey, isGenericKey } from '../lib/accountIcons';
import type { AccountType } from '../lib/types';


// Small mark for an account (`large` is the 40px chip used at the start of list rows). Order: the icon picked on the account,
// then a brand matched on the name, then the account-type icon. Brand logos are
// the real SVGs on a white tile so they read in both themes.
export default function AccountBadge({ name, type, icon, large = false }: { name: string; type: AccountType; icon?: string | null; large?: boolean }) {
  const BOX = `flex shrink-0 items-center justify-center ${large ? 'h-10 w-14 rounded-xl' : 'h-7 w-10 rounded-lg'}`;
  const size = large ? 22 : 16;
  if (isGenericKey(icon)) {
    return (
      <span aria-hidden="true" className={`${BOX} bg-surface text-accent`}>
        <MaskIcon src={accountIconUrl(icon)} size={size} />
      </span>
    );
  }
  const brandKey = isBrandKey(icon) ? icon : brandKeyForName(name);
  if (brandKey) {
    return (
      <span aria-hidden="true" className={`${BOX} border border-line bg-white p-[3px]`}>
        <img src={accountIconUrl(brandKey)} alt="" className="h-full w-full object-contain" />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={`${BOX} bg-surface text-accent`}>
      <AccountTypeIcon type={type} size={size} />
    </span>
  );
}
