const { QueryTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const User = require('../models/user.model');
const realtime = require('./realtime.service');

const MAX_MESSAGE_LENGTH = 1000;
const RATE_WINDOW_MS = 60_000;
const MAX_MESSAGES_PER_MINUTE = 20;
const userRateBuckets = new Map();

function createHttpError(status, message) {
    const err = new Error(message);
    err.status = status;
    err.logToConsole = status >= 500;
    return err;
}

function checkRateLimit(userId) {
    const now = Date.now();
    const key = Number(userId);
    const entry = userRateBuckets.get(key);
    if (!entry || entry.resetAt <= now) {
        userRateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
        return;
    }
    if (entry.count >= MAX_MESSAGES_PER_MINUTE) {
        throw createHttpError(429, 'Bạn gửi tin nhắn quá nhanh. Vui lòng chờ ít giây rồi thử lại.');
    }
    entry.count += 1;
}

function validateMessageContent(raw) {
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (!text) {
        throw createHttpError(400, 'Vui lòng nhập nội dung tin nhắn.');
    }
    if (text.length > MAX_MESSAGE_LENGTH) {
        throw createHttpError(400, `Tin nhắn tối đa ${MAX_MESSAGE_LENGTH} ký tự.`);
    }
    return text;
}

async function fetchMessagesForConversation(conversationId, transaction = null) {
    return sequelize.query(
        `SELECT
            m.message_id,
            m.conversation_id,
            m.sender_id,
            m.sender_role,
            m.content,
            m.created_at,
            u.full_name AS sender_name
         FROM public.support_message m
         LEFT JOIN public.users u ON u.user_id = m.sender_id
         WHERE m.conversation_id = :conversationId
           AND m.sender_role <> 'system'
         ORDER BY m.created_at ASC, m.message_id ASC
         LIMIT 300`,
        {
            replacements: { conversationId },
            type: QueryTypes.SELECT,
            transaction
        }
    );
}

async function fetchConversationRow(conversationId, transaction = null) {
    const [row] = await sequelize.query(
        `SELECT
            c.conversation_id,
            c.customer_id,
            c.assigned_staff_id,
            c.status,
            c.last_message_preview,
            c.last_message_at,
            c.customer_unread_count,
            c.staff_unread_count,
            c.created_at,
            c.updated_at,
            cu.full_name AS customer_name,
            cu.email AS customer_email,
            cu.phone AS customer_phone,
            st.full_name AS assigned_staff_name
         FROM public.support_conversation c
         INNER JOIN public.users cu ON cu.user_id = c.customer_id
         LEFT JOIN public.users st ON st.user_id = c.assigned_staff_id
         WHERE c.conversation_id = :conversationId`,
        {
            replacements: { conversationId },
            type: QueryTypes.SELECT,
            transaction
        }
    );
    return row || null;
}

function notifyBothSides(customerId, conversationId) {
    realtime.publishToInternal('admin.support_chat.updated', { id: conversationId });
    if (customerId) {
        realtime.publishToUser(customerId, 'support_chat.updated', { id: conversationId });
    }
}

// ==========================================
// CUSTOMER OPERATIONS
// ==========================================

async function getCustomerCurrentConversation(customerId) {
    const [existing] = await sequelize.query(
        `SELECT conversation_id
         FROM public.support_conversation
         WHERE customer_id = :customerId
         ORDER BY updated_at DESC, conversation_id DESC
         LIMIT 1`,
        {
            replacements: { customerId },
            type: QueryTypes.SELECT
        }
    );

    if (!existing) {
        return { conversation: null, messages: [] };
    }

    const conversation = await fetchConversationRow(existing.conversation_id);
    const messages = await fetchMessagesForConversation(existing.conversation_id);
    return { conversation, messages };
}

async function markCustomerConversationRead(customerId) {
    const [active] = await sequelize.query(
        `UPDATE public.support_conversation
         SET customer_unread_count = 0
         WHERE customer_id = :customerId
           AND customer_unread_count > 0
         RETURNING conversation_id`,
        {
            replacements: { customerId },
            type: QueryTypes.SELECT
        }
    );
    return { updated: Boolean(active) };
}

async function sendCustomerMessage(customerId, rawContent) {
    checkRateLimit(customerId);
    const content = validateMessageContent(rawContent);
    const preview = content.slice(0, 160);

    const result = await sequelize.transaction(async (transaction) => {
        // Mỗi khách hàng chỉ có 1 luồng chat duy nhất; nếu trước đó đã đóng thì tự mở lại trên cùng luồng
        const [existing] = await sequelize.query(
            `SELECT conversation_id, status
             FROM public.support_conversation
             WHERE customer_id = :customerId
             ORDER BY conversation_id ASC
             LIMIT 1
             FOR UPDATE`,
            {
                replacements: { customerId },
                type: QueryTypes.SELECT,
                transaction
            }
        );

        let conversationId;
        if (existing) {
            conversationId = existing.conversation_id;
            await sequelize.query(
                `UPDATE public.support_conversation
                 SET status = CASE WHEN status = 'closed' THEN 'open' ELSE status END,
                     last_message_preview = :preview,
                     last_message_at = NOW(),
                     staff_unread_count = staff_unread_count + 1,
                     customer_unread_count = 0,
                     updated_at = NOW()
                 WHERE conversation_id = :conversationId`,
                {
                    replacements: { preview, conversationId },
                    type: QueryTypes.UPDATE,
                    transaction
                }
            );
        } else {
            const [created] = await sequelize.query(
                `INSERT INTO public.support_conversation
                    (customer_id, status, last_message_preview, last_message_at, customer_unread_count, staff_unread_count, created_at, updated_at)
                 VALUES
                    (:customerId, 'open', :preview, NOW(), 0, 1, NOW(), NOW())
                 ON CONFLICT (customer_id) DO UPDATE
                    SET status = CASE WHEN public.support_conversation.status = 'closed' THEN 'open' ELSE public.support_conversation.status END,
                        assigned_staff_id = CASE WHEN public.support_conversation.status = 'closed' THEN NULL ELSE public.support_conversation.assigned_staff_id END,
                        last_message_preview = EXCLUDED.last_message_preview,
                        last_message_at = NOW(),
                        staff_unread_count = public.support_conversation.staff_unread_count + 1,
                        customer_unread_count = 0,
                        updated_at = NOW()
                 RETURNING conversation_id`,
                {
                    replacements: { customerId, preview },
                    type: QueryTypes.SELECT,
                    transaction
                }
            );
            conversationId = created.conversation_id;
        }

        await sequelize.query(
            `INSERT INTO public.support_message (conversation_id, sender_id, sender_role, content, created_at)
             VALUES (:conversationId, :customerId, 'customer', :content, NOW())`,
            {
                replacements: { conversationId, customerId, content },
                type: QueryTypes.INSERT,
                transaction
            }
        );

        const conversation = await fetchConversationRow(conversationId, transaction);
        const messages = await fetchMessagesForConversation(conversationId, transaction);
        return { conversation, messages };
    });

    notifyBothSides(customerId, result.conversation.conversation_id);
    return result;
}

// ==========================================
// ADMIN / STAFF OPERATIONS
// ==========================================

async function getAdminUnreadSummary() {
    const [stats] = await sequelize.query(
        `SELECT
            COUNT(*) FILTER (WHERE staff_unread_count > 0 AND status != 'closed')::int AS unread_conversations,
            COUNT(*) FILTER (WHERE status = 'open')::int AS open_conversations
         FROM public.support_conversation`,
        { type: QueryTypes.SELECT }
    );
    return {
        unread_conversations: Number(stats?.unread_conversations || 0),
        open_conversations: Number(stats?.open_conversations || 0)
    };
}

async function listAdminConversations(query = {}) {
    const allowedStatuses = ['all', 'open', 'assigned', 'closed'];
    const status = allowedStatuses.includes(query.status) ? query.status : 'all';
    const search = typeof query.search === 'string' ? query.search.trim() : '';
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 15));
    const offset = (page - 1) * limit;

    const whereClauses = ['1=1'];
    const replacements = { limit, offset };

    if (status !== 'all') {
        whereClauses.push('c.status = :status');
        replacements.status = status;
    }

    if (search) {
        whereClauses.push(
            `(cu.full_name ILIKE :likeSearch OR cu.email ILIKE :likeSearch OR COALESCE(cu.phone, '') ILIKE :likeSearch)`
        );
        replacements.likeSearch = `%${search}%`;
    }

    const whereSql = whereClauses.join(' AND ');

    const [[countRow], [statsRow], rows] = await Promise.all([
        sequelize.query(
            `SELECT COUNT(*)::int AS total
             FROM public.support_conversation c
             INNER JOIN public.users cu ON cu.user_id = c.customer_id
             WHERE ${whereSql}`,
            { replacements, type: QueryTypes.SELECT }
        ),
        sequelize.query(
            `SELECT
                COUNT(*)::int AS all_count,
                COUNT(*) FILTER (WHERE status = 'open')::int AS open_count,
                COUNT(*) FILTER (WHERE status = 'assigned')::int AS assigned_count,
                COUNT(*) FILTER (WHERE status = 'closed')::int AS closed_count,
                COUNT(*) FILTER (WHERE staff_unread_count > 0 AND status != 'closed')::int AS unread_count
             FROM public.support_conversation`,
            { type: QueryTypes.SELECT }
        ),
        sequelize.query(
            `SELECT
                c.conversation_id,
                c.customer_id,
                c.assigned_staff_id,
                c.status,
                c.last_message_preview,
                c.last_message_at,
                c.customer_unread_count,
                c.staff_unread_count,
                c.created_at,
                c.updated_at,
                cu.full_name AS customer_name,
                cu.email AS customer_email,
                cu.phone AS customer_phone,
                st.full_name AS assigned_staff_name
             FROM public.support_conversation c
             INNER JOIN public.users cu ON cu.user_id = c.customer_id
             LEFT JOIN public.users st ON st.user_id = c.assigned_staff_id
             WHERE ${whereSql}
             ORDER BY c.last_message_at DESC, c.conversation_id DESC
             LIMIT :limit OFFSET :offset`,
            { replacements, type: QueryTypes.SELECT }
        )
    ]);

    const total = Number(countRow?.total || 0);
    return {
        conversations: rows,
        stats: {
            all: Number(statsRow?.all_count || 0),
            open: Number(statsRow?.open_count || 0),
            assigned: Number(statsRow?.assigned_count || 0),
            closed: Number(statsRow?.closed_count || 0),
            unread: Number(statsRow?.unread_count || 0)
        },
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(total / limit))
        }
    };
}

