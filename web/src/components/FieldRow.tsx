import type { ReactNode } from 'react';

/** Icon + label + control row used by the transaction form. */
export default function FieldRow({
  icon,
  label,
  labelWidth = 96,
  children,
}: {
  icon: ReactNode;
  label: ReactNode;
  labelWidth?: number;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 transition-colors focus-within:border-accent">
      <span className="shrink-0 text-muted" aria-hidden="true">{icon}</span>
      <span className="shrink-0 text-sm font-semibold text-muted" style={{ minWidth: labelWidth }}>
        {label}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
