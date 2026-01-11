// routes/systemHealth.routes.js
const router = require('express').Router();
const controller = require('../../controllers/superadmin/systemHealth.controller');

router.get('/', controller.getSystemHealth);

module.exports = router;
