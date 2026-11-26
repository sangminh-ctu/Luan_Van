const bcrypt = require('bcryptjs');
const { Op, Transaction } = require('sequelize');
const { sequelize } = require('../../config/database');
const User = require('../../models/user.model');
const Order = require('../../models/Order');
const UserStatusEvent = require('../../models/UserStatusEvent');
const StaffProfile = require('../../models/StaffProfile');
const UserAuditEvent = require('../../models/UserAuditEvent');
const { ALL_ROLES, INTERNAL_ROLES, isInternalRole, hasPermission } = require('../../config/permissions');

const statuses = ['active', 'locked'];
const groups = ['customer', 'internal'];
const listFields = ['user_id', 'full_name', 'email', 'phone', 'role', 'status', 'created_at'];
const detailFields = [...listFields, 'reward_points_balance'];

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRegex = /^(0|\+84)\d{9}$/;
const staffCodeRegex = /^[A-Z0-9_-]{3,20}$/;

const positiveInt = value => typeof value === 'string' && /^\d+$/.test(value) &&
    Number(value) >= 1 && Number(value) <= 2147483647;

async function countActiveAdminsLocked(transaction) {
    const activeAdmins = await User.findAll({
        where: { role: 'admin', status: 'active' },
        attributes: ['user_id'],
        lock: transaction.LOCK.UPDATE,
        transaction
    });
    return activeAdmins.length;
}

exports.list = async (req, res) => {
    const { q = '', role = '', status = '', group = '', page = '1', limit = '20' } = req.query;
    if (typeof q !== 'string' || q.trim().length > 150 ||
        (role !== '' && !ALL_ROLES.includes(role)) ||
        (group !== '' && !groups.includes(group)) ||
        (status !== '' && !statuses.includes(status)) ||
        !positiveInt(String(page)) || !positiveInt(String(limit)) || Number(limit) > 100) {
        return res.status(400).json({ message: 'Tham số tìm kiếm, bộ lọc hoặc phân trang không hợp lệ' });
    }

    const canManageUsers = hasPermission(req.user.role, 'users.manage');
    if (!canManageUsers) {
        if ((role && role !== 'customer') || group === 'internal') {
            return res.status(403).json({ message: 'Quản lý cửa hàng chỉ được phép tra cứu tài khoản khách hàng' });
        }
    }

    const where = {};
    if (!canManageUsers) {
        where.role = 'customer';
    } else if (role) {
        where.role = role;
    } else if (group === 'customer') {
        where.role = 'customer';
    } else if (group === 'internal') {
        where.role = { [Op.in]: INTERNAL_ROLES };
    }

    if (status) where.status = status;

    if (q.trim()) {
        const escaped = q.trim().replace(/[\\%_]/g, '\\$&');
        const pattern = '%' + escaped + '%';
        const orClauses = ['full_name', 'email', 'phone'].map(field => ({
            [field]: { [Op.iLike]: pattern }
        }));
        if (canManageUsers) {
            orClauses.push(
                sequelize.literal(`EXISTS (
                    SELECT 1 FROM staff_profile sp
                    WHERE sp.user_id = "User"."user_id"
                      AND sp.staff_code ILIKE ${sequelize.escape(pattern)}
                )`)
            );
        }
        where[Op.or] = orClauses;
    }

    const { rows, count } = await User.findAndCountAll({
        where,
        attributes: listFields,
        include: [
            {
                model: StaffProfile,
                as: 'staff_profile',
                attributes: ['staff_code', 'department'],
                required: false
            }
        ],
        distinct: true,
        order: [['created_at', 'DESC NULLS LAST'], ['user_id', 'DESC']],
        limit: Number(limit),
        offset: (Number(page) - 1) * Number(limit)
    });

    const users = rows.map(row => {
        const json = row.toJSON();
        json.staff_code = json.staff_profile?.staff_code || null;
        json.department = json.staff_profile?.department || null;
        return json;
    });

    return res.json({ users, total: count, page: Number(page), limit: Number(limit) });
};

