const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const bcrypt = require('bcryptjs');
const app = require('../src/app');
const { sequelize } = require('../src/config/database');
const User = require('../src/models/user.model');
const StaffProfile = require('../src/models/StaffProfile');
const UserAuditEvent = require('../src/models/UserAuditEvent');
const UserStatusEvent = require('../src/models/UserStatusEvent');
const StockReceipt = require('../src/models/StockReceipt');
const StockReceiptDetail = require('../src/models/StockReceiptDetail');
const Supplier = require('../src/models/Supplier');
const Book = require('../src/models/Book');
const { issueToken } = require('../src/services/auth-token');

async function startServer() {
    return new Promise(resolve => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
        });
    });
}

async function apiFetch(baseUrl, pathname, { method = 'GET', token, body } = {}) {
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

test('RBAC 4 vai trò, mã nhân viên duy nhất/bất biến và bảo mật tài khoản', async t => {
    const { server, baseUrl } = await startServer();
    const createdUserIds = [];
    const createdReceiptIds = [];
    const suffix = Date.now().toString().slice(-6);

    t.after(async () => {
        server.close();
        try {
            if (createdReceiptIds.length) {
                await StockReceiptDetail.destroy({ where: { receipt_id: createdReceiptIds } });
                await StockReceipt.destroy({ where: { receipt_id: createdReceiptIds } });
            }
            if (createdUserIds.length) {
                await UserAuditEvent.destroy({ where: { user_id: createdUserIds } });
                await UserStatusEvent.destroy({ where: { user_id: createdUserIds } });
                await StaffProfile.destroy({ where: { user_id: createdUserIds } });
                await User.destroy({ where: { user_id: createdUserIds } });
            }
        } finally {
            await sequelize.close();
        }
    });

    // Lấy hoặc tạo 1 Admin tạm làm actor kiểm thử
    const passwordHash = await bcrypt.hash('Secret123!', 10);
    const rootAdmin = await User.create({
        full_name: 'RBAC Root Admin',
        email: `rbac_admin_${suffix}@bookstore.test`,
        password: passwordHash,
        role: 'admin',
        status: 'active'
    });
    createdUserIds.push(rootAdmin.user_id);
    const adminToken = issueToken(rootAdmin);

    const sampleCustomer = await User.create({
        full_name: 'RBAC Sample Customer',
        email: `rbac_cust_${suffix}@bookstore.test`,
        password: passwordHash,
        role: 'customer',
        status: 'active'
    });
    createdUserIds.push(sampleCustomer.user_id);
    const customerToken = issueToken(sampleCustomer);

    const mgrCode = `QL${suffix}`;
    const whCode = `KHO${suffix}`;
    let managerId;
    let warehouseId;
    let managerToken;
    let warehouseToken;

    await t.test('1. Chỉ Admin mới tạo được nhân viên & Mã NV duy nhất (không phân biệt hoa/thường)', async () => {
        // Khách hàng bị chặn 403
        const custAttempt = await apiFetch(baseUrl, '/api/admin/users', {
            method: 'POST',
            token: customerToken,
            body: { staff_code: mgrCode, full_name: 'Fail', email: `f_${suffix}@test.com`, password: 'Password1!', role: 'manager' }
        });
        assert.equal(custAttempt.status, 403);

        // Thiếu mã nhân viên -> 400
        const missingCode = await apiFetch(baseUrl, '/api/admin/users', {
            method: 'POST',
            token: adminToken,
            body: { staff_code: '', full_name: 'No Code', email: `nc_${suffix}@test.com`, password: 'Password1!', role: 'manager' }
        });
        assert.equal(missingCode.status, 400);

        // Chặn tạo thêm Quản trị viên -> 403
        const createAdminAttempt = await apiFetch(baseUrl, '/api/admin/users', {
            method: 'POST',
            token: adminToken,
            body: {
                staff_code: `ADM${suffix}`,
                full_name: 'Fake Admin',
                email: `fake_adm_${suffix}@bookstore.test`,
                password: 'Password1!',
                role: 'admin'
            }
        });
        assert.equal(createAdminAttempt.status, 403);

        // Tạo Quản lý cửa hàng hợp lệ
        const createMgr = await apiFetch(baseUrl, '/api/admin/users', {
            method: 'POST',
            token: adminToken,
            body: {
                staff_code: mgrCode.toLowerCase(), // tự chuẩn hóa in hoa
                full_name: 'Nguyễn Quản Lý',
                email: `mgr_${suffix}@bookstore.test`,
                phone: '0901112233',
                department: 'Cửa hàng trung tâm',
                password: 'Password1!',
                role: 'manager'
            }
        });
        assert.equal(createMgr.status, 201);
        assert.equal(createMgr.data.user.staff_code, mgrCode);
        managerId = createMgr.data.user.user_id;
        createdUserIds.push(managerId);

        // Trùng mã nhân viên -> 409
        const dupCode = await apiFetch(baseUrl, '/api/admin/users', {
            method: 'POST',
            token: adminToken,
            body: {
                staff_code: mgrCode,
                full_name: 'Trùng Mã',
                email: `dup_${suffix}@bookstore.test`,
                password: 'Password1!',
                role: 'warehouse_staff'
            }
        });
        assert.equal(dupCode.status, 409);

        // Tạo Nhân viên kho hợp lệ
        const createWh = await apiFetch(baseUrl, '/api/admin/users', {
            method: 'POST',
            token: adminToken,
            body: {
                staff_code: whCode,
                full_name: 'Trần Thủ Kho',
                email: `wh_${suffix}@bookstore.test`,
                department: 'Kho tổng',
                password: 'Password1!',
                role: 'warehouse_staff'
            }
        });
        assert.equal(createWh.status, 201);
        warehouseId = createWh.data.user.user_id;
        createdUserIds.push(warehouseId);

        // Danh sách nhân viên (?group=staff) chỉ gồm manager và warehouse_staff, không chứa admin hay customer
        const staffList = await apiFetch(baseUrl, '/api/admin/users?group=staff', { token: adminToken });
        assert.equal(staffList.status, 200);
        assert.ok(staffList.data.users.length >= 2);
        assert.ok(staffList.data.users.every(u => ['manager', 'warehouse_staff'].includes(u.role)));
    });

    await t.test('2. Mã nhân viên bất biến ở cả tầng API và Trigger PostgreSQL', async () => {
        const apiAttempt = await apiFetch(baseUrl, `/api/admin/users/${warehouseId}`, {
            method: 'PATCH',
            token: adminToken,
            body: { full_name: 'Trần Thủ Kho Mới', staff_code: 'NEWCODE99' }
        });
        assert.equal(apiAttempt.status, 400);

        await assert.rejects(
            () => sequelize.query(
                `UPDATE public.staff_profile SET staff_code = 'HACKED99' WHERE user_id = :id`,
                { replacements: { id: warehouseId } }
            ),
            /Mã nhân viên không được phép thay đổi/
        );

        // Cập nhật tên & bộ phận (không gửi staff_code) thì thành công
        const validUpdate = await apiFetch(baseUrl, `/api/admin/users/${warehouseId}`, {
            method: 'PATCH',
            token: adminToken,
            body: { full_name: 'Trần Thủ Kho', phone: '0988776655', department: 'Kho Miền Nam' }
        });
        assert.equal(validUpdate.status, 200);
    });

    await t.test('3. Đăng nhập /api/auth/admin/login cho nhân sự nội bộ & chặn khách hàng', async () => {
        const custAdminLogin = await apiFetch(baseUrl, '/api/auth/admin/login', {
            method: 'POST',
            body: { email: `rbac_cust_${suffix}@bookstore.test`, password: 'Secret123!' }
        });
        assert.equal(custAdminLogin.status, 403);

        const mgrLogin = await apiFetch(baseUrl, '/api/auth/admin/login', {
            method: 'POST',
            body: { email: `mgr_${suffix}@bookstore.test`, password: 'Password1!' }
        });
        assert.equal(mgrLogin.status, 200);
        assert.equal(mgrLogin.data.user.staff_code, mgrCode);
        assert.ok(mgrLogin.data.user.permissions.includes('books.manage'));
        assert.ok(!mgrLogin.data.user.permissions.includes('users.manage'));
        managerToken = mgrLogin.data.token;

        const whLogin = await apiFetch(baseUrl, '/api/auth/admin/login', {
            method: 'POST',
            body: { email: `wh_${suffix}@bookstore.test`, password: 'Password1!' }
        });
        assert.equal(whLogin.status, 200);
        assert.equal(whLogin.data.user.staff_code, whCode);
        warehouseToken = whLogin.data.token;
    });

    await t.test('4. Kiểm tra ma trận phân quyền thực tế giữa Admin, Manager và Warehouse Staff', async () => {
        // Tài khoản nội bộ không được dùng giỏ hàng khách
        const mgrCart = await apiFetch(baseUrl, '/api/cart', { token: managerToken });
        assert.equal(mgrCart.status, 403);

        // Manager không tạo được nhân viên, không vào được site-config, chỉ tra cứu được khách hàng
        const mgrCreateStaff = await apiFetch(baseUrl, '/api/admin/users', {
            method: 'POST',
            token: managerToken,
            body: { staff_code: `X${suffix}`, full_name: 'X', email: `x_${suffix}@test.com`, password: 'Password1!', role: 'warehouse_staff' }
        });
        assert.equal(mgrCreateStaff.status, 403);

        const mgrViewInternal = await apiFetch(baseUrl, '/api/admin/users?group=internal', { token: managerToken });
        assert.equal(mgrViewInternal.status, 403);

        const mgrViewStaffDetail = await apiFetch(baseUrl, `/api/admin/users/${warehouseId}`, { token: managerToken });
        assert.equal(mgrViewStaffDetail.status, 403);

        const mgrViewCustList = await apiFetch(baseUrl, '/api/admin/users', { token: managerToken });
        assert.equal(mgrViewCustList.status, 200);
        assert.ok(mgrViewCustList.data.users.every(u => u.role === 'customer'));

        const mgrSiteConfig = await apiFetch(baseUrl, '/api/admin/site-config/spotlight', { token: managerToken });
        assert.equal(mgrSiteConfig.status, 403);

        // Warehouse staff xem được sách & đơn hàng nhưng không sửa sách / không vào users / không vào vouchers
        const whGetBooks = await apiFetch(baseUrl, '/api/admin/books', { token: warehouseToken });
        assert.equal(whGetBooks.status, 200);

        const whCreateBook = await apiFetch(baseUrl, '/api/admin/books', {
            method: 'POST',
            token: warehouseToken,
            body: { title: 'Test', price: 50000, category_id: 1 }
        });
        assert.equal(whCreateBook.status, 403);

        const whGetOrders = await apiFetch(baseUrl, '/api/admin/orders', { token: warehouseToken });
        assert.equal(whGetOrders.status, 200);

        const whUpdateOrder = await apiFetch(baseUrl, '/api/admin/orders/1/status', {
            method: 'PATCH',
            token: warehouseToken,
            body: { status: 'confirmed' }
        });
        assert.equal(whUpdateOrder.status, 403);

        const whUsers = await apiFetch(baseUrl, '/api/admin/users', { token: warehouseToken });
        assert.equal(whUsers.status, 403);

        const whVouchers = await apiFetch(baseUrl, '/api/admin/vouchers', { token: warehouseToken });
        assert.equal(whVouchers.status, 403);

        // Dashboard kinh doanh: Admin & Manager xem được (200), Nhân viên kho bị chặn (403)
        const adminDashboard = await apiFetch(baseUrl, '/api/admin/dashboard?range=7d', { token: adminToken });
        assert.equal(adminDashboard.status, 200);
        assert.equal(adminDashboard.data.revenue_series.length, 7);
        assert.equal(typeof adminDashboard.data.kpis.active_staff_count, 'number');
        assert.equal(typeof adminDashboard.data.kpis.import_cost, 'number');
        assert.equal(typeof adminDashboard.data.kpis.net_cashflow, 'number');
        assert.equal(typeof adminDashboard.data.revenue_series[0].import_cost, 'number');
        assert.ok(Array.isArray(adminDashboard.data.recent_imports));

        const mgrDashboard = await apiFetch(baseUrl, '/api/admin/dashboard?range=30d', { token: managerToken });
        assert.equal(mgrDashboard.status, 200);
        assert.equal(mgrDashboard.data.revenue_series.length, 30);
        assert.equal(mgrDashboard.data.kpis.active_staff_count, null);

        const whDashboard = await apiFetch(baseUrl, '/api/admin/dashboard', { token: warehouseToken });
        assert.equal(whDashboard.status, 403);
    });

    await t.test('5. Phân quyền Phiếu kho: NV kho không được auto_complete/duyệt, chỉ hủy phiếu của mình, Manager duyệt được', async () => {
        const activeSupplier = await Supplier.findOne({ where: { is_active: true } });
        const anyBook = await Book.findOne();
        if (!activeSupplier || !anyBook) return;

        // NV kho cố gửi auto_complete = true -> 403
        const whAutoComplete = await apiFetch(baseUrl, '/api/admin/stock-receipts', {
            method: 'POST',
            token: warehouseToken,
            body: {
                supplier_id: activeSupplier.supplier_id,
                auto_complete: true,
                details: [{ book_id: anyBook.book_id, quantity: 2, unit_cost: 10000 }]
            }
        });
        assert.equal(whAutoComplete.status, 403);

        // NV kho lập phiếu chờ duyệt -> 201
        const whCreatePending = await apiFetch(baseUrl, '/api/admin/stock-receipts', {
            method: 'POST',
            token: warehouseToken,
            body: {
                supplier_id: activeSupplier.supplier_id,
                auto_complete: false,
                note: 'RBAC test receipt',
                details: [{ book_id: anyBook.book_id, quantity: 1, unit_cost: 10000 }]
            }
        });
        assert.equal(whCreatePending.status, 201);
        const receipt1Id = whCreatePending.data.receipt_id;
        createdReceiptIds.push(receipt1Id);

        // NV kho cố duyệt phiếu -> 403
        const whApprove = await apiFetch(baseUrl, `/api/admin/stock-receipts/${receipt1Id}/complete`, {
            method: 'PATCH',
            token: warehouseToken
        });
        assert.equal(whApprove.status, 403);

        // NV kho tự hủy phiếu pending của mình -> 200
        const whCancelOwn = await apiFetch(baseUrl, `/api/admin/stock-receipts/${receipt1Id}/cancel`, {
            method: 'PATCH',
            token: warehouseToken,
            body: { reason: 'Nhập nhầm số lượng' }
        });
        assert.equal(whCancelOwn.status, 200);

        // Admin lập 1 phiếu pending -> NV kho cố hủy phiếu của Admin -> 403
        const adminPending = await apiFetch(baseUrl, '/api/admin/stock-receipts', {
            method: 'POST',
            token: adminToken,
            body: {
                supplier_id: activeSupplier.supplier_id,
                auto_complete: false,
                details: [{ book_id: anyBook.book_id, quantity: 1, unit_cost: 10000 }]
            }
        });
        assert.equal(adminPending.status, 201);
        const receipt2Id = adminPending.data.receipt_id;
        createdReceiptIds.push(receipt2Id);

        const whCancelOthers = await apiFetch(baseUrl, `/api/admin/stock-receipts/${receipt2Id}/cancel`, {
            method: 'PATCH',
            token: warehouseToken,
            body: { reason: 'Cố hủy phiếu người khác' }
        });
        assert.equal(whCancelOthers.status, 403);

        // Manager hủy được phiếu pending bất kỳ -> 200
        const mgrCancel = await apiFetch(baseUrl, `/api/admin/stock-receipts/${receipt2Id}/cancel`, {
            method: 'PATCH',
            token: managerToken,
            body: { reason: 'Quản lý từ chối phiếu test' }
        });
        assert.equal(mgrCancel.status, 200);
    });

    await t.test('6. Hồ sơ cá nhân nội bộ: /api/auth/me, khóa email ở /api/auth/profile và thu hồi phiên cũ khi đổi mật khẩu', async () => {
        // GET /api/auth/me trả về đầy đủ staff_code, department, permissions cho manager và không chứa dữ liệu khách hàng
        const mgrMe = await apiFetch(baseUrl, '/api/auth/me', { token: managerToken });
        assert.equal(mgrMe.status, 200);
        assert.equal(mgrMe.data.user.staff_code, mgrCode);
        assert.equal(mgrMe.data.user.department, 'Cửa hàng trung tâm');
        assert.ok(Array.isArray(mgrMe.data.user.permissions));
        assert.equal(mgrMe.data.vouchers, undefined);

        // Chặn tự đổi email đối với cả admin và manager (403)
        const adminChangeEmail = await apiFetch(baseUrl, '/api/auth/profile', {
            method: 'PUT',
            token: adminToken,
            body: { full_name: 'RBAC Root Admin', email: `other_${suffix}@bookstore.test` }
        });
        assert.equal(adminChangeEmail.status, 403);

        const mgrChangeEmail = await apiFetch(baseUrl, '/api/auth/profile', {
            method: 'PUT',
            token: managerToken,
            body: { full_name: 'Nguyễn Quản Lý', email: `other_mgr_${suffix}@bookstore.test` }
        });
        assert.equal(mgrChangeEmail.status, 403);

        // Cập nhật họ tên & SĐT thành công và giữ nguyên staff_code, permissions
        const mgrUpdateProfile = await apiFetch(baseUrl, '/api/auth/profile', {
            method: 'PUT',
            token: managerToken,
            body: { full_name: 'Nguyễn Quản Lý Đã Sửa', phone: '0912345678' }
        });
        assert.equal(mgrUpdateProfile.status, 200);
        assert.equal(mgrUpdateProfile.data.user.full_name, 'Nguyễn Quản Lý Đã Sửa');
        assert.equal(mgrUpdateProfile.data.user.staff_code, mgrCode);
        assert.ok(mgrUpdateProfile.data.user.permissions.includes('books.manage'));

        // Đổi mật khẩu trùng mật khẩu cũ -> 400
        const samePass = await apiFetch(baseUrl, '/api/auth/password', {
            method: 'PUT',
            token: managerToken,
            body: { current_password: 'Password1!', new_password: 'Password1!' }
        });
        assert.equal(samePass.status, 400);

        // Đổi mật khẩu mới thành công -> token cũ bị thu hồi (401), token mới hoạt động (200)
        const oldManagerToken = managerToken;
        const changePass = await apiFetch(baseUrl, '/api/auth/password', {
            method: 'PUT',
            token: oldManagerToken,
            body: { current_password: 'Password1!', new_password: 'NewPassword2!' }
        });
        assert.equal(changePass.status, 200);
        assert.ok(changePass.data.token);
        managerToken = changePass.data.token;

        const oldTokenMe = await apiFetch(baseUrl, '/api/auth/me', { token: oldManagerToken });
        assert.equal(oldTokenMe.status, 401);

        const newTokenMe = await apiFetch(baseUrl, '/api/auth/me', { token: managerToken });
        assert.equal(newTokenMe.status, 200);
    });

    await t.test('7. Chống tự khóa/tự hạ quyền & Thu hồi JWT tức thì khi đổi vai trò hoặc khóa tài khoản', async () => {
        // Admin không được tự khóa hoặc tự hạ quyền chính mình
        const selfLock = await apiFetch(baseUrl, `/api/admin/users/${rootAdmin.user_id}/status`, {
            method: 'PATCH',
            token: adminToken,
            body: { status: 'locked', reason: 'Tự khóa' }
        });
        assert.equal(selfLock.status, 403);

        const selfDemote = await apiFetch(baseUrl, `/api/admin/users/${rootAdmin.user_id}/role`, {
            method: 'PATCH',
            token: adminToken,
            body: { role: 'manager', reason: 'Tự hạ quyền' }
        });
        assert.equal(selfDemote.status, 403);

        // Không được nâng quyền nhân viên lên Quản trị viên (admin) -> 403
        const promoteToAdmin = await apiFetch(baseUrl, `/api/admin/users/${warehouseId}/role`, {
            method: 'PATCH',
            token: adminToken,
            body: { role: 'admin', reason: 'Thử nâng lên quản trị viên' }
        });
        assert.equal(promoteToAdmin.status, 403);

        // Không được đổi vai trò khách hàng thành nhân viên
        const promoteCustomer = await apiFetch(baseUrl, `/api/admin/users/${sampleCustomer.user_id}/role`, {
            method: 'PATCH',
            token: adminToken,
            body: { role: 'manager', reason: 'Thử nâng khách hàng' }
        });
        assert.equal(promoteCustomer.status, 403);

        // Đổi vai trò warehouse_staff -> manager => token cũ của warehouse_staff bị thu hồi (401) ngay lập tức
        const changeRole = await apiFetch(baseUrl, `/api/admin/users/${warehouseId}/role`, {
            method: 'PATCH',
            token: adminToken,
            body: { role: 'manager', reason: 'Bổ nhiệm quản lý cửa hàng' }
        });
        assert.equal(changeRole.status, 200);

        const oldTokenCheck = await apiFetch(baseUrl, '/api/admin/books', { token: warehouseToken });
        assert.equal(oldTokenCheck.status, 401);

        // Khóa tài khoản manager => token đang dùng của manager bị thu hồi (401) ngay lập tức
        const lockMgr = await apiFetch(baseUrl, `/api/admin/users/${managerId}/status`, {
            method: 'PATCH',
            token: adminToken,
            body: { status: 'locked', reason: 'Tạm ngưng công tác' }
        });
        assert.equal(lockMgr.status, 200);

        const lockedTokenCheck = await apiFetch(baseUrl, '/api/admin/books', { token: managerToken });
        assert.equal(lockedTokenCheck.status, 401);
    });
});
