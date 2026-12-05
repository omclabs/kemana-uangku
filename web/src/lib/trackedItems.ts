import type { TrackedItem } from './types';

const DAY_SECONDS = 86400;

/** Whole days until the forecast run-out date. Negative when already past. Null without a forecast. */
export function daysLeft(item: Pick<TrackedItem, 'estimated_run_out_at'>, nowSec: number): number | null {
  if (!item.estimated_run_out_at) return null;
  return Math.ceil((item.estimated_run_out_at - nowSec) / DAY_SECONDS);
}

export function daysLabel(days: number | null): string {
  if (days === null) return 'Belum ada perkiraan';
  if (days < 0) return `Terlambat ${Math.abs(days)} hari`;
  if (days === 0) return 'Habis hari ini';
  return `${days} hari lagi`;
}

export function formatRunOutDate(unix: number | null | undefined): string {
  if (!unix) return '-';
  return new Date(unix * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}
