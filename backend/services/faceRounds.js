const Attendance = require('../models/Attendance');
const User = require('../models/User');
const { fail, schoolDate } = require('../utils/dataSecurity');

const completedStatuses = ['Có mặt', 'Muộn'];
const faceMethods = ['sface', 'face'];

function faceProgress(row, sessionId) {
  const firstDone = Boolean(row && faceMethods.includes(row.method));
  return {
    firstDone,
    firstAt: firstDone ? row.recordedAt || row.createdAt || null : null,
    secondOpen: Boolean(firstDone && sessionId && String(row.faceSecondSessionId) === String(sessionId) && !row.faceSecond?.recordedAt),
    secondAt: row?.faceSecond?.recordedAt || null,
    blocked: Boolean(row && !firstDone),
  };
}

const completedLesson = (classId, date) => ({
  classId: String(classId), date, status: { $in: completedStatuses },
});

async function studentAttendance(classId, date, student) {
  const filter = completedLesson(classId, date);
  const row = await Attendance.findOne({ ...filter, studentId: student._id });
  if (row) return row;

  const names = [student.name, student.username].filter(Boolean);
  const legacy = await Attendance.findOne({ ...filter, studentId: null, studentName: { $in: names } });
  if (!legacy) return null;
  const ambiguous = await User.exists({ _id: { $ne: student._id }, $or: [{ name: legacy.studentName }, { username: legacy.studentName }] });
  if (ambiguous) throw fail('Không xác định được chủ bản ghi cũ. Vui lòng liên hệ giảng viên.', 409);
  return legacy;
}

function nextFaceRound(row, sessionId) {
  if (!row) return 1;
  if (faceProgress(row, sessionId).secondOpen) return 2;
  if (row.faceSecond?.recordedAt) throw fail('Bạn đã điểm danh lần 2.', 409);
  throw fail('Bạn đã điểm danh buổi này. Chỉ giảng viên mới có thể mở lần 2.', 409);
}

const freshSecond = {
  method: { $in: faceMethods },
  'faceSecond.recordedAt': null,
};

async function openSecond(classId, date, attendanceId, sessionId) {
  const filter = { ...completedLesson(classId, date), _id: attendanceId, ...freshSecond };
  const opened = await Attendance.findOneAndUpdate(
    { ...filter, faceSecondSessionId: { $ne: sessionId } },
    { $set: { faceSecondOpenedAt: new Date(), faceSecondSessionId: sessionId } },
    { returnDocument: 'after' }
  );
  const row = opened || await Attendance.findOne({ ...filter, faceSecondSessionId: sessionId });
  if (!row) throw fail('Chỉ mở lần 2 cho sinh viên đã điểm danh khuôn mặt lần 1 và chưa xong lần 2.', 409);
  return row;
}

async function recordSecond(row, session, evidence) {
  const recorded = await Attendance.findOneAndUpdate({
    ...completedLesson(session.classId._id, schoolDate(session.startTime)),
    _id: row._id,
    ...freshSecond,
    faceSecondSessionId: session._id,
  }, { $set: { faceSecond: evidence } }, { returnDocument: 'after' });
  if (!recorded) throw fail('Lượt điểm danh lần 2 đã được ghi hoặc chưa được mở.', 409);
  return recorded;
}

module.exports = { faceProgress, completedLesson, faceMethods, studentAttendance, nextFaceRound, openSecond, recordSecond };
