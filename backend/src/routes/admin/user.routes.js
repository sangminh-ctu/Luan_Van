const router = require('express').Router();
const users = require('../../controllers/admin/user.controller');

router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});
router.get('/', users.list);
router.get('/:id', users.detail);
router.patch('/:id/status', users.updateStatus);
router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error('Admin user management error:', error);
    return res.status(500).json({ message: 'Không thể xử lý yêu cầu quản lý người dùng' });
});

module.exports = router;
