// Brand colours for well-known banks and wallets, matched on the account name.
// Data-semantic colours (like lib/categories.ts), so raw hex is allowed here.
// Each background has at least 4.5:1 contrast against white text.
export interface AccountBrand {
  code: string;
  color: string;
}

const BRANDS: Array<{ match: RegExp; brand: AccountBrand }> = [
  { match: /shopee/i, brand: { code: 'SP', color: '#C2410C' } },
  { match: /go\s?pay/i, brand: { code: 'GP', color: '#007AA5' } },
  { match: /\bovo\b/i, brand: { code: 'OVO', color: '#4C2A86' } },
  { match: /sea\s?bank/i, brand: { code: 'SEA', color: '#C2410C' } },
  { match: /\bblu\b/i, brand: { code: 'blu', color: '#0057D9' } },
  { match: /bca/i, brand: { code: 'BCA', color: '#0060AF' } },
  { match: /mandiri/i, brand: { code: 'MDR', color: '#003D79' } },
  { match: /cimb/i, brand: { code: 'CIMB', color: '#7A0019' } },
  { match: /ocbc/i, brand: { code: 'OCBC', color: '#C8001A' } },
  { match: /e-?money/i, brand: { code: 'eM', color: '#1D4ED8' } },
];

export function accountBrand(name: string): AccountBrand | null {
  return BRANDS.find((entry) => entry.match.test(name))?.brand ?? null;
}
