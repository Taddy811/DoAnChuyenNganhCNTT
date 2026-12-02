const mongoose = require('mongoose');

// One encrypted SFace 2021dec descriptor per student. _id is the student account.
module.exports = mongoose.model('SFaceProfile', new mongoose.Schema({
  _id: mongoose.Schema.Types.ObjectId,
  descriptor: { type: { iv: String, data: String, tag: String }, required: true, select: false },
  enrollmentPhotos: {
    type: [{ _id: false, iv: String, data: String, tag: String }],
    default: undefined,
    select: false,
  },
  consentVersion: { type: String, required: true },
}, { timestamps: true }));
