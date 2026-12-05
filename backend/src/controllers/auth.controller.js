const bcrypt = require('bcryptjs');
const { issueToken } = require('../services/auth-token');
const { Op, QueryTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const User = require('../models/user.model');
const StaffProfile = require('../models/StaffProfile');
const { isInternalRole, getPermissionsForRole } = require('../config/permissions');
const membershipService = require('../services/membership.service');
const voucherService = require('../services/voucher.service');
const googleAuthService = require('../services/google-auth.service');
const realtime = require('../services/realtime.service');
const passwordResetService = require('../services/password-reset.service');

async function buildAuthUserPayload(user) {
    const staffProfile = isInternalRole(user.role)
        ? await StaffProfile.findByPk(user.user_id, {
            attributes: ['staff_code', 'department', 'created_by'],
            include: [{ model: User, as: 'creator', attributes: ['user_id', 'full_name'] }]
        })
        : null;
    return {
        user_id: user.user_id,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        auth_provider: user.auth_provider || 'local',
        status: user.status,
        created_at: user.created_at,
        staff_code: staffProfile?.staff_code || null,
        department: staffProfile?.department || null,
        creator_name: staffProfile?.creator?.full_name || null,
        permissions: getPermissionsForRole(user.role)
    };
}

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRegex = /^(0|\+84)\d{9}$/;

exports.register = async (req, res) => {
    try {
        let { full_name, email, password, phone } = req.body;

        if (!full_name || !email || !password) {
            return res.status(400).json({ message: "Vui lòng nhập đủ thông tin bắt buộc" });
        }

        email = email.trim().toLowerCase();

        if (!emailRegex.test(email)) {
            return res.status(400).json({ message: "Email không đúng định dạng" });
        }
        const registerPasswordErr = passwordResetService.validatePasswordRules(String(password));
        if (registerPasswordErr) {
            return res.status(400).json({ message: registerPasswordErr });
        }
        if (phone && !phoneRegex.test(phone)) {
            return res.status(400).json({ message: "Số điện thoại không hợp lệ" });
        }

        const existingUser = await User.findOne({ where: { email } });
        if (existingUser) {
            return res.status(409).json({ message: "Email đã được sử dụng" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await User.create({
            full_name,
            email,
            password: hashedPassword,
            phone,
            role: 'customer' // Tuyệt đối luôn là customer
        });

        const token = issueToken(newUser);

        const userResponse = {
            user_id: newUser.user_id,
            full_name: newUser.full_name,
            email: newUser.email,
            phone: newUser.phone,
            role: newUser.role
        };

        return res.status(201).json({ token, user: userResponse });
    } catch (error) {
        console.error("Register Error:", error);
        return res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }
};

exports.login = async (req, res) => {
    try {
        let { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ message: "Vui lòng nhập email và mật khẩu" });
        }

        email = email.trim().toLowerCase();

        const user = await User.findOne({ where: { email } });
        if (!user) {
            return res.status(401).json({ message: "Email hoặc mật khẩu không đúng" });
        }

        if (!user.password || user.auth_provider === 'google') {
            return res.status(400).json({ message: "Tài khoản này đăng ký bằng Google. Vui lòng chọn nút Đăng nhập bằng Google." });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ message: "Email hoặc mật khẩu không đúng" });
        }

        if (user.status === 'locked') {
            return res.status(403).json({ message: "Tài khoản đã bị khóa. Vui lòng liên hệ cửa hàng." });
        }

        const token = issueToken(user);
        const userResponse = await buildAuthUserPayload(user);

        return res.status(200).json({ token, user: userResponse });
    } catch (error) {
        console.error("Login Error:", error);
        return res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }
};

