const express = require('express');
const router = express.Router();
const { authenticate, roles } = require('../middleware/auth');
const { getAttendance, saveAttendance } = require('../controllers/attendanceController');

router.get('/', authenticate, roles('student', 'instructor', 'admin'), getAttendance);
router.get('/admin/history', authenticate, roles('admin'), require('../controllers/adminAttendanceHistoryController'));
router.get('/:id/details', authenticate, roles('student', 'instructor'), require('../controllers/attendanceDetailController'));
router.post('/', authenticate, roles('instructor'), saveAttendance);

module.exports = router;
