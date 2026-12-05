/**
 * Class names for the one call-to-action button. See Button.tsx for the rules.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'danger';

const BASE =
  'inline-flex cursor-pointer items-center justify-center rounded-xl text-sm font-bold transition-[opacity,border-color] disabled:cursor-wait disabled:opacity-60';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-white hover:opacity-90',
  secondary: 'border border-line bg-surface text-ink hover:border-accent',
  danger: 'border border-expense/30 bg-expense-soft text-expense hover:opacity-90',
};

export function buttonClass(variant: ButtonVariant = 'primary', block = false, extra = ''): string {
  const size = block ? 'min-h-12 w-full px-5' : 'min-h-11 px-5';
  return `${BASE} ${VARIANT[variant]} ${size} ${extra}`.trim();
}
