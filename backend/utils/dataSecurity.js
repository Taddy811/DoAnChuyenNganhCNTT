const crypto = require('crypto');

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
function encryptionKey() {
  const value = process.env.DATA_ENCRYPTION_KEY || process.env.FACE_ENCRYPTION_KEY || '';
  if (!/^[a-f\d]{64}$/i.test(value)) throw fail('Máy chủ chưa cấu hình khóa bảo vệ dữ liệu điểm danh.', 503);
  return Buffer.from(value, 'hex');
}
function seal(bytes, owner) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(String(owner)));
  const data = Buffer.concat([cipher.update(bytes), cipher.final()]).toString('base64');
  return { iv: iv.toString('base64'), data, tag: cipher.getAuthTag().toString('base64') };
}
function unseal(value, owner) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(value.iv, 'base64'));
  decipher.setAAD(Buffer.from(String(owner)));
  decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(value.data, 'base64')), decipher.final()]);
}
function validatePoint(point) {
  if (!point || typeof point.latitude !== 'number' || typeof point.longitude !== 'number'
      || !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)
      || Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180) throw fail('Tọa độ GPS không hợp lệ.');
  return point;
}
function distanceMeters(a, b) {
  const rad = (v) => v * Math.PI / 180;
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2
    + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}
function validateLocation(point, policy, now = Date.now()) {
  validatePoint(point);
  if (typeof point.accuracy !== 'number' || !Number.isFinite(point.accuracy) || point.accuracy <= 0 || point.accuracy > policy.maxAccuracyMeters) throw fail('GPS chưa đủ chính xác. Hãy ra nơi thoáng và thử lại.');
  if (typeof point.timestamp !== 'number' || !Number.isFinite(point.timestamp) || now - point.timestamp > 30000 || point.timestamp > now + 5000) throw fail('Vị trí GPS đã cũ. Vui lòng lấy lại vị trí.');
  const distance = distanceMeters(policy, point);
  // Require the entire accuracy circle to fit inside the allowed area.
  if (distance + point.accuracy > policy.radiusMeters) throw fail('Bạn đang ngoài vùng điểm danh hoặc GPS chưa đủ chính xác.');
  return { latitude: point.latitude, longitude: point.longitude, accuracy: point.accuracy, capturedAt: new Date(point.timestamp), distanceMeters: Math.round(distance) };
}
const schoolDate = (value = new Date()) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }).format(value);
module.exports = { fail, encryptionKey, seal, unseal, validatePoint, validateLocation, distanceMeters, schoolDate };
