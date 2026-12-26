// Balances change by a delta computed from rows read earlier in the request.
// If another request changes those rows in between, the delta is wrong and
// money is applied twice. A guard is the first statement of the write batch:
// it raises an SQL error when the data no longer matches what was read, and
// D1 then rolls the whole batch back.

const GUARD_ERROR = /malformed JSON/i;

export const STALE_WRITE_MESSAGE = 'Data sudah berubah sejak dibuka. Muat ulang lalu coba lagi.';

export function isStaleWriteError(err: unknown): boolean {
  return err instanceof Error && GUARD_ERROR.test(err.message);
}

// `condition` is an SQL expression. json() on text that is not JSON is the
// only way to raise an error outside a trigger.
export function guardStatement(db: D1Database, condition: string, ...binds: unknown[]): D1PreparedStatement {
  return db.prepare(`SELECT CASE WHEN ${condition} THEN 1 ELSE json('stale') END`).bind(...binds);
}

// Reads the transactions matching `where`, which may only use the parameter
// ?1, with a guard that fails once any of them changed or the set differs.
export async function readTransactionsWithGuard<Row>(
  db: D1Database,
  where: string,
  bind: string
): Promise<{ rows: Row[]; guard: D1PreparedStatement }> {
  const snapshot = `(
    SELECT group_concat(state, ';') FROM (
      SELECT json_array(id, date, account_id, transfer_to, category_id, type, amount, paid_status, payment_transaction_id, is_active) AS state
      FROM transactions
      WHERE ${where}
      ORDER BY id
    )
  )`;
  const [rows, state] = await db.batch([
    db.prepare(`SELECT * FROM transactions WHERE ${where}`).bind(bind),
    db.prepare(`SELECT ${snapshot} AS state`).bind(bind),
  ]);
  const expected = (state.results[0] as { state: string | null }).state;
  return {
    rows: rows.results as Row[],
    guard: guardStatement(db, `${snapshot} IS ?2`, bind, expected),
  };
}
