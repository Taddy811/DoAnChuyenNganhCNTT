const express = require('express');
const router = express.Router();
const { authenticate, roles } = require('../middleware/auth');
router.use(authenticate, roles('instructor'));
const instructorController = require('../controllers/instructorController');

// Khai báo các đường dẫn API
router.post('/start', instructorController.startSession);
router.get('/qr/:sessionId', instructorController.generateQR);
router.put('/end/:sessionId', instructorController.endSession);
router.get('/history/:instructorId', instructorController.getTeachingHistory);

module.exports = router;
