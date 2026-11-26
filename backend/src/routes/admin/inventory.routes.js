const express = require('express');
const router = express.Router();
const inventoryController = require('../../controllers/admin/inventory.controller');
const { requirePermission } = require('../../middlewares/role.middleware');

// 1. Quản lý Tồn kho (Admin, Manager, Warehouse Staff)
router.get('/inventory', inventoryController.getInventory);

// 2. Quản lý Phiếu Nhập / Xuất kho
router.get('/stock-receipts', inventoryController.getReceipts);
router.get('/stock-receipts/:id', inventoryController.getReceiptById);
router.post('/stock-receipts', requirePermission('stock_receipts.create'), inventoryController.createReceipt);
router.patch('/stock-receipts/:id/complete', requirePermission('stock_receipts.approve'), inventoryController.completeReceipt);
router.patch('/stock-receipts/:id/cancel', requirePermission('stock_receipts.cancel'), inventoryController.cancelReceipt);

module.exports = router;
