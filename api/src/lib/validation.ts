import { z } from 'zod';

const MAX_AMOUNT = 999_999_999;
// Loans can owe more than one transaction may move.
const MIN_BALANCE = -99_999_999_999;
// 31 December 2099. A date beyond what SQLite can format breaks the monthly
// balance rebuild, and with it every later write.
const MAX_DATE = 4_102_444_799;

const unixDate = z.number().int().min(0).max(MAX_DATE);
const signedAmount = z.number().finite().min(-MAX_AMOUNT).max(MAX_AMOUNT)
  .refine((value) => value !== 0, { message: 'amount must not be zero' });

export const categoryCreate = z.object({
  name: z.string().min(1).max(200),
  type: z.enum(['income', 'expense']),
  parent_id: z.string().min(1).nullable().optional(),
  budget_monthly: z.number().nonnegative().finite().max(MAX_AMOUNT).optional(),
  icon: z.string().min(1).max(40).nullable().optional(),
});

export const categoryUpdate = categoryCreate.partial().extend({
  is_active: z.boolean().optional(),
});

export const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const yearKey = z.string().regex(/^\d{4}$/);

export const budgetUpsert = z.object({
  items: z.array(
    z.object({
      category_id: z.string().min(1),
      amount: z.number().nonnegative().finite().max(MAX_AMOUNT),
    })
  ),
});

export const budgetYearSeed = z.object({
  amount: z.number().nonnegative().finite().max(MAX_AMOUNT),
});

export const accountCreate = z.object({
  name: z.string().min(1).max(200),
  type: z.enum([
    'bank',
    'cash',
    'autodebet',
    'credit_card',
    'prepaid',
    'savings',
    'investment',
    'loan',
  ]),
  balance: z.number().finite().min(MIN_BALANCE).max(MAX_AMOUNT).optional(),
  parent_id: z.string().min(1).nullable().optional(),
  credit_limit: z.number().nonnegative().finite().max(MAX_AMOUNT).nullable().optional(),
  billing_date: z.number().int().min(1).max(28).nullable().optional(),
  include_in_total: z.boolean().optional(),
  count_transfer_as_expense: z.boolean().optional(),
  visible: z.boolean().optional(),
  icon: z.string().min(1).max(40).nullable().optional(),
});

export const accountUpdate = accountCreate.partial().extend({
  is_active: z.boolean().optional(),
  // The balance the client last saw. When it no longer matches, a balance change is rejected
  // instead of silently adding an adjustment that cancels transactions entered since.
  balance_before: z.number().finite().optional(),
});

export const configUpdate = z.object({
  version: z.string().optional(),
  default_timezone: z.string().optional(),
  currency: z.string().optional(),
});

export const configClearData = z.object({
  confirmation: z.literal('CLEAR ALL DATA'),
  current_password: z.string().min(1),
});

export const userCreate = z.object({
  username: z.string().min(3).max(100),
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
  role: z.enum(['admin', 'user', 'reimbursement']).optional(),
  assigned_account_ids: z.array(z.string().min(1)).optional(),
});

export const userUpdate = userCreate.partial().extend({
  is_active: z.boolean().optional(),
});

export const authLogin = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(128),
});

export const changePassword = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(8),
});

export const transactionCreate = z
  .object({
    date: unixDate,
    account_id: z.string().min(1),
    category_id: z.string().min(1).nullable().optional(),
    amount: signedAmount,
    note: z.string().max(1000).optional(),
    merchant: z.string().trim().max(200).optional(),
    type: z.enum(['income', 'expense', 'transfer']),
    transfer_to: z.string().min(1).nullable().optional(),
    fee: z.number().nonnegative().finite().max(MAX_AMOUNT).nullable().optional(),
    tracked_item_id: z.string().min(1).nullable().optional(),
    refill_quantity: z.number().positive().nullable().optional(),
    remaining_qty_before_refill: z.number().nonnegative().nullable().optional(),
    recurring: z
      .object({
        mode: z.enum(['recurring', 'installment']),
        total: z.number().int().min(2).max(60),
      })
      .optional(),
  })
  .refine((data) => data.recurring?.mode !== 'installment' || Math.abs(data.amount) >= data.recurring.total, {
    message: 'amount must be >= installment count',
    path: ['recurring', 'total'],
  });

export const transactionReturn = z.object({
  date: unixDate,
});

