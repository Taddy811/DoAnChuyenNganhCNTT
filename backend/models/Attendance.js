const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
  classId: { type: String, required: true },
  className: { type: String, required: true },
  subjectName: { type: String },
  studentName: { type: String, required: true },
  date: { type: String, required: true }, // Ngày điểm danh (VD: 23/09/2025)
  status: { type: String, required: true }, // Có mặt, Vắng, Muộn
  note: { type: String },
  instructor: { type: String }, // Tên giảng viên điểm danh
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  method: { type: String, enum: ['manual', 'qr', 'sface'] },
  sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AttendanceSession' },
  lessonSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session' },
  // Suppress the attachment ID on legacy rows returned by history queries.
  photoSubmissionId: { type: mongoose.Schema.Types.ObjectId, select: false },
  recordedAt: Date,
  faceSecondOpenedAt: Date,
  faceSecondSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session' },
  faceSecond: {
    recordedAt: Date,
    encryptedLocation: { type: { iv: String, tag: String, data: String }, select: false },
    locationExpiresAt: Date,
  },
  lessonPeriod: String,
  // AES-GCM payload: latitude, longitude, accuracy, capturedAt, and address when resolved.
  // Keep location private; authorized /:id/details is the only student/teacher reader.
  encryptedLocation: { type: { iv: String, tag: String, data: String }, select: false },
  locationExpiresAt: Date,
  consentVersion: String,
}, { timestamps: true });

attendanceSchema.index({ classId: 1, date: 1, studentName: 1 }, { unique: true, name: 'lesson_student_unique' });
attendanceSchema.index({ classId: 1, date: 1, studentId: 1 }, { unique: true, name: 'lesson_account_unique', partialFilterExpression: { studentId: { $type: 'objectId' } } });

module.exports = mongoose.model('Attendance', attendanceSchema);
