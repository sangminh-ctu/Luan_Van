const { isInternalRole, hasAnyPermission } = require('../config/permissions');

exports.requireRole = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user || !req.user.role) {
            return res.status(401).json({ message: 'Vui lòng đăng nhập để tiếp tục' });
        }

        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({ message: 'Tài khoản này không có quyền thực hiện chức năng này' });
        }

        next();
    };
};

exports.requireInternal = (req, res, next) => {
    if (!req.user || !req.user.role) {
        return res.status(401).json({ message: 'Vui lòng đăng nhập để tiếp tục' });
    }
    if (!isInternalRole(req.user.role)) {
        return res.status(403).json({ message: 'Tài khoản này không có quyền truy cập trang quản trị' });
    }
    next();
};

exports.requirePermission = (...requiredPermissions) => {
    return (req, res, next) => {
        if (!req.user || !req.user.role) {
            return res.status(401).json({ message: 'Vui lòng đăng nhập để tiếp tục' });
        }
        if (!hasAnyPermission(req.user.role, requiredPermissions)) {
            return res.status(403).json({ message: 'Bạn không có quyền thực hiện thao tác này' });
        }
        next();
    };
};

exports.requireAdmin = exports.requireRole('admin');
