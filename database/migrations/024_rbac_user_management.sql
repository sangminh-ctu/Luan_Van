-- Migration 024: Quản lý nhân sự (staff_profile) & Phân quyền 4 vai trò (RBAC)

-- 1. Mở rộng vai trò trên bảng users: customer, admin, manager, warehouse_staff
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users
    ADD CONSTRAINT users_role_check
    CHECK (role IN ('customer', 'admin', 'manager', 'warehouse_staff'));

-- 2. Bảng hồ sơ nhân viên (quan hệ 1-1 với users, chỉ dành cho tài khoản nội bộ)
CREATE TABLE IF NOT EXISTS public.staff_profile (
    user_id INTEGER PRIMARY KEY REFERENCES public.users(user_id) ON DELETE CASCADE,
    staff_code VARCHAR(20) NOT NULL,
    department VARCHAR(100),
    created_by INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT staff_profile_code_format CHECK (staff_code ~ '^[A-Z0-9_-]{3,20}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_staff_profile_code
    ON public.staff_profile (upper(staff_code));

-- Trigger CSDL khóa bất biến staff_code & chỉ cho phép Admin tạo hồ sơ nhân sự nội bộ
CREATE OR REPLACE FUNCTION public.enforce_staff_profile_rules()
RETURNS trigger AS $$
DECLARE
    target_role TEXT;
    creator_role TEXT;
BEGIN
    IF TG_OP = 'UPDATE' AND upper(NEW.staff_code) IS DISTINCT FROM upper(OLD.staff_code) THEN
        RAISE EXCEPTION 'Mã nhân viên không được phép thay đổi sau khi tạo'
            USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.staff_code IS DISTINCT FROM OLD.staff_code THEN
        RAISE EXCEPTION 'Mã nhân viên không được phép thay đổi sau khi tạo'
            USING ERRCODE = '23514';
    END IF;

    SELECT role INTO target_role FROM public.users WHERE user_id = NEW.user_id;
    IF target_role IS NULL OR target_role = 'customer' THEN
        RAISE EXCEPTION 'Chỉ tài khoản nhân sự nội bộ mới được có hồ sơ nhân viên'
            USING ERRCODE = '23514';
    END IF;

    IF TG_OP = 'INSERT' THEN
        SELECT role INTO creator_role FROM public.users WHERE user_id = NEW.created_by;
        IF creator_role IS DISTINCT FROM 'admin' THEN
            RAISE EXCEPTION 'Chỉ quản trị viên mới có quyền tạo hồ sơ nhân viên'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_staff_profile_rules ON public.staff_profile;
CREATE TRIGGER trg_staff_profile_rules
    BEFORE INSERT OR UPDATE ON public.staff_profile
    FOR EACH ROW EXECUTE FUNCTION public.enforce_staff_profile_rules();

-- 3. Bảng nhật ký quản trị tài khoản (tạo nhân viên, đổi vai trò, đặt lại mật khẩu)
CREATE TABLE IF NOT EXISTS public.user_audit_event (
    event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    action VARCHAR(30) NOT NULL CHECK (action IN ('created_staff', 'role_changed', 'password_reset')),
    previous_value VARCHAR(50),
    new_value VARCHAR(50),
    reason VARCHAR(500) NOT NULL,
    actor_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS user_audit_event_user_latest_idx
    ON public.user_audit_event (user_id, event_id DESC);

-- 4. Bổ sung người lập & người duyệt trên phiếu kho
ALTER TABLE public.stock_receipt
    ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES public.users(user_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS approved_by INTEGER REFERENCES public.users(user_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
