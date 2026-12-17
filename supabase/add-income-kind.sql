-- 고정 수입이 아닌 '그 외 들어온 돈'의 종류 (1회 실행). NULL이면 급여 등 고정 수입
BEGIN;
ALTER TABLE transactions
  ADD COLUMN income_kind TEXT CHECK (income_kind IN ('allowance', 'event', 'bonus', 'refund', 'other')),
  ADD CONSTRAINT income_kind_only_for_income CHECK (income_kind IS NULL OR type = 'income');
CREATE INDEX idx_transactions_income_kind ON transactions(family_id, transaction_date) WHERE income_kind IS NOT NULL;
NOTIFY pgrst, 'reload schema';
COMMIT;
