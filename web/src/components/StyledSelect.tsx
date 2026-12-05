import { useEffect, useId, useMemo, useRef, useState } from 'react';

export type StyledSelectOption = {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
};

type StyledSelectProps = {
  value: string;
  options: StyledSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
};

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform .18s ease' }}
    >
      <path d="M7 10l5 5 5-5" />
    </svg>
  );
}

export default function StyledSelect({
  value,
  options,
  onChange,
  placeholder = 'Pilih salah satu',
  disabled = false,
}: StyledSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  const selected = useMemo(
    () => options.find((option) => option.value === value) ?? null,
    [options, value],
  );

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((current) => !current);
        }}
        className={`relative min-h-12 w-full rounded-xl border bg-surface py-2 pl-3.5 pr-11 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
          open ? 'border-accent' : 'border-line hover:border-accent'
        } ${disabled ? '' : 'cursor-pointer'}`}
      >
        <span className={`block text-[15px] font-semibold leading-tight ${selected ? 'text-ink' : 'text-muted'}`}>
          {selected?.label ?? placeholder}
        </span>
        {selected?.hint && (
          <span className="mt-0.5 block text-xs font-medium text-muted">{selected.hint}</span>
        )}
        <span aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted">
          <Chevron open={open} />
        </span>
      </button>

      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-[calc(100%+8px)] z-30 rounded-2xl border border-line bg-surface p-2 shadow-[var(--shadow-card)]"
        >
          <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
            {options.map((option) => {
              const isSelected = option.value === value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={option.disabled}
                  onClick={() => {
                    if (option.disabled) return;
                    onChange(option.value);
                    setOpen(false);
                  }}
                  className={`w-full rounded-xl px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    isSelected ? 'bg-accent/10 text-accent' : 'text-ink hover:bg-surface-2'
                  } ${option.disabled ? '' : 'cursor-pointer'}`}
                >
                  <span className="block text-sm font-bold">{option.label}</span>
                  {option.hint && (
                    <span className="mt-0.5 block text-xs font-medium text-muted">{option.hint}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