exports.detail = async (req, res) => {
    if (!positiveInt(req.params.id)) {
        return res.status(400).json({ message: 'Mã người dùng không hợp lệ' });
    }

    const canManageUsers = hasPermission(req.user.role, 'users.manage');

    const data = await sequelize.transaction({
        isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ
    }, async transaction => {
        const user = await User.findByPk(req.params.id, {
            attributes: detailFields,
            include: [
                {
                    model: StaffProfile,
                    as: 'staff_profile',
                    attributes: ['staff_code', 'department', 'created_by', 'created_at', 'updated_at'],
                    required: false,
                    include: [
                        {
                            model: User,
                            as: 'creator',
                            attributes: ['user_id', 'full_name', 'email']
                        }
                    ]
                }
            ],
            transaction
        });
        if (!user) return { notFound: true };

        if (!canManageUsers && user.role !== 'customer') {
            return { forbidden: true };
        }

        const recent_orders = user.role === 'customer' ? await Order.findAll({
            where: { user_id: user.user_id },
            attributes: ['order_id', 'order_code', 'order_date', 'total_amount', 'order_status'],
            order: [['order_date', 'DESC'], ['order_id', 'DESC']],
            limit: 5,
            transaction
        }) : [];

        const statusEvents = await UserStatusEvent.findAll({
            where: { user_id: user.user_id },
            attributes: ['event_id', 'previous_status', 'status', 'reason', 'actor_id', 'created_at'],
            order: [['event_id', 'DESC']],
            limit: 20,
            transaction
        });

        const auditEvents = canManageUsers ? await UserAuditEvent.findAll({
            where: { user_id: user.user_id },
            attributes: ['event_id', 'action', 'previous_value', 'new_value', 'reason', 'actor_id', 'created_at'],
            order: [['event_id', 'DESC']],
            limit: 20,
            transaction
        }) : [];

        const actorIds = [
            ...new Set([
                ...statusEvents.map(e => e.actor_id),
                ...auditEvents.map(e => e.actor_id)
            ].filter(Boolean))
        ];
        const actors = actorIds.length ? await User.findAll({
            where: { user_id: { [Op.in]: actorIds } },
            attributes: ['user_id', 'full_name'],
            transaction
        }) : [];
        const actorMap = new Map(actors.map(a => [Number(a.user_id), { user_id: a.user_id, full_name: a.full_name }]));

        let lock = null;
        if (user.status === 'locked') {
            const latestLock = statusEvents.find(e => e.status === 'locked');
            if (latestLock) {
                lock = {
                    reason: latestLock.reason,
                    created_at: latestLock.created_at,
                    actor: actorMap.get(Number(latestLock.actor_id)) || null
                };
            }
        }

        const history = [
            ...statusEvents.map(e => ({
                id: `status-${e.event_id}`,
                action: e.status === 'locked' ? 'locked' : 'unlocked',
                previous_value: e.previous_status,
                new_value: e.status,
                reason: e.reason,
                actor: actorMap.get(Number(e.actor_id)) || null,
                created_at: e.created_at
            })),
            ...auditEvents.map(e => ({
                id: `audit-${e.event_id}`,
                action: e.action,
                previous_value: e.previous_value,
                new_value: e.new_value,
                reason: e.reason,
                actor: actorMap.get(Number(e.actor_id)) || null,
                created_at: e.created_at
            }))
        ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 25);

        const userJson = user.toJSON();
        userJson.staff_code = userJson.staff_profile?.staff_code || null;
        userJson.department = userJson.staff_profile?.department || null;

        return { user: userJson, recent_orders, lock, history: canManageUsers ? history : [] };
    });

    if (data.notFound) return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    if (data.forbidden) return res.status(403).json({ message: 'Bạn chỉ có quyền xem thông tin tài khoản khách hàng' });
    return res.json(data);
};

