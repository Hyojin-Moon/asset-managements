-- 만기 없는 대출 허용: 이자만 내다가 원할 때 원금을 갚는 방식 (1회 실행, 기존 데이터 변경 없음)
BEGIN;
ALTER TABLE loans ALTER COLUMN maturity_month DROP NOT NULL;
ALTER TABLE loans ADD CONSTRAINT loans_no_maturity_is_bullet
  CHECK (maturity_month IS NOT NULL OR repayment_type = 'bullet');
COMMIT;
