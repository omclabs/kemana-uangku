import type { Transaction } from '../lib/types';

/** Marks a return row ("Retur") or a transaction that has been returned ("Diretur"). */
export default function ReturnBadge({ transaction }: { transaction: Transaction }) {
  const isReturn = Boolean(transaction.return_of_transaction_id);
  if (!isReturn && !transaction.returned_by_transaction_id) return null;

  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${isReturn ? 'bg-income-soft text-income' : 'bg-surface-2 text-muted'}`}>
      {isReturn ? 'Retur' : 'Diretur'}
    </span>
  );
}