exports.createStaff = async (req, res) => {
    const body = req.body || {};
    const rawCode = typeof body.staff_code === 'string' ? body.staff_code.trim().toUpperCase() : '';
    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null;
    const password = typeof body.password === 'string' ? body.password : '';
    const role = typeof body.role === 'string' ? body.role.trim() : '';
    const department = typeof body.department === 'string' && body.department.trim()
        ? body.department.trim().slice(0, 100)
        : null;

    if (!rawCode || !staffCodeRegex.test(rawCode)) {
        return res.status(400).json({
            message: 'Mã nhân viên bắt buộc từ 3–20 ký tự (chữ in hoa không dấu, số, dấu - hoặc _)'
        });
    }
    if (!fullName || fullName.length < 2 || fullName.length > 150) {
        return res.status(400).json({ message: 'Vui lòng nhập họ và tên hợp lệ (2–150 ký tự)' });
    }
    if (!email || !emailRegex.test(email) || email.length > 150) {
        return res.status(400).json({ message: 'Email không đúng định dạng' });
    }
    if (phone && !phoneRegex.test(phone)) {
        return res.status(400).json({ message: 'Số điện thoại không hợp lệ (10 số bắt đầu bằng 0 hoặc +84)' });
    }
    if (!password || password.length < 6 || password.length > 100) {
        return res.status(400).json({ message: 'Mật khẩu ban đầu phải từ 6 ký tự trở lên' });
    }
    if (!INTERNAL_ROLES.includes(role)) {
        return res.status(400).json({ message: 'Vai trò nhân sự không hợp lệ' });
    }

    const result = await sequelize.transaction(async transaction => {
        const existingEmail = await User.findOne({ where: { email }, transaction });
        if (existingEmail) {
            return { code: 409, message: 'Email này đã được sử dụng trong hệ thống' };
        }

        const existingCode = await StaffProfile.findOne({
            where: sequelize.where(sequelize.fn('upper', sequelize.col('staff_code')), rawCode),
            transaction
        });
        if (existingCode) {
            return { code: 409, message: `Mã nhân viên "${rawCode}" đã tồn tại, vui lòng nhập mã khác` };
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await User.create({
            full_name: fullName,
            email,
            password: hashedPassword,
            phone,
            role,
            status: 'active',
            reward_points_balance: 0
        }, { transaction });

        const profile = await StaffProfile.create({
            user_id: newUser.user_id,
            staff_code: rawCode,
            department,
            created_by: req.user.user_id
        }, { transaction });

        await UserAuditEvent.create({
            user_id: newUser.user_id,
            action: 'created_staff',
            previous_value: null,
            new_value: role,
            reason: `Khởi tạo nhân viên mã ${rawCode}`,
            actor_id: req.user.user_id
        }, { transaction });

        return {
            user: {
                user_id: newUser.user_id,
                full_name: newUser.full_name,
                email: newUser.email,
                phone: newUser.phone,
                role: newUser.role,
                status: newUser.status,
                created_at: newUser.created_at,
                staff_code: profile.staff_code,
                department: profile.department
            }
        };
    });

    if (result.code) return res.status(result.code).json({ message: result.message });
    return res.status(201).json({
        message: `Đã tạo tài khoản nhân viên "${result.user.full_name}" (${result.user.staff_code}) thành công`,
        user: result.user
    });
};

exports.updateInfo = async (req, res) => {
    if (!positiveInt(req.params.id)) {
        return res.status(400).json({ message: 'Mã người dùng không hợp lệ' });
    }
    const body = req.body || {};
    if (body.staff_code !== undefined) {
        return res.status(400).json({ message: 'Mã nhân viên là cố định và không được phép thay đổi sau khi tạo' });
    }

    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const phone = typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null;
    const department = typeof body.department === 'string' && body.department.trim()
        ? body.department.trim().slice(0, 100)
        : null;

    if (!fullName || fullName.length < 2 || fullName.length > 150) {
        return res.status(400).json({ message: 'Vui lòng nhập họ và tên hợp lệ (2–150 ký tự)' });
    }
    if (phone && !phoneRegex.test(phone)) {
        return res.status(400).json({ message: 'Số điện thoại không hợp lệ (10 số bắt đầu bằng 0 hoặc +84)' });
    }

    const result = await sequelize.transaction(async transaction => {
        const user = await User.findByPk(req.params.id, {
            lock: transaction.LOCK.UPDATE,
            transaction
        });
        if (!user) return { code: 404, message: 'Không tìm thấy người dùng' };

        await user.update({ full_name: fullName, phone }, { transaction });

        if (isInternalRole(user.role)) {
            const profile = await StaffProfile.findByPk(user.user_id, { transaction });
            if (profile) {
                await profile.update({ department }, { transaction });
            }
        }

        return { updated: true };
    });

    if (result.code) return res.status(result.code).json({ message: result.message });
    return res.json({ message: 'Cập nhật thông tin tài khoản thành công' });
};

exports.updateRole = async (req, res) => {
    if (!positiveInt(req.params.id)) {
        return res.status(400).json({ message: 'Mã người dùng không hợp lệ' });
    }

    const { role, reason } = req.body || {};
    const comment = typeof reason === 'string' ? reason.trim() : '';
    if (!INTERNAL_ROLES.includes(role) || !comment || comment.length > 500) {
        return res.status(400).json({ message: 'Vui lòng chọn vai trò nội bộ hợp lệ và nhập lý do từ 1 đến 500 ký tự' });
    }

    const result = await sequelize.transaction(async transaction => {
        const user = await User.findByPk(req.params.id, {
            attributes: ['user_id', 'role', 'status', 'auth_version'],
            lock: transaction.LOCK.UPDATE,
            transaction
        });
        if (!user) return { code: 404, message: 'Không tìm thấy người dùng' };
        if (!isInternalRole(user.role)) {
            return { code: 403, message: 'Không thể chuyển đổi tài khoản khách hàng thành nhân viên' };
        }
        if (Number(user.user_id) === Number(req.user.user_id) && role !== 'admin') {
            return { code: 403, message: 'Bạn không thể tự hạ quyền quản trị viên của chính mình' };
        }
        if (user.role === role) {
            return { changed: false };
        }
        if (user.role === 'admin' && role !== 'admin' && user.status === 'active') {
            const activeAdmins = await countActiveAdminsLocked(transaction);
            if (activeAdmins < 2) {
                return { code: 409, message: 'Không thể hạ quyền quản trị viên đang hoạt động cuối cùng của hệ thống' };
            }
        }

        const previousRole = user.role;
        await user.update({
            role,
            auth_version: user.auth_version + 1
        }, { transaction });

        await UserAuditEvent.create({
            user_id: user.user_id,
            action: 'role_changed',
            previous_value: previousRole,
            new_value: role,
            reason: comment,
            actor_id: req.user.user_id
        }, { transaction });

        return { changed: true };
    });

    if (result.code) return res.status(result.code).json({ message: result.message });
    return res.json({ role, changed: result.changed });
};

exports.updateStatus = async (req, res) => {
    const { status, reason } = req.body || {};
    const comment = typeof reason === 'string' ? reason.trim() : '';
    if (!positiveInt(req.params.id) || !statuses.includes(status) || !comment || comment.length > 500) {
        return res.status(400).json({ message: 'Vui lòng chọn trạng thái hợp lệ và nhập lý do từ 1 đến 500 ký tự' });
    }

    const result = await sequelize.transaction(async transaction => {
        const user = await User.findByPk(req.params.id, {
            attributes: ['user_id', 'role', 'status', 'auth_version'],
            lock: transaction.LOCK.UPDATE,
            transaction
        });
        if (!user) return { code: 404, message: 'Không tìm thấy người dùng' };

        if (Number(user.user_id) === Number(req.user.user_id) && status === 'locked') {
            return { code: 403, message: 'Bạn không thể tự khóa tài khoản của chính mình' };
        }
        if (user.status === status) return { changed: false };

        if (user.role === 'admin' && status === 'locked' && user.status === 'active') {
            const activeAdmins = await countActiveAdminsLocked(transaction);
            if (activeAdmins < 2) {
                return { code: 409, message: 'Không thể khóa quản trị viên đang hoạt động cuối cùng của hệ thống' };
            }
        }

        const previous_status = user.status;
        await user.update({
            status,
            auth_version: status === 'locked' ? user.auth_version + 1 : user.auth_version
        }, { transaction });
        await UserStatusEvent.create({
            user_id: user.user_id,
            previous_status,
            status,
            reason: comment,
            actor_id: req.user.user_id
        }, { transaction });
        return { changed: true };
    });

    if (result.code) return res.status(result.code).json({ message: result.message });
    return res.json({ status, changed: result.changed });
};

exports.resetPassword = async (req, res) => {
    if (!positiveInt(req.params.id)) {
        return res.status(400).json({ message: 'Mã người dùng không hợp lệ' });
    }
    const { new_password, reason } = req.body || {};
    const password = typeof new_password === 'string' ? new_password : '';
    const comment = typeof reason === 'string' ? reason.trim() : '';

    if (password.length < 6 || password.length > 100) {
        return res.status(400).json({ message: 'Mật khẩu mới phải từ 6 ký tự trở lên' });
    }
    if (!comment || comment.length > 500) {
        return res.status(400).json({ message: 'Vui lòng nhập lý do đặt lại mật khẩu (1–500 ký tự)' });
    }

    const result = await sequelize.transaction(async transaction => {
        const user = await User.findByPk(req.params.id, {
            attributes: ['user_id', 'role', 'auth_version'],
            lock: transaction.LOCK.UPDATE,
            transaction
        });
        if (!user) return { code: 404, message: 'Không tìm thấy người dùng' };
        if (!isInternalRole(user.role)) {
            return { code: 403, message: 'Chỉ được phép đặt lại mật khẩu cho tài khoản nhân sự nội bộ' };
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        await user.update({
            password: hashedPassword,
            auth_version: user.auth_version + 1
        }, { transaction });

        await UserAuditEvent.create({
            user_id: user.user_id,
            action: 'password_reset',
            previous_value: null,
            new_value: null,
            reason: comment,
            actor_id: req.user.user_id
        }, { transaction });

        return { reset: true };
    });

    if (result.code) return res.status(result.code).json({ message: result.message });
    return res.json({ message: 'Đã đặt lại mật khẩu và thu hồi các phiên đăng nhập cũ thành công' });
};
