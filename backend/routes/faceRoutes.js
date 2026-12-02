const express = require('express');
const multer = require('multer');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const { authenticate, roles } = require('../middleware/auth');
const Session = require('../models/Session');
const AttendanceSession = require('../models/AttendanceSession');
const Class = require('../models/Class');
const User = require('../models/User');
const rounds = require('../services/faceRounds');
const Attendance = require('../models/Attendance');
const Profile = require('../models/SFaceProfile');
const Challenge = require('../models/SFaceChallenge');
const { fail, seal, unseal, schoolDate, encryptionKey } = require('../utils/dataSecurity');
const { membershipKeys, requireMember } = require('../services/classMembership');
const { isOpen } = require('../services/attendanceSessions');
const { gps, record, evidence } = require('../services/attendanceEvidence');
const vision = require('../services/faceVerification');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 400000, files: 2, fields: 4, fieldSize: 1024, parts: 7 } })
  .fields([{ name: 'front', maxCount: 1 }, { name: 'tilt', maxCount: 1 }]);
const rate = require('../middleware/authRate')('sface', 18, 2);
const openWindow = () => ({ closedAt: null, expiresAt: { $gt: new Date() }, date: schoolDate() });

async function activeSession(id, user) {
  if (!mongoose.isObjectIdOrHexString(id)) throw fail('Hãy chọn buổi học đang mở.');
  const session = await Session.findById(id).populate('classId');
  if (!isOpen(session) || !session.classId || session.classId.isDeleted || session.classId.status === 'deleted') throw fail('Buổi điểm danh đã đóng.', 409);
  const opened = await AttendanceSession.exists({ ...openWindow(), sourceSessionId: session._id, classId: session.classId._id, instructorId: session.instructorId });
  if (!opened) throw fail('Giảng viên chưa mở buổi điểm danh này.', 409);
  await requireMember(session.classId, user);
  return session;
}

router.use(authenticate);
const photoOwner = (studentId, index) => `sface-enrollment-photo:${studentId}:${index}`;

router.get('/profile/:id/enrollment', roles('admin'), async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) throw fail('Mã sinh viên không hợp lệ.');
  const student = await User.exists({ _id: id, role: 'student', isDeleted: { $ne: true } });
  if (!student) throw fail('Không tìm thấy sinh viên.', 404);
  const profile = await Profile.findById(student._id).select('createdAt enrollmentPhotos').lean();
  const photos = (profile?.enrollmentPhotos ?? []).map((photo, index) =>
    unseal(photo, photoOwner(student._id, index)).toString('base64'));
  res.set('Cache-Control', 'no-store').json({
    enrolled: Boolean(profile),
    enrolledAt: profile?.createdAt ?? null,
    photos,
  });
});

router.delete('/profile/:id', roles('admin'), async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) throw fail('Mã sinh viên không hợp lệ.');
  await Challenge.deleteOne({ _id: req.params.id });
  await Profile.deleteOne({ _id: req.params.id });
  res.sendStatus(204);
});
async function instructorLesson(req) {
  const { classId } = req.params;
  const date = req.query.date;
  if (!mongoose.isObjectIdOrHexString(classId) || typeof date !== 'string' || !/^\d{2}\/\d{2}\/\d{4}$/.test(date)) {
    throw fail('Vui lòng chọn lớp và ngày học hợp lệ.');
  }
  const cls = await Class.findOne({ _id: classId, instructor: req.user.name, isDeleted: { $ne: true }, status: { $ne: 'deleted' } });
  if (!cls || await User.countDocuments({ name: req.user.name, role: 'instructor' }) !== 1) throw fail('Bạn không phụ trách lớp này.', 403);
  const window = await AttendanceSession.findOne({ ...openWindow(), classId, date, instructorId: req.user._id }).populate('sourceSessionId');
  const open = Boolean(window && isOpen(window.sourceSessionId)
    && String(window.sourceSessionId.instructorId) === String(req.user._id)
    && String(window.sourceSessionId.classId) === cls.id
    && schoolDate(window.sourceSessionId.startTime) === date);
  return { cls, date, open, sessionId: open ? window.sourceSessionId._id : null };
}

