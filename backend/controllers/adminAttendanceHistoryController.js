const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const AttendanceSession = require('../models/AttendanceSession');
const Class = require('../models/Class');
const Session = require('../models/Session');
const User = require('../models/User');
const { activeFilter } = require('../utils/softDelete');

const validId = value => mongoose.isObjectIdOrHexString(value);
const text = value => typeof value === 'string' ? value.trim() : '';
const code = value => text(value) || (Number.isFinite(value) ? String(value) : '');
const methods = new Map([['qr', 'qr'], ['sface', 'face'], ['face', 'face'], ['manual', 'manual']]);
const presentStatuses = new Set(['Có mặt', 'Muộn']);

function dayFilter(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const utcDay = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(+utcDay) || utcDay.toISOString().slice(0, 10) !== date || date.startsWith('0000')) return null;

  // Asia/Ho_Chi_Minh is UTC+07:00 for the dates used by the school.
  const start = new Date(`${date}T00:00:00+07:00`);
  const end = new Date(+start + 86_400_000);
  const [year, month, day] = date.split('-');
  const dates = [...new Set([date, `${day}/${month}/${year}`, `${+day}/${month}/${year}`, `${day}/${+month}/${year}`, `${+day}/${+month}/${year}`])];
  return { start, end, dates };
}

async function studentIdentity(rows) {
  const references = rows.flatMap(row => [text(row.studentName), code(row.studentCode)]).filter(Boolean);
  const ids = rows.flatMap(row => [row.studentId, row.studentName]).filter(validId);
  const accounts = await User.find({
    role: 'student',
    $or: [{ _id: { $in: ids } }, { username: { $in: references } }, { studentCode: { $in: references } }, { name: { $in: references } }],
  }).select('_id name username studentCode').lean();
  const byId = new Map(accounts.map(account => [String(account._id), account]));
  const byReference = new Map();
  for (const account of accounts) {
    for (const key of new Set([account.username, account.name, code(account.studentCode)].filter(Boolean))) {
      byReference.set(key, byReference.has(key) ? null : account);
    }
  }
  return row => {
    const reference = text(row.studentName);
    const storedCode = code(row.studentCode);
    const account = row.studentId ? byId.get(String(row.studentId))
      : byId.get(reference) ?? byReference.get(storedCode || reference);
    return {
      identity: String(row.studentId || account?._id || reference || row._id),
      studentCode: storedCode || code(account?.studentCode) || text(account?.username) || null,
      studentName: (account && (!reference || [String(account._id), account.username, code(account.studentCode)].includes(reference))
        ? text(account.name) : reference) || null,
    };
  };
}

function timedLesson(lessons, timestamp) {
  if (!timestamp) return null;
  const candidates = lessons.filter(lesson => {
    const end = [lesson.endTime, lesson.expiresAt].filter(Boolean);
    return lesson.startTime && end.length && timestamp >= lesson.startTime && end.every(bound => timestamp <= bound);
  });
  return candidates.length === 1 ? String(candidates[0]._id) : null;
}

function makeGroup(id, startTime = null) {
  return { id: String(id), startTime, rows: [], present: new Set() };
}

module.exports = async function adminAttendanceHistory(req, res) {
  const { classId, date } = req.query;
  const day = dayFilter(date);
  if (!validId(classId) || !day) return res.status(400).json({ message: 'Lớp học hoặc ngày điểm danh không hợp lệ.' });

  try {
    const cls = await Class.findOne({ _id: classId, ...activeFilter }).select('_id').lean();
    if (!cls) return res.status(404).json({ message: 'Không tìm thấy lớp học.' });
    const [lessons, windows, rows] = await Promise.all([
      Session.find({ classId, ...activeFilter, $or: [
        { startTime: { $gte: day.start, $lt: day.end } },
        { startTime: null, $or: [{ date: { $in: day.dates } }, { dateInput: date }] },
      ] }).select('_id startTime endTime expiresAt').sort({ startTime: 1, _id: 1 }).lean(),
      AttendanceSession.find({ classId, date: { $in: day.dates } }).select('_id sourceSessionId').lean(),
      Attendance.find({ classId: String(cls._id), date: { $in: day.dates } })
        .select('_id studentId studentName studentCode status method recordedAt lessonSessionId sessionId faceSessionId faceSecondSessionId faceSecond.recordedAt')
        .sort({ studentName: 1, _id: 1 }).lean(),
    ]);

    const groups = new Map(lessons.map(lesson => [String(lesson._id), makeGroup(lesson._id, lesson.startTime)]));
    const windowLessons = new Map();
    for (const window of windows) {
      const id = String(window._id);
      if (!window.sourceSessionId) groups.set(id, makeGroup(id));
      windowLessons.set(id, String(window.sourceSessionId ?? window._id));
    }
    const resolveLink = link => {
      const key = String(link);
      const id = windowLessons.get(key) ?? key;
      return groups.has(id) ? id : null;
    };
    const onlyGroup = groups.size === 1 ? groups.values().next().value : null;
    const unassigned = makeGroup('unassigned');
    const getIdentity = rows.length ? await studentIdentity(rows) : null;

    for (const row of rows) {
      const method = methods.get(row.method) ?? null;
      const recordedAt = row.recordedAt ?? null;
      const legacyLink = row.sessionId || row.faceSessionId;
      // The legacy attendance window can be reused for a later lesson.
      let first = null;
      if (row.lessonSessionId) {
        first = resolveLink(row.lessonSessionId);
      } else if (legacyLink && !windowLessons.has(String(legacyLink))) {
        first = resolveLink(legacyLink);
      } else {
        const timed = method !== 'manual' ? timedLesson(lessons, recordedAt) : null;
        if (timed) first = timed;
        else if (legacyLink && (!recordedAt || onlyGroup)) first = resolveLink(legacyLink);
        else if (!legacyLink && (!recordedAt || method === 'manual' || !onlyGroup?.startTime)) first = onlyGroup?.id ?? null;
      }
      const secondAt = method === 'face' ? row.faceSecond?.recordedAt ?? null : null;
      const second = secondAt && (row.faceSecondSessionId
        ? resolveLink(row.faceSecondSessionId)
        : timedLesson(lessons, secondAt) || first);
      const { identity, studentCode, studentName } = getIdentity(row);
      const status = text(row.status) || null;
      const append = (id, firstAt, followUpAt) => {
        const group = groups.get(id) ?? unassigned;
        group.rows.push({ id: String(row._id), studentCode, studentName, status, method, recordedAt: firstAt, secondAt: followUpAt });
        if (presentStatuses.has(status)) group.present.add(identity);
      };
      append(first, recordedAt, secondAt && second === first ? secondAt : null);
      if (secondAt && second !== first) append(second, null, secondAt);
    }

    const summary = ({ id, startTime, rows, present }) => ({ id, startTime, rows, presentCount: present.size });
    res.json({ sessions: [...groups.values()].map(summary), unassigned: unassigned.rows.length ? summary(unassigned) : null });
  } catch (error) {
    console.error('Không thể tải lịch sử điểm danh Admin:', error);
    res.status(500).json({ message: 'Không thể tải lịch sử điểm danh. Vui lòng thử lại.' });
  }
};
