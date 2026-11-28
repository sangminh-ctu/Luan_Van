const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const bcrypt = require('bcryptjs');
const googleAuthService = require('../src/services/google-auth.service');
const app = require('../src/app');
const { sequelize } = require('../src/config/database');
const User = require('../src/models/user.model');

async function startServer() {
    return new Promise(resolve => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
        });
    });
}

async function apiFetch(baseUrl, pathname, { method = 'POST', token, body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${pathname}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
}

test('Đăng nhập bằng Google (không liên kết tài khoản mật khẩu)', async t => {
    const { server, baseUrl } = await startServer();
    const originalVerify = googleAuthService.verifyIdToken;
    const createdUserIds = [];
    const suffix = Date.now().toString().slice(-6);

    const mockPayloads = {
        new_google_token: {
            sub: `google_sub_new_${suffix}`,
            email: `gg_new_${suffix}@gmail.com`,
            email_verified: true,
            name: 'Nguyễn Google'
        },
        unverified_token: {
            sub: `google_sub_unv_${suffix}`,
            email: `gg_unv_${suffix}@gmail.com`,
            email_verified: false,
            name: 'Unverified'
        },
        existing_local_token: {
            sub: `google_sub_local_${suffix}`,
            email: `gg_local_${suffix}@gmail.com`,
            email_verified: true,
            name: 'Local User'
        },
        existing_staff_token: {
            sub: `google_sub_staff_${suffix}`,
            email: `gg_staff_${suffix}@bookstore.test`,
            email_verified: true,
            name: 'Staff User'
        }
    };

    googleAuthService.verifyIdToken = async (credential) => {
        if (mockPayloads[credential]) return mockPayloads[credential];
        throw new Error('Invalid token');
    };

    t.after(async () => {
        googleAuthService.verifyIdToken = originalVerify;
        server.close();
        try {
            if (createdUserIds.length) {
                await User.destroy({ where: { user_id: createdUserIds } });
            }
        } finally {
            await sequelize.close();
        }
    });

    const passwordHash = await bcrypt.hash('Secret123!', 10);
    const localCustomer = await User.create({
        full_name: 'Khách Mật Khẩu',
        email: `gg_local_${suffix}@gmail.com`,
        password: passwordHash,
        role: 'customer',
        auth_provider: 'local',
        status: 'active'
    });
    createdUserIds.push(localCustomer.user_id);

    const staffUser = await User.create({
        full_name: 'Quản Lý Nội Bộ',
        email: `gg_staff_${suffix}@bookstore.test`,
        password: passwordHash,
        role: 'manager',
        auth_provider: 'local',
        status: 'active'
    });
    createdUserIds.push(staffUser.user_id);

    let googleUserId;
    let googleUserToken;

    await t.test('1. Thiếu hoặc sai credential -> 400 / 401', async () => {
        const missing = await apiFetch(baseUrl, '/api/auth/google', { body: {} });
        assert.equal(missing.status, 400);

        const invalid = await apiFetch(baseUrl, '/api/auth/google', { body: { credential: 'bad_token' } });
        assert.equal(invalid.status, 401);

        const unverified = await apiFetch(baseUrl, '/api/auth/google', { body: { credential: 'unverified_token' } });
        assert.equal(unverified.status, 401);
    });

    await t.test('2. Tạo mới khách hàng bằng Google & đăng nhập lại bằng google_id', async () => {
        const first = await apiFetch(baseUrl, '/api/auth/google', {
            body: { credential: 'new_google_token' }
        });
        assert.equal(first.status, 200);
        assert.ok(first.data.token);
        assert.equal(first.data.user.role, 'customer');
        assert.equal(first.data.user.auth_provider, 'google');
        googleUserId = first.data.user.user_id;
        googleUserToken = first.data.token;
        createdUserIds.push(googleUserId);

        const dbUser = await User.findByPk(googleUserId);
        assert.equal(dbUser.password, null);
        assert.equal(dbUser.google_id, `google_sub_new_${suffix}`);
        assert.equal(dbUser.auth_provider, 'google');

        // Đăng nhập lại lần 2 -> tìm theo google_id
        const second = await apiFetch(baseUrl, '/api/auth/google', {
            body: { credential: 'new_google_token' }
        });
        assert.equal(second.status, 200);
        assert.equal(second.data.user.user_id, googleUserId);
    });

    await t.test('3. Tài khoản Google không dùng đăng nhập/đổi mật khẩu thường (không lỗi 500)', async () => {
        const pwLogin = await apiFetch(baseUrl, '/api/auth/login', {
            body: { email: `gg_new_${suffix}@gmail.com`, password: 'SomePassword1!' }
        });
        assert.equal(pwLogin.status, 400);

        const pwChange = await apiFetch(baseUrl, '/api/auth/password', {
            method: 'PUT',
            token: googleUserToken,
            body: { current_password: 'OldPassword1!', new_password: 'NewPassword2!' }
        });
        assert.equal(pwChange.status, 400);

        const emailChange = await apiFetch(baseUrl, '/api/auth/profile', {
            method: 'PUT',
            token: googleUserToken,
            body: { full_name: 'Nguyễn Google', email: `other_${suffix}@gmail.com` }
        });
        assert.equal(emailChange.status, 403);
    });

    await t.test('4. Từ chối 409 khi email đã đăng ký bằng mật khẩu (không liên kết)', async () => {
        const conflict = await apiFetch(baseUrl, '/api/auth/google', {
            body: { credential: 'existing_local_token' }
        });
        assert.equal(conflict.status, 409);

        const reloaded = await User.findByPk(localCustomer.user_id);
        assert.equal(reloaded.google_id, null);
        assert.equal(reloaded.auth_provider, 'local');
    });

    await t.test('5. Chặn 403 tài khoản nội bộ & tài khoản Google bị khóa', async () => {
        const staffAttempt = await apiFetch(baseUrl, '/api/auth/google', {
            body: { credential: 'existing_staff_token' }
        });
        assert.equal(staffAttempt.status, 403);

        await User.update({ status: 'locked' }, { where: { user_id: googleUserId } });
        const lockedAttempt = await apiFetch(baseUrl, '/api/auth/google', {
            body: { credential: 'new_google_token' }
        });
        assert.equal(lockedAttempt.status, 403);
    });
});