exports.adminLogin = async (req, res) => {
    try {
        if (!req.body) {
            return res.status(400).json({ message: "Vui lòng nhập email và mật khẩu qua body JSON" });
        }
        let { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ message: "Vui lòng nhập email và mật khẩu" });
        }

        email = email.trim().toLowerCase();

        const user = await User.findOne({ where: { email } });
        if (!user || !user.password) {
            return res.status(401).json({ message: "Email hoặc mật khẩu không đúng" });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ message: "Email hoặc mật khẩu không đúng" });
        }

        if (!isInternalRole(user.role)) {
            return res.status(403).json({ message: "Tài khoản này không có quyền truy cập trang quản trị" });
        }

        if (user.status === 'locked') {
            return res.status(403).json({ message: "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên." });
        }

        const token = issueToken(user);
        const userResponse = await buildAuthUserPayload(user);

        return res.status(200).json({ token, user: userResponse });
    } catch (error) {
        console.error("Admin Login Error:", error);
        return res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }
};

exports.me = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const user = await User.findByPk(userId, {
            attributes: { exclude: ['password', 'auth_version'] }
        });

        if (!user) {
            return res.status(401).json({ message: "Không tìm thấy thông tin người dùng" });
        }

        const userPayload = await buildAuthUserPayload(user);

        if (isInternalRole(user.role)) {
            return res.status(200).json({
                user: { ...user.toJSON(), ...userPayload }
            });
        }

        // Thống kê đơn hàng trong năm hiện tại và danh sách voucher khả dụng
        const [orderStats] = await sequelize.query(
            `SELECT
                COUNT(*) FILTER (WHERE order_status = 'delivered' AND payment_status = 'paid')::int AS order_count,
                COALESCE(SUM(CASE WHEN order_status = 'delivered' AND payment_status = 'paid' THEN GREATEST(0, subtotal - voucher_discount_amount) ELSE 0 END), 0)::numeric AS total_spent
             FROM orders
             WHERE user_id = :userId
               AND EXTRACT(YEAR FROM order_date) = EXTRACT(YEAR FROM CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')`,
            { replacements: { userId }, type: QueryTypes.SELECT }
        );

        const offers = await voucherService.customerOffers(userId);
        const tiers = await membershipService.list();

        return res.status(200).json({
            user: { ...user.toJSON(), ...userPayload },
            stats: {
                year: Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())),
                order_count: Number(orderStats?.order_count || 0),
                total_spent: Number(orderStats?.total_spent || 0)
            },
            vouchers: offers.vouchers,
            available_voucher_count: offers.available_count,
            membership: offers.membership,
            tiers
        });
    } catch (error) {
        console.error("Me Error:", error);
        return res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(404).json({ message: "Không tìm thấy người dùng" });
        }

        let { full_name, phone, email } = req.body;
        full_name = typeof full_name === 'string' ? full_name.trim() : '';
        phone = typeof phone === 'string' ? phone.trim() : '';
        const incomingEmail = typeof email === 'string' ? email.trim().toLowerCase() : user.email;

        if (!full_name || full_name.length < 2 || full_name.length > 150) {
            return res.status(400).json({ message: "Vui lòng nhập họ và tên hợp lệ (2–150 ký tự)" });
        }
        if (phone && !phoneRegex.test(phone)) {
            return res.status(400).json({ message: "Số điện thoại không hợp lệ (gồm 10 chữ số bắt đầu bằng 0 hoặc +84)" });
        }

        if (isInternalRole(user.role)) {
            if (typeof email === 'string' && incomingEmail !== user.email) {
                return res.status(403).json({ message: "Email đăng nhập của tài khoản nội bộ là cố định và không thể tự thay đổi" });
            }
            user.full_name = full_name;
            user.phone = phone || null;
        } else if (user.auth_provider === 'google') {
            if (typeof email === 'string' && incomingEmail !== user.email) {
                return res.status(403).json({ message: "Email của tài khoản đăng nhập bằng Google là cố định và không thể tự thay đổi" });
            }
            user.full_name = full_name;
            user.phone = phone || null;
        } else {
            if (!incomingEmail || !emailRegex.test(incomingEmail)) {
                return res.status(400).json({ message: "Email không đúng định dạng" });
            }
            if (incomingEmail !== user.email) {
                const existingEmail = await User.findOne({
                    where: {
                        email: incomingEmail,
                        user_id: { [Op.ne]: userId }
                    }
                });
                if (existingEmail) {
                    return res.status(409).json({ message: "Email này đã được sử dụng bởi tài khoản khác" });
                }
            }
            user.full_name = full_name;
            user.phone = phone || null;
            user.email = incomingEmail;
        }

        await user.save();

        const userResponse = await buildAuthUserPayload(user);

        return res.status(200).json({
            message: "Cập nhật thông tin tài khoản thành công",
            user: userResponse
        });
    } catch (error) {
        console.error("Update Profile Error:", error);
        return res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }
};

