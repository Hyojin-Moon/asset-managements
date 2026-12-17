-- 카드 명세서: 취소·중복 자동 제외, 고정지출 자동 반영 (1회 실행)
BEGIN;

-- 고정지출에 연결할 카드 가맹점 키워드
ALTER TABLE budget_items ADD COLUMN card_keywords TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE card_statement_rows
  ADD COLUMN approval_no TEXT,
  -- 자동 제외 사유. partial은 이미 등록된 거래의 금액만 줄이는 부분취소
  ADD COLUMN exclude_reason TEXT CHECK (exclude_reason IN ('cancelled', 'duplicate', 'partial')),
  ADD COLUMN budget_item_id UUID REFERENCES budget_items(id) ON DELETE SET NULL,
  -- 이전 업로드로 이미 등록된 거래를 취소·수정해야 할 때 그 카드 행
  ADD COLUMN adjusts_row_id UUID REFERENCES card_statement_rows(id) ON DELETE SET NULL;

-- 기존 삼성카드 행의 승인번호 채우기 (다시 올렸을 때 중복 판정용)
UPDATE card_statement_rows r SET approval_no = r.original_data->>'8'
FROM card_statement_imports i
WHERE i.id = r.import_id AND i.card_provider = 'samsung' AND r.original_data->>'8' ~ '^[0-9]{6,}$';

CREATE INDEX idx_card_rows_approval ON card_statement_rows(family_id, approval_no);
CREATE INDEX idx_transactions_card_row ON transactions(card_statement_row_id);

-- 카드 명세서 확정. 고정지출에 연결된 행은 그 달의 예상 거래를 실제 금액으로 바꾼다
CREATE FUNCTION confirm_card_import(p_import_id UUID)
RETURNS INTEGER LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  imp card_statement_imports%ROWTYPE;
  r card_statement_rows%ROWTYPE;
  item budget_items%ROWTYPE;
  v_tx_id UUID;
  v_expected INTEGER;
  v_month DATE;
  v_count INTEGER := 0;
BEGIN
  SELECT * INTO imp FROM card_statement_imports WHERE id = p_import_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '명세서를 찾을 수 없습니다.'; END IF;
  IF imp.status <> 'reviewing' THEN RAISE EXCEPTION '이미 확정된 명세서입니다.'; END IF;

  -- 이전에 등록된 거래가 취소된 경우
  DELETE FROM transactions t USING card_statement_rows c
  WHERE c.import_id = imp.id AND c.is_excluded AND c.exclude_reason = 'cancelled'
    AND t.card_statement_row_id = c.adjusts_row_id;
  UPDATE transactions t SET amount = c.amount FROM card_statement_rows c
  WHERE c.import_id = imp.id AND c.is_excluded AND c.exclude_reason = 'partial'
    AND t.card_statement_row_id = c.adjusts_row_id;

  FOR r IN
    SELECT * FROM card_statement_rows WHERE import_id = imp.id AND NOT is_excluded
    ORDER BY transaction_date, created_at, id
  LOOP
    v_tx_id := NULL;
    item := NULL;
    IF r.budget_item_id IS NOT NULL THEN
      SELECT * INTO item FROM budget_items WHERE id = r.budget_item_id;
      v_month := date_trunc('month', r.transaction_date)::date;
      SELECT t.id, t.amount INTO v_tx_id, v_expected FROM transactions t
      WHERE t.budget_item_id = r.budget_item_id AND t.card_statement_row_id IS NULL
        AND t.transaction_date >= v_month AND t.transaction_date < v_month + INTERVAL '1 month'
        AND NOT EXISTS (SELECT 1 FROM loan_payments lp WHERE lp.transaction_id = t.id)
      ORDER BY t.created_at LIMIT 1;
    END IF;

    IF v_tx_id IS NOT NULL THEN
      UPDATE transactions SET amount = r.amount, transaction_date = r.transaction_date,
        card_provider = imp.card_provider, card_statement_row_id = r.id,
        memo = r.merchant_name || ' (예상 ' || to_char(v_expected, 'FM999,999,999,999') || '원)'
      WHERE id = v_tx_id;
    ELSE
      INSERT INTO transactions (family_id, type, category_id, person_type, description, amount, transaction_date,
        is_emergency, card_provider, card_statement_row_id, budget_item_id, memo, created_by)
      VALUES (imp.family_id, 'expense', COALESCE(item.category_id, r.category_id), COALESCE(item.person_type, imp.person_type),
        COALESCE(item.name, r.merchant_name), r.amount, r.transaction_date, false, imp.card_provider, r.id, item.id,
        CASE WHEN item.id IS NOT NULL THEN r.merchant_name END, auth.uid());
    END IF;
    v_count := v_count + 1;
  END LOOP;

  UPDATE card_statement_imports SET status = 'confirmed', confirmed_at = now() WHERE id = imp.id;
  RETURN v_count;
END $$;

REVOKE EXECUTE ON FUNCTION confirm_card_import(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION confirm_card_import(UUID) TO authenticated;

COMMIT;