router.get('/instructor/:classId/rounds', roles('instructor'), async (req, res) => {
  const { cls, date, open, sessionId } = await instructorLesson(req);
  const rows = await Attendance.find({ ...rounds.completedLesson(cls.id, date), method: { $in: rounds.faceMethods } });
  res.json({ open, rows: rows.map(row => ({
    id: row.id, studentId: row.studentId, studentName: row.studentName, ...rounds.faceProgress(row, sessionId),
  })) });
});

router.put('/instructor/:classId/rounds/:attendanceId', roles('instructor'), async (req, res) => {
  const { cls, date, open, sessionId } = await instructorLesson(req);
  if (!open) throw fail('Buổi điểm danh chưa mở hoặc đã kết thúc.', 409);
  if (!mongoose.isObjectIdOrHexString(req.params.attendanceId)) throw fail('Bản ghi điểm danh không hợp lệ.');
  const row = await rounds.openSecond(cls.id, date, req.params.attendanceId, sessionId);
  res.json(rounds.faceProgress(row, sessionId));
});

router.use(roles('student'));
router.get('/profile', async (req, res) => {
  res.json({ enrolled: Boolean(await Profile.exists({ _id: req.user._id })) });
});
router.get('/sessions', async (req, res) => {
  const classes = await Class.find({ students: { $in: membershipKeys(req.user) }, isDeleted: { $ne: true }, status: { $ne: 'deleted' } }).select('name subject students');
  const allowed = [];
  for (const cls of classes) {
    try { await requireMember(cls, req.user); allowed.push(cls._id); }
    catch (err) { if (err.status !== 409) throw err; }
  }
  const windows = await AttendanceSession.find({ ...openWindow(), classId: { $in: allowed } })
    .populate('classId', 'name subject').populate('sourceSessionId').sort({ updatedAt: -1 });
  const sessions = windows.filter(w => w.classId && isOpen(w.sourceSessionId)
    && String(w.sourceSessionId.classId) === w.classId.id && String(w.sourceSessionId.instructorId) === String(w.instructorId));
  res.json(await Promise.all(sessions.map(async w => ({
    id: w.sourceSessionId.id,
    label: w.classId.name + ' · ' + w.classId.subject,
    ...rounds.faceProgress(await rounds.studentAttendance(w.classId.id, w.date, req.user).catch(error => {
      if (error.status === 409) return { method: 'manual' };
      throw error;
    }), w.sourceSessionId._id),
  }))));
});
router.post('/challenge', rate, async (req, res) => {
  const session = req.body?.sessionId;
  const enrolled = Boolean(await Profile.exists({ _id: req.user._id }));
  let round = 1;
  if (session) {
    if (!enrolled) throw fail('Đăng ký mẫu khuôn mặt trong mục Cá nhân trước.', 409);
    const lesson = await activeSession(session, req.user);
    round = rounds.nextFaceRound(await rounds.studentAttendance(lesson.classId.id, schoolDate(lesson.startTime), req.user), lesson._id);
  } else if (enrolled) throw fail('Tài khoản đã đăng ký khuôn mặt.', 409);
  vision.requireModels();
  encryptionKey();
  const nonce = crypto.randomBytes(24).toString('hex');
  const direction = crypto.randomInt(2) ? 'left' : 'right';
  await Challenge.updateOne({ _id: req.user._id }, { $set: { nonce, direction, round, session: session || null, expiresAt: new Date(Date.now() + 120000) } }, { upsert: true });
  res.json({ nonce, direction });
});
router.post('/capture', rate, upload, async (req, res) => {
  const { nonce, consent, location, enrollmentPhotoConsent } = req.body;
  if (typeof nonce !== 'string' || consent !== 'yes') throw fail('Cần đồng ý trước khi gửi ảnh.');
  const challenge = await Challenge.findOneAndDelete({ _id: req.user._id, nonce, expiresAt: { $gt: new Date() } });
  if (!challenge) throw fail('Lượt chụp đã dùng hoặc hết hạn. Hãy bắt đầu lại.', 409);
  const front = req.files?.front?.[0]?.buffer;
  const tilt = req.files?.tilt?.[0]?.buffer;
  if (!Buffer.isBuffer(front)) throw fail('Cần ảnh chụp chính diện.');
  if (!challenge.session && !Buffer.isBuffer(tilt)) throw fail('Cần thêm ảnh nghiêng đầu để đăng ký.');
  const ensureFresh = () => {
    if (challenge.expiresAt <= new Date()) throw fail('Lượt chụp đã hết hạn. Hãy bắt đầu lại.', 409);
  };
  const owner = 'sface-v1:' + req.user.id;
  let profile, point, lessonAttendance;
  if (challenge.session) {
    const session = await activeSession(challenge.session.toString(), req.user);
    lessonAttendance = await rounds.studentAttendance(session.classId.id, schoolDate(session.startTime), req.user);
    if (rounds.nextFaceRound(lessonAttendance, session._id) !== challenge.round) throw fail('Lượt quét không còn hiệu lực. Hãy bắt đầu lại.', 409);
    let submittedLocation;
    try { submittedLocation = JSON.parse(location); } catch { throw fail('Cần GPS mới, hợp lệ để điểm danh.'); }
    point = gps(submittedLocation);
    profile = await Profile.findById(req.user._id).select('+descriptor');
    if (!profile) throw fail('Bạn cần đăng ký lại mẫu khuôn mặt.', 409);
  }
  if (!challenge.session) {
    if (enrollmentPhotoConsent !== 'yes') throw fail('Hãy tải lại trang và đồng ý lưu ảnh mẫu trước khi đăng ký.');
    const descriptor = vision.verifyPair(await vision.extract([front, tilt]), challenge.direction);
    const images = await Promise.all([front, tilt].map(vision.normalizeFrame));
    const enrollmentPhotos = images.map((image, index) => seal(image, photoOwner(req.user.id, index)));
    ensureFresh();
    try {
      await Profile.create({
        _id: req.user._id,
        descriptor: seal(Buffer.from(JSON.stringify(descriptor)), owner),
        enrollmentPhotos,
        consentVersion: 'sface-enrollment-photos-v1',
      });
    }
    catch (error) { if (error.code === 11000) throw fail('Tài khoản đã đăng ký khuôn mặt.', 409); throw error; }
    return res.status(201).json({ message: 'Đã đăng ký mẫu khuôn mặt.' });
  }
  const registered = JSON.parse(unseal(profile.descriptor, owner).toString());
  const [frame] = await vision.extract([front]);
  vision.verifyAttendance(frame, registered);
  ensureFresh();
  const session = await activeSession(challenge.session.toString(), req.user);
  const beforeWrite = async () => {
      await activeSession(session.id, req.user);
      if (!await Profile.exists({ _id: req.user._id, 'descriptor.tag': profile.descriptor.tag })) throw fail('Mẫu đã thay đổi. Hãy thử lại.', 409);
      ensureFresh();
  };
  let saved;
  try {
    if (challenge.round === 2) {
      const { recordedAt, encryptedLocation, locationExpiresAt } = evidence({ _id: 'face-second:' + lessonAttendance.id }, point);
      await beforeWrite();
      saved = await rounds.recordSecond(lessonAttendance, session, { recordedAt, encryptedLocation, locationExpiresAt });
    } else {
      saved = await record(session.classId, schoolDate(session.startTime), req.user, point, {
        method: 'sface', beforeWrite, lessonSessionId: session._id,
      });
    }
  }
  catch (error) { if (error.code === 11000) throw fail('Bạn đã điểm danh buổi này', 409); throw error; }
  res.json({ message: 'Đã ghi nhận có mặt ở lớp ' + session.classId.name + '.', className: session.classId.name, sessionId: session.id, ...rounds.faceProgress(saved, session._id) });
});
router.use((err, req, res, _next) => {
  if (err instanceof multer.MulterError) return res.status(400).json({ message: 'Ảnh quá lớn hoặc dữ liệu ảnh chưa đúng.' });
  res.status(err.status || 503).json({ message: err.status ? err.message : 'Dịch vụ điểm danh khuôn mặt tạm thời chưa sẵn sàng.' });
});
module.exports = router;
