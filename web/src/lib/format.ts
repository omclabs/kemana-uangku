export function statFmt(value: number): string {
  return new Intl.NumberFormat('id-ID').format(Math.round(Math.abs(value)));
}

// Like statFmt, but keeps the minus. For income and expense totals, which go
// below zero when returns outweigh the other transactions in the period.
export function totalFmt(value: number): string {
  return `${Math.round(value) < 0 ? '-' : ''}${statFmt(value)}`;
}

// A negative amount (a return or a voucher) moves money the opposite way of its type.
export function isInflow(incoming: boolean, amount: number): boolean {
  return amount < 0 ? !incoming : incoming;
}

export function signedFmt(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}Rp ${statFmt(value)}`;
}

export function cellFmt(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${value < 0 ? '-' : ''}${(abs / 1_000_000).toFixed(2).replace('.', ',')}jt`;
  return totalFmt(value);
}

export function trimCompactDecimals(value: number, digits: number): string {
  return value
    .toFixed(digits)
    .replace(/\.?0+$/, '')
    .replace('.', ',');
}

export function chartLabel(value: number): string {
  const abs = Math.abs(value);
  const minus = Math.round(value) < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${minus}${trimCompactDecimals(abs / 1_000_000, 1)} jt`;
  if (abs >= 1_000) return `${minus}${Math.round(abs / 1_000)} rb`;
  return `${minus}${Math.round(abs)}`;
}

export function clampPct(value: number): number {
  return Math.min(Math.max(value, 0), 100);
}

export function truncateNote(note: string | null | undefined, limit = 60): string {
  const firstLine = (note ?? '').split('\n')[0] ?? '';
  return firstLine.length > limit ? `${firstLine.slice(0, limit).trimEnd()}…` : firstLine;
}

export const MASKED_AMOUNT = 'Rp ••••••';

export function maskAmount(formatted: string, visible: boolean): string {
  return visible ? formatted : MASKED_AMOUNT;
}