async function getAdminConversationDetail(conversationId) {
    const id = parseInt(conversationId, 10);
    if (!Number.isInteger(id) || id <= 0) {
        throw createHttpError(400, 'ID cuộc trò chuyện không hợp lệ.');
    }

    const conversation = await fetchConversationRow(id);
    if (!conversation) {
        throw createHttpError(404, 'Không tìm thấy cuộc trò chuyện.');
    }

    if (conversation.staff_unread_count > 0) {
        await sequelize.query(
            `UPDATE public.support_conversation
             SET staff_unread_count = 0
             WHERE conversation_id = :id AND staff_unread_count > 0`,
            { replacements: { id }, type: QueryTypes.UPDATE }
        );
        conversation.staff_unread_count = 0;
        realtime.publishToInternal('admin.support_chat.updated', { id });
    }

    const messages = await fetchMessagesForConversation(id);
    return { conversation, messages };
}

async function resolveStaffName(staffUser) {
    if (staffUser?.full_name) return staffUser.full_name;
    const found = await User.findByPk(staffUser.user_id, { attributes: ['full_name'] });
    return found?.full_name || 'Nhân viên tư vấn';
}

async function assignConversation(conversationId, staffUser) {
    const id = parseInt(conversationId, 10);
    if (!Number.isInteger(id) || id <= 0) {
        throw createHttpError(400, 'ID cuộc trò chuyện không hợp lệ.');
    }
    const staffId = Number(staffUser.user_id);

    const result = await sequelize.transaction(async (transaction) => {
        const current = await fetchConversationRow(id, transaction);
        if (!current) {
            throw createHttpError(404, 'Không tìm thấy cuộc trò chuyện.');
        }

        await sequelize.query(
            `UPDATE public.support_conversation
             SET assigned_staff_id = :staffId,
                 status = 'assigned',
                 staff_unread_count = 0,
                 updated_at = NOW()
             WHERE conversation_id = :id`,
            { replacements: { staffId, id }, type: QueryTypes.UPDATE, transaction }
        );

        const conversation = await fetchConversationRow(id, transaction);
        const messages = await fetchMessagesForConversation(id, transaction);
        return { conversation, messages };
    });

    notifyBothSides(result.conversation.customer_id, id);
    return result;
}

