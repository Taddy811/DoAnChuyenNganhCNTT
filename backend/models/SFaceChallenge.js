const mongoose = require('mongoose');

module.exports = mongoose.model('SFaceChallenge', new mongoose.Schema({
  _id: mongoose.Schema.Types.ObjectId,
  nonce: { type: String, required: true },
  direction: { type: String, enum: ['left', 'right'], required: true },
  round: { type: Number, enum: [1, 2], default: 1 },
  session: { type: mongoose.Schema.Types.ObjectId, default: null },
  expiresAt: { type: Date, expires: 0, required: true },
}));
