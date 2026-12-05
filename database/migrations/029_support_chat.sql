-- Migration 029: Live Customer Support Chat (support_conversation & support_message)

BEGIN;

CREATE TABLE IF NOT EXISTS public.support_conversation (
    conversation_id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    assigned_staff_id INTEGER REFERENCES public.users(user_id) ON DELETE SET NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'assigned', 'closed')),
    last_message_preview TEXT,
    last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    customer_unread_count INTEGER NOT NULL DEFAULT 0
        CHECK (customer_unread_count >= 0),
    staff_unread_count INTEGER NOT NULL DEFAULT 0
        CHECK (staff_unread_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.support_message (
    message_id SERIAL PRIMARY KEY,
    conversation_id INTEGER NOT NULL REFERENCES public.support_conversation(conversation_id) ON DELETE CASCADE,
    sender_id INTEGER REFERENCES public.users(user_id) ON DELETE SET NULL,
    sender_role VARCHAR(20) NOT NULL
        CHECK (sender_role IN ('customer', 'staff', 'system')),
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_conversation_customer_status
    ON public.support_conversation (customer_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_conversation_last_msg
    ON public.support_conversation (last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_conversation_status_last_msg
    ON public.support_conversation (status, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_message_conv_created
    ON public.support_message (conversation_id, created_at ASC, message_id ASC);

COMMIT;
