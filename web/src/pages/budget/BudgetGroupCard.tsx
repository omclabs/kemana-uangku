import type { ReactNode } from 'react';
import CategoryBadge from '../../components/CategoryBadge';
import { ChevronRightIcon } from '../../components/compactIcons';
import { budgetStatus, type BudgetGroup, type BudgetLine } from '../../lib/budget';
import { clampPct, totalFmt } from '../../lib/format';

const BAR = { over: 'bg-expense', near: 'bg-warn', ok: 'bg-accent' };
const BADGE = { over: 'bg-expense-soft text-expense', near: 'bg-warn-soft text-warn', ok: 'bg-surface-2 text-muted' };

// The amounts next to the bar say the same thing, so the bar is decorative.
function Bar({ spent, budget }: { spent: number; budget: number }) {
  return (
    <span aria-hidden="true" className="mt-2 block h-2 overflow-hidden rounded-full bg-line">
      <span className={`block h-full rounded-full ${BAR[budgetStatus(spent, budget)]}`} style={{ width: `${clampPct((spent / budget) * 100)}%` }} />
    </span>
  );
}

function RemainingBadge({ spent, budget }: { spent: number; budget: number }) {
  return (
    <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${BADGE[budgetStatus(spent, budget)]}`}>
      {spent > budget ? `Lewat Rp ${totalFmt(spent - budget)}` : `Sisa Rp ${totalFmt(budget - spent)}`}
    </span>
  );
}

function Usage({ spent, budget }: { spent: number; budget: number }) {
  return (
    <span className="mt-1.5 block text-xs font-medium tabular-nums text-muted">
      {budget > 0 ? `Rp ${totalFmt(spent)} dari Rp ${totalFmt(budget)}` : spent !== 0 ? `Terpakai Rp ${totalFmt(spent)}` : 'Belum ada pengeluaran'}
    </span>
  );
}

function EditRow({ name, detail, amount, onEdit }: { name: string; detail: ReactNode; amount: number; onEdit: () => void }) {
  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        onClick={onEdit}
        className="flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-line/40"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-ink">{name}</span>
          {detail}
        </span>
        <span className="shrink-0 text-xs font-bold text-accent">{amount > 0 ? 'Ubah' : 'Atur'}</span>
      </button>
    </li>
  );
}

export default function BudgetGroupCard({
  group,
  icon,
  open,
  onToggle,
  onEdit,
}: {
  group: BudgetGroup;
  icon?: string | null;
  open: boolean;
  onToggle: () => void;
  onEdit: (line: BudgetLine) => void;
}) {
  const hasChildren = group.children.length > 0;

  return (
    <section id={`budget-${group.id}`} aria-label={group.name} className="scroll-mt-24 overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]">
      <button
        type="button"
        aria-expanded={hasChildren ? open : undefined}
        onClick={hasChildren ? onToggle : () => onEdit(group.shared)}
        className="flex w-full cursor-pointer items-center gap-3 p-4 text-left transition-colors hover:bg-surface-2"
      >
        <CategoryBadge name={group.name} icon={icon} large />
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-bold text-ink">{group.name}</span>
            {group.budget > 0 && <RemainingBadge spent={group.spent} budget={group.budget} />}
          </span>
          {group.budget > 0 && <Bar spent={group.spent} budget={group.budget} />}
          <Usage spent={group.budget > 0 ? group.spent : group.uncovered} budget={group.budget} />
          {group.budget > 0 && group.uncovered > 0 && (
            <span className="mt-0.5 block text-xs font-medium tabular-nums text-muted">+ Rp {totalFmt(group.uncovered)} tanpa anggaran</span>
          )}
        </span>
        {hasChildren ? (
          <span className={`shrink-0 text-muted transition-transform duration-150 ${open ? 'rotate-90' : ''}`}>
            <ChevronRightIcon size={16} />
          </span>
        ) : (
          <span className="shrink-0 text-xs font-bold text-accent">{group.budget > 0 ? 'Ubah' : 'Atur'}</span>
        )}
      </button>

      {hasChildren && open && (
        <ul className="border-t border-line bg-surface-2">
          <EditRow
            name={group.shared.name}
            amount={group.shared.budget}
            onEdit={() => onEdit(group.shared)}
            detail={(
              <>
                {group.shared.budget > 0 && (
                  <>
                    <Bar spent={group.shared.spent} budget={group.shared.budget} />
                    <Usage spent={group.shared.spent} budget={group.shared.budget} />
                  </>
                )}
                <span className="mt-0.5 block text-xs font-medium text-muted">Dipakai bersama subkategori yang belum punya anggaran sendiri</span>
              </>
            )}
          />
          {group.children.map((child) => (
            <EditRow
              key={child.id}
              name={child.name}
              amount={child.budget}
              onEdit={() => onEdit(child)}
              detail={(
                <>
                  {child.budget > 0 && <Bar spent={child.spent} budget={child.budget} />}
                  <Usage spent={child.spent} budget={child.budget} />
                </>
              )}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
