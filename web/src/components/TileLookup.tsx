import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeftIcon, XMarkIcon } from './icons';
import { ChevronRightIcon } from './compactIcons';

export interface TileLookupItem {
  id: string;
  name: string;
  parent_id: string | null;
  is_active: number;
}

interface TileLookupProps<T extends TileLookupItem> {
  items: T[];
  value: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
  // When true, a parent with active children shows an extra "Semua <Parent>"
  // row in its child list so the parent itself can be selected
  // (accounts: parent-or-child allowed). When false, a parent with active
  // children cannot be selected directly -- a leaf must be chosen
  // (categories: "if has child then must use child").
  allowParentSelection: boolean;
  // Optional guard on top of allowParentSelection: when provided, the
  // "Semua <Parent>" row only renders if this returns true for the
  // drilled-into parent (e.g. accounts: don't let a hidden parent be selected
  // directly, even though its visible children remain reachable by drilling in).
  parentSelectable?: (item: T) => boolean;
  title: string;
}

function CheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

export default function TileLookup<T extends TileLookupItem>({
  items,
  value,
  onSelect,
  onClose,
  allowParentSelection,
  parentSelectable,
  title,
}: TileLookupProps<T>) {
  const [drilled, setDrilled] = useState<T | null>(null);
  const [query, setQuery] = useState('');
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const active = useMemo(
    () => items.filter((item) => item.is_active === 1).sort((l, r) => l.name.localeCompare(r.name, undefined, { sensitivity: 'base' })),
    [items]
  );
  const byId = useMemo(() => new Map(active.map((item) => [item.id, item])), [active]);

  function childrenOf(parentId: string): T[] {
    return active.filter((item) => item.parent_id === parentId);
  }

  function choose(id: string) {
    onSelect(id);
    onClose();
  }

  function canPickParent(item: T): boolean {
    return allowParentSelection && (parentSelectable?.(item) ?? true);
  }

  function pick(item: T) {
    if (childrenOf(item.id).length > 0) {
      setQuery('');
      setDrilled(item);
    } else {
      choose(item.id);
    }
  }

  const needle = query.trim().toLowerCase();
  const searching = needle.length > 0;
  const topLevel = active.filter((item) => item.parent_id === null);
  const results = searching ? active.filter((item) => item.name.toLowerCase().includes(needle)) : [];
  const list = searching ? results : drilled ? childrenOf(drilled.id) : topLevel;
  const showAll = !searching && drilled !== null && canPickParent(drilled);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 md:items-center md:p-6"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-t-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)] md:rounded-[var(--radius-card)]"
      >
        <div className="flex items-center gap-2 px-4 pb-3 pt-4">
          {drilled && !searching && (
            <button
              type="button"
              aria-label="Kembali"
              onClick={() => setDrilled(null)}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-ink"
            >
              <ChevronLeftIcon className="h-5 w-5" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-extrabold text-ink">{drilled && !searching ? drilled.name : title}</h2>
            {drilled && !searching && <p className="truncate text-xs font-medium text-muted">{title}</p>}
          </div>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-ink"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pb-3">
          <label className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 text-muted focus-within:border-accent">
            <SearchIcon />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Cari ${title.toLowerCase()}`}
              aria-label={`Cari ${title.toLowerCase()}`}
              className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm font-semibold text-ink outline-none placeholder:font-medium placeholder:text-muted"
            />
          </label>
        </div>

        <ul className="flex-1 overflow-y-auto border-t border-line px-2 py-2">
          {showAll && drilled && (
            <Row
              label={`Semua ${drilled.name}`}
              sublabel="Pilih tanpa sub-kategori"
              selected={drilled.id === value}
              onClick={() => choose(drilled.id)}
            />
          )}

          {list.map((item) => {
            const hasChildren = childrenOf(item.id).length > 0;
            const parent = item.parent_id ? byId.get(item.parent_id) : undefined;
            const direct = !hasChildren || (searching && canPickParent(item));
            return (
              <Row
                key={item.id}
                label={item.name}
                sublabel={searching && parent ? parent.name : undefined}
                selected={item.id === value}
                hasChildren={hasChildren && !direct}
                onClick={() => (direct ? choose(item.id) : pick(item))}
              />
            );
          })}

          {list.length === 0 && !showAll && (
            <li className="px-4 py-10 text-center text-sm text-muted">
              {searching ? `Tidak ada hasil untuk “${query.trim()}”.` : 'Belum ada pilihan yang aktif.'}
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

function Row({
  label,
  sublabel,
  selected,
  onClick,
  hasChildren,
}: {
  label: string;
  sublabel?: string;
  selected: boolean;
  onClick: () => void;
  hasChildren?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={selected ? 'true' : undefined}
        className={`flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
          selected ? 'bg-brand text-white' : 'text-ink hover:bg-surface-2'
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">{label}</span>
          {sublabel && (
            <span className={`block truncate text-xs font-medium ${selected ? 'text-white/80' : 'text-muted'}`}>{sublabel}</span>
          )}
        </span>
        {selected && <CheckIcon />}
        {hasChildren && !selected && (
          <span className="flex shrink-0 text-muted"><ChevronRightIcon size={16} /></span>
        )}
      </button>
    </li>
  );
}
