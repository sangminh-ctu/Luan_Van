const express = require('express');
const multer = require('multer');
const router = express.Router();
const bookController = require('../../controllers/customer/book.controller');

const uploadSearchImage = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024, files: 1 },
}).single('file');

function handleSearchImageUpload(req, res, next) {
    uploadSearchImage(req, res, err => {
        if (err) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(413).json({ message: 'Kích thước ảnh vượt quá giới hạn tối đa 8MB.' });
            }
            return res.status(400).json({ message: 'File ảnh tải lên không hợp lệ.' });
        }
        return next();
    });
}

router.get('/', bookController.getBooks);
router.get('/filters', bookController.getFilterOptions);
router.post('/search-by-image', handleSearchImageUpload, bookController.searchByImage);
router.get('/:id', bookController.getBookById);
router.get('/:id/related', bookController.getRelatedBooks);

module.exports = router;
