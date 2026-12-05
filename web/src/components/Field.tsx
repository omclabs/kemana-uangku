import type { ReactNode } from 'react';

/** Label, control, optional hint and error for one form field. */
export default function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-bold text-ink">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-xs font-medium text-muted">{hint}</p>}
      {error && <p role="alert" className="mt-1.5 text-xs font-medium text-expense">{error}</p>}
    </div>
  );
}
