-- Migration 026: Hỗ trợ đăng nhập Google cho khách hàng (không liên kết tài khoản mật khẩu)

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS google_id VARCHAR(255),
    ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(20) NOT NULL DEFAULT 'local';

ALTER TABLE public.users
    ALTER COLUMN password DROP NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_users_auth_provider'
          AND conrelid = 'public.users'::regclass
    ) THEN
        ALTER TABLE public.users
            ADD CONSTRAINT chk_users_auth_provider
            CHECK (auth_provider IN ('local', 'google'));
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_google_id
    ON public.users (google_id)
    WHERE google_id IS NOT NULL;
