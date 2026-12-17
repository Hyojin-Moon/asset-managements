-- 기존 DB에 '매년' 반복 유형 추가 (데이터 유지, 1회 실행)
ALTER TYPE recurrence_type ADD VALUE IF NOT EXISTS 'yearly';
