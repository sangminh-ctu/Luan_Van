const User = require('../models/user.model');
const { readToken } = require('../services/auth-token');

exports.verifyToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Vui lòng đăng nhập để tiếp tục' });
    }

    const invalidSession = () => res.status(401).json({
        message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ'
    });

    let decoded;
    try {
        decoded = readToken(authHeader.slice(7));
    } catch {
        return invalidSession();
    }

    if (!Number.isInteger(decoded?.user_id) || decoded.user_id < 1 || decoded.user_id > 2147483647) {
        return invalidSession();
    }

    let user;
    try {
        user = await User.findByPk(decoded.user_id, {
            attributes: ['user_id', 'role', 'status', 'auth_version']
        });
    } catch (error) {
        console.error('Session verification error:', error);
        return res.status(500).json({ message: 'Không thể xác thực phiên đăng nhập' });
    }

    if (!user || user.status !== 'active' || user.role !== decoded.role ||
        user.auth_version !== (decoded.auth_version ?? 0)) {
        return invalidSession();
    }

    req.user = { user_id: user.user_id, role: user.role };
    return next();
};
