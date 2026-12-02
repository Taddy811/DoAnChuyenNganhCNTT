const AttendanceSession = require('../models/AttendanceSession');
const { schoolDate } = require('../utils/dataSecurity');
const lifetime = 120 * 60000;
function sessionExpiry(source) {
  return source.expiresAt || new Date(new Date(source.startTime).getTime() + lifetime);
}
function isOpen(source, now = new Date()) {
  return source && source.source === 'qr' && !source.isDeleted && source.status === 'ongoing' && source.startTime && schoolDate(source.startTime) === schoolDate(now) && sessionExpiry(source) > now;
}
async function syncSession(source) {
  if (!isOpen(source)) return null;
  await AttendanceSession.init();
  return AttendanceSession.findOneAndUpdate({ classId: source.classId, date: schoolDate(source.startTime) }, {
    $set: { instructorId: source.instructorId, sourceSessionId: source._id, expiresAt: sessionExpiry(source), closedAt: null },
    $setOnInsert: { classId: source.classId, date: schoolDate(source.startTime) },
  }, { upsert: true, returnDocument: 'after', runValidators: true });
}
async function closeSource(source) {
  await AttendanceSession.updateMany({ sourceSessionId: source._id }, { $set: { closedAt: new Date() } });
}
module.exports = { syncSession, closeSource, isOpen };