export const transactionUpdate = z.object({
  date: unixDate.optional(),
  account_id: z.string().min(1).optional(),
  category_id: z.string().min(1).nullable().optional(),
  amount: signedAmount.optional(),
  note: z.string().max(1000).optional(),
  merchant: z.string().trim().max(200).nullable().optional(),
  tracked_item_id: z.string().min(1).nullable().optional(),
  refill_quantity: z.number().positive().nullable().optional(),
  remaining_qty_before_refill: z.number().nonnegative().nullable().optional(),
  is_active: z.boolean().optional(),
  paid_status: z.enum(['paid', 'settle']).optional(),
});

export const trackedItemCreate = z.object({
  name: z.string().min(1).max(200),
  category_id: z.string().min(1),
  unit: z.string().min(1).max(20),
  warning_days: z.number().int().min(1),
});

export const trackedItemUpdate = trackedItemCreate.partial().extend({
  is_active: z.boolean().optional(),
});

export const accountPaymentCreate = z.object({
  payment_account_id: z.string().min(1),
  transaction_ids: z.array(z.string().min(1)).min(1),
  anchor_month: monthKey,
});

export const receiptImportWarning = z.object({
  code: z.enum([
    'ocr_unavailable',
    'line_uncertain',
    'no_rows_detected',
    'total_mismatch',
    'missing_total',
    'missing_date',
  ]),
  message: z.string().min(1),
  row_id: z.string().min(1).optional(),
});

export const receiptImportDraftItem = z.object({
  id: z.string().min(1),
  kind: z.enum(['item', 'voucher', 'manual']),
  note: z.string().max(1000),
  amount: signedAmount,
  date: unixDate,
  category_id: z.string().min(1).nullable(),
  included: z.boolean(),
  origin: z.enum(['parsed', 'manual']),
  confidence: z.number().min(0).max(1),
  warnings: z.array(receiptImportWarning),
  raw_line: z.string().nullable(),
});

export const receiptImportCommitInput = z.object({
  account_id: z.string().min(1),
  draft_items: z.array(receiptImportDraftItem).min(1),
});

export const receiptImportMerchant = z.enum(['generic', 'superindo']);

export const csvImportDraftItem = z.object({
  id: z.string().min(1),
  amount: signedAmount,
  description: z.string().max(1000),
  merchant: z.string().trim().max(200).nullable(),
  category_id: z.string().min(1).nullable(),
  included: z.boolean(),
  raw_line: z.string().nullable(),
});

export const csvImportCommitInput = z.object({
  account_id: z.string().min(1),
  date: unixDate,
  file_hash: z.string().length(64),
  file_name: z.string().max(255).nullable().optional(),
  draft_items: z.array(csvImportDraftItem).min(1),
});

export type CategoryCreate = z.infer<typeof categoryCreate>;
export type CategoryUpdate = z.infer<typeof categoryUpdate>;
export type BudgetUpsert = z.infer<typeof budgetUpsert>;
export type BudgetYearSeed = z.infer<typeof budgetYearSeed>;
export type AccountCreate = z.infer<typeof accountCreate>;
export type AccountUpdate = z.infer<typeof accountUpdate>;
export type ConfigUpdate = z.infer<typeof configUpdate>;
export type ConfigClearData = z.infer<typeof configClearData>;
export type UserCreate = z.infer<typeof userCreate>;
export type UserUpdate = z.infer<typeof userUpdate>;
export type AuthLogin = z.infer<typeof authLogin>;
export type ChangePassword = z.infer<typeof changePassword>;
export type TransactionCreate = z.infer<typeof transactionCreate>;
export type TransactionReturn = z.infer<typeof transactionReturn>;
export type TransactionUpdate = z.infer<typeof transactionUpdate>;
export type TrackedItemCreate = z.infer<typeof trackedItemCreate>;
export type TrackedItemUpdate = z.infer<typeof trackedItemUpdate>;
export type AccountPaymentCreate = z.infer<typeof accountPaymentCreate>;
export type ReceiptImportWarning = z.infer<typeof receiptImportWarning>;
export type ReceiptImportDraftItem = z.infer<typeof receiptImportDraftItem>;
export type ReceiptImportCommitInput = z.infer<typeof receiptImportCommitInput>;
export type CsvImportDraftItem = z.infer<typeof csvImportDraftItem>;
export type CsvImportCommitInput = z.infer<typeof csvImportCommitInput>;
