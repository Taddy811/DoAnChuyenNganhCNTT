const crypto = require('crypto');
const Rate = require('../models/RateLimit');
// Shared MongoDB buckets also bound failed OTP/password attempts across workers.
module.exports = (scope, maximum, minutes = 10) => async (req, res, next) => {
  try {
    const width = minutes * 60000;
    const bucket = Math.floor(Date.now() / width);
    const subject = req.user ? String(req.user._id) : `${req.ip}:${String(req.body?.email || '').toLowerCase()}`;
    const identity = crypto.createHash('sha256').update(subject).digest('hex');
    const rate = await Rate.findOneAndUpdate({ _id: `auth:${scope}:${identity}:${bucket}` }, { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 2) * width) } }, { upsert: true, returnDocument: 'after' });
    if (rate.count > maximum) return res.status(429).json({ message: `Đã thử quá nhiều lần. Vui lòng đợi ${minutes} phút.` });
    next();
  } catch { res.status(503).json({ message: 'Dịch vụ đăng nhập hiện chưa sẵn sàng.' }); }
};
