import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronLeftIcon, XMarkIcon } from './icons';
import { ChevronRightIcon } from './compactIcons';
import { categoryVisual, initial } from '../lib/categories';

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
  // Group top-level items under section headers (accounts: by type).
  groupBy?: (item: T) => { key: string; label: string; order: number };
  // Show children of each parent inline under the parent's name instead of
  // drilling in (categories).
  inlineChildren?: boolean;
  // Optional leading icon per item. Without it a coloured initial is shown.
  icon?: (item: T) => ReactNode;
}

export default function TileLookup<T extends TileLookupItem>({
  items,
  value,
  onSelect,
  onClose,
  allowParentSelection,
  parentSelectable,
  title,
  groupBy,
  inlineChildren = false,
  icon,
}: TileLookupProps<T>) {
  const [drilled, setDrilled] = useState<T | null>(null);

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

  const topLevel = active.filter((item) => item.parent_id === null);
  const showAll = drilled !== null && canPickParent(drilled);

  type Section = { key: string; label: string | null; items: T[]; all?: T };
  const sections: Section[] = [];
  if (drilled) {
    sections.push({ key: drilled.id, label: null, items: childrenOf(drilled.id), all: showAll ? drilled : undefined });
  } else if (inlineChildren) {
    const leaves = topLevel.filter((item) => childrenOf(item.id).length === 0);
    if (leaves.length > 0) sections.push({ key: '_leaves', label: null, items: leaves });
    for (const parent of topLevel) {
      const kids = childrenOf(parent.id);
      if (kids.length > 0) sections.push({ key: parent.id, label: parent.name, items: kids, all: canPickParent(parent) ? parent : undefined });
    }
  } else if (groupBy) {
    const map = new Map<string, { order: number; section: Section }>();
    for (const item of topLevel) {
      const g = groupBy(item);
      const entry = map.get(g.key) ?? { order: g.order, section: { key: g.key, label: g.label, items: [] } };
      entry.section.items.push(item);
      map.set(g.key, entry);
    }
    sections.push(...[...map.values()].sort((l, r) => l.order - r.order).map((e) => e.section));
  } else {
    sections.push({ key: '_all', label: null, items: topLevel });
  }
  const isEmpty = sections.every((section) => section.items.length === 0 && !section.all);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 md:items-center md:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-t-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)] md:rounded-[var(--radius-card)]"
      >
        <div className="flex items-center gap-2 px-4 pb-3 pt-4">
          {drilled && (
            <button
              type="button"
              aria-label="Kembali"
              onClick={() => setDrilled(null)}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-ink"
            >
              <ChevronLeftIcon className="h-5 w-5" />
            </button>
          )}
          <h2 className="min-w-0 flex-1 truncate text-lg font-extrabold text-ink">{drilled ? drilled.name : title}</h2>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-ink"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-4 pb-5">
          {sections.map((section) => (
            <section key={section.key} className="mb-4 last:mb-0">
              {section.label && <h3 className="mb-2 text-xs font-bold text-muted">{section.label}</h3>}
              <div className="grid grid-cols-2 gap-2">
                {section.all && (
                  <Tile label={`Semua ${section.all.name}`} icon={icon?.(section.all)} selected={section.all.id === value} onClick={() => choose(section.all!.id)} />
                )}
                {section.items.map((item) => {
                  const hasChildren = !inlineChildren && !drilled && childrenOf(item.id).length > 0;
                  return (
                    <Tile
                      key={item.id}
                      label={item.name}
                      icon={icon?.(item)}
                      selected={item.id === value}
                      hasChildren={hasChildren}
                      onClick={() => (hasChildren ? setDrilled(item) : choose(item.id))}
                    />
                  );
                })}
              </div>
            </section>
          ))}
          {isEmpty && <p className="py-10 text-center text-sm text-muted">Belum ada pilihan yang aktif.</p>}
        </div>
      </div>
    </div>
  );
}

function Tile({
  label,
  selected,
  onClick,
  hasChildren,
  icon,
}: {
  icon?: ReactNode;
  label: string;
  selected: boolean;
  onClick: () => void;
  hasChildren?: boolean;
}) {
  const visual = categoryVisual(label);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={selected ? 'true' : undefined}
      className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
        selected ? 'border-brand bg-brand text-white' : 'border-line bg-surface-2 text-ink hover:border-accent'
      }`}
    >
      {icon ?? (
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${selected ? 'bg-white/20 text-white' : ''}`}
          style={selected ? undefined : { background: visual.soft, color: visual.color }}
          aria-hidden="true"
        >
          {initial(label)}
        </span>
      )}
      <span className="line-clamp-2 min-w-0 flex-1 break-words text-[13px] font-bold leading-tight">{label}</span>
      {hasChildren && (
        <span className={`flex shrink-0 ${selected ? 'text-white' : 'text-muted'}`}><ChevronRightIcon size={14} /></span>
      )}
    </button>
  );
}
