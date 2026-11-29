const Author = require('../../models/Author');

function sanitizeAuthorPayload(body = {}) {
    const code = typeof body.author_code === 'string' ? body.author_code.trim().toUpperCase() : '';
    if (!code) {
        const err = new Error('Mã tác giả không được để trống');
        err.status = 400;
        throw err;
    }
    if (!/^[A-Z0-9_-]{2,20}$/.test(code)) {
        const err = new Error('Mã tác giả gồm 2-20 ký tự: chữ không dấu, số, dấu - hoặc _ (VD: TG01, NNA)');
        err.status = 400;
        throw err;
    }

    const name = typeof body.author_name === 'string' ? body.author_name.trim().replace(/\s+/g, ' ') : '';
    if (!name) {
        const err = new Error('Tên tác giả không được để trống');
        err.status = 400;
        throw err;
    }
    if (name.length > 150) {
        const err = new Error('Tên tác giả tối đa 150 ký tự');
        err.status = 400;
        throw err;
    }

    const bio = typeof body.bio === 'string' ? body.bio.trim() || null : null;
    return { author_code: code, author_name: name, bio };
}

function handleAuthorWriteError(res, error, payload, fallbackMessage) {
    if (error.status) {
        return res.status(error.status).json({ message: error.message });
    }
    const errStr = error.toString().toLowerCase();
    const constraint = error.parent?.constraint || '';
    if (constraint === 'uq_author_code' || errStr.includes('uq_author_code')) {
        return res.status(409).json({ message: `Mã tác giả "${payload?.author_code}" đã được sử dụng` });
    }
    if (
        error.name === 'SequelizeUniqueConstraintError' ||
        error.parent?.code === '23505' ||
        constraint === 'uq_author_name_norm' ||
        errStr.includes('uq_author_name_norm')
    ) {
        return res.status(409).json({ message: `Tên tác giả "${payload?.author_name}" đã tồn tại trong hệ thống` });
    }
    return res.status(400).json({ message: fallbackMessage, error: error.message });
}

exports.getAll = async (req, res) => {
    try {
        const authors = await Author.findAll({
            order: [['author_id', 'ASC']]
        });
        res.json(authors);
    } catch (error) {
        res.status(500).json({ message: 'Lỗi server', error: error.message });
    }
};

exports.getById = async (req, res) => {
    try {
        const author = await Author.findByPk(req.params.id);
        if (!author) return res.status(404).json({ message: 'Không tìm thấy tác giả' });
        res.json(author);
    } catch (error) {
        res.status(500).json({ message: 'Lỗi server', error: error.message });
    }
};

exports.create = async (req, res) => {
    let payload;
    try {
        payload = sanitizeAuthorPayload(req.body);
        const author = await Author.create(payload);
        res.status(201).json(author);
    } catch (error) {
        return handleAuthorWriteError(res, error, payload, 'Lỗi tạo tác giả');
    }
};

exports.update = async (req, res) => {
    let payload;
    try {
        const author = await Author.findByPk(req.params.id);
        if (!author) return res.status(404).json({ message: 'Không tìm thấy tác giả' });

        payload = sanitizeAuthorPayload(req.body);
        await author.update(payload);
        res.json(author);
    } catch (error) {
        return handleAuthorWriteError(res, error, payload, 'Lỗi cập nhật tác giả');
    }
};

exports.delete = async (req, res) => {
    try {
        const author = await Author.findByPk(req.params.id);
        if (!author) return res.status(404).json({ message: 'Không tìm thấy tác giả' });

        await author.destroy();
        res.json({ message: 'Đã xóa tác giả thành công' });
    } catch (error) {
        const errStr = error.toString().toLowerCase();
        if (error.name === 'SequelizeForeignKeyConstraintError' || errStr.includes('foreign key') || errStr.includes('violate') || errStr.includes('23503')) {
            return res.status(409).json({ message: 'Từ chối xóa: Tác giả này đang có sách trong hệ thống.' });
        }
        res.status(500).json({ message: 'Hệ thống gặp sự cố khi xóa dữ liệu: ' + error.message });
    }
};
