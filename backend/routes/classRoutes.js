const express = require('express');
const router = express.Router();
const { authenticate, roles } = require('../middleware/auth');
router.use((req, res, next) => req.method === 'GET' ? next() : authenticate(req, res, () => roles('admin')(req, res, next)));
const { getClasses, getDeletedClasses, createClass, updateClass, deleteClass, restoreClass } = require('../controllers/classController');

router.get('/', getClasses);
router.get('/deleted', getDeletedClasses);
router.post('/', createClass);
router.put('/:id/restore', restoreClass);
router.put('/:id', updateClass);
router.delete('/:id', deleteClass);

module.exports = router;
