const express = require('express');
const router = express.Router();
const adminOrderController = require('../../controllers/admin/order.controller');
const { requirePermission } = require('../../middlewares/role.middleware');

router.get('/', adminOrderController.getOrders);
router.get('/:id', adminOrderController.getOrderById);
router.patch('/:id/status', requirePermission('orders.manage'), adminOrderController.updateOrderStatus);
router.patch('/:id/shipment', requirePermission('orders.manage'), adminOrderController.updateShipment);

module.exports = router;
