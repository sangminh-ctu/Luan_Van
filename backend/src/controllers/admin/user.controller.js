const { Op, Transaction } = require('sequelize');
const { sequelize } = require('../../config/database');
const User = require('../../models/user.model');
const Order = require('../../models/Order');
const UserStatusEvent = require('../../models/UserStatusEvent');

const roles = ['admin', 'customer'];
const statuses = ['active', 'locked'];
const listFields = ['user_id', 'full_name', 'email', 'phone', 'role', 'status', 'created_at'];
const detailFields = [...listFields, 'reward_points_balance'];

const positiveInt = value => typeof value === 'string' && /^\d+$/.test(value) &&
    Number(value) >= 1 && Number(value) <= 2147483647;

exports.list = async (req, res) => {
    const { q = '', role = '', status = '', page = '1', limit = '20' } = req.query;
    if (typeof q !== 'string' || q.trim().length > 150 || (role !== '' && !roles.includes(role)) ||
        (status !== '' && !statuses.includes(status)) || !positiveInt(page) ||
        !positiveInt(limit) || Number(limit) > 100) {
        return res.status(400).json({ message: 'Tham số tìm kiếm, bộ lọc hoặc phân trang không hợp lệ' });
    }

    const where = {};
    if (role) where.role = role;
    if (status) where.status = status;
    if (q.trim()) {
        const pattern = '%' + q.trim().replace(/[\\%_]/g, '\\$&') + '%';
        where[Op.or] = ['full_name', 'email', 'phone'].map(field => ({
            [field]: { [Op.iLike]: pattern }
        }));
    }

    const { rows, count } = await User.findAndCountAll({
        where,
        attributes: listFields,
        order: [['created_at', 'DESC NULLS LAST'], ['user_id', 'DESC']],
        limit: Number(limit),
        offset: (Number(page) - 1) * Number(limit)
    });
    return res.json({ users: rows, total: count, page: Number(page), limit: Number(limit) });
};

exports.detail = async (req, res) => {
    if (!positiveInt(req.params.id)) {
        return res.status(400).json({ message: 'Mã người dùng không hợp lệ' });
    }

    const data = await sequelize.transaction({
        isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ
    }, async transaction => {
        const user = await User.findByPk(req.params.id, { attributes: detailFields, transaction });
        if (!user) return null;

        const recent_orders = user.role === 'customer' ? await Order.findAll({
            where: { user_id: user.user_id },
            attributes: ['order_id', 'order_code', 'order_date', 'total_amount', 'order_status'],
            order: [['order_date', 'DESC'], ['order_id', 'DESC']],
            limit: 5,
            transaction
        }) : [];

        let lock = null;
        if (user.status === 'locked') {
            const event = await UserStatusEvent.findOne({
                where: { user_id: user.user_id, status: 'locked' },
                attributes: ['reason', 'created_at', 'actor_id'],
                order: [['event_id', 'DESC']],
                transaction
            });
            if (event) {
                const actor = await User.findByPk(event.actor_id, {
                    attributes: ['user_id', 'full_name'],
                    transaction
                });
                lock = { reason: event.reason, created_at: event.created_at, actor };
            }
        }

        return { user, recent_orders, lock };
    });
    if (!data) return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    return res.json(data);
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
        if (user.role !== 'customer') {
            return { code: 403, message: 'Chỉ có thể đổi trạng thái của tài khoản khách hàng' };
        }
        if (user.status === status) return { changed: false };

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
