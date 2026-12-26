import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { guardStatement, isStaleWriteError } from '../src/lib/stale-guard';
import { balance, expectReconciled, get, resetAndSeedTestAccounts, send, TEST_ACCOUNT_IDS } from './fixtures';

const { bankPrimary, bankSecondary, creditCard } = TEST_ACCOUNT_IDS;
const NOW = Math.floor(Date.now() / 1000);
const ANCHOR_MONTH = new Date().toISOString().slice(0, 7);
const FOOD = 'cat-food-dining';

type TxRow = {
  id: string;
  amount: number;
  paid_status: string;
  payment_transaction_id: string | null;
  parent_transaction_id: string | null;
};

async function create(extra: Record<string, unknown> = {}): Promise<TxRow> {
  const res = await send('POST', '/transactions', {
    date: NOW, account_id: bankPrimary, category_id: FOOD, amount: 100000, type: 'expense', ...extra,
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as TxRow[]).find((row) => row.parent_transaction_id === null) as TxRow;
}

function pay(ids: string[]) {
  return send('POST', `/accounts/${creditCard}/payments`, {
    payment_account_id: bankPrimary, transaction_ids: ids, anchor_month: ANCHOR_MONTH,
  });
}

beforeEach(async () => {
  await env.DB.prepare('DELETE FROM transaction_csv_imports').run();
  await resetAndSeedTestAccounts();
});

describe('budgets', () => {
  it('saving one category keeps the other budgets of that month', async () => {
    const items = [
      { category_id: FOOD, amount: 1000 },
      { category_id: 'cat-food-coffee', amount: 2000 },
      { category_id: 'cat-housing-utilities', amount: 3000 },
    ];
    expect((await send('PUT', '/budgets/2027-03', { items })).status).toBe(200);
    expect((await send('PUT', '/budgets/2027-03', { items: [{ category_id: FOOD, amount: 1500 }] })).status).toBe(200);

    const month = await get<{ items: Array<{ category_id: string; own_amount: number; is_saved: boolean }> }>('/budgets?month=2027-03');
    const saved = Object.fromEntries(month.items.filter((item) => item.is_saved).map((item) => [item.category_id, item.own_amount]));
    expect(saved).toEqual({ [FOOD]: 1500, 'cat-food-coffee': 2000, 'cat-housing-utilities': 3000 });
  });
});

describe('card payments', () => {
  it('subtracts cashback from the payment', async () => {
    const purchase = await create({ account_id: creditCard });
    const cashback = await create({ account_id: creditCard, category_id: 'cat-income-salary', amount: 30000, type: 'income' });

    const res = await pay([purchase.id, cashback.id]);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ total_amount: 70000 });
    expect(await balance(creditCard)).toBe(0);
    expect(await balance(bankPrimary)).toBe(-70000);
    await expectReconciled();
  });

  it('refuses a selection that adds up to a credit', async () => {
    const cashback = await create({ account_id: creditCard, category_id: 'cat-income-salary', amount: 30000, type: 'income' });
    expect((await pay([cashback.id])).status).toBe(400);
    expect(await balance(bankPrimary)).toBe(0);
    expect(await get<TxRow>(`/transactions/${cashback.id}`)).toMatchObject({ paid_status: 'settle' });
  });

  it.each([
    ['soft delete', 'DELETE', '', undefined],
    ['hard delete', 'DELETE', '?hard=true', undefined],
    ['disable', 'PUT', '', { is_active: false }],
  ])('%s of a payment makes its purchases payable again', async (_name, method, query, body) => {
    const purchase = await create({ account_id: creditCard });
    const other = await create({ account_id: creditCard, amount: 5000 });
    const { payment } = (await (await pay([purchase.id])).json()) as { payment: TxRow };
    await pay([other.id]);

    expect((await send(method, `/transactions/${payment.id}${query}`, body)).status).toBe(200);
    expect(await get<TxRow>(`/transactions/${purchase.id}`)).toMatchObject({ paid_status: 'settle', payment_transaction_id: null });
    expect(await get<TxRow>(`/transactions/${other.id}`)).toMatchObject({ paid_status: 'paid' });
    expect(await balance(creditCard)).toBe(-100000);

    expect((await pay([purchase.id])).status).toBe(201);
    expect(await balance(creditCard)).toBe(0);
    await expectReconciled();
  });

  it('a removed payment cannot be restored', async () => {
    const purchase = await create({ account_id: creditCard });
    const { payment } = (await (await pay([purchase.id])).json()) as { payment: TxRow };
    await send('PUT', `/transactions/${payment.id}`, { is_active: false });
    expect((await send('PUT', `/transactions/${payment.id}`, { is_active: true })).status).toBe(409);
    expect((await pay([purchase.id])).status).toBe(201);
    expect(await balance(bankPrimary)).toBe(-100000);
    await expectReconciled();
  });

  it('settles decimals that cancel out', async () => {
    const first = await create({ account_id: creditCard, amount: 0.1 });
    const second = await create({ account_id: creditCard, amount: 0.7 });
    const cashback = await create({ account_id: creditCard, category_id: 'cat-income-salary', amount: 0.8, type: 'income' });
    const res = await pay([first.id, second.id, cashback.id]);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ payment: null, total_amount: 0 });
  });

  it('pays more than 100 purchases at once', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 101; i += 1) ids.push((await create({ account_id: creditCard, amount: 1000 })).id);
    const res = await pay(ids);
    expect(res.status).toBe(201);
    expect(await balance(creditCard)).toBe(0);
    expect(await balance(bankPrimary)).toBe(-101000);
  });
});

