const express = require('express');
const cors = require('cors');
const path = require('path');
const { verifyToken } = require('./middlewares/auth.middleware');
const { requirePermission } = require('./middlewares/role.middleware');
const realtime = require('./services/realtime.service');

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
function emitOnWrite(publicEvents = [], internalEvents = []) {
    return (req, res, next) => {
        if (WRITE_METHODS.has(req.method)) {
            res.on('finish', () => {
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    for (const ev of publicEvents) realtime.publishPublic(ev);
                    for (const ev of internalEvents) realtime.publishToInternal(ev);
                }
            });
        }
        next();
    };
}

const app = express();

if (process.env.TRUST_PROXY) {
    const proxyHops = Number(process.env.TRUST_PROXY);
    app.set('trust proxy', Number.isInteger(proxyHops) && proxyHops > 0 ? proxyHops : 1);
}

// Khởi tạo các mối quan hệ Database
require('./models/associations');

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Cấu hình Static Files cho thư mục uploads (để Frontend và AI truy cập ảnh)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', message: 'Backend đang chạy' });
});

// Auth Routes
app.use('/api/auth', require('./routes/auth.routes'));

// Realtime SSE Events (public + short-lived ticket authenticated stream)
app.use('/api/events', require('./routes/realtime.routes'));

// Customer & Public Routes
app.use('/api/categories', require('./routes/customer/category.routes'));
app.use('/api/books', require('./routes/customer/book.routes'));
app.use('/api/chat', require('./services/customer/chat/routes'));
app.use('/api/support-chat', require('./routes/customer/support-chat.routes'));
app.use('/api/reviews', require('./routes/customer/review.routes'));
app.use('/api/notifications', require('./routes/customer/notification.routes'));
app.use('/api/site-config', require('./routes/customer/site-config.routes'));
app.use('/api/cart', require('./routes/customer/cart.routes'));
app.use('/api/addresses', require('./routes/customer/address.routes'));
app.use('/api/orders', require('./routes/customer/order.routes'));
app.use('/api/payments/vnpay', require('./routes/payment.routes'));
app.use('/api/vnpay', require('./routes/payment.routes'));
app.use('/api/membership', require('./routes/customer/membership.routes'));

app.use('/api/flash-sales', require('./routes/customer/flash-sale.routes'));

// Admin Routes (Phân quyền theo ma trận RBAC)
app.use('/api/admin/dashboard', verifyToken, requirePermission('dashboard.view'), require('./routes/admin/dashboard.routes'));
app.use('/api/admin/support-chat', verifyToken, requirePermission('support.chat'), require('./routes/admin/support-chat.routes'));
app.use('/api/admin/chat-knowledge', verifyToken, requirePermission('system.config'), require('./services/customer/chat/knowledge').router);
app.use('/api/admin/site-config', verifyToken, requirePermission('system.config'), emitOnWrite(['catalog.updated']), require('./routes/admin/site-config.routes'));
app.use('/api/admin/flash-sales', verifyToken, requirePermission('promotions.manage'), emitOnWrite(['flash_sale.updated', 'catalog.updated']), require('./routes/admin/flash-sale.routes'));
app.use('/api/admin/vouchers', verifyToken, requirePermission('promotions.manage'), emitOnWrite(['promotions.updated']), require('./routes/admin/voucher.routes'));
app.use('/api/admin/membership-tiers', verifyToken, requirePermission('promotions.manage'), emitOnWrite(['promotions.updated']), require('./routes/admin/membership.routes'));
app.use('/api/admin/categories', verifyToken, requirePermission('books.view'), emitOnWrite(['catalog.updated']), require('./routes/admin/category.routes'));
app.use('/api/admin/authors', verifyToken, requirePermission('books.view'), emitOnWrite(['catalog.updated']), require('./routes/admin/author.routes'));
app.use('/api/admin/publishers', verifyToken, requirePermission('books.view'), emitOnWrite(['catalog.updated']), require('./routes/admin/publisher.routes'));
app.use('/api/admin/suppliers', verifyToken, requirePermission('inventory.view'), require('./routes/admin/supplier.routes'));
app.use('/api/admin/books', verifyToken, requirePermission('books.view'), emitOnWrite(['catalog.updated'], ['admin.inventory.updated']), require('./routes/admin/book.routes'));
app.use('/api/admin/reviews', verifyToken, requirePermission('reviews.manage'), emitOnWrite(['catalog.updated']), require('./routes/admin/review.routes'));
app.use('/api/admin/tags', verifyToken, requirePermission('books.view'), require('./routes/admin/tag.routes'));
app.use('/api/admin/orders', verifyToken, requirePermission('orders.view'), require('./routes/admin/order.routes'));
app.use('/api/admin/users', verifyToken, requirePermission('users.view_customers', 'users.manage'), require('./routes/admin/user.routes'));
app.use('/api/admin', verifyToken, requirePermission('inventory.view'), emitOnWrite(['catalog.updated'], ['admin.inventory.updated']), require('./routes/admin/inventory.routes'));

// Global Error Handler
app.use((err, req, res, next) => {
    if (err.logToConsole !== false) console.error(err.stack || err);
    const dbCode = err.original?.code || err.parent?.code;
    if (dbCode === '23P01') { err.status = 409; err.message = 'Thời gian trùng với một chương trình Flash Sale đã bật.'; }
    if (['23503', '23001'].includes(dbCode) && !err.status) { err.status = 409; err.message = 'Dữ liệu đang được tham chiếu và không thể xóa.'; }
    const status = err.status || err.statusCode || 500;
    const responseBody = {
        message: err.message || 'Đã có lỗi xảy ra',
        error: err.message
    };
    if (err.outOfStockItems) {
        responseBody.out_of_stock_items = err.outOfStockItems;
    }
    if (err.code) responseBody.code = err.code;
    if (err.fieldErrors) responseBody.fieldErrors = err.fieldErrors;
    if (err.priceChanges) responseBody.price_changes = err.priceChanges;
    if (err.quote) responseBody.quote = err.quote;
    res.status(status).json(responseBody);
});

module.exports = app;
