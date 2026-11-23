const multer = require('multer');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { imageExtension } = require('./banner-upload.middleware');
const { invalid } = require('../services/site-config.validation');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
}).single('image');

async function saveCategoryImage(req, res, next) {
    try {
        if (!req.file) throw invalid('Vui lòng chọn ảnh danh mục.');
        const ext = imageExtension(req.file.buffer);
        const types = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
        if (!ext || req.file.mimetype !== types[ext]) {
            throw invalid('Chỉ nhận ảnh JPG, PNG hoặc WebP hợp lệ.');
        }
        const dir = path.join(__dirname, '../../uploads/categories');
        await fs.mkdir(dir, { recursive: true });
        const filename = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
        await fs.writeFile(path.join(dir, filename), req.file.buffer, { flag: 'wx' });
        res.status(201).json({ image_url: `/uploads/categories/${filename}` });
    } catch (error) {
        next(error);
    }
}

function uploadCategoryImage(req, res, next) {
    upload(req, res, (error) => {
        if (error) {
            return next(
                invalid(
                    error.code === 'LIMIT_FILE_SIZE'
                        ? 'Ảnh danh mục tối đa 5 MB.'
                        : 'Dữ liệu tải ảnh không hợp lệ.',
                ),
            );
        }
        saveCategoryImage(req, res, next);
    });
}

module.exports = { uploadCategoryImage };
