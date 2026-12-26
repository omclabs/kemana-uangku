import { SELF } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetAndSeedTestAccounts, TEST_ACCOUNT_IDS } from './fixtures';

const AUTH = { Authorization: 'Bearer test-token' };
const JSON_HEADERS = { ...AUTH, 'Content-Type': 'application/json' };

const unix = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);
const JAN = unix('2026-01-15T00:00:00Z');
const FEB = unix('2026-02-10T00:00:00Z');

const EXPENSE_CATEGORY = 'cat-food-dining';
const OTHER_EXPENSE_CATEGORY = 'cat-food-coffee';
const INCOME_CATEGORY = 'cat-income-salary';
const SUPPLIES_CATEGORY = 'cat-household-supplies';

type TxRow = {
  id: string;
  date: number;
  account_id: string;
  category_id: string | null;
  amount: number;
  note: string | null;
  merchant: string | null;
  type: string;
  transfer_to: string | null;
  fee: number | null;
  paid_status: string;
  parent_transaction_id: string | null;
  payment_transaction_id: string | null;
  return_of_transaction_id: string | null;
  returned_by_transaction_id: string | null;
  is_active: number;
};

const { bankPrimary, bankSecondary, creditCard } = TEST_ACCOUNT_IDS;

function send(method: string, path: string, body?: unknown, headers: Record<string, string> = JSON_HEADERS) {
  return SELF.fetch(`https://example.com${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function get<T>(path: string): Promise<T> {
  return (await (await send('GET', path)).json()) as T;
}

async function create(body: Record<string, unknown>): Promise<TxRow[]> {
  const res = await send('POST', '/transactions', { date: JAN, account_id: bankPrimary, ...body });
  expect(res.status).toBe(201);
  return (await res.json()) as TxRow[];
}

async function createExpense(extra: Record<string, unknown> = {}): Promise<TxRow> {
  const [row] = await create({ category_id: EXPENSE_CATEGORY, amount: 50000, type: 'expense', ...extra });
  return row;
}

// The API does not order a transfer and its fee row, so tell them apart by link.
async function createTransfer(extra: Record<string, unknown> = {}): Promise<{ main: TxRow; fee: TxRow }> {
  const rows = await create({ amount: 100000, type: 'transfer', transfer_to: bankSecondary, fee: 2500, ...extra });
  const main = rows.find((row) => row.parent_transaction_id === null);
  const fee = rows.find((row) => row.parent_transaction_id !== null);
  if (!main || !fee) throw new Error('expected a transfer and a fee row');
  return { main, fee };
}

async function returnOk(id: string, date = FEB): Promise<TxRow> {
  const res = await send('POST', `/transactions/${id}/return`, { date });
  expect(res.status).toBe(201);
  return (await res.json()) as TxRow;
}

const balance = async (id: string) => (await get<{ balance: number }>(`/accounts/${id}`)).balance;
const listActive = () => get<TxRow[]>('/transactions');

async function month(key: string) {
  const rows = await get<Array<{ month_key: string; income: number; expense: number }>>('/balances');
  const row = rows.find((item) => item.month_key === key);
  return { income: row?.income ?? 0, expense: row?.expense ?? 0 };
}

async function expectLedgerMatchesBalances() {
  const rows = await get<Array<{ id: string; difference: number }>>('/accounts/reconcile');
  expect(rows).toHaveLength(Object.keys(TEST_ACCOUNT_IDS).length);
  expect(rows.filter((row) => row.difference !== 0)).toEqual([]);
}

describe('POST /transactions/:id/return', () => {
  beforeEach(async () => {
    await resetAndSeedTestAccounts();
  });

  it('mirrors an expense, restores the balance and nets the month of the return', async () => {
    const original = await createExpense({ note: 'Sepatu', merchant: 'Toko A' });
    expect(await balance(bankPrimary)).toBe(-50000);

    const returned = await returnOk(original.id);
    expect(returned).toMatchObject({
      date: FEB,
      account_id: bankPrimary,
      category_id: EXPENSE_CATEGORY,
      amount: -50000,
      note: 'Sepatu',
      merchant: 'Toko A',
      type: 'expense',
      paid_status: 'paid',
      return_of_transaction_id: original.id,
      returned_by_transaction_id: null,
      is_active: 1,
    });

    expect(await balance(bankPrimary)).toBe(0);
    expect(await month('2026-01')).toEqual({ income: 0, expense: 50000 });
    expect(await month('2026-02')).toEqual({ income: 0, expense: -50000 });
    await expectLedgerMatchesBalances();

    const reloaded = await get<TxRow>(`/transactions/${original.id}`);
    expect(reloaded).toMatchObject({ amount: 50000, is_active: 1, returned_by_transaction_id: returned.id });
  });

  it('mirrors an income', async () => {
    const [income] = await create({ category_id: INCOME_CATEGORY, amount: 70000, type: 'income' });
    const returned = await returnOk(income.id, JAN);

    expect(returned).toMatchObject({ type: 'income', amount: -70000 });
    expect(await balance(bankPrimary)).toBe(0);
    expect(await month('2026-01')).toEqual({ income: 0, expense: 0 });
  });

  it('mirrors a transfer together with its fee', async () => {
    const { main, fee } = await createTransfer();
    expect(await balance(bankPrimary)).toBe(-102500);

    const returned = await returnOk(main.id);
    expect(returned).toMatchObject({ type: 'transfer', transfer_to: bankSecondary, amount: -100000, fee: null });

    const returnedFee = (await listActive()).find((row) => row.parent_transaction_id === returned.id);
    expect(returnedFee).toMatchObject({ category_id: fee.category_id, amount: -2500, type: 'expense' });

    expect(await balance(bankPrimary)).toBe(0);
    expect(await balance(bankSecondary)).toBe(0);
    await expectLedgerMatchesBalances();
  });

  it('keeps a credit card return pending so it reduces the next card payment', async () => {
    const date = unix('2026-06-01T00:00:00Z');
    const purchase = await createExpense({ account_id: creditCard, date, amount: 30000 });
    const kept = await createExpense({ account_id: creditCard, date, amount: 20000 });
    const returned = await returnOk(purchase.id, date);
    expect(returned.paid_status).toBe('settle');
    expect(await balance(creditCard)).toBe(-20000);

    const res = await send('POST', `/accounts/${creditCard}/payments`, {
      payment_account_id: bankPrimary,
      transaction_ids: [purchase.id, kept.id, returned.id],
      anchor_month: '2026-06',
    });
    expect(res.status).toBe(201);
    const payment = (await res.json()) as { payment: TxRow; total_amount: number };
    expect(payment.total_amount).toBe(20000);
    expect(await balance(creditCard)).toBe(0);

    expect((await send('POST', `/transactions/${payment.payment.id}/return`, { date })).status).toBe(400);
  });

  it('settles a card purchase and its return without a payment when they cancel out', async () => {
    const date = unix('2026-06-01T00:00:00Z');
    const purchase = await createExpense({ account_id: creditCard, date });
    const returned = await returnOk(purchase.id, date);

    const res = await send('POST', `/accounts/${creditCard}/payments`, {
      payment_account_id: bankPrimary,
      transaction_ids: [purchase.id, returned.id],
      anchor_month: '2026-06',
    });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ payment: null, total_amount: 0 });

    const rows = await listActive();
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.paid_status === 'paid')).toBe(true);
    expect(await balance(bankPrimary)).toBe(0);
    expect(await balance(creditCard)).toBe(0);
  });

  it('makes a card purchase owed again when its settled return is deleted', async () => {
    const date = unix('2026-06-01T00:00:00Z');
    const pay = (ids: string[]) => send('POST', `/accounts/${creditCard}/payments`, {
      payment_account_id: bankPrimary, transaction_ids: ids, anchor_month: '2026-06',
    });
    const purchase = await createExpense({ account_id: creditCard, date });
    const kept = await createExpense({ account_id: creditCard, date, amount: 20000 });
    const returned = await returnOk(purchase.id, date);
    expect((await pay([purchase.id, kept.id, returned.id])).status).toBe(201);

    await send('DELETE', `/transactions/${returned.id}`);
    expect(await balance(creditCard)).toBe(-50000);
    expect(await get<TxRow>(`/transactions/${purchase.id}`)).toMatchObject({ paid_status: 'settle', payment_transaction_id: null });

    expect((await pay([purchase.id])).status).toBe(201);
    expect(await balance(creditCard)).toBe(0);
    await expectLedgerMatchesBalances();
  });

  it('keeps a paid card purchase paid when its pending return is deleted', async () => {
    const date = unix('2026-06-01T00:00:00Z');
    const purchase = await createExpense({ account_id: creditCard, date });
    await send('POST', `/accounts/${creditCard}/payments`, {
      payment_account_id: bankPrimary, transaction_ids: [purchase.id], anchor_month: '2026-06',
    });
    const returned = await returnOk(purchase.id, date);

    await send('DELETE', `/transactions/${returned.id}`);
    expect(await get<TxRow>(`/transactions/${purchase.id}`)).toMatchObject({ paid_status: 'paid' });
    expect(await balance(creditCard)).toBe(0);
  });

  it('rejects a second return, a return of a return, a lone fee, a deleted row and a missing date', async () => {
    const original = await createExpense();
    const returned = await returnOk(original.id);
    expect((await send('POST', `/transactions/${original.id}/return`, { date: FEB })).status).toBe(409);
    expect((await send('POST', `/transactions/${returned.id}/return`, { date: FEB })).status).toBe(400);
    expect(await balance(bankPrimary)).toBe(0);

    const { fee } = await createTransfer();
    expect((await send('POST', `/transactions/${fee.id}/return`, { date: FEB })).status).toBe(400);

    const deleted = await createExpense();
    await send('DELETE', `/transactions/${deleted.id}`);
    expect((await send('POST', `/transactions/${deleted.id}/return`, { date: FEB })).status).toBe(404);

    const undated = await createExpense();
    expect((await send('POST', `/transactions/${undated.id}/return`, {})).status).toBe(400);
  });

  it('creates only one return when two requests race', async () => {
    const original = await createExpense();
    const responses = await Promise.all([
      send('POST', `/transactions/${original.id}/return`, { date: FEB }),
      send('POST', `/transactions/${original.id}/return`, { date: FEB }),
    ]);
    expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(await balance(bankPrimary)).toBe(0);
  });

  it('is forbidden for reimbursement users', async () => {
    const purchase = await createExpense({ account_id: creditCard });
    const userRes = await send('POST', '/users', {
      username: 'return-reimburse',
      email: 'return-reimburse@example.com',
      password: 'password123',
      role: 'reimbursement',
      assigned_account_ids: [creditCard],
    });
    expect(userRes.status).toBe(201);
    const loginRes = await send('POST', '/auth/login', { username: 'return-reimburse', password: 'password123' });
    const { token } = (await loginRes.json()) as { token: string };

    const res = await send('POST', `/transactions/${purchase.id}/return`, { date: FEB }, {
      ...JSON_HEADERS,
      Authorization: `Bearer ${token}`,
    });
    expect(res.status).toBe(403);
  });

  it('deleting the return restores the original, which can then be returned again', async () => {
    const { main } = await createTransfer();
    const returned = await returnOk(main.id);

    expect((await send('DELETE', `/transactions/${returned.id}`)).status).toBe(200);
    expect(await balance(bankPrimary)).toBe(-102500);
    expect(await balance(bankSecondary)).toBe(100000);
    expect(await listActive()).toHaveLength(2);

    expect((await send('PUT', `/transactions/${returned.id}`, { is_active: true })).status).toBe(409);

    await returnOk(main.id);
    expect(await balance(bankPrimary)).toBe(0);
    await expectLedgerMatchesBalances();
  });

  it.each([['soft', ''], ['hard', '?hard=true']])('%s-deleting the original also removes its return', async (_label, query) => {
    const { main } = await createTransfer({ date: FEB });
    await returnOk(main.id, JAN);

    expect((await send('DELETE', `/transactions/${main.id}${query}`)).status).toBe(200);
    expect(await listActive()).toEqual([]);
    expect(await balance(bankPrimary)).toBe(0);
    expect(await balance(bankSecondary)).toBe(0);
    expect(await month('2026-01')).toEqual({ income: 0, expense: 0 });
    expect(await month('2026-02')).toEqual({ income: 0, expense: 0 });
    await expectLedgerMatchesBalances();
  });

  it('locks mirrored fields on both sides but keeps date and note editable', async () => {
    const original = await createExpense();
    const returned = await returnOk(original.id);

    for (const id of [original.id, returned.id]) {
      expect((await send('PUT', `/transactions/${id}`, { amount: 1 })).status).toBe(409);
      expect((await send('PUT', `/transactions/${id}`, { category_id: OTHER_EXPENSE_CATEGORY })).status).toBe(409);
      expect((await send('PUT', `/transactions/${id}`, { account_id: bankSecondary })).status).toBe(409);
      expect((await send('PUT', `/transactions/${id}`, { is_active: false })).status).toBe(409);
    }

    const res = await send('PUT', `/transactions/${returned.id}`, {
      date: JAN,
      note: 'Ukuran salah',
      amount: returned.amount,
      category_id: returned.category_id,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ date: JAN, note: 'Ukuran salah', amount: -50000 });
    expect(await balance(bankPrimary)).toBe(0);
    expect(await month('2026-01')).toEqual({ income: 0, expense: 0 });
    expect(await month('2026-02')).toEqual({ income: 0, expense: 0 });
  });

  it('locks the fee row of a returned transfer', async () => {
    const { main, fee } = await createTransfer();
    await returnOk(main.id);

    expect((await send('PUT', `/transactions/${fee.id}`, { amount: 5 })).status).toBe(409);
    expect((await send('DELETE', `/transactions/${fee.id}`)).status).toBe(409);
    await expectLedgerMatchesBalances();
  });

  it('ignores the refill of a returned purchase in the forecast until the return is deleted', async () => {
    const itemRes = await send('POST', '/tracked-items', {
      name: 'Sabun', category_id: SUPPLIES_CATEGORY, unit: 'pcs', warning_days: 3,
    });
    expect(itemRes.status).toBe(201);
    const item = (await itemRes.json()) as { id: string };
    const refill = { category_id: SUPPLIES_CATEGORY, tracked_item_id: item.id, refill_quantity: 10 };
    await createExpense({ ...refill, date: JAN });
    const second = await createExpense({ ...refill, date: FEB });
    const ready = async () => (await get<{ forecast_ready: number }>(`/tracked-items/${item.id}`)).forecast_ready;
    expect(await ready()).toBe(1);

    const returned = await returnOk(second.id);
    expect(await ready()).toBe(0);

    await send('DELETE', `/transactions/${returned.id}`);
    expect(await ready()).toBe(1);
  });

  it('removing a CSV import with its transactions also removes their returns', async () => {
    const form = new FormData();
    form.set('account_id', bankPrimary);
    form.set('date', String(JAN));
    form.set('file', new File(['amount,description\n20000,Snack\n5000,Teh'], 'returns.csv', { type: 'text/csv' }));
    const parseRes = await SELF.fetch('https://example.com/transactions/import-csv/parse', { method: 'POST', headers: AUTH, body: form });
    const draft = (await parseRes.json()) as { file_hash: string; file_name: string; draft_items: Array<Record<string, unknown>> };
    const commitRes = await send('POST', '/transactions/import-csv/commit', {
      account_id: bankPrimary,
      date: JAN,
      file_hash: draft.file_hash,
      file_name: draft.file_name,
      draft_items: draft.draft_items.map((row) => ({ ...row, category_id: EXPENSE_CATEGORY })),
    });
    expect(commitRes.status).toBe(201);
    const [imported] = (await commitRes.json()) as TxRow[];
    await returnOk(imported.id);

    const imports = await get<Array<{ id: string; file_name: string }>>('/transactions/csv-imports');
    const record = imports.find((row) => row.file_name === 'returns.csv');
    const res = await send('DELETE', `/transactions/csv-imports/${record?.id}?with_transactions=true`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ transactions_removed: 2 });
    expect(await listActive()).toEqual([]);
    expect(await balance(bankPrimary)).toBe(0);
    await expectLedgerMatchesBalances();
  });
});
