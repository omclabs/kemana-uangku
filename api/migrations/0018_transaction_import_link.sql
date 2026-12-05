-- Link transactions to the CSV import that created them, so an import can be
-- listed and removed together with its rows. Imports made before this
-- migration have no link.
ALTER TABLE transactions ADD COLUMN import_id TEXT NULL;
CREATE INDEX idx_transactions_import_id ON transactions(import_id) WHERE import_id IS NOT NULL;
