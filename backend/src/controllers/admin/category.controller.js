const fs = require('node:fs/promises');
const path = require('node:path');
const { sequelize } = require('../../config/database');
const Category = require('../../models/Category');

async function normalizeImageUrl(rawUrl) {
    if (rawUrl === undefined) return undefined;
    if (rawUrl === null || String(rawUrl).trim() === '') return null;
    const url = String(rawUrl).trim();
    if (!url.startsWith('/uploads/categories/') || url.includes('..')) {
        const err = new Error('Đường dẫn ảnh danh mục không hợp lệ.');
        err.status = 400;
        throw err;
    }
    try {
        await fs.access(path.join(__dirname, '../../../', url.slice(1)));
    } catch {
        const err = new Error('Ảnh danh mục không tồn tại. Vui lòng tải ảnh lại.');
        err.status = 400;
        throw err;
    }
    return url;
}

exports.getAll = async (req, res) => {
    try {
        const categories = await Category.findAll({
            order: [
                ['home_sort_order', 'ASC'],
                ['category_id', 'ASC']
            ]
        });
        res.json(categories);
    } catch (error) {
        res.status(500).json({ message: 'Lỗi server', error: error.message });
    }
};

exports.getById = async (req, res) => {
    try {
        const category = await Category.findByPk(req.params.id);
        if (!category) return res.status(404).json({ message: 'Không tìm thấy thể loại' });
        res.json(category);
    } catch (error) {
        res.status(500).json({ message: 'Lỗi server', error: error.message });
    }
};

exports.create = async (req, res) => {
    try {
        const { category_name, parent_category_id, image_url, show_on_home, home_sort_order } = req.body;
        if (!category_name || !String(category_name).trim()) {
            return res.status(400).json({ message: 'Tên thể loại không được để trống' });
        }

        const normalizedImage = await normalizeImageUrl(image_url);
        const category = await Category.create({
            category_name: String(category_name).trim(),
            parent_category_id: parent_category_id || null,
            image_url: normalizedImage ?? null,
            show_on_home: Boolean(show_on_home),
            home_sort_order: Number.isFinite(Number(home_sort_order)) ? Number(home_sort_order) : 0
        });
        res.status(201).json(category);
    } catch (error) {
        res.status(error.status || 400).json({ message: error.message || 'Lỗi tạo thể loại', error: error.message });
    }
};

exports.update = async (req, res) => {
    try {
        const category = await Category.findByPk(req.params.id);
        if (!category) return res.status(404).json({ message: 'Không tìm thấy thể loại' });

        const { category_name, parent_category_id, image_url, show_on_home, home_sort_order } = req.body;
        const payload = {};

        if (category_name !== undefined) {
            if (!String(category_name).trim()) {
                return res.status(400).json({ message: 'Tên thể loại không được để trống' });
            }
            payload.category_name = String(category_name).trim();
        }
        if (parent_category_id !== undefined) {
            payload.parent_category_id = parent_category_id || null;
        }
        if (image_url !== undefined) {
            payload.image_url = await normalizeImageUrl(image_url);
        }
        if (show_on_home !== undefined) {
            payload.show_on_home = Boolean(show_on_home);
        }
        if (home_sort_order !== undefined && Number.isFinite(Number(home_sort_order))) {
            payload.home_sort_order = Number(home_sort_order);
        }

        await category.update(payload);
        res.json(category);
    } catch (error) {
        res.status(error.status || 400).json({ message: error.message || 'Lỗi cập nhật thể loại', error: error.message });
    }
};

exports.updateHomeDisplay = async (req, res, next) => {
    try {
        const items = Array.isArray(req.body?.items) ? req.body.items : null;
        if (!items) {
            return res.status(400).json({ message: 'Danh sách cấu hình danh mục không hợp lệ.' });
        }

        const normalizedItems = [];
        for (const item of items) {
            const categoryId = Number(item?.category_id);
            if (!Number.isInteger(categoryId) || categoryId <= 0) {
                return res.status(400).json({ message: 'ID danh mục không hợp lệ.' });
            }
            const normalizedImage =
                item.image_url !== undefined ? await normalizeImageUrl(item.image_url) : undefined;
            normalizedItems.push({
                category_id: categoryId,
                show_on_home: Boolean(item.show_on_home),
                home_sort_order: Number.isFinite(Number(item.home_sort_order)) ? Number(item.home_sort_order) : 0,
                image_url: normalizedImage
            });
        }

        await sequelize.transaction(async (transaction) => {
            for (const item of normalizedItems) {
                const updateFields = {
                    show_on_home: item.show_on_home,
                    home_sort_order: item.home_sort_order
                };
                if (item.image_url !== undefined) {
                    updateFields.image_url = item.image_url;
                }
                await Category.update(updateFields, {
                    where: { category_id: item.category_id },
                    transaction
                });
            }
        });

        const updated = await Category.findAll({
            order: [
                ['home_sort_order', 'ASC'],
                ['category_id', 'ASC']
            ]
        });
        res.json(updated);
    } catch (error) {
        next(error);
    }
};

exports.delete = async (req, res) => {
    try {
        const category = await Category.findByPk(req.params.id);
        if (!category) return res.status(404).json({ message: 'Không tìm thấy thể loại' });

        await category.destroy();
        res.json({ message: 'Đã xóa thể loại thành công' });
    } catch (error) {
        const errStr = error.toString().toLowerCase();
        if (error.name === 'SequelizeForeignKeyConstraintError' || errStr.includes('foreign key') || errStr.includes('violate') || errStr.includes('23503')) {
            return res.status(409).json({ message: 'Từ chối xóa: Thể loại này đang chứa sách hoặc danh mục con bên trong.' });
        }
        res.status(500).json({ message: 'Hệ thống gặp sự cố khi xóa dữ liệu: ' + error.message });
    }
};
