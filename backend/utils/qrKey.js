const crypto = require('crypto');
// Same process-wide key for issuing and verifying QR; never a known fallback secret.
const ephemeralKey = crypto.randomBytes(48).toString('hex');
module.exports = () => {
  if (process.env.NODE_ENV === 'production' && (!process.env.QR_SECRET || process.env.QR_SECRET.length < 32)) throw new Error('QR_SECRET must contain at least 32 characters in production');
  return process.env.QR_SECRET || ephemeralKey;
};
