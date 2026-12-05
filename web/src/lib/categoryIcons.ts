// Category icons are SVG files in public/icons/categories/<name>.svg. The name
// comes from the icon picked on the category, else from keywords in the category
// name: the child name first, then the parent name, then a generic tag.
export const CATEGORY_ICON_NAMES = [
  'utensils',
  'coffee',
  'cart',
  'bag',
  'home',
  'bolt',
  'gear',
  'shirt',
  'car',
  'fuel',
  'bus',
  'plane',
  'bed',
  'cross',
  'dumbbell',
  'pill',
  'shield',
  'percent',
  'wallet',
  'gift',
  'briefcase',
  'trend',
  'undo',
  'star',
  'repeat',
  'smile',
  'users',
  'book',
  'sparkle',
  'phone',
  'tag',
  'receipt',
  'swap',
  'dots',
] as const;

export type CategoryIconName = (typeof CATEGORY_ICON_NAMES)[number];

export const CATEGORY_ICON_LABEL: Record<CategoryIconName, string> = {
  utensils: 'Makan', coffee: 'Kopi', cart: 'Belanja', bag: 'Tas', home: 'Rumah', bolt: 'Listrik',
  gear: 'Servis', shirt: 'Pakaian', car: 'Mobil', fuel: 'BBM', bus: 'Bus', plane: 'Pesawat',
  bed: 'Hotel', cross: 'Kesehatan', dumbbell: 'Olahraga', pill: 'Obat', shield: 'Asuransi',
  percent: 'Bunga', wallet: 'Dompet', gift: 'Hadiah', briefcase: 'Kerja', trend: 'Investasi',
  undo: 'Refund', star: 'Hobi', repeat: 'Langganan', smile: 'Anak', users: 'Keluarga', book: 'Edukasi',
  sparkle: 'Perawatan', phone: 'Gadget', tag: 'Label', receipt: 'Struk', swap: 'Transfer', dots: 'Lainnya',
};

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

export function categoryIconUrl(name: string, parentName?: string | null, icon?: string | null): string {
  const key = icon && (CATEGORY_ICON_NAMES as readonly string[]).includes(icon) ? icon : (match(name) ?? match(parentName) ?? 'tag');
  return `/icons/categories/${key}.svg`;
}

// The whole set is about 34 tiny files, so fetch them once the page is idle.
// Masked icons load lazily otherwise and pop in after the first paint.
export function preloadCategoryIcons(): void {
  const load = () => {
    for (const name of CATEGORY_ICON_NAMES) {
      new Image().src = `/icons/categories/${name}.svg`;
    }
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(load);
  else setTimeout(load, 1);
}
