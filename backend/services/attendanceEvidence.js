const { reverseGeocode, ADDRESS_VERSION } = require('./reverseGeocode');
const Attendance = require('../models/Attendance');
const { validatePoint, fail, seal } = require('../utils/dataSecurity');
function gps(point) {
  validatePoint(point);
  if (!Number.isFinite(point.accuracy) || point.accuracy <= 0 || !Number.isFinite(point.timestamp) || Date.now() - point.timestamp > 30000 || point.timestamp > Date.now() + 5000) throw fail('Không lấy được GPS mới, hợp lệ. Vui lòng cấp quyền và thử lại.');
  if (point.accuracy > 10) throw fail('Sai số GPS phải từ 10 m trở xuống để điểm danh.');
  return { latitude: point.latitude, longitude: point.longitude, accuracy: point.accuracy, capturedAt: new Date(point.timestamp) };
}
function evidence(user, location, recordedAt = new Date()) {
  return { studentId: user._id, method: 'qr', recordedAt, encryptedLocation: seal(Buffer.from(JSON.stringify(location)), user._id), locationExpiresAt: new Date(Date.now() + 90 * 86400000), consentVersion: 'attendance-gps-v1' };
}
async function record(cls, date, user, location, { method = 'qr', beforeWrite, lessonSessionId } = {}) {
  await Attendance.init();
  const recordedAt = new Date();
  const address = await reverseGeocode(location);
  const storedLocation = { ...location, ...(address ? { address, addressResolvedAt: new Date(), addressVersion: ADDRESS_VERSION } : {}) };
  await beforeWrite?.();
  const note = method === 'sface' ? 'Điểm danh bằng khuôn mặt' : 'Điểm danh bằng QR';
  return Attendance.findOneAndUpdate({ classId: String(cls._id), date, studentName: user.name, status: { $nin: ['Có mặt', 'Muộn'] }, method: { $ne: 'photo' }, $or: [{ studentId: user._id }, { studentId: null }] }, { $set: { className: cls.name, subjectName: cls.subject, instructor: cls.instructor, status: 'Có mặt', note, ...evidence(user, storedLocation, recordedAt), method, lessonSessionId, lessonPeriod: cls.shift || null } }, { upsert: true, returnDocument: 'after', runValidators: true });
}
module.exports = { gps, evidence, record };
