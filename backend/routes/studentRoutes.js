const express = require('express');
const router = express.Router();
const { authenticate, roles } = require('../middleware/auth');
const studentController = require('../controllers/studentController');

router.post('/scan-qr', authenticate, roles('student'), studentController.scanQRCode);

module.exports = router;
