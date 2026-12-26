type MonthlyBalanceRow = {
  month_start: number;
  month_key: string;
  income: number;
  expense: number;
  balance: number;
};

function monthStartUnix(unixSeconds: number): number {
  const date = new Date(unixSeconds * 1000);
  return Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000);
}

// Totals are computed inside the write batch, so a transaction saved by another
// request in between cannot be missed.
export async function rebuildMonthlyBalancesFrom(
  db: D1Database,
  fromUnixSeconds: number,
  actorId: string | null
): Promise<void> {
  const fromMonthStart = monthStartUnix(fromUnixSeconds);

  await db.batch([
    db.prepare('DELETE FROM monthly_balances WHERE month_start >= ?').bind(fromMonthStart),
    db.prepare(
      `INSERT INTO monthly_balances
        (month_start, month_key, income, expense, balance, created_by, updated_by, deleted_by, deleted_at)
       SELECT month_start,
              strftime('%Y-%m', month_start, 'unixepoch'),
              income,
              expense,
              COALESCE((SELECT balance FROM monthly_balances WHERE month_start < ?1 ORDER BY month_start DESC LIMIT 1), 0)
                + SUM(income - expense) OVER (ORDER BY month_start),
              ?2, ?2, NULL, NULL
       FROM (
         SELECT
           CAST(strftime('%s', strftime('%Y-%m-01 00:00:00', date, 'unixepoch')) AS INTEGER) AS month_start,
           COALESCE(SUM(CASE WHEN type = 'income' AND transfer_to IS NULL THEN amount ELSE 0 END), 0) AS income,
           COALESCE(SUM(CASE WHEN type = 'expense' AND (transfer_to IS NULL OR transfer_to IN (SELECT id FROM accounts WHERE count_transfer_as_expense = 1)) THEN amount ELSE 0 END), 0) AS expense
         FROM transactions
         WHERE is_active = 1
           AND date >= ?1
         GROUP BY month_start
       )`
    ).bind(fromMonthStart, actorId),
  ]);
}

export type { MonthlyBalanceRow };
