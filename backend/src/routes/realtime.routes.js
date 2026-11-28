const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middlewares/auth.middleware');
const realtime = require('../services/realtime.service');

// Cấp ticket ngắn hạn dùng 1 lần (30s) cho kết nối SSE đã xác thực
router.post('/ticket', verifyToken, (req, res) => {
    const ticket = realtime.issueTicket(req.user);
    return res.status(200).set('Cache-Control', 'no-store').json({ ticket, expiresInSeconds: 30 });
});

// Mở luồng SSE (công khai nếu không có ticket, hoặc kênh riêng + công khai nếu có ?ticket=...)
router.get('/stream', (req, res) => {
    const rawTicket = typeof req.query.ticket === 'string' ? req.query.ticket.trim() : '';
    let identity = null;

    if (rawTicket) {
        identity = realtime.consumeTicket(rawTicket);
        if (!identity) {
            return res.status(401).json({ message: 'Ticket kết nối thời gian thực không hợp lệ hoặc đã hết hạn' });
        }
    }

    realtime.addClient(req, res, identity);
    return undefined;
});

module.exports = router;
