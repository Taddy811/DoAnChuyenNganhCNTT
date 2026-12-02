const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticate } = require('../middleware/auth');


router.post('/update-profile', authenticate, (req, res, next) => {
  if (String(req.body.userId) !== String(req.user._id)) return res.status(403).json({ message: 'Bạn chỉ được sửa hồ sơ của mình.' });
  next();
}, userController.updateProfile);

module.exports = router;
