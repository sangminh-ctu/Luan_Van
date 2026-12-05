require('dotenv').config();

module.exports = {
    port: process.env.PORT || 5000,
    nodeEnv: process.env.NODE_ENV || 'development',
    db: {
        host: process.env.DB_HOST,
        port: process.env.DB_PORT,
        name: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
    },
    jwt: {
        secret: process.env.JWT_SECRET,
        expiresIn: process.env.JWT_EXPIRES_IN,
    },
    smtp: {
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: Number(process.env.SMTP_PORT || 587),
        user: process.env.SMTP_USER || '',
        pass: process.env.SMTP_PASS || '',
        from: process.env.SMTP_FROM || process.env.SMTP_USER || 'BookStore <no-reply@bookstore.local>',
    },
    otp: {
        pepper: process.env.OTP_PEPPER || process.env.JWT_SECRET || '',
        hideUnknownEmail: String(process.env.OTP_HIDE_UNKNOWN_EMAIL || 'false').toLowerCase() === 'true',
    },
    aiServiceUrl: process.env.AI_SERVICE_URL,
};