describe('input limits', () => {
  const base = { date: NOW, account_id: bankPrimary, category_id: FOOD, amount: 1000, type: 'expense' };

  it.each([
    ['a far future date', { date: 1e15 }],
    ['a negative date', { date: -1 }],
    ['a huge negative amount', { amount: -1e308 }],
    ['an amount below the limit', { amount: -1_000_000_000 }],
  ])('rejects %s on create and update', async (_name, change) => {
    const row = await create();
    expect((await send('POST', '/transactions', { ...base, ...change })).status).toBe(400);
    expect((await send('PUT', `/transactions/${row.id}`, change)).status).toBe(400);
    expect(await balance(bankPrimary)).toBe(-100000);
  });

  it('still accepts a voucher, the last allowed date and a large loan', async () => {
    expect((await send('POST', '/transactions', { ...base, amount: -5000 })).status).toBe(201);
    expect((await send('POST', '/transactions', { ...base, date: 4_102_444_799 })).status).toBe(201);
    expect((await send('POST', '/accounts', { name: 'KPR', type: 'loan', balance: -1_500_000_000 })).status).toBe(201);
    expect((await send('POST', '/accounts', { name: 'X', type: 'loan', balance: -1e300 })).status).toBe(400);
  });
});

describe('large writes', () => {
  it('imports more than 100 CSV rows', async () => {
    const draft_items = Array.from({ length: 150 }, (_, index) => ({
      id: `row-${index}`, amount: 1000, description: `Item ${index}`, merchant: null, category_id: FOOD, included: true, raw_line: null,
    }));
    const res = await send('POST', '/transactions/import-csv/commit', {
      account_id: bankPrimary, date: NOW, file_hash: 'a'.repeat(64), file_name: 'big.csv', draft_items,
    });
    expect(res.status).toBe(201);
    expect(await res.json()).toHaveLength(150);
    expect(await balance(bankPrimary)).toBe(-150000);
  });

  it('creates 60 monthly transfers with a fee', async () => {
    const res = await send('POST', '/transactions', {
      date: NOW, account_id: bankPrimary, transfer_to: bankSecondary, amount: 1000, fee: 10, type: 'transfer',
      recurring: { mode: 'recurring', total: 60 },
    });
    expect(res.status).toBe(201);
    expect(await res.json()).toHaveLength(120);
    await expectReconciled();
  });
});

describe('count_transfer_as_expense', () => {
  it('updates past months when it is switched on and off', async () => {
    const january = Math.floor(Date.UTC(2025, 0, 15) / 1000);
    const loan = (await (await send('POST', '/accounts', { name: 'Loan', type: 'loan' })).json()) as { id: string };
    await create({ date: january, category_id: undefined, transfer_to: loan.id, amount: 200000, type: 'transfer' });
    const expense = async () => (await get<Array<{ month_key: string; expense: number }>>('/balances'))
      .find((row) => row.month_key === '2025-01')?.expense;

    expect(await expense()).toBe(0);
    await send('PUT', `/accounts/${loan.id}`, { count_transfer_as_expense: true });
    expect(await expense()).toBe(200000);
    await send('PUT', `/accounts/${loan.id}`, { count_transfer_as_expense: false });
    expect(await expense()).toBe(0);
  });
});

