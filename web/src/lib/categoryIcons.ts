// Outline icon paths (24px grid) picked by keywords in the category name.
// The child name is tried first, then the parent name, then a generic tag.
export const ICONS = {
  utensils: 'M6 3v8M4 3v5a2 2 0 0 0 4 0V3M6 11v10M17 3c-2 1.5-3 4-3 7h3v11',
  coffee: 'M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8zM17 9h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M12 3v2',
  cart: 'M3 4h2l2.4 11h10.2L20 8H6M9 20h.01M17 20h.01',
  bag: 'M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 0 1 6 0v2',
  home: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6',
  bolt: 'M13 2L5 14h6l-1 8 8-12h-6l1-8z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.5-1.5M5.5 18.5L7 17M17 17l1.5 1.5M5.5 5.5L7 7',
  shirt: 'M8 4l-5 3 2 4 3-1v10h8V10l3 1 2-4-5-3a4 4 0 0 1-8 0z',
  car: 'M5 16v-5l2-5h10l2 5v5M3 16h18M7 19v-3M17 19v-3M7 12h10',
  fuel: 'M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M4 21h12M5 10h10M15 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V9l-3-3',
  bus: 'M5 4h14v13H5zM5 11h14M8 20v-3M16 20v-3M8 14h.01M16 14h.01',
  plane: 'M10 13L3 9l1-2 8 2 4-5 2 1-2 6 5 2v2l-7-1-3 4h-2l1-5z',
  bed: 'M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11h.01',
  cross: 'M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z',
  dumbbell: 'M6 8v8M3 10v4M18 8v8M21 10v4M6 12h12',
  pill: 'M10.5 20.5a4.9 4.9 0 0 1-7-7l10-10a4.9 4.9 0 0 1 7 7zM8.5 8.5l7 7',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  percent: 'M19 5L5 19M7 8h.01M17 16h.01',
  wallet: 'M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-3v3M16 14h2',
  gift: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-3 0-4-4-1-4 2 0 1 4 1 4zM12 7c3 0 4-4 1-4-2 0-1 4-1 4z',
  briefcase: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  repeat: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
  users: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 6',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  phone: 'M7 3h10v18H7zM11 18h2',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 8h.01',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  swap: 'M7 4L3 8l4 4M3 8h15M17 20l4-4-4-4M21 16H6',
  dots: 'M6 12h.01M12 12h.01M18 12h.01',
} as const;

export type CategoryIconName = keyof typeof ICONS;
export const CATEGORY_ICON_LABEL: Record<CategoryIconName, string> = {
  utensils: 'Makan', coffee: 'Kopi', cart: 'Belanja', bag: 'Tas', home: 'Rumah', bolt: 'Listrik',
  gear: 'Servis', shirt: 'Pakaian', car: 'Mobil', fuel: 'BBM', bus: 'Bus', plane: 'Pesawat',
  bed: 'Hotel', cross: 'Kesehatan', dumbbell: 'Olahraga', pill: 'Obat', shield: 'Asuransi',
  percent: 'Bunga', wallet: 'Dompet', gift: 'Hadiah', briefcase: 'Kerja', trend: 'Investasi',
  undo: 'Refund', star: 'Hobi', repeat: 'Langganan', smile: 'Anak', users: 'Keluarga', book: 'Edukasi',
  sparkle: 'Perawatan', phone: 'Gadget', tag: 'Label', receipt: 'Struk', swap: 'Transfer', dots: 'Lainnya',
};
export const CATEGORY_ICON_NAMES = Object.keys(ICONS) as CategoryIconName[];

// Specific words first; the first match wins.
const RULES: Array<[RegExp, CategoryIconName]> = [
  [/coffee|snack|kopi/i, 'coffee'],
  [/grocer|supermarket|market/i, 'cart'],
  [/dining|take ?away|restaurant|food|makan/i, 'utensils'],
  [/fuel|bensin|gas\b/i, 'fuel'],
  [/transit|bus|train|kereta/i, 'bus'],
  [/ride|taxi|ojek/i, 'car'],
  [/parking|toll|transport/i, 'car'],
  [/accommodation|hotel/i, 'bed'],
  [/travel|flight|plane/i, 'plane'],
  [/fitness|gym|sport/i, 'dumbbell'],
  [/pharmacy|apotek|medicine/i, 'pill'],
  [/medical|health|doctor|hospital/i, 'cross'],
  [/insurance|asuransi/i, 'shield'],
  [/interest|fee|cashback|bunga/i, 'percent'],
  [/rent|mortgage|housing|home appliance|\bhome\b/i, 'home'],
  [/utilit|electric|water|listrik/i, 'bolt'],
  [/laundry|clothing|cloth/i, 'shirt'],
  [/maintenance|repair/i, 'gear'],
  [/supplies|household/i, 'cart'],
  [/subscription|langganan/i, 'repeat'],
  [/hobb/i, 'star'],
  [/entertain/i, 'star'],
  [/child|baby|kid/i, 'smile'],
  [/family|support/i, 'users'],
  [/education|school|course/i, 'book'],
  [/personal care|beauty|salon/i, 'sparkle'],
  [/electronic|gadget/i, 'phone'],
  [/shopping|store/i, 'bag'],
  [/admin/i, 'receipt'],
  [/transfer/i, 'swap'],
  [/salary|gaji|business|freelance/i, 'briefcase'],
  [/bonus|gift/i, 'gift'],
  [/invest/i, 'trend'],
  [/refund/i, 'undo'],
  [/asset sale/i, 'tag'],
  [/finance/i, 'wallet'],
  [/other|misc/i, 'dots'],
];

function match(name: string | null | undefined): CategoryIconName | null {
  if (!name) return null;
  return RULES.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}

export function categoryIconPath(name: string, parentName?: string | null, icon?: string | null): string {
  if (icon && icon in ICONS) return ICONS[icon as CategoryIconName];
  return ICONS[match(name) ?? match(parentName) ?? 'tag'];
}
