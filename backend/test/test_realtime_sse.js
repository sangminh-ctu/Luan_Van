const assert = require('node:assert/strict');
const { test } = require('node:test');
const http = require('node:http');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const bcrypt = require('bcryptjs');
const app = require('../src/app');
const { sequelize } = require('../src/config/database');
const User = require('../src/models/user.model');
const { issueToken } = require('../src/services/auth-token');
const realtime = require('../src/services/realtime.service');

function startServer() {
    return new Promise(resolve => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            resolve({ server, port, baseUrl: `http://127.0.0.1:${port}` });
        });
    });
}

function openSse(port, pathname) {
    return new Promise((resolve, reject) => {
        const req = http.get({ hostname: '127.0.0.1', port, path: pathname }, res => {
            const events = [];
            let buffer = '';
            let closed = false;

            res.setEncoding('utf8');
            res.on('data', chunk => {
                buffer += chunk;
                const blocks = buffer.split('\n\n');
                buffer = blocks.pop();
                for (const block of blocks) {
                    const evMatch = block.match(/^event:\s*(.+)$/m);
                    const dataMatch = block.match(/^data:\s*(.+)$/m);
                    if (evMatch && dataMatch) {
                        events.push({ event: evMatch[1].trim(), data: JSON.parse(dataMatch[1]) });
                    }
                }
            });
            res.on('end', () => { closed = true; });
            res.on('close', () => { closed = true; });

            resolve({
                status: res.statusCode,
                headers: res.headers,
                events,
                isClosed: () => closed,
                close: () => {
                    req.destroy();
                    res.destroy();
                },
            });
        });
        req.on('error', err => {
            if (err.code !== 'ECONNRESET') reject(err);
        });
    });
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('Realtime SSE: one-time ticket, channel isolation, cleanup and disconnectUser', async t => {
    const { server, port, baseUrl } = await startServer();
    const createdUserIds = [];
    const suffix = Date.now().toString().slice(-6);

    t.after(async () => {
        realtime.resetForTest();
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
    const [custA, custB, adminUser] = await Promise.all([
        User.create({ full_name: 'SSE Cust A', email: `sse_a_${suffix}@test.com`, password: passwordHash, role: 'customer', status: 'active' }),
        User.create({ full_name: 'SSE Cust B', email: `sse_b_${suffix}@test.com`, password: passwordHash, role: 'customer', status: 'active' }),
        User.create({ full_name: 'SSE Admin', email: `sse_adm_${suffix}@test.com`, password: passwordHash, role: 'admin', status: 'active' }),
    ]);
    createdUserIds.push(custA.user_id, custB.user_id, adminUser.user_id);

    const tokenA = issueToken(custA);
    const tokenB = issueToken(custB);
    const tokenAdmin = issueToken(adminUser);

    async function fetchTicket(jwt) {
        const res = await fetch(`${baseUrl}/api/events/ticket`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${jwt}` },
        });
        assert.equal(res.status, 200);
        const data = await res.json();
        return data.ticket;
    }

    await t.test('1. Ticket hết hạn và ticket dùng lại lần 2 đều bị từ chối 401', async () => {
        const expired = realtime.issueTicket(custA, 1);
        await wait(25);
        const expiredRes = await fetch(`${baseUrl}/api/events/stream?ticket=${expired}`);
        assert.equal(expiredRes.status, 401);

        const singleUse = await fetchTicket(tokenA);
        const firstStream = await openSse(port, `/api/events/stream?ticket=${singleUse}`);
        assert.equal(firstStream.status, 200);
        assert.match(firstStream.headers['content-type'], /text\/event-stream/);

        const reuseRes = await fetch(`${baseUrl}/api/events/stream?ticket=${singleUse}`);
        assert.equal(reuseRes.status, 401);

        firstStream.close();
        await wait(50);
    });

    await t.test('2. Cách ly kênh: khách A không nhận order của khách B; khách không nhận admin.*', async () => {
        const ticketA = await fetchTicket(tokenA);
        const ticketB = await fetchTicket(tokenB);
        const ticketAdmin = await fetchTicket(tokenAdmin);

        const guestStream = await openSse(port, '/api/events/stream');
        const streamA = await openSse(port, `/api/events/stream?ticket=${ticketA}`);
        const streamB = await openSse(port, `/api/events/stream?ticket=${ticketB}`);
        const streamAdmin = await openSse(port, `/api/events/stream?ticket=${ticketAdmin}`);

        await wait(50);
        assert.equal(realtime.getStats().totalClients, 4);
        assert.equal(realtime.getStats().internalClients, 1);

        realtime.publishPublic('flash_sale.updated', { id: 9 });
        realtime.publishToUser(custA.user_id, 'order.updated', { id: 101 });
        realtime.publishToInternal('admin.orders.updated', { id: 101 });

        await wait(200);

        assert.ok(guestStream.events.some(e => e.event === 'flash_sale.updated'));
        assert.ok(!guestStream.events.some(e => e.event === 'order.updated'));
        assert.ok(!guestStream.events.some(e => e.event === 'admin.orders.updated'));

        assert.ok(streamA.events.some(e => e.event === 'order.updated' && e.data.id === 101));
        assert.ok(!streamA.events.some(e => e.event === 'admin.orders.updated'));

        assert.ok(!streamB.events.some(e => e.event === 'order.updated'));
        assert.ok(!streamB.events.some(e => e.event === 'admin.orders.updated'));

        assert.ok(streamAdmin.events.some(e => e.event === 'admin.orders.updated' && e.data.id === 101));
        assert.ok(streamAdmin.events.some(e => e.event === 'flash_sale.updated'));

        // disconnectUser ngắt ngay kết nối của custA
        realtime.disconnectUser(custA.user_id);
        await wait(80);
        assert.equal(streamA.isClosed(), true);
        assert.equal(realtime.getStats().totalClients, 3);

        // Đóng toàn bộ kết nối còn lại -> Hub giảm về 0
        guestStream.close();
        streamB.close();
        streamAdmin.close();
        await wait(80);
        assert.equal(realtime.getStats().totalClients, 0);
    });
});
