import type { BudgetItem, Category } from './types';

export interface BudgetLine {
  id: string;
  name: string;
  budget: number;
  spent: number;
  /** The categories whose spending counts for this budget. */
  categoryIds: string[];
}

export interface BudgetGroup {
  id: string;
  name: string;
  budget: number;
  /** Spending that one of the budgets in this group covers. */
  spent: number;
  /** Spending in this group that has no budget. */
  uncovered: number;
  /** The budget of the main category, used by every subcategory without its own. */
  shared: BudgetLine;
  children: BudgetLine[];
}

export type SpentByCategory = Map<string | null, number>;

const sumOf = (lines: BudgetLine[], key: 'budget' | 'spent') => lines.reduce((sum, line) => sum + line[key], 0);

export function spentIn(categoryIds: string[], spentById: SpentByCategory): number {
  return categoryIds.reduce((sum, id) => sum + (spentById.get(id) ?? 0), 0);
}

export function buildBudgetGroups(items: BudgetItem[], categories: Category[], spentById: SpentByCategory): BudgetGroup[] {
  return items.filter((item) => item.parent_id === null).map((item) => {
    const children = items
      .filter((child) => child.parent_id === item.category_id)
      .map((child) => ({
        id: child.category_id,
        name: child.name,
        budget: child.own_amount,
        spent: spentIn([child.category_id], spentById),
        categoryIds: [child.category_id],
      }))
      .sort((a, b) => b.spent - a.spent || b.budget - a.budget || a.name.localeCompare(b.name));

    // A deactivated subcategory has no budget of its own, so the main category covers it.
    const sharedIds = [
      item.category_id,
      ...children.filter((child) => child.budget <= 0).map((child) => child.id),
      ...categories.filter((category) => category.parent_id === item.category_id && category.is_active !== 1).map((category) => category.id),
    ];
    const shared: BudgetLine = {
      id: item.category_id,
      name: children.length > 0 ? `Semua ${item.name}` : item.name,
      budget: item.own_amount,
      spent: spentIn(sharedIds, spentById),
      categoryIds: sharedIds,
    };
    const covered = [shared, ...children].filter((line) => line.budget > 0);

    return {
      id: item.category_id,
      name: item.name,
      budget: sumOf(covered, 'budget'),
      spent: sumOf(covered, 'spent'),
      uncovered: shared.budget > 0 ? 0 : shared.spent,
      shared,
      children,
    };
  });
}

export type BudgetStatus = 'over' | 'near' | 'ok';

export function budgetStatus(spent: number, budget: number): BudgetStatus {
  if (spent > budget) return 'over';
  return spent >= budget * 0.8 ? 'near' : 'ok';
}
