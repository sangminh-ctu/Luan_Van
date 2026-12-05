-- Migration 030: Ensure 1 unified support_conversation thread per customer
-- Merges any existing duplicate threads of the same customer into their primary thread,
-- then enforces UNIQUE (customer_id).

BEGIN;

-- 1. Chuyển toàn bộ tin nhắn từ các hội thoại trùng về hội thoại gốc (conversation_id nhỏ nhất của mỗi customer_id)
WITH keepers AS (
    SELECT customer_id, MIN(conversation_id) AS keep_id
    FROM public.support_conversation
    GROUP BY customer_id
    HAVING COUNT(*) > 1
)
UPDATE public.support_message m
SET conversation_id = k.keep_id
FROM public.support_conversation c
INNER JOIN keepers k ON k.customer_id = c.customer_id
WHERE m.conversation_id = c.conversation_id
  AND c.conversation_id <> k.keep_id;

-- 2. Đồng bộ trạng thái, số chưa đọc và tin nhắn cuối mới nhất về hội thoại gốc
WITH keepers AS (
    SELECT customer_id, MIN(conversation_id) AS keep_id
    FROM public.support_conversation
    GROUP BY customer_id
    HAVING COUNT(*) > 1
),
agg AS (
    SELECT
        c.customer_id,
        SUM(c.staff_unread_count)::int AS total_staff_unread,
        SUM(c.customer_unread_count)::int AS total_customer_unread,
        BOOL_OR(c.status = 'assigned') AS has_assigned,
        BOOL_OR(c.status = 'open') AS has_open,
        MAX(c.last_message_at) AS max_last_msg_at,
        MAX(c.updated_at) AS max_updated_at
    FROM public.support_conversation c
    INNER JOIN keepers k ON k.customer_id = c.customer_id
    GROUP BY c.customer_id
),
latest_msg AS (
    SELECT DISTINCT ON (k.keep_id)
        k.keep_id,
        LEFT(m.content, 160) AS preview,
        m.created_at
    FROM keepers k
    INNER JOIN public.support_message m ON m.conversation_id = k.keep_id AND m.sender_role <> 'system'
    ORDER BY k.keep_id, m.created_at DESC, m.message_id DESC
)
UPDATE public.support_conversation target
SET status = CASE
        WHEN a.has_assigned THEN 'assigned'
        WHEN a.has_open THEN 'open'
        ELSE 'closed'
    END,
    staff_unread_count = a.total_staff_unread,
    customer_unread_count = a.total_customer_unread,
    last_message_preview = COALESCE(lm.preview, target.last_message_preview),
    last_message_at = COALESCE(lm.created_at, a.max_last_msg_at),
    updated_at = a.max_updated_at
FROM keepers k
INNER JOIN agg a ON a.customer_id = k.customer_id
LEFT JOIN latest_msg lm ON lm.keep_id = k.keep_id
WHERE target.conversation_id = k.keep_id;

-- 3. Xóa các bản ghi hội thoại trùng đã được gộp
DELETE FROM public.support_conversation c
USING (
    SELECT customer_id, MIN(conversation_id) AS keep_id
    FROM public.support_conversation
    GROUP BY customer_id
    HAVING COUNT(*) > 1
) k
WHERE c.customer_id = k.customer_id
  AND c.conversation_id <> k.keep_id;

-- 4. Ràng buộc duy nhất 1 hội thoại cho mỗi khách hàng
CREATE UNIQUE INDEX IF NOT EXISTS uq_support_conversation_customer
    ON public.support_conversation (customer_id);

COMMIT;
