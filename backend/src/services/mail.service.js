const nodemailer = require('nodemailer');
const env = require('../config/env');

let cachedTransporter = null;

function isSmtpConfigured(smtp = env.smtp) {
    return Boolean(smtp && smtp.host && smtp.user && smtp.pass);
}

function getTransporter(smtp = env.smtp) {
    if (!cachedTransporter) {
        cachedTransporter = nodemailer.createTransport({
            host: smtp.host,
            port: Number(smtp.port || 587),
            secure: Number(smtp.port) === 465,
            auth: {
                user: smtp.user,
                pass: smtp.pass,
            },
        });
    }
    return cachedTransporter;
}

function escapeHtml(raw) {
    return String(raw || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function buildOtpHtml({ fullName, otp }) {
    const safeName = escapeHtml(fullName || 'Quý khách');
    const safeOtp = escapeHtml(otp);
    return `
<div style="font-family: Arial, Helvetica, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; background: #ffffff;">
  <div style="background: linear-gradient(135deg, #c92127 0%, #a5161b 100%); color: #ffffff; padding: 18px 24px;">
    <h2 style="margin: 0; font-size: 20px; letter-spacing: 0.3px;">BookStore</h2>
    <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">Mã xác thực đặt lại mật khẩu</p>
  </div>
  <div style="padding: 24px; color: #1f2937; font-size: 14px; line-height: 1.6;">
    <p style="margin-top: 0;">Xin chào <strong>${safeName}</strong>,</p>
    <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản BookStore của bạn. Vui lòng nhập mã OTP bên dưới để tiếp tục:</p>
    <div style="margin: 22px 0; padding: 16px; text-align: center; background: #fef2f2; border: 1px dashed #c92127; border-radius: 10px;">
      <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #c92127; font-family: 'Courier New', monospace;">${safeOtp}</span>
    </div>
    <p style="margin-bottom: 6px;"><strong>Lưu ý bảo mật:</strong></p>
    <ul style="margin-top: 0; padding-left: 20px; color: #4b5563; font-size: 13px;">
      <li>Mã OTP chỉ có hiệu lực trong vòng <strong>5 phút</strong>.</li>
      <li>Tuyệt đối không chia sẻ mã này cho bất kỳ ai, kể cả nhân viên BookStore.</li>
      <li>Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.</li>
    </ul>
  </div>
  <div style="background: #f9fafb; padding: 12px 24px; font-size: 12px; color: #6b7280; text-align: center; border-top: 1px solid #f3f4f6;">
    Email tự động từ hệ thống BookStore. Vui lòng không trả lời thư này.
  </div>
</div>`;
}

function buildPasswordChangedHtml({ fullName }) {
    const safeName = escapeHtml(fullName || 'Quý khách');
    return `
<div style="font-family: Arial, Helvetica, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; background: #ffffff;">
  <div style="background: linear-gradient(135deg, #c92127 0%, #a5161b 100%); color: #ffffff; padding: 18px 24px;">
    <h2 style="margin: 0; font-size: 20px;">BookStore</h2>
    <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">Thông báo bảo mật tài khoản</p>
  </div>
  <div style="padding: 24px; color: #1f2937; font-size: 14px; line-height: 1.6;">
    <p style="margin-top: 0;">Xin chào <strong>${safeName}</strong>,</p>
    <p>Mật khẩu tài khoản BookStore của bạn vừa được thay đổi thành công.</p>
    <p style="color: #b91c1c; font-weight: 600;">Nếu không phải bạn thực hiện thay đổi này, vui lòng liên hệ ngay với cửa hàng để được hỗ trợ bảo vệ tài khoản.</p>
  </div>
</div>`;
}

async function sendPasswordResetOtp({ email, fullName, otp }) {
    const currentNodeEnv = process.env.NODE_ENV || env.nodeEnv || 'development';
    const smtp = {
        host: process.env.SMTP_HOST || env.smtp.host,
        port: Number(process.env.SMTP_PORT || env.smtp.port || 587),
        user: process.env.SMTP_USER ?? env.smtp.user,
        pass: process.env.SMTP_PASS ?? env.smtp.pass,
        from: process.env.SMTP_FROM || process.env.SMTP_USER || env.smtp.from,
    };

    if (!isSmtpConfigured(smtp)) {
        if (currentNodeEnv !== 'production') {
            console.info(
                `\n========================================\n` +
                `[DEV MAIL] OTP đặt lại mật khẩu cho ${email}: ${otp} (hiệu lực 5 phút)\n` +
                `========================================\n`
            );
            return { mode: 'dev-console' };
        }
        throw new Error('Dịch vụ gửi email chưa được cấu hình.');
    }

    const transporter = getTransporter(smtp);
    await transporter.sendMail({
        from: smtp.from,
        to: email,
        subject: '[BookStore] Mã OTP đặt lại mật khẩu của bạn',
        text: `Mã OTP đặt lại mật khẩu BookStore của bạn là: ${otp}. Mã có hiệu lực trong 5 phút. Tuyệt đối không chia sẻ mã này cho người khác.`,
        html: buildOtpHtml({ fullName, otp }),
    });
    return { mode: 'smtp' };
}

async function sendPasswordChangedNotice({ email, fullName }) {
    const currentNodeEnv = process.env.NODE_ENV || env.nodeEnv || 'development';
    const smtp = {
        host: process.env.SMTP_HOST || env.smtp.host,
        port: Number(process.env.SMTP_PORT || env.smtp.port || 587),
        user: process.env.SMTP_USER ?? env.smtp.user,
        pass: process.env.SMTP_PASS ?? env.smtp.pass,
        from: process.env.SMTP_FROM || process.env.SMTP_USER || env.smtp.from,
    };

    if (!isSmtpConfigured(smtp)) {
        if (currentNodeEnv !== 'production') {
            console.info(`[DEV MAIL] Thông báo đổi mật khẩu đã gửi tới ${email}.`);
        }
        return { mode: 'skipped' };
    }

    const transporter = getTransporter(smtp);
    await transporter.sendMail({
        from: smtp.from,
        to: email,
        subject: '[BookStore] Mật khẩu tài khoản vừa được thay đổi',
        text: 'Mật khẩu tài khoản BookStore của bạn vừa được thay đổi. Nếu không phải bạn thực hiện, hãy liên hệ cửa hàng ngay.',
        html: buildPasswordChangedHtml({ fullName }),
    });
    return { mode: 'smtp' };
}

function resetTransporterCache() {
    cachedTransporter = null;
}

module.exports = {
    sendPasswordResetOtp,
    sendPasswordChangedNotice,
    resetTransporterCache,
};
