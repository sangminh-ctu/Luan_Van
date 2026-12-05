const express = require('express');
const router = express.Router();
const { verifyToken } = require('../../middlewares/auth.middleware');
const { requireRole } = require('../../middlewares/role.middleware');
const supportChatService = require('../../services/support-chat.service');

// Chỉ tài khoản khách hàng đã đăng nhập mới được sử dụng kênh chat với nhân viên
router.use(verifyToken, requireRole('customer'));

router.get('/current', async (req, res, next) => {
    try {
        const data = await supportChatService.getCustomerCurrentConversation(req.user.user_id);
        return res.json(data);
    } catch (err) {
        return next(err);
    }
});

router.post('/read', async (req, res, next) => {
    try {
        const data = await supportChatService.markCustomerConversationRead(req.user.user_id);
        return res.json(data);
    } catch (err) {
        return next(err);
    }
});

router.post('/messages', async (req, res, next) => {
    try {
        const data = await supportChatService.sendCustomerMessage(req.user.user_id, req.body?.content);
        return res.status(201).json(data);
    } catch (err) {
        return next(err);
    }
});

module.exports = router;
