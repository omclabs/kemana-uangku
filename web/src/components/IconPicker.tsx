import type { ReactNode } from 'react';

export interface IconPickerOption {
  key: string;
  label: string;
  node: ReactNode;
}

// Grid of icon choices. The first tile ("Otomatis") clears the choice so the
// app picks an icon from the name.
export default function IconPicker({
  value,
  options,
  onChange,
  autoNode,
  label,
}: {
  value: string | null;
  options: IconPickerOption[];
  onChange: (key: string | null) => void;
  autoNode: ReactNode;
  label: string;
}) {
  const tile = (active: boolean) =>
    `flex min-h-12 min-w-12 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1.5 transition-colors ${
      active ? 'border-brand bg-surface-2 text-ink ring-1 ring-brand' : 'border-line bg-surface text-muted hover:border-accent'
    }`;
  return (
    <div role="group" aria-label={label} className="grid grid-cols-4 gap-2 sm:grid-cols-6">
      <button type="button" aria-pressed={value === null} onClick={() => onChange(null)} className={tile(value === null)}>
        {autoNode}
        <span className="text-xs font-bold leading-none">Otomatis</span>
      </button>
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={value === option.key}
          title={option.label}
          onClick={() => onChange(option.key)}
          className={tile(value === option.key)}
        >
          {option.node}
          <span className="max-w-full truncate text-xs font-bold leading-none">{option.label}</span>
        </button>
      ))}
    </div>
  );
}
