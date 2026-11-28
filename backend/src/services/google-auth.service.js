const { OAuth2Client } = require('google-auth-library');

let cachedClient = null;
let cachedClientId = null;

function getClient(clientId) {
    if (!cachedClient || cachedClientId !== clientId) {
        cachedClient = new OAuth2Client(clientId);
        cachedClientId = clientId;
    }
    return cachedClient;
}

exports.verifyIdToken = async (idToken) => {
    const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    if (!clientId) {
        const err = new Error('Hệ thống chưa cấu hình GOOGLE_CLIENT_ID để đăng nhập bằng Google');
        err.status = 503;
        throw err;
    }

    const client = getClient(clientId);
    const ticket = await client.verifyIdToken({
        idToken,
        audience: clientId
    });
    return ticket.getPayload();
};
