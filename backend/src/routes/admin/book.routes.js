const express = require('express');
const router = express.Router();
const bookController = require('../../controllers/admin/book.controller');
const uploadBookImage = require('../../middlewares/upload.middleware');
const { requirePermission } = require('../../middlewares/role.middleware');

// 1. Upload ảnh sách riêng biệt (chỉ Admin & Quản lý cửa hàng)
router.post('/upload-image', requirePermission('books.manage'), uploadBookImage.single('image'), bookController.uploadImage);

// 2. Xem & CRUD sách
router.get('/', bookController.getAllBooks);
router.get('/:id', bookController.getBookById);
router.post('/', requirePermission('books.manage'), bookController.createBook);
router.put('/:id', requirePermission('books.manage'), bookController.updateBook);
router.patch('/:id/toggle-active', requirePermission('books.manage'), bookController.toggleActive);
router.delete('/:id', requirePermission('books.manage'), bookController.deleteBook);

module.exports = router;
