const router = require('express').Router();
const users = require('../../controllers/admin/user.controller');
const { requirePermission } = require('../../middlewares/role.middleware');

router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

router.get('/', users.list);
router.post('/', requirePermission('users.manage'), users.createStaff);
router.get('/:id', users.detail);
router.patch('/:id', requirePermission('users.manage'), users.updateInfo);
router.patch('/:id/role', requirePermission('users.manage'), users.updateRole);
router.patch('/:id/status', requirePermission('users.manage'), users.updateStatus);
router.post('/:id/reset-password', requirePermission('users.manage'), users.resetPassword);

router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.name === 'SequelizeUniqueConstraintError') {
        return res.status(409).json({ message: 'Email hoặc mã nhân viên đã tồn tại trong hệ thống' });
    }
    if (error.original?.code === '23514' || error.original?.code === '42501') {
        return res.status(400).json({ message: error.original.message || 'Thao tác vi phạm ràng buộc nhân sự' });
    }
    console.error('Admin user management error:', error);
    return res.status(500).json({ message: 'Không thể xử lý yêu cầu quản lý người dùng' });
});

module.exports = router;