async function sendStaffMessage(conversationId, staffUser, rawContent) {
    const id = parseInt(conversationId, 10);
    if (!Number.isInteger(id) || id <= 0) {
        throw createHttpError(400, 'ID cuộc trò chuyện không hợp lệ.');
    }
    checkRateLimit(staffUser.user_id);
    const content = validateMessageContent(rawContent);
    const preview = content.slice(0, 160);
    const staffId = Number(staffUser.user_id);

    const result = await sequelize.transaction(async (transaction) => {
        const current = await fetchConversationRow(id, transaction);
        if (!current) {
            throw createHttpError(404, 'Không tìm thấy cuộc trò chuyện.');
        }

        await sequelize.query(
            `INSERT INTO public.support_message (conversation_id, sender_id, sender_role, content, created_at)
             VALUES (:id, :staffId, 'staff', :content, NOW())`,
            { replacements: { id, staffId, content }, type: QueryTypes.INSERT, transaction }
        );

        await sequelize.query(
            `UPDATE public.support_conversation
             SET assigned_staff_id = COALESCE(assigned_staff_id, :staffId),
                 status = 'assigned',
                 last_message_preview = :preview,
                 last_message_at = NOW(),
                 customer_unread_count = customer_unread_count + 1,
                 staff_unread_count = 0,
                 updated_at = NOW()
             WHERE conversation_id = :id`,
            { replacements: { id, staffId, preview }, type: QueryTypes.UPDATE, transaction }
        );

        const conversation = await fetchConversationRow(id, transaction);
        const messages = await fetchMessagesForConversation(id, transaction);
        return { conversation, messages };
    });

    notifyBothSides(result.conversation.customer_id, id);
    return result;
}

