import { categoryVisual } from '../lib/categories';
import { categoryIconUrl } from '../lib/categoryIcons';
import MaskIcon from './MaskIcon';

// Small square mark for a category: outline icon on a tinted chip.
export default function CategoryBadge({ name, parentName, icon }: { name: string; parentName?: string | null; icon?: string | null }) {
  const visual = categoryVisual(parentName ?? name);
  return (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
      style={{ background: visual.soft, color: visual.color }}
    >
      <MaskIcon src={categoryIconUrl(name, parentName, icon)} />
    </span>
  );
}
