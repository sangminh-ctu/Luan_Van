const jwt = require('jsonwebtoken');

const getJwtSecret = () => process.env.JWT_SECRET || 'fallback_secret_key';

exports.issueToken = user => jwt.sign({
    user_id: user.user_id,
    role: user.role,
    auth_version: user.auth_version
}, getJwtSecret(), { expiresIn: '1d' });

exports.readToken = token => jwt.verify(token, getJwtSecret());
