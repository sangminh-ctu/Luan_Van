-- Migration 031: Password Reset OTP table
-- Convention: An OTP row is valid when used_at IS NULL AND expires_at > NOW() AND attempts < 5,
-- and it is the latest row for that user_id.

BEGIN;

CREATE TABLE IF NOT EXISTS public.password_reset_otp (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    otp_hash VARCHAR(64) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    used_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_otp_user_created
    ON public.password_reset_otp (user_id, created_at DESC);

COMMIT;
