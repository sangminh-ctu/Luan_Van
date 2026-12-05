-- Migration 032: Giới hạn độ dài cột full_name, email, password trong bảng users thành VARCHAR(100)

BEGIN;

ALTER TABLE public.users
    ALTER COLUMN full_name TYPE VARCHAR(100),
    ALTER COLUMN email TYPE VARCHAR(100),
    ALTER COLUMN password TYPE VARCHAR(100);

COMMIT;
