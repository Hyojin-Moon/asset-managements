-- 대출 관리 추가 (기존 데이터 변경 없음, 1회 실행)
BEGIN;

CREATE TABLE loans (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  family_id UUID REFERENCES families(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  person_type person_type NOT NULL,
  principal_amount BIGINT NOT NULL CHECK (principal_amount > 0),
  current_balance BIGINT NOT NULL CHECK (current_balance >= 0),
  interest_rate NUMERIC(6,3) NOT NULL DEFAULT 0 CHECK (interest_rate >= 0),
  repayment_type TEXT NOT NULL CHECK (repayment_type IN ('equal_payment', 'equal_principal', 'bullet')),
  start_month DATE NOT NULL,
  maturity_month DATE NOT NULL,
  grace_months INTEGER NOT NULL DEFAULT 0 CHECK (grace_months >= 0),
  payment_day INTEGER CHECK (payment_day BETWEEN 1 AND 31),
  budget_item_id UUID REFERENCES budget_items(id) ON DELETE SET NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  CHECK (maturity_month > start_month)
);
CREATE INDEX idx_loans_family ON loans(family_id);

CREATE TABLE loan_payments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  loan_id UUID REFERENCES loans(id) ON DELETE CASCADE NOT NULL,
  family_id UUID REFERENCES families(id) ON DELETE CASCADE NOT NULL,
  principal BIGINT NOT NULL DEFAULT 0 CHECK (principal >= 0),
  interest BIGINT NOT NULL DEFAULT 0 CHECK (interest >= 0),
  payment_date DATE NOT NULL,
  memo TEXT,
  transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
  -- 기존 거래에 연결한 경우의 원래 금액. NULL이면 상환 기록이 만든 거래
  transaction_prev_amount INTEGER,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  CHECK (principal + interest > 0)
);
CREATE INDEX idx_loan_payments_loan ON loan_payments(loan_id, payment_date);
CREATE INDEX idx_loan_payments_family ON loan_payments(family_id, payment_date);
CREATE INDEX idx_loan_payments_tx ON loan_payments(transaction_id);

CREATE TRIGGER update_loans_updated_at
  BEFORE UPDATE ON loans FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE loan_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "select_loans" ON loans FOR SELECT USING (family_id = get_my_family_id());
CREATE POLICY "insert_loans" ON loans FOR INSERT WITH CHECK (family_id = get_my_family_id());
CREATE POLICY "update_loans" ON loans FOR UPDATE USING (family_id = get_my_family_id());
CREATE POLICY "select_loan_payments" ON loan_payments FOR SELECT USING (family_id = get_my_family_id());
CREATE POLICY "insert_loan_payments" ON loan_payments FOR INSERT WITH CHECK (family_id = get_my_family_id());
CREATE POLICY "delete_loan_payments" ON loan_payments FOR DELETE USING (family_id = get_my_family_id());

-- 상환 기록 + 잔액 차감 + 거래내역 반영을 한 번에 처리
CREATE FUNCTION record_loan_payment(
  p_loan_id UUID, p_principal BIGINT, p_interest BIGINT,
  p_date DATE, p_memo TEXT, p_add_transaction BOOLEAN
) RETURNS VOID LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  l loans%ROWTYPE;
  v_tx_id UUID;
  v_prev INTEGER;
  v_has_item_tx BOOLEAN := false;
  v_category UUID;
  v_month DATE := date_trunc('month', p_date)::date;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan_id AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '대출을 찾을 수 없습니다.'; END IF;
  IF p_principal > l.current_balance THEN RAISE EXCEPTION '원금이 남은 잔액보다 큽니다.'; END IF;

  IF p_add_transaction THEN
    IF l.budget_item_id IS NOT NULL THEN
      SELECT category_id INTO v_category FROM budget_items WHERE id = l.budget_item_id;
      SELECT EXISTS (
        SELECT 1 FROM transactions WHERE budget_item_id = l.budget_item_id
          AND transaction_date >= v_month AND transaction_date < v_month + INTERVAL '1 month'
      ) INTO v_has_item_tx;
      -- 자동 등록된 이번 달 거래가 있으면 새로 만들지 않고 연결
      SELECT t.id, t.amount INTO v_tx_id, v_prev FROM transactions t
      WHERE t.budget_item_id = l.budget_item_id
        AND t.transaction_date >= v_month AND t.transaction_date < v_month + INTERVAL '1 month'
        AND NOT EXISTS (SELECT 1 FROM loan_payments lp WHERE lp.transaction_id = t.id)
      ORDER BY t.transaction_date LIMIT 1;
    END IF;

    IF v_tx_id IS NOT NULL THEN
      UPDATE transactions SET amount = p_principal + p_interest WHERE id = v_tx_id;
    ELSE
      INSERT INTO transactions (family_id, type, category_id, person_type, description, amount,
        transaction_date, is_emergency, budget_item_id, memo, created_by)
      VALUES (l.family_id, 'expense', v_category, l.person_type, l.name || ' 상환', p_principal + p_interest,
        p_date, false, CASE WHEN v_has_item_tx THEN NULL ELSE l.budget_item_id END, '대출 상환', auth.uid())
      RETURNING id INTO v_tx_id;
    END IF;
  END IF;

  INSERT INTO loan_payments (loan_id, family_id, principal, interest, payment_date, memo, transaction_id, transaction_prev_amount)
  VALUES (l.id, l.family_id, p_principal, p_interest, p_date, p_memo, v_tx_id, v_prev);
  UPDATE loans SET current_balance = current_balance - p_principal WHERE id = l.id;
END $$;

-- 상환 기록 취소: 잔액과 거래내역을 기록 전으로 되돌린다
CREATE FUNCTION delete_loan_payment(p_payment_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE p loan_payments%ROWTYPE;
BEGIN
  DELETE FROM loan_payments WHERE id = p_payment_id RETURNING * INTO p;
  IF NOT FOUND THEN RAISE EXCEPTION '상환 기록을 찾을 수 없습니다.'; END IF;
  UPDATE loans SET current_balance = current_balance + p.principal WHERE id = p.loan_id;
  IF p.transaction_id IS NOT NULL THEN
    IF p.transaction_prev_amount IS NULL THEN
      DELETE FROM transactions WHERE id = p.transaction_id;
    ELSE
      UPDATE transactions SET amount = p.transaction_prev_amount WHERE id = p.transaction_id;
    END IF;
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION record_loan_payment(UUID, BIGINT, BIGINT, DATE, TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION delete_loan_payment(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION record_loan_payment(UUID, BIGINT, BIGINT, DATE, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_loan_payment(UUID) TO authenticated;
GRANT SELECT, INSERT, UPDATE ON loans TO authenticated;
GRANT SELECT, INSERT, DELETE ON loan_payments TO authenticated;

COMMIT;