exports.changePassword = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const { current_password, new_password } = req.body;

        if (!current_password || !new_password) {
            return res.status(400).json({ message: "Vui lòng nhập mật khẩu hiện tại và mật khẩu mới" });
        }
        const changePasswordErr = passwordResetService.validatePasswordRules(String(new_password));
        if (changePasswordErr) {
            return res.status(400).json({ message: changePasswordErr });
        }
        if (String(new_password) === String(current_password)) {
            return res.status(400).json({ message: "Mật khẩu mới phải khác mật khẩu hiện tại" });
        }

        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(404).json({ message: "Không tìm thấy người dùng" });
        }
        if (!user.password || user.auth_provider === 'google') {
            return res.status(400).json({ message: "Tài khoản đăng nhập bằng Google không sử dụng mật khẩu nội bộ" });
        }

        const isMatch = await bcrypt.compare(String(current_password), user.password);
        if (!isMatch) {
            return res.status(400).json({ message: "Mật khẩu hiện tại không chính xác" });
        }

        user.password = await bcrypt.hash(String(new_password), 10);
        user.auth_version = (user.auth_version || 1) + 1;
        await user.save();
        realtime.disconnectUser(user.user_id);

        const token = issueToken(user);

        return res.status(200).json({
            message: "Đổi mật khẩu thành công. Các phiên đăng nhập cũ đã được đăng xuất.",
            token
        });
    } catch (error) {
        console.error("Change Password Error:", error);
        return res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }
};

exports.googleLogin = async (req, res) => {
    try {
        const credential = typeof req.body?.credential === 'string' ? req.body.credential.trim() : '';
        if (!credential) {
            return res.status(400).json({ message: "Thiếu mã xác thực Google (credential)" });
        }

        let payload;
        try {
            payload = await googleAuthService.verifyIdToken(credential);
        } catch (verifyErr) {
            if (verifyErr.status === 503) {
                return res.status(503).json({ message: verifyErr.message });
            }
            return res.status(401).json({ message: "Mã xác thực Google không hợp lệ hoặc đã hết hạn" });
        }

        if (!payload?.sub || !payload?.email || payload.email_verified !== true) {
            return res.status(401).json({ message: "Tài khoản Google chưa xác minh email hoặc không hợp lệ" });
        }

        const googleId = String(payload.sub);
        const email = String(payload.email).trim().toLowerCase();
        const fullName = (typeof payload.name === 'string' && payload.name.trim())
            ? payload.name.trim().slice(0, 150)
            : email.split('@')[0];

        // 1. Tra cứu theo google_id trước
        let user = await User.findOne({ where: { google_id: googleId } });

        if (user) {
            if (isInternalRole(user.role)) {
                return res.status(403).json({ message: "Tài khoản nội bộ vui lòng đăng nhập tại cổng quản trị bằng mật khẩu" });
            }
            if (user.status === 'locked') {
                return res.status(403).json({ message: "Tài khoản đã bị khóa. Vui lòng liên hệ cửa hàng." });
            }
            if (user.email !== email) {
                const emailOwner = await User.findOne({ where: { email, user_id: { [Op.ne]: user.user_id } } });
                if (!emailOwner) {
                    user.email = email;
                    await user.save();
                }
            }
        } else {
            // 2. Nếu chưa có google_id, tra cứu theo email (không liên kết nếu đã có tài khoản mật khẩu)
            const existingByEmail = await User.findOne({ where: { email } });
            if (existingByEmail) {
                if (isInternalRole(existingByEmail.role)) {
                    return res.status(403).json({ message: "Tài khoản nội bộ vui lòng đăng nhập tại cổng quản trị bằng mật khẩu" });
                }
                return res.status(409).json({
                    message: "Email này đã đăng ký bằng mật khẩu, vui lòng đăng nhập bằng email và mật khẩu"
                });
            }

            // 3. Tạo mới tài khoản khách hàng đăng nhập bằng Google
            user = await User.create({
                full_name: fullName,
                email,
                password: null,
                google_id: googleId,
                auth_provider: 'google',
                role: 'customer',
                status: 'active'
            });
        }

        const token = issueToken(user);
        const userResponse = await buildAuthUserPayload(user);
        return res.status(200).json({ token, user: userResponse });
    } catch (error) {
        console.error("Google Login Error:", error);
        return res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
    }
};

