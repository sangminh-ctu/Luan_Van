const express = require('express');
const router = express.Router();
const categoryController = require('../../controllers/admin/category.controller');
const { uploadCategoryImage } = require('../../middlewares/category-upload.middleware');
const { requirePermission } = require('../../middlewares/role.middleware');

router.get('/', categoryController.getAll);
router.post('/upload-image', requirePermission('books.manage'), uploadCategoryImage);
router.put('/home-display', requirePermission('system.config'), categoryController.updateHomeDisplay);
router.get('/:id', categoryController.getById);
router.post('/', requirePermission('books.manage'), categoryController.create);
router.put('/:id', requirePermission('books.manage'), categoryController.update);
router.delete('/:id', requirePermission('books.manage'), categoryController.delete);

module.exports = router;
