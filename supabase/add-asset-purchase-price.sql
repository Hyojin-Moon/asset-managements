-- 자산 매입가 추가 (add-assets.sql 이후 1회 실행, 기존 데이터 변경 없음)
BEGIN;

ALTER TABLE assets ADD COLUMN purchase_price BIGINT CHECK (purchase_price > 0);

DROP FUNCTION save_asset(UUID, TEXT, TEXT, person_type, BIGINT, DATE, TEXT, UUID[]);
CREATE FUNCTION save_asset(
  p_id UUID, p_name TEXT, p_kind TEXT, p_person person_type,
  p_value BIGINT, p_date DATE, p_description TEXT, p_loan_ids UUID[],
  p_purchase_price BIGINT DEFAULT NULL
) RETURNS VOID LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_family UUID := get_my_family_id();
  v_id UUID := p_id;
  v_old BIGINT;
BEGIN
  IF v_id IS NULL THEN
    INSERT INTO assets (family_id, name, kind, person_type, value, valued_on, description, purchase_price)
    VALUES (v_family, p_name, p_kind, p_person, p_value, p_date, p_description, p_purchase_price)
    RETURNING id INTO v_id;
  ELSE
    SELECT value INTO v_old FROM assets WHERE id = v_id AND is_active FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '자산을 찾을 수 없습니다.'; END IF;
    UPDATE assets SET name = p_name, kind = p_kind, person_type = p_person, value = p_value,
      valued_on = CASE WHEN v_old = p_value THEN valued_on ELSE p_date END, description = p_description,
      purchase_price = p_purchase_price
    WHERE id = v_id;
  END IF;

  IF v_old IS DISTINCT FROM p_value THEN
    INSERT INTO asset_valuations (asset_id, family_id, value, valued_on)
    VALUES (v_id, v_family, p_value, p_date)
    ON CONFLICT (asset_id, valued_on) DO UPDATE SET value = EXCLUDED.value;
  END IF;

  UPDATE loans SET asset_id = NULL WHERE asset_id = v_id AND NOT (id = ANY (p_loan_ids));
  UPDATE loans SET asset_id = v_id WHERE id = ANY (p_loan_ids) AND asset_id IS DISTINCT FROM v_id;
END $$;

REVOKE EXECUTE ON FUNCTION save_asset(UUID, TEXT, TEXT, person_type, BIGINT, DATE, TEXT, UUID[], BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION save_asset(UUID, TEXT, TEXT, person_type, BIGINT, DATE, TEXT, UUID[], BIGINT) TO authenticated;

COMMIT;
