const express = require('express');
const router = express.Router();
const publisherController = require('../../controllers/admin/publisher.controller');
const { requirePermission } = require('../../middlewares/role.middleware');

router.get('/', publisherController.getAll);
router.get('/:id', publisherController.getById);
router.post('/', requirePermission('books.manage'), publisherController.create);
router.put('/:id', requirePermission('books.manage'), publisherController.update);
router.delete('/:id', requirePermission('books.manage'), publisherController.delete);

module.exports = router;
