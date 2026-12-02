const express = require('express');
const router = express.Router();
const { authenticate, roles } = require('../middleware/auth');
const User = require('../models/User');
const authRate = require('../middleware/authRate');
// Only the first administrator may be bootstrapped without a login.
const registrationGuard = async (req, res, next) => {
  try {
    if (!await User.exists({ role: 'admin' })) {
      req.body.role = 'admin';
      return next();
    }
    return authenticate(req, res, () => roles('admin')(req, res, next));
  } catch { res.status(503).json({ message: 'Không thể kiểm tra quyền tạo tài khoản.' }); }
};
const {
  registerUser,
  loginUser,
  getAllUsers,
  getDeletedUsers,
  deleteUser,
  restoreUser,
  updateUser,
  forgotPassword,
  resetPassword,
  importUsersBulk,
} = require('../controllers/authController');
router.post('/register', registrationGuard, registerUser);
router.post('/login', authRate('login', 30), loginUser);
router.get('/users', authenticate, roles('admin', 'instructor'), getAllUsers);
router.get('/users/deleted', authenticate, roles('admin'), getDeletedUsers);
router.put('/users/:id/restore', authenticate, roles('admin'), restoreUser);
router.delete('/users/:id', authenticate, roles('admin'), deleteUser);
router.put('/users/:id', authenticate, roles('admin'), updateUser);
router.post('/forgot-password', authRate('forgot', 3, 15), forgotPassword);
router.post('/reset-password', authRate('reset', 5, 15), resetPassword);
router.post('/import', authenticate, roles('admin'), importUsersBulk);
module.exports = router;
