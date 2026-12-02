const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
  instructorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  sourceSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session' },
  date: { type: String, required: true },
  latitude: { type: Number }, longitude: { type: Number },
  radiusMeters: { type: Number }, maxAccuracyMeters: { type: Number },
  expiresAt: { type: Date, required: true }, closedAt: Date,
}, { timestamps: true });
// The existing LMS identifies a lesson by class and date.
schema.index({ classId: 1, date: 1 }, { unique: true });
module.exports = mongoose.model('AttendanceSession', schema, 'facesessions');
