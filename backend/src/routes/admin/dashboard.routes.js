const express = require('express');
const router = express.Router();
const dashboardController = require('../../controllers/admin/dashboard.controller');

router.get('/', dashboardController.getOverview);
router.get('/years', dashboardController.getAvailableYears);

module.exports = router;
