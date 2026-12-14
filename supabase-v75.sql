BEGIN;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS finance_account text;
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_finance_account_v75_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_finance_account_v75_check CHECK (finance_account IS NULL OR finance_account IN ('unassigned','cash','bank','pos'));
COMMIT;
NOTIFY pgrst, 'reload schema';
