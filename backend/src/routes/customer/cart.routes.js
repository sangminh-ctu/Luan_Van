const express = require('express');
const router = express.Router();
const cartController = require('../../controllers/customer/cart.controller');
const { verifyToken } = require('../../middlewares/auth.middleware');
const { requireRole } = require('../../middlewares/role.middleware');

// Mọi route giỏ hàng chỉ dành cho tài khoản khách hàng đã đăng nhập
router.use(verifyToken, requireRole('customer'));

router.get('/', cartController.getCart);
router.post('/', cartController.addToCart);
router.put('/:bookId', cartController.updateQuantity);
router.delete('/:bookId', cartController.removeItem);
router.delete('/', cartController.clearCart);

module.exports = router;
