const express = require('express');
const router = express.Router();
const supplierController = require('../../controllers/admin/supplier.controller');
const { requirePermission } = require('../../middlewares/role.middleware');

router.get('/', supplierController.getAll);
router.get('/options', supplierController.getOptions);
router.get('/:id', supplierController.getById);
router.post('/', requirePermission('suppliers.manage'), supplierController.create);
router.put('/:id', requirePermission('suppliers.manage'), supplierController.update);
router.delete('/:id', requirePermission('suppliers.manage'), supplierController.delete);

module.exports = router;