describe('simultaneous requests', () => {
  it('the guard passes on true and rolls the batch back on false', async () => {
    const rename = env.DB.prepare("UPDATE accounts SET name = 'changed' WHERE id = ?").bind(bankPrimary);
    const failure = await env.DB.batch([rename, guardStatement(env.DB, '?1 = 2', 1)]).catch((err: unknown) => err);
    expect(isStaleWriteError(failure)).toBe(true);
    expect(await get(`/accounts/${bankPrimary}`)).toMatchObject({ name: 'Primary Bank' });

    await env.DB.batch([guardStatement(env.DB, '?1 = 1', 1), rename]);
    expect(await get(`/accounts/${bankPrimary}`)).toMatchObject({ name: 'changed' });
  });

  // Requests may also run one after the other, so only the result is checked:
  // whatever the order, the money moves once.
  async function twice(send: () => Promise<Response>) {
    const statuses = (await Promise.all([send(), send()])).map((res) => res.status);
    for (const status of statuses) expect([200, 201, 409]).toContain(status);
    expect(statuses.some((status) => status < 300)).toBe(true);
  }

  it('apply a delete, an edit, a payment and a balance change once', async () => {
    for (let round = 0; round < 10; round += 1) {
      await resetAndSeedTestAccounts();

      const deleted = await create();
      await twice(() => send('DELETE', `/transactions/${deleted.id}`));
      expect(await balance(bankPrimary)).toBe(0);

      const edited = await create();
      await twice(() => send('PUT', `/transactions/${edited.id}`, { amount: 150000 }));
      expect(await balance(bankPrimary)).toBe(-150000);

      const purchase = await create({ account_id: creditCard });
      await twice(() => pay([purchase.id]));
      expect(await balance(bankPrimary)).toBe(-250000);
      expect(await balance(creditCard)).toBe(0);

      await twice(() => send('PUT', `/accounts/${bankSecondary}`, { balance: 500000, balance_before: 0 }));
      expect(await balance(bankSecondary)).toBe(500000);

      await expectReconciled();
    }
  }, 60_000);

  it('apply a return and an edit of the same transaction consistently', async () => {
    for (let round = 0; round < 10; round += 1) {
      await resetAndSeedTestAccounts();
      const row = await create();
      await Promise.all([
        send('POST', `/transactions/${row.id}/return`, { date: NOW }),
        send('PUT', `/transactions/${row.id}`, { amount: 150000 }),
      ]);
      const rows = await get<TxRow[]>('/transactions');
      if (rows.length === 2) expect(rows[0].amount + rows[1].amount).toBe(0);
      await expectReconciled();
    }
  }, 60_000);

  it.each([
    ['edit', 'PUT', { amount: 9000 }],
    ['delete', 'DELETE', undefined],
  ])('a return and a fee %s at the same time leave both accounts at zero or the fee unreturned', async (_name, method, body) => {
    for (let round = 0; round < 10; round += 1) {
      await resetAndSeedTestAccounts();
      const main = await create({ category_id: undefined, transfer_to: bankSecondary, amount: 100000, fee: 2500, type: 'transfer' });
      const fee = (await get<TxRow[]>('/transactions')).find((row) => row.parent_transaction_id === main.id) as TxRow;
      const [returned] = await Promise.all([
        send('POST', `/transactions/${main.id}/return`, { date: NOW }),
        send(method, `/transactions/${fee.id}`, body),
      ]);
      if (returned.status === 201) expect(await balance(bankPrimary)).toBe(0);
      await expectReconciled();
    }
  }, 60_000);

  it('parallel creates all reach the monthly totals', async () => {
    for (let round = 0; round < 5; round += 1) {
      await resetAndSeedTestAccounts();
      await Promise.all(Array.from({ length: 6 }, (_, index) => create({ amount: 1000 * (index + 1) })));
      const [month] = await get<Array<{ expense: number; balance: number }>>('/balances');
      expect(month).toMatchObject({ expense: 21000, balance: -21000 });
    }
  }, 60_000);

  it('apply the removal of an import once', async () => {
    for (let round = 0; round < 10; round += 1) {
      await resetAndSeedTestAccounts();
      await send('POST', '/transactions/import-csv/commit', {
        account_id: bankPrimary, date: NOW, file_hash: String(round).repeat(64), file_name: 'x.csv',
        draft_items: [{ id: 'r', amount: 1000, description: 'x', merchant: null, category_id: FOOD, included: true, raw_line: null }],
      });
      const [record] = await get<Array<{ id: string }>>('/transactions/csv-imports');
      await Promise.all([0, 1].map(() => send('DELETE', `/transactions/csv-imports/${record.id}?with_transactions=true`)));
      expect(await balance(bankPrimary)).toBe(0);
    }
  }, 60_000);
});

