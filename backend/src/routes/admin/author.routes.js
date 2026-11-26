const express = require('express');
const router = express.Router();
const authorController = require('../../controllers/admin/author.controller');
const { requirePermission } = require('../../middlewares/role.middleware');

router.get('/', authorController.getAll);
router.get('/:id', authorController.getById);
router.post('/', requirePermission('books.manage'), authorController.create);
router.put('/:id', requirePermission('books.manage'), authorController.update);
router.delete('/:id', requirePermission('books.manage'), authorController.delete);

module.exports = router;
