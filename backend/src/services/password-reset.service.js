const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { QueryTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const env = require('../config/env');
const User = require('../models/user.model');
const realtime = require('./realtime.service');
const defaultMailService = require('./mail.service');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_REGEX = /^\d{6}$/;
const MAX_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 60;
const MAX_CODES_PER_HOUR = 5;
const OTP_TTL_MINUTES = 5;

const MSG_GENERIC_SENT = 'Nếu email hợp lệ, mã OTP đã được gửi.';
const MSG_CANNOT_RESET = 'Không thể đặt lại mật khẩu cho tài khoản này, vui lòng liên hệ cửa hàng';
const MSG_INVALID_OR_EXPIRED = 'Mã OTP không chính xác hoặc đã hết hạn.';

function createError(status, message, extra = {}) {
    return Object.assign(new Error(message), {
        status,
        logToConsole: status >= 500,
        ...extra,
    });
}

function getOtpPepper() {
    const pepper = process.env.OTP_PEPPER || env.otp.pepper || process.env.JWT_SECRET || env.jwt.secret;
    if (!pepper) {
        throw createError(500, 'Thiếu cấu hình khóa bảo mật OTP_PEPPER.');
    }
    return pepper;
}

function isHideUnknownEmailEnabled() {
    if (process.env.OTP_HIDE_UNKNOWN_EMAIL !== undefined) {
        return String(process.env.OTP_HIDE_UNKNOWN_EMAIL).toLowerCase() === 'true';
    }
    return Boolean(env.otp.hideUnknownEmail);
}

/**
 * Hàm kiểm tra mật khẩu dùng chung cho form đăng ký, đổi mật khẩu và đặt lại mật khẩu (8–64 ký tự).
 */
function validatePasswordRules(password) {
    if (password === undefined || password === null || typeof password !== 'string') {
        return 'Vui lòng nhập mật khẩu mới';
    }
    if (password.length < 8 || password.length > 64) {
        return 'Mật khẩu phải từ 8 đến 64 ký tự';
    }
    return null;
}

function normalizeEmail(rawEmail) {
    const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
    if (!email || !EMAIL_REGEX.test(email)) {
        throw createError(400, 'Email không đúng định dạng');
    }
    return email;
}

function normalizeOtp(rawOtp) {
    const otp = typeof rawOtp === 'string' || typeof rawOtp === 'number' ? String(rawOtp).trim() : '';
    if (!OTP_REGEX.test(otp)) {
        throw createError(400, 'Mã OTP phải gồm đúng 6 chữ số');
    }
    return otp;
}

function generateOtpCode() {
    return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

function hashOtp(otp) {
    return crypto.createHmac('sha256', getOtpPepper()).update(String(otp)).digest('hex');
}

function verifyOtpHash(otp, expectedHex) {
    if (typeof expectedHex !== 'string' || !/^[a-f0-9]{64}$/i.test(expectedHex)) {
        return false;
    }
    const actualBuf = Buffer.from(hashOtp(otp), 'hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Kiểm tra điều kiện tài khoản trước khi gửi OTP theo đúng ma trận bảo mật.
 */
function assertEligibleUserForRequest(user, hideUnknown) {
    if (!user) {
        if (hideUnknown) return false;
        throw createError(404, 'Email này chưa được đăng ký tài khoản');
    }

    // Chặn tài khoản nội bộ hoặc bị khóa bằng 1 thông báo chung (không lộ role hay trạng thái khóa)
    if (user.role !== 'customer' || user.status !== 'active') {
        if (hideUnknown) return false;
        throw createError(400, MSG_CANNOT_RESET);
    }

    // Tài khoản khách hàng đang active nhưng thuần Google
    if (!user.password || user.auth_provider === 'google') {
        if (hideUnknown) return false;
        throw createError(
            400,
            'Tài khoản này đăng nhập bằng Google, vui lòng dùng nút Đăng nhập bằng Google'
        );
    }

    return true;
}

async function requestOtp(rawEmail, options = {}) {
    const mailer = options.mailer || defaultMailService;
    const hideUnknown = options.hideUnknownEmail ?? isHideUnknownEmailEnabled();
    const email = normalizeEmail(rawEmail);

    const user = await User.findOne({ where: { email } });
    const eligible = assertEligibleUserForRequest(user, hideUnknown);

    if (!eligible) {
        return {
            message: MSG_GENERIC_SENT,
            retry_after: COOLDOWN_SECONDS,
        };
    }

    const otp = generateOtpCode();
    const otpHash = hashOtp(otp);

    // Khóa dòng user trong transaction để 2 request đồng thời cho cùng 1 email chạy tuần tự,
    // đảm bảo chỉ còn duy nhất 1 mã có hiệu lực.
    const insertedId = await sequelize.transaction(async (transaction) => {
        await sequelize.query(
            `SELECT user_id FROM public.users WHERE user_id = :userId FOR UPDATE`,
            { replacements: { userId: user.user_id }, type: QueryTypes.SELECT, transaction }
        );

        // 1. Cooldown 60 giây trên bản ghi mới nhất
        const [latest] = await sequelize.query(
            `SELECT id,
                    CEIL(EXTRACT(EPOCH FROM (created_at + interval '${COOLDOWN_SECONDS} seconds' - NOW())))::int AS retry_after
             FROM public.password_reset_otp
             WHERE user_id = :userId
             ORDER BY created_at DESC, id DESC
             LIMIT 1`,
            { replacements: { userId: user.user_id }, type: QueryTypes.SELECT, transaction }
        );

        if (latest && Number(latest.retry_after) > 0) {
            const retryAfter = Number(latest.retry_after);
            throw createError(
                429,
                `Vui lòng chờ ${retryAfter} giây trước khi yêu cầu gửi lại mã OTP.`,
                { retryAfter }
            );
        }

        // 2. Giới hạn tối đa 5 mã mỗi giờ cho cùng 1 email (đếm trực tiếp trong bảng)
        const [hourStat] = await sequelize.query(
            `SELECT COUNT(*)::int AS cnt
             FROM public.password_reset_otp
             WHERE user_id = :userId
               AND created_at > NOW() - interval '1 hour'`,
            { replacements: { userId: user.user_id }, type: QueryTypes.SELECT, transaction }
        );

        if (Number(hourStat?.cnt || 0) >= MAX_CODES_PER_HOUR) {
            throw createError(
                429,
                'Bạn đã yêu cầu quá 5 mã OTP trong 1 giờ. Vui lòng thử lại sau.'
            );
        }

        // 3. Vô hiệu hóa các mã cũ chưa dùng
        await sequelize.query(
            `UPDATE public.password_reset_otp
             SET used_at = NOW()
             WHERE user_id = :userId AND used_at IS NULL`,
            { replacements: { userId: user.user_id }, type: QueryTypes.UPDATE, transaction }
        );

        // 4. Tạo bản ghi OTP mới hạn 5 phút
        const [created] = await sequelize.query(
            `INSERT INTO public.password_reset_otp (user_id, otp_hash, expires_at, attempts, used_at, created_at)
             VALUES (:userId, :otpHash, NOW() + interval '${OTP_TTL_MINUTES} minutes', 0, NULL, NOW())
             RETURNING id`,
            {
                replacements: { userId: user.user_id, otpHash },
                type: QueryTypes.SELECT,
                transaction,
            }
        );

        return created.id;
    });

    // 5. Gửi email; nếu gửi lỗi thì xóa bản ghi vừa tạo để khách thử lại ngay không dính cooldown
    try {
        await mailer.sendPasswordResetOtp({
            email: user.email,
            fullName: user.full_name,
            otp,
        });
    } catch (mailErr) {
        await sequelize.query(
            `DELETE FROM public.password_reset_otp WHERE id = :id`,
            { replacements: { id: insertedId }, type: QueryTypes.DELETE }
        );
        throw createError(
            503,
            'Không thể gửi email mã OTP lúc này. Vui lòng kiểm tra lại hoặc thử lại sau.'
        );
    }

    return {
        message: hideUnknown ? MSG_GENERIC_SENT : 'Mã OTP đã được gửi đến email của bạn.',
        retry_after: COOLDOWN_SECONDS,
    };
}

/**
 * Kiểm tra mã OTP hiện tại của user (dùng chung cho verifyOtp và bước kiểm tra đầu của resetPassword).
 * Chỉ tăng attempts bằng câu lệnh atomic khi mã SAI.
 */
async function checkActiveOtpForUser(user, otp) {
    if (
        !user ||
        user.role !== 'customer' ||
        user.status !== 'active' ||
        !user.password ||
        user.auth_provider === 'google'
    ) {
        throw createError(400, `${MSG_INVALID_OR_EXPIRED} Vui lòng yêu cầu mã mới.`, {
            remainingAttempts: 0,
        });
    }

    const [latest] = await sequelize.query(
        `SELECT id,
                otp_hash,
                attempts,
                used_at,
                (expires_at > NOW()) AS not_expired
         FROM public.password_reset_otp
         WHERE user_id = :userId
         ORDER BY created_at DESC, id DESC
         LIMIT 1`,
        { replacements: { userId: user.user_id }, type: QueryTypes.SELECT }
    );

    if (
        !latest ||
        latest.used_at !== null ||
        !latest.not_expired ||
        Number(latest.attempts) >= MAX_ATTEMPTS
    ) {
        throw createError(400, `${MSG_INVALID_OR_EXPIRED} Vui lòng yêu cầu mã mới.`, {
            remainingAttempts: 0,
        });
    }

    const isMatch = verifyOtpHash(otp, latest.otp_hash);
    if (!isMatch) {
        const [updated] = await sequelize.query(
            `UPDATE public.password_reset_otp
             SET attempts = attempts + 1
             WHERE id = :id
               AND attempts < :maxAttempts
               AND used_at IS NULL
               AND expires_at > NOW()
             RETURNING attempts`,
            {
                replacements: { id: latest.id, maxAttempts: MAX_ATTEMPTS },
                type: QueryTypes.SELECT,
            }
        );

        const attemptsNow = updated ? Number(updated.attempts) : MAX_ATTEMPTS;
        const remaining = Math.max(0, MAX_ATTEMPTS - attemptsNow);
        const suffix =
            remaining > 0
                ? `Bạn còn ${remaining} lần thử.`
                : 'Bạn đã nhập sai tối đa 5 lần, vui lòng yêu cầu mã mới.';

        throw createError(400, `${MSG_INVALID_OR_EXPIRED} ${suffix}`, {
            remainingAttempts: remaining,
        });
    }

    return {
        otpRowId: latest.id,
        remainingAttempts: Math.max(0, MAX_ATTEMPTS - Number(latest.attempts)),
    };
}

async function verifyOtp(rawEmail, rawOtp) {
    const email = normalizeEmail(rawEmail);
    const otp = normalizeOtp(rawOtp);
    const user = await User.findOne({ where: { email } });

    const { remainingAttempts } = await checkActiveOtpForUser(user, otp);
    return {
        valid: true,
        message: 'Mã OTP hợp lệ. Vui lòng nhập mật khẩu mới.',
        remaining_attempts: remainingAttempts,
    };
}

async function resetPassword(rawEmail, rawOtp, rawNewPassword, options = {}) {
    const mailer = options.mailer || defaultMailService;
    const email = normalizeEmail(rawEmail);
    const otp = normalizeOtp(rawOtp);

    const passwordErr = validatePasswordRules(rawNewPassword);
    if (passwordErr) {
        throw createError(400, passwordErr);
    }

    const user = await User.findOne({ where: { email } });
    const { otpRowId } = await checkActiveOtpForUser(user, otp);

    const hashedPassword = await bcrypt.hash(String(rawNewPassword), 10);

    await sequelize.transaction(async (transaction) => {
        // Tiêu thụ mã OTP một lần duy nhất (chỉ thành công nếu vẫn là bản ghi mới nhất, chưa dùng, còn hạn và attempts < 5)
        const [consumed] = await sequelize.query(
            `UPDATE public.password_reset_otp
             SET used_at = NOW()
             WHERE id = :otpRowId
               AND id = (
                   SELECT id FROM public.password_reset_otp
                   WHERE user_id = :userId
                   ORDER BY created_at DESC, id DESC
                   LIMIT 1
               )
               AND used_at IS NULL
               AND expires_at > NOW()
               AND attempts < :maxAttempts
             RETURNING id`,
            {
                replacements: {
                    otpRowId,
                    userId: user.user_id,
                    maxAttempts: MAX_ATTEMPTS,
                },
                type: QueryTypes.SELECT,
                transaction,
            }
        );

        if (!consumed) {
            throw createError(400, `${MSG_INVALID_OR_EXPIRED} Vui lòng yêu cầu mã mới.`, {
                remainingAttempts: 0,
            });
        }

        const [updatedUser] = await sequelize.query(
            `UPDATE public.users
             SET password = :hashedPassword,
                 auth_version = COALESCE(auth_version, 0) + 1
             WHERE user_id = :userId
               AND role = 'customer'
               AND status = 'active'
             RETURNING user_id`,
            {
                replacements: { hashedPassword, userId: user.user_id },
                type: QueryTypes.SELECT,
                transaction,
            }
        );

        if (!updatedUser) {
            throw createError(400, MSG_CANNOT_RESET);
        }
    });

    // Sau khi commit: ngắt kết nối realtime phiên cũ & gửi email cảnh báo đổi mật khẩu
    realtime.disconnectUser(user.user_id);
    Promise.resolve(
        mailer.sendPasswordChangedNotice({
            email: user.email,
            fullName: user.full_name,
        })
    ).catch((err) => {
        console.error('Send password changed notice error:', err.message || err);
    });

    return {
        message: 'Đặt lại mật khẩu thành công, vui lòng đăng nhập.',
    };
}

module.exports = {
    validatePasswordRules,
    generateOtpCode,
    hashOtp,
    verifyOtpHash,
    requestOtp,
    verifyOtp,
    resetPassword,
};
