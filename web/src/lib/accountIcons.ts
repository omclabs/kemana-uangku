// Account icons are SVG files in public/icons/accounts/<key>.svg. Brand keys are
// full-colour badges for well-known banks and wallets, matched on the account
// name when no icon is picked. Generic keys are outline icons coloured by the page.
export const BRAND_PRESETS: Array<{ key: string; label: string; match: RegExp }> = [
  { key: 'shopee', label: 'ShopeePay', match: /shopee/i },
  { key: 'gopay', label: 'GoPay', match: /go\s?pay/i },
  { key: 'ovo', label: 'OVO', match: /\bovo\b/i },
  { key: 'seabank', label: 'SeaBank', match: /sea\s?bank/i },
  { key: 'blu', label: 'blu', match: /\bblu\b/i },
  { key: 'bca', label: 'BCA', match: /bca/i },
  { key: 'mandiri', label: 'Mandiri', match: /mandiri/i },
  { key: 'cimb', label: 'CIMB', match: /cimb/i },
  { key: 'ocbc', label: 'OCBC', match: /ocbc/i },
  { key: 'emoney', label: 'e-money', match: /e-?money/i },
  { key: 'bpjstk', label: 'BPJS TK', match: /bpjs\s?(tk|ketenagakerjaan)|jamsostek/i },
];

export const GENERIC_PRESETS: Array<{ key: string; label: string }> = [
  { key: 'bank', label: 'Bank' },
  { key: 'cash', label: 'Tunai' },
  { key: 'credit_card', label: 'Kartu kredit' },
  { key: 'savings', label: 'Tabungan' },
  { key: 'investment', label: 'Investasi' },
  { key: 'wallet', label: 'Dompet' },
  { key: 'phone', label: 'Ponsel' },
  { key: 'bag', label: 'Belanja' },
  { key: 'home', label: 'Rumah' },
  { key: 'briefcase', label: 'Usaha' },
  { key: 'gift', label: 'Hadiah' },
  { key: 'star', label: 'Favorit' },
];

export const accountIconUrl = (key: string) => `/icons/accounts/${key}.svg`;

/** Brand key matched on the account name, or null. */
export function brandKeyForName(name: string): string | null {
  return BRAND_PRESETS.find((entry) => entry.match.test(name))?.key ?? null;
}

export const isBrandKey = (key: string | null | undefined): key is string => BRAND_PRESETS.some((entry) => entry.key === key);
export const isGenericKey = (key: string | null | undefined): key is string => GENERIC_PRESETS.some((entry) => entry.key === key);
