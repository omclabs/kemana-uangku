import type { AccountType } from './types';
import { ICONS, type CategoryIconName } from './categoryIcons';

// Brand colours for well-known banks and wallets. Data-semantic colours (like
// lib/categories.ts), so raw hex is allowed here. Each background has at least
// 4.5:1 contrast against white text.
export interface AccountBrand {
  code: string;
  color: string;
}

export const BRAND_PRESETS: Array<{ key: string; label: string; match: RegExp; brand: AccountBrand }> = [
  { key: 'shopee', label: 'ShopeePay', match: /shopee/i, brand: { code: 'SP', color: '#C2410C' } },
  { key: 'gopay', label: 'GoPay', match: /go\s?pay/i, brand: { code: 'GP', color: '#007AA5' } },
  { key: 'ovo', label: 'OVO', match: /\bovo\b/i, brand: { code: 'OVO', color: '#4C2A86' } },
  { key: 'seabank', label: 'SeaBank', match: /sea\s?bank/i, brand: { code: 'SEA', color: '#C2410C' } },
  { key: 'blu', label: 'blu', match: /\bblu\b/i, brand: { code: 'blu', color: '#0057D9' } },
  { key: 'bca', label: 'BCA', match: /bca/i, brand: { code: 'BCA', color: '#0060AF' } },
  { key: 'mandiri', label: 'Mandiri', match: /mandiri/i, brand: { code: 'MDR', color: '#003D79' } },
  { key: 'cimb', label: 'CIMB', match: /cimb/i, brand: { code: 'CIMB', color: '#7A0019' } },
  { key: 'ocbc', label: 'OCBC', match: /ocbc/i, brand: { code: 'OCBC', color: '#C8001A' } },
  { key: 'emoney', label: 'e-money', match: /e-?money/i, brand: { code: 'eM', color: '#1D4ED8' } },
];

// Generic (non-brand) icons a user can pick. `type` reuses an account-type icon;
// `path` reuses a category icon path.
export type GenericAccountIcon =
  | { key: string; label: string; type: AccountType }
  | { key: string; label: string; path: string };

const generic = (key: CategoryIconName, label: string): GenericAccountIcon => ({ key, label, path: ICONS[key] });

export const GENERIC_PRESETS: GenericAccountIcon[] = [
  { key: 'bank', label: 'Bank', type: 'bank' },
  { key: 'cash', label: 'Tunai', type: 'cash' },
  { key: 'credit_card', label: 'Kartu kredit', type: 'credit_card' },
  { key: 'savings', label: 'Tabungan', type: 'savings' },
  { key: 'investment', label: 'Investasi', type: 'investment' },
  generic('wallet', 'Dompet'),
  generic('phone', 'Ponsel'),
  generic('bag', 'Belanja'),
  generic('home', 'Rumah'),
  generic('briefcase', 'Usaha'),
  generic('gift', 'Hadiah'),
  generic('star', 'Favorit'),
];

export function accountBrand(name: string): AccountBrand | null {
  return BRAND_PRESETS.find((entry) => entry.match.test(name))?.brand ?? null;
}

export function brandByKey(key: string | null | undefined): AccountBrand | null {
  return BRAND_PRESETS.find((entry) => entry.key === key)?.brand ?? null;
}

export function genericByKey(key: string | null | undefined): GenericAccountIcon | null {
  return GENERIC_PRESETS.find((entry) => entry.key === key) ?? null;
}