function handlePasswordResetError(res, error, label) {
    if (error && error.status && error.status < 500) {
        const body = { message: error.message };
        if (error.retryAfter !== undefined) {
            res.set('Retry-After', String(error.retryAfter));
            body.retry_after = error.retryAfter;
        }
        if (error.remainingAttempts !== undefined) {
            body.remaining_attempts = error.remainingAttempts;
        }
        return res.status(error.status).json(body);
    }
    if (error && error.status === 503) {
        return res.status(503).json({ message: error.message });
    }
    console.error(`${label}:`, error);
    return res.status(500).json({ message: "Lỗi máy chủ nội bộ" });
}

exports.forgotPassword = async (req, res) => {
    try {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        if (!email || !emailRegex.test(email)) {
            return res.status(400).json({ message: "Email không đúng định dạng" });
        }
        const result = await passwordResetService.requestOtp(email);
        return res.status(200).json(result);
    } catch (error) {
        return handlePasswordResetError(res, error, 'Forgot Password Error');
    }
};

exports.verifyOtp = async (req, res) => {
    try {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const otp = req.body?.otp !== undefined && req.body?.otp !== null ? String(req.body.otp).trim() : '';
        if (!email || !emailRegex.test(email)) {
            return res.status(400).json({ message: "Email không đúng định dạng" });
        }
        if (!/^\d{6}$/.test(otp)) {
            return res.status(400).json({ message: "Mã OTP phải gồm đúng 6 chữ số" });
        }
        const result = await passwordResetService.verifyOtp(email, otp);
        return res.status(200).json(result);
    } catch (error) {
        return handlePasswordResetError(res, error, 'Verify OTP Error');
    }
};

exports.resetPassword = async (req, res) => {
    try {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const otp = req.body?.otp !== undefined && req.body?.otp !== null ? String(req.body.otp).trim() : '';
        const newPassword = req.body?.new_password;

        if (!email || !emailRegex.test(email)) {
            return res.status(400).json({ message: "Email không đúng định dạng" });
        }
        if (!/^\d{6}$/.test(otp)) {
            return res.status(400).json({ message: "Mã OTP phải gồm đúng 6 chữ số" });
        }
        const passwordErr = passwordResetService.validatePasswordRules(
            typeof newPassword === 'string' ? newPassword : null
        );
        if (passwordErr) {
            return res.status(400).json({ message: passwordErr });
        }

        const result = await passwordResetService.resetPassword(email, otp, newPassword);
        return res.status(200).json(result);
    } catch (error) {
        return handlePasswordResetError(res, error, 'Reset Password Error');
    }
};
