import { categoryVisual } from '../lib/categories';
import { categoryIconUrl } from '../lib/categoryIcons';
import MaskIcon from './MaskIcon';

// Square mark for a category: outline icon on a tinted chip. `large` is the
// 40px chip used at the start of list rows.
export default function CategoryBadge({ name, parentName, icon, large = false }: { name: string; parentName?: string | null; icon?: string | null; large?: boolean }) {
  const visual = categoryVisual(parentName ?? name);
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center ${large ? 'h-10 w-10 rounded-xl' : 'h-7 w-7 rounded-lg'}`}
      style={{ background: visual.soft, color: visual.color }}
    >
      <MaskIcon src={categoryIconUrl(name, parentName, icon)} size={large ? 20 : 16} />
    </span>
  );
}