describe('access', () => {
  async function loginAs(username: string, role: string, assigned_account_ids: string[]) {
    await send('POST', '/users', { username, email: `${username}@example.com`, password: 'password1', role, assigned_account_ids });
    const res = await send('POST', '/auth/login', { username, password: 'password1' });
    const { token } = (await res.json()) as { token: string };
    return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  }

  it('reimbursement users can edit unpaid card rows but not paid ones', async () => {
    const headers = await loginAs('reimburse-paid', 'reimbursement', [creditCard]);
    const purchase = await create({ account_id: creditCard });
    expect((await send('PUT', `/transactions/${purchase.id}`, { amount: 90000 }, headers)).status).toBe(200);
    await pay([purchase.id]);
    expect((await send('PUT', `/transactions/${purchase.id}`, { amount: 80000 }, headers)).status).toBe(403);
    await expectReconciled();
  });

  it('reimbursement users cannot mark rows of other accounts as paid', async () => {
    const headers = await loginAs('reimburse-pay', 'reimbursement', [creditCard]);
    const row = await create();
    await send('PUT', `/transactions/${row.id}`, { paid_status: 'settle' });
    expect((await send('PATCH', `/transactions/${row.id}/pay`, undefined, headers)).status).toBe(403);
    expect((await send('PATCH', `/transactions/${row.id}/pay`)).status).toBe(200);
  });
});

describe('login limit', () => {
  const login = (username: string, password: string, address: string) =>
    send('POST', '/auth/login', { username, password }, { 'Content-Type': 'application/json', 'CF-Connecting-IP': address });

  beforeEach(async () => {
    await env.DB.prepare('DELETE FROM login_attempts').run();
    await send('POST', '/users', { username: 'limited', email: 'limited@example.com', password: 'password1', role: 'user' });
  });

  it('blocks one address after 5 wrong passwords, and only that address', async () => {
    for (let i = 0; i < 5; i += 1) expect((await login('limited', 'wrong', '192.0.2.1')).status).toBe(401);
    expect((await login('limited', 'password1', '192.0.2.1')).status).toBe(429);
    expect((await login('limited', 'password1', '192.0.2.2')).status).toBe(200);
  });

  it('counts parallel guesses', async () => {
    const statuses = await Promise.all(Array.from({ length: 12 }, async () => (await login('limited', 'wrong', '192.0.2.3')).status));
    expect(statuses.filter((status) => status === 401)).toHaveLength(5);
  });

  it('starts over after a successful login and after the window ends', async () => {
    for (let i = 0; i < 4; i += 1) await login('limited', 'wrong', '192.0.2.4');
    expect((await login('limited', 'password1', '192.0.2.4')).status).toBe(200);
    for (let i = 0; i < 6; i += 1) await login('limited', 'wrong', '192.0.2.4');
    expect((await login('limited', 'password1', '192.0.2.4')).status).toBe(429);

    await env.DB.prepare('UPDATE login_attempts SET expires_at = unixepoch() - 1').run();
    expect((await login('limited', 'password1', '192.0.2.4')).status).toBe(200);
  });

  it('blocks a username after 30 attempts spread over many addresses', async () => {
    for (let i = 0; i < 30; i += 1) expect((await login('limited', 'wrong', `198.51.100.${i}`)).status).toBe(401);
    expect((await login('limited', 'wrong', '198.51.100.99')).status).toBe(429);
  }, 30_000);
});