async function closeConversation(conversationId) {
    const id = parseInt(conversationId, 10);
    if (!Number.isInteger(id) || id <= 0) {
        throw createHttpError(400, 'ID cuộc trò chuyện không hợp lệ.');
    }

    const result = await sequelize.transaction(async (transaction) => {
        const current = await fetchConversationRow(id, transaction);
        if (!current) {
            throw createHttpError(404, 'Không tìm thấy cuộc trò chuyện.');
        }
        if (current.status !== 'closed') {
            await sequelize.query(
                `UPDATE public.support_conversation
                 SET status = 'closed',
                     staff_unread_count = 0,
                     updated_at = NOW()
                 WHERE conversation_id = :id`,
                { replacements: { id }, type: QueryTypes.UPDATE, transaction }
            );
        }

        const conversation = await fetchConversationRow(id, transaction);
        const messages = await fetchMessagesForConversation(id, transaction);
        return { conversation, messages };
    });

    notifyBothSides(result.conversation.customer_id, id);
    return result;
}

async function reopenConversation(conversationId, staffUser) {
    const id = parseInt(conversationId, 10);
    if (!Number.isInteger(id) || id <= 0) {
        throw createHttpError(400, 'ID cuộc trò chuyện không hợp lệ.');
    }
    const staffId = Number(staffUser.user_id);

    const result = await sequelize.transaction(async (transaction) => {
        const current = await fetchConversationRow(id, transaction);
        if (!current) {
            throw createHttpError(404, 'Không tìm thấy cuộc trò chuyện.');
        }
        if (current.status === 'closed') {
            await sequelize.query(
                `UPDATE public.support_conversation
                 SET status = 'assigned',
                     assigned_staff_id = COALESCE(assigned_staff_id, :staffId),
                     staff_unread_count = 0,
                     updated_at = NOW()
                 WHERE conversation_id = :id`,
                { replacements: { id, staffId }, type: QueryTypes.UPDATE, transaction }
            );
        }

        const conversation = await fetchConversationRow(id, transaction);
        const messages = await fetchMessagesForConversation(id, transaction);
        return { conversation, messages };
    });

    notifyBothSides(result.conversation.customer_id, id);
    return result;
}

module.exports = {
    getCustomerCurrentConversation,
    markCustomerConversationRead,
    sendCustomerMessage,
    getAdminUnreadSummary,
    listAdminConversations,
    getAdminConversationDetail,
    assignConversation,
    sendStaffMessage,
    closeConversation,
    reopenConversation
};
