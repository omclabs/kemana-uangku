-- Link a return to the transaction it reverses. A return is a normal row with
-- the same type, accounts and category and the negated amount.
ALTER TABLE transactions
ADD COLUMN return_of_transaction_id TEXT NULL REFERENCES transactions(id) ON DELETE CASCADE;

-- One active return per transaction.
CREATE UNIQUE INDEX idx_transactions_return_of_transaction_id
ON transactions(return_of_transaction_id)
WHERE return_of_transaction_id IS NOT NULL AND is_active = 1;

-- The unique index is partial, so lookups by this column need their own.
CREATE INDEX idx_transactions_return_of ON transactions(return_of_transaction_id);
