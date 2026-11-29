const Publisher = require('../../models/Publisher');

function sanitizePublisherPayload(body = {}) {
    const code = typeof body.publisher_code === 'string' ? body.publisher_code.trim().toUpperCase() : '';
    if (!code) {
        const err = new Error('Mã nhà xuất bản không được để trống');
        err.status = 400;
        throw err;
    }
    if (!/^[A-Z0-9_-]{2,20}$/.test(code)) {
        const err = new Error('Mã nhà xuất bản gồm 2-20 ký tự: chữ không dấu, số, dấu - hoặc _ (VD: NXB01, NXBTRE)');
        err.status = 400;
        throw err;
    }

    const name = typeof body.publisher_name === 'string' ? body.publisher_name.trim().replace(/\s+/g, ' ') : '';
    if (!name) {
        const err = new Error('Tên nhà xuất bản không được để trống');
        err.status = 400;
        throw err;
    }
    if (name.length > 150) {
        const err = new Error('Tên nhà xuất bản tối đa 150 ký tự');
        err.status = 400;
        throw err;
    }

    const address = typeof body.address === 'string' ? body.address.trim().replace(/\s+/g, ' ') || null : null;
    if (address && address.length > 255) {
        const err = new Error('Địa chỉ tối đa 255 ký tự');
        err.status = 400;
        throw err;
    }

    return { publisher_code: code, publisher_name: name, address };
}

function handlePublisherWriteError(res, error, payload, fallbackMessage) {
    if (error.status) {
        return res.status(error.status).json({ message: error.message });
    }
    const errStr = error.toString().toLowerCase();
    const constraint = error.parent?.constraint || '';
    if (constraint === 'uq_publisher_code' || errStr.includes('uq_publisher_code')) {
        return res.status(409).json({ message: `Mã nhà xuất bản "${payload?.publisher_code}" đã được sử dụng` });
    }
    if (
        error.name === 'SequelizeUniqueConstraintError' ||
        error.parent?.code === '23505' ||
        constraint === 'uq_publisher_name_norm' ||
        errStr.includes('uq_publisher_name_norm')
    ) {
        return res.status(409).json({ message: `Tên nhà xuất bản "${payload?.publisher_name}" đã tồn tại trong hệ thống` });
    }
    return res.status(400).json({ message: fallbackMessage, error: error.message });
}

exports.getAll = async (req, res) => {
    try {
        const publishers = await Publisher.findAll({
            order: [['publisher_id', 'ASC']]
        });
        res.json(publishers);
    } catch (error) {
        res.status(500).json({ message: 'Lỗi server', error: error.message });
    }
};

exports.getById = async (req, res) => {
    try {
        const publisher = await Publisher.findByPk(req.params.id);
        if (!publisher) return res.status(404).json({ message: 'Không tìm thấy nhà xuất bản' });
        res.json(publisher);
    } catch (error) {
        res.status(500).json({ message: 'Lỗi server', error: error.message });
    }
};

exports.create = async (req, res) => {
    let payload;
    try {
        payload = sanitizePublisherPayload(req.body);
        const publisher = await Publisher.create(payload);
        res.status(201).json(publisher);
    } catch (error) {
        return handlePublisherWriteError(res, error, payload, 'Lỗi tạo nhà xuất bản');
    }
};

exports.update = async (req, res) => {
    let payload;
    try {
        const publisher = await Publisher.findByPk(req.params.id);
        if (!publisher) return res.status(404).json({ message: 'Không tìm thấy nhà xuất bản' });

        payload = sanitizePublisherPayload(req.body);
        await publisher.update(payload);
        res.json(publisher);
    } catch (error) {
        return handlePublisherWriteError(res, error, payload, 'Lỗi cập nhật nhà xuất bản');
    }
};

exports.delete = async (req, res) => {
    try {
        const publisher = await Publisher.findByPk(req.params.id);
        if (!publisher) return res.status(404).json({ message: 'Không tìm thấy nhà xuất bản' });

        await publisher.destroy();
        res.json({ message: 'Đã xóa nhà xuất bản thành công' });
    } catch (error) {
        const errStr = error.toString().toLowerCase();
        if (error.name === 'SequelizeForeignKeyConstraintError' || errStr.includes('foreign key') || errStr.includes('violate') || errStr.includes('23503')) {
            return res.status(409).json({ message: 'Từ chối xóa: Nhà xuất bản này đang được gán cho sách trong hệ thống.' });
        }
        res.status(500).json({ message: 'Hệ thống gặp sự cố khi xóa dữ liệu: ' + error.message });
    }
};
