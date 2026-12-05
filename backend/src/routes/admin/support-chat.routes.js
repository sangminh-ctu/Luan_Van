const express = require('express');
const router = express.Router();
const supportChatService = require('../../services/support-chat.service');

router.get('/unread-count', async (req, res, next) => {
    try {
        const data = await supportChatService.getAdminUnreadSummary();
        return res.json(data);
    } catch (err) {
        return next(err);
    }
});

router.get('/conversations', async (req, res, next) => {
    try {
        const data = await supportChatService.listAdminConversations(req.query);
        return res.json(data);
    } catch (err) {
        return next(err);
    }
});

router.get('/conversations/:id', async (req, res, next) => {
    try {
        const data = await supportChatService.getAdminConversationDetail(req.params.id);
        return res.json(data);
    } catch (err) {
        return next(err);
    }
});

router.post('/conversations/:id/assign', async (req, res, next) => {
    try {
        const data = await supportChatService.assignConversation(req.params.id, req.user);
        return res.json(data);
    } catch (err) {
        return next(err);
    }
});

router.post('/conversations/:id/messages', async (req, res, next) => {
    try {
        const data = await supportChatService.sendStaffMessage(req.params.id, req.user, req.body?.content);
        return res.status(201).json(data);
    } catch (err) {
        return next(err);
    }
});

router.post('/conversations/:id/close', async (req, res, next) => {
    try {
        const data = await supportChatService.closeConversation(req.params.id, req.user);
        return res.json(data);
    } catch (err) {
        return next(err);
    }
});

router.post('/conversations/:id/reopen', async (req, res, next) => {
    try {
        const data = await supportChatService.reopenConversation(req.params.id, req.user);
        return res.json(data);
    } catch (err) {
        return next(err);
    }
});

module.exports = router;
