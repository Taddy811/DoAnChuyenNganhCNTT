const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
// A random development key invalidates sessions at restart. Production must set JWT_SECRET.
const developmentKey = crypto.randomBytes(48).toString('hex');
function key() {
  if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) throw new Error('JWT_SECRET must contain at least 32 characters');
  return process.env.JWT_SECRET || developmentKey;
}
const issueToken = (user) => jwt.sign({ sub: String(user._id), version: credentialVersion(user) }, key(), { expiresIn: '2h', audience: 'lms-face', issuer: 'lms-api' });
const credentialVersion = (user) => crypto.createHmac('sha256', key()).update(String(user.password)).digest('hex');
async function authenticate(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    const payload = jwt.verify(token, key(), { algorithms: ['HS256'], audience: 'lms-face', issuer: 'lms-api' });
    const user = await User.findOne({ _id: payload.sub, isDeleted: { $ne: true } });
    if (!user || credentialVersion(user) !== payload.version || !['active', 'hoạt động'].includes(String(user.status).toLowerCase())) throw new Error('Inactive');
    req.user = user;
    res.set('Cache-Control', 'no-store');
    next();
  } catch { res.status(401).json({ message: 'Vui lòng đăng nhập lại để tiếp tục.' }); }
}
const roles = (...allowed) => (req, res, next) => allowed.includes(req.user.role) ? next() : res.status(403).json({ message: 'Bạn không có quyền thực hiện thao tác này.' });
module.exports = { issueToken, authenticate, roles };
