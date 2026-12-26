import { SELF, env } from 'cloudflare:test';
import { expect } from 'vitest';

export const TEST_ACCOUNT_IDS = {
  bankPrimary: 'acc-bank-bca',
  bankSecondary: 'acc-bank-cimb',
  cash: 'acc-cash',
  creditCard: 'acc-cc-cimb',
} as const;

export async function resetFinanceData() {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM budgets'),
    env.DB.prepare('DELETE FROM monthly_balances'),
    env.DB.prepare('DELETE FROM tracked_item_refills'),
    env.DB.prepare('DELETE FROM tracked_items'),
    env.DB.prepare('DELETE FROM transactions'),
    env.DB.prepare('DELETE FROM accounts WHERE parent_id IS NOT NULL'),
    env.DB.prepare('DELETE FROM accounts WHERE parent_id IS NULL'),
  ]);
}

export async function seedTestAccounts() {
  await env.DB.batch([
    env.DB.prepare(
      `INSERT OR IGNORE INTO accounts
        (id, name, type, balance, include_in_total, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(TEST_ACCOUNT_IDS.bankPrimary, 'Primary Bank', 'bank', 0, 1, 'user-admin', 'user-admin'),
    env.DB.prepare(
      `INSERT OR IGNORE INTO accounts
        (id, name, type, balance, include_in_total, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(TEST_ACCOUNT_IDS.bankSecondary, 'Secondary Bank', 'bank', 0, 1, 'user-admin', 'user-admin'),
    env.DB.prepare(
      `INSERT OR IGNORE INTO accounts
        (id, name, type, balance, include_in_total, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(TEST_ACCOUNT_IDS.cash, 'Cash Wallet', 'cash', 0, 1, 'user-admin', 'user-admin'),
    env.DB.prepare(
      `INSERT OR IGNORE INTO accounts
        (id, name, type, balance, credit_limit, billing_date, include_in_total, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(TEST_ACCOUNT_IDS.creditCard, 'Primary Credit Card', 'credit_card', 0, 10000000, 19, 1, 'user-admin', 'user-admin'),
  ]);
}

export async function resetAndSeedTestAccounts() {
  await resetFinanceData();
  await seedTestAccounts();
}

export const JSON_HEADERS = { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' };

export function send(method: string, path: string, body?: unknown, headers: Record<string, string> = JSON_HEADERS) {
  return SELF.fetch(`https://example.com${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export async function get<T>(path: string): Promise<T> {
  return (await (await send('GET', path)).json()) as T;
}

export async function balance(id: string): Promise<number> {
  return (await get<{ balance: number }>(`/accounts/${id}`)).balance;
}

// Every account must equal the sum of its transactions.
export async function expectReconciled() {
  const rows = await get<Array<{ name: string; difference: number }>>('/accounts/reconcile');
  expect(rows.length).toBeGreaterThanOrEqual(Object.keys(TEST_ACCOUNT_IDS).length);
  for (const row of rows) expect(row, row.name).toMatchObject({ difference: 0 });
}
