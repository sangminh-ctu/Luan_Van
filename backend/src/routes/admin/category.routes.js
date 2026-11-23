const express = require('express');
const router = express.Router();
const categoryController = require('../../controllers/admin/category.controller');
const { uploadCategoryImage } = require('../../middlewares/category-upload.middleware');

router.get('/', categoryController.getAll);
router.post('/upload-image', uploadCategoryImage);
router.put('/home-display', categoryController.updateHomeDisplay);
router.get('/:id', categoryController.getById);
router.post('/', categoryController.create);
router.put('/:id', categoryController.update);
router.delete('/:id', categoryController.delete);

module.exports = router;
