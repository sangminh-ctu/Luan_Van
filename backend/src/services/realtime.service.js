const { randomBytes } = require('node:crypto');
const { isInternalRole } = require('../config/permissions');

const DEFAULT_TICKET_TTL_MS = 30_000;
const HEARTBEAT_MS = 25_000;
const COALESCE_MS = 80;

const tickets = new Map();
const clients = new Set();
const pendingPublishes = new Map();

function pruneExpiredTickets(now = Date.now()) {
    for (const [token, info] of tickets) {
        if (info.expiresAt <= now) {
            tickets.delete(token);
        }
    }
}

function issueTicket(user, ttlMs = DEFAULT_TICKET_TTL_MS) {
    pruneExpiredTickets();
    const token = randomBytes(32).toString('hex');
    tickets.set(token, {
        user_id: Number(user.user_id),
        role: user.role,
        expiresAt: Date.now() + ttlMs,
    });
    return token;
}

function consumeTicket(token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
        return null;
    }
    const entry = tickets.get(token);
    if (!entry) return null;
    // Dùng 1 lần duy nhất
    tickets.delete(token);
    if (entry.expiresAt <= Date.now()) {
        return null;
    }
    return {
        user_id: entry.user_id,
        role: entry.role,
    };
}

function removeClient(client) {
    if (!clients.has(client)) return;
    clients.delete(client);
    if (client.heartbeat) {
        clearInterval(client.heartbeat);
        client.heartbeat = null;
    }
}

function writeEvent(client, eventName, data) {
    if (client.res.writableEnded || client.res.destroyed) {
        removeClient(client);
        return;
    }
    try {
        client.res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
        removeClient(client);
    }
}

function addClient(req, res, identity = null) {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
    }

    const client = {
        res,
        userId: identity ? Number(identity.user_id) : null,
        role: identity ? identity.role : null,
        isInternal: identity ? isInternalRole(identity.role) : false,
        heartbeat: null,
    };

    clients.add(client);

    try {
        res.write(`: connected\n\n`);
    } catch {
        removeClient(client);
        return client;
    }

    client.heartbeat = setInterval(() => {
        if (res.writableEnded || res.destroyed) {
            removeClient(client);
            return;
        }
        try {
            res.write(': ping\n\n');
        } catch {
            removeClient(client);
        }
    }, HEARTBEAT_MS);
    if (typeof client.heartbeat.unref === 'function') {
        client.heartbeat.unref();
    }

    const cleanup = () => removeClient(client);
    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);

    return client;
}

function buildMinimalPayload(payload = {}) {
    const out = { ts: Date.now() };
    if (payload && payload.id !== undefined && payload.id !== null) {
        out.id = payload.id;
    }
    return out;
}

function dispatchCoalesced(key, eventName, payload, predicate) {
    const data = buildMinimalPayload(payload);
    const existing = pendingPublishes.get(key);
    if (existing) {
        existing.data = data;
        return;
    }
    const entry = { data, timer: null };
    entry.timer = setTimeout(() => {
        pendingPublishes.delete(key);
        for (const client of [...clients]) {
            if (predicate(client)) {
                writeEvent(client, eventName, entry.data);
            }
        }
    }, COALESCE_MS);
    if (typeof entry.timer.unref === 'function') {
        entry.timer.unref();
    }
    pendingPublishes.set(key, entry);
}

function publishPublic(eventName, payload = {}) {
    dispatchCoalesced(`pub:${eventName}`, eventName, payload, () => true);
}

function publishToUser(userId, eventName, payload = {}) {
    const targetId = Number(userId);
    if (!Number.isSafeInteger(targetId) || targetId <= 0) return;
    dispatchCoalesced(
        `user:${targetId}:${eventName}`,
        eventName,
        payload,
        client => client.userId === targetId
    );
}

function publishToInternal(eventName, payload = {}) {
    dispatchCoalesced(
        `internal:${eventName}`,
        eventName,
        payload,
        client => client.isInternal
    );
}

function disconnectUser(userId) {
    const targetId = Number(userId);
    if (!Number.isSafeInteger(targetId) || targetId <= 0) return;

    for (const [token, info] of tickets) {
        if (info.user_id === targetId) {
            tickets.delete(token);
        }
    }

    for (const client of [...clients]) {
        if (client.userId === targetId) {
            removeClient(client);
            try {
                if (!client.res.writableEnded) {
                    client.res.end();
                }
            } catch {
                // ignore socket close errors
            }
        }
    }
}

function getStats() {
    pruneExpiredTickets();
    let internalClients = 0;
    for (const c of clients) {
        if (c.isInternal) internalClients += 1;
    }
    return {
        totalClients: clients.size,
        internalClients,
        pendingTickets: tickets.size,
    };
}

function resetForTest() {
    for (const entry of pendingPublishes.values()) {
        clearTimeout(entry.timer);
    }
    pendingPublishes.clear();
    tickets.clear();
    for (const client of [...clients]) {
        removeClient(client);
        try {
            if (!client.res.writableEnded) client.res.end();
        } catch {
            // ignore
        }
    }
}

module.exports = {
    issueTicket,
    consumeTicket,
    addClient,
    publishPublic,
    publishToUser,
    publishToInternal,
    disconnectUser,
    getStats,
    resetForTest,
};
