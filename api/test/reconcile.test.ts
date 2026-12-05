import { SELF } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetAndSeedTestAccounts, TEST_ACCOUNT_IDS } from './fixtures';

const JSON_HEADERS = { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' };
const NOW = Math.floor(Date.now() / 1000);

const call = (method: string, path: string, body?: unknown) =>
  SELF.fetch(`https://example.com${path}`, { method, headers: JSON_HEADERS, body: body === undefined ? undefined : JSON.stringify(body) });

const postExpense = (accountId: string, amount: number) =>
  call('POST', '/transactions', { date: NOW, account_id: accountId, category_id: 'cat-income-salary', amount, type: 'income', note: 'x' });

type ReconcileRow = { id: string; balance: number; ledger: number; difference: number };

describe('account balance guard and reconcile', () => {
  beforeEach(async () => {
    await resetAndSeedTestAccounts();
  });

  it('reconcile shows no difference after ledger changes made through the API', async () => {
    const before = (await (await call('GET', '/accounts/reconcile')).json()) as ReconcileRow[];
    const opening = before.find((row) => row.id === TEST_ACCOUNT_IDS.bankPrimary)!.difference;

    const created = (await (await postExpense(TEST_ACCOUNT_IDS.bankPrimary, 5000)).json()) as { id: string } | { id: string }[];
    const id = Array.isArray(created) ? created[0].id : created.id;
    await call('PUT', `/transactions/${id}`, { amount: 7000 });
    await call('DELETE', `/transactions/${id}`);
    await postExpense(TEST_ACCOUNT_IDS.bankPrimary, 1200);

    const after = (await (await call('GET', '/accounts/reconcile')).json()) as ReconcileRow[];
    for (const row of after) {
      expect(row.difference).toBe(row.id === TEST_ACCOUNT_IDS.bankPrimary ? opening : row.difference);
    }
    expect(after.find((row) => row.id === TEST_ACCOUNT_IDS.bankPrimary)!.difference).toBe(opening);
  });

  it('rejects a balance change when balance_before is stale', async () => {
    const account = (await (await call('GET', `/accounts/${TEST_ACCOUNT_IDS.bankPrimary}`)).json()) as { balance: number };
    await postExpense(TEST_ACCOUNT_IDS.bankPrimary, 3000);

    const res = await call('PUT', `/accounts/${TEST_ACCOUNT_IDS.bankPrimary}`, {
      balance: account.balance,
      balance_before: account.balance,
    });
    expect(res.status).toBe(409);

    const current = (await (await call('GET', `/accounts/${TEST_ACCOUNT_IDS.bankPrimary}`)).json()) as { balance: number };
    expect(current.balance).toBe(account.balance + 3000);
  });

  it('accepts a balance change when balance_before is current', async () => {
    const account = (await (await call('GET', `/accounts/${TEST_ACCOUNT_IDS.bankPrimary}`)).json()) as { balance: number };
    const res = await call('PUT', `/accounts/${TEST_ACCOUNT_IDS.bankPrimary}`, {
      balance: account.balance + 100,
      balance_before: account.balance,
    });
    expect(res.status).toBe(200);
  });
});
