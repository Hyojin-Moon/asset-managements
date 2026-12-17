-- 자산(집 등) 관리 추가 (1회 실행, 기존 데이터 변경 없음)
BEGIN;

CREATE TABLE assets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  family_id UUID REFERENCES families(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('home', 'car', 'other')),
  person_type person_type NOT NULL,
  value BIGINT NOT NULL CHECK (value >= 0),
  valued_on DATE NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX idx_assets_family ON assets(family_id);

-- 시세 변경 기록 (하루에 한 건)
CREATE TABLE asset_valuations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  asset_id UUID REFERENCES assets(id) ON DELETE CASCADE NOT NULL,
  family_id UUID REFERENCES families(id) ON DELETE CASCADE NOT NULL,
  value BIGINT NOT NULL CHECK (value >= 0),
  valued_on DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE (asset_id, valued_on)
);
CREATE INDEX idx_asset_valuations_family ON asset_valuations(family_id);

-- 자산을 담보로 한 대출 (한 자산에 여러 대출 가능)
ALTER TABLE loans ADD COLUMN asset_id UUID REFERENCES assets(id) ON DELETE SET NULL;
CREATE INDEX idx_loans_asset ON loans(asset_id);

CREATE TRIGGER update_assets_updated_at
  BEFORE UPDATE ON assets FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_valuations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "select_assets" ON assets FOR SELECT USING (family_id = get_my_family_id());
CREATE POLICY "insert_assets" ON assets FOR INSERT WITH CHECK (family_id = get_my_family_id());
CREATE POLICY "update_assets" ON assets FOR UPDATE USING (family_id = get_my_family_id());
CREATE POLICY "select_asset_valuations" ON asset_valuations FOR SELECT USING (family_id = get_my_family_id());
CREATE POLICY "insert_asset_valuations" ON asset_valuations FOR INSERT WITH CHECK (family_id = get_my_family_id());
CREATE POLICY "update_asset_valuations" ON asset_valuations FOR UPDATE USING (family_id = get_my_family_id());

-- 자산 저장 + 시세 기록 + 대출 연결을 한 번에 처리 (p_id가 NULL이면 추가)
CREATE FUNCTION save_asset(
  p_id UUID, p_name TEXT, p_kind TEXT, p_person person_type,
  p_value BIGINT, p_date DATE, p_description TEXT, p_loan_ids UUID[]
) RETURNS VOID LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_family UUID := get_my_family_id();
  v_id UUID := p_id;
  v_old BIGINT;
BEGIN
  IF v_id IS NULL THEN
    INSERT INTO assets (family_id, name, kind, person_type, value, valued_on, description)
    VALUES (v_family, p_name, p_kind, p_person, p_value, p_date, p_description)
    RETURNING id INTO v_id;
  ELSE
    SELECT value INTO v_old FROM assets WHERE id = v_id AND is_active FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '자산을 찾을 수 없습니다.'; END IF;
    UPDATE assets SET name = p_name, kind = p_kind, person_type = p_person, value = p_value,
      valued_on = CASE WHEN v_old = p_value THEN valued_on ELSE p_date END, description = p_description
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

-- 자산 삭제: 연결된 대출은 남기고 연결만 푼다
CREATE FUNCTION delete_asset(p_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  UPDATE assets SET is_active = false WHERE id = p_id AND is_active;
  IF NOT FOUND THEN RAISE EXCEPTION '자산을 찾을 수 없습니다.'; END IF;
  UPDATE loans SET asset_id = NULL WHERE asset_id = p_id;
END $$;

REVOKE EXECUTE ON FUNCTION save_asset(UUID, TEXT, TEXT, person_type, BIGINT, DATE, TEXT, UUID[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION delete_asset(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION save_asset(UUID, TEXT, TEXT, person_type, BIGINT, DATE, TEXT, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_asset(UUID) TO authenticated;
GRANT SELECT, INSERT, UPDATE ON assets, asset_valuations TO authenticated;

COMMIT;
