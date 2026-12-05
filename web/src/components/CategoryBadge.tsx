import { categoryVisual } from '../lib/categories';
import { categoryIconPath } from '../lib/categoryIcons';

// Small square mark for a category: outline icon on a tinted chip.
export default function CategoryBadge({ name, parentName, icon }: { name: string; parentName?: string | null; icon?: string | null }) {
  const visual = categoryVisual(parentName ?? name);
  return (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
      style={{ background: visual.soft, color: visual.color }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d={categoryIconPath(name, parentName, icon)} />
      </svg>
    </span>
  );
}
