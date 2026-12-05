import { ACCOUNT_TYPES, type AccountType } from './types';

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  bank: 'Bank',
  cash: 'Tunai',
  autodebet: 'Auto Debet',
  credit_card: 'Kartu Kredit',
  prepaid: 'Prabayar',
  savings: 'Tabungan',
  investment: 'Investasi',
  loan: 'Pinjaman',
};

export function accountGroup(type: AccountType): { key: string; label: string; order: number } {
  return { key: type, label: ACCOUNT_TYPE_LABEL[type], order: ACCOUNT_TYPES.indexOf(type) };
}
