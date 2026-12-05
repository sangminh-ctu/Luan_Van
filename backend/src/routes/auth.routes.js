const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { verifyToken } = require('../middlewares/auth.middleware');

function createIpLimiter(maxRequests) {
    return rateLimit({
        windowMs: 15 * 60 * 1000,
        max: maxRequests,
        standardHeaders: true,
        legacyHeaders: false,
        handler: (req, res) => {
            const resetTime = req.rateLimit?.resetTime ? new Date(req.rateLimit.resetTime).getTime() : 0;
            const retryAfter = resetTime > Date.now() ? Math.ceil((resetTime - Date.now()) / 1000) : 60;
            res.set('Retry-After', String(retryAfter));
            return res.status(429).json({
                message: 'Quá nhiều yêu cầu từ địa chỉ IP của bạn. Vui lòng thử lại sau ít phút.',
                retry_after: retryAfter,
            });
        },
    });
}

const forgotPasswordLimiter = createIpLimiter(5);
const verifyAndResetLimiter = createIpLimiter(15);

router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/google', authController.googleLogin);
router.post('/admin/login', authController.adminLogin);
router.post('/forgot-password', forgotPasswordLimiter, authController.forgotPassword);
router.post('/verify-otp', verifyAndResetLimiter, authController.verifyOtp);
router.post('/reset-password', verifyAndResetLimiter, authController.resetPassword);
router.get('/me', verifyToken, authController.me);
router.put('/profile', verifyToken, authController.updateProfile);
router.put('/password', verifyToken, authController.changePassword);

module.exports = router;
