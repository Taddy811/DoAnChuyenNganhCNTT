const Attendance = require('../models/Attendance');
const Class = require('../models/Class');
const User = require('../models/User');
const mongoose = require('mongoose');
const { unseal, seal, validatePoint } = require('../utils/dataSecurity');
const { reverseGeocode, reverseGeocodeGoogle, ADDRESS_VERSION } = require('../services/reverseGeocode');
const vietnamPlaces = require('../services/vietnamPlaces');
module.exports = async (req, res) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(400).json({ message: 'Mã điểm danh không hợp lệ.' });
    const second = req.query.round === '2';
    const locationPath = second ? 'faceSecond.encryptedLocation' : 'encryptedLocation';
    const row = await Attendance.findById(req.params.id).select('+' + locationPath);
    if (!row) return res.status(404).json({ message: 'Không tìm thấy điểm danh.' });
    let allowed = false;
    if (req.user.role === 'student') {
      allowed = row.studentId ? String(row.studentId) === String(req.user._id) : [req.user.name, req.user.username].includes(row.studentName) && !await User.exists({ _id: { $ne: req.user._id }, $or: [{ name: row.studentName }, { username: row.studentName }] });
    } else if (req.user.role === 'instructor') {
      allowed = mongoose.isObjectIdOrHexString(row.classId) && await User.countDocuments({ name: req.user.name, role: 'instructor' }) === 1 && Boolean(await Class.exists({ _id: row.classId, instructor: req.user.name, isDeleted: { $ne: true } }));
    }
    if (!allowed) return res.status(403).json({ message: 'Bạn không có quyền xem vị trí điểm danh này.' });
    const entry = second ? row.faceSecond : row;
    const locationOwner = second ? 'face-second:' + row.id : row.studentId;
    let location = entry?.encryptedLocation && entry.locationExpiresAt > new Date() ? JSON.parse(unseal(entry.encryptedLocation, locationOwner).toString()) : null;
    if (location && location.addressVersion !== ADDRESS_VERSION) {
      delete location.address;
      delete location.addressResolvedAt;
    }
    const googleLookupEnabled = Boolean(process.env.GOOGLE_MAPS_GEOCODING_API_KEY?.trim());
    const addressLookupEnabled = googleLookupEnabled || Boolean(process.env.GEOCODING_REVERSE_URL?.trim());
    if (location && !location.address && req.query.resolveAddress === '1') {
      validatePoint(location);
      const googleAddress = googleLookupEnabled ? await reverseGeocodeGoogle(location) : null;
      // Google geocoding results are displayed on demand and never persisted.
      if (googleAddress) location = { ...location, address: googleAddress, addressSource: 'google' };
      const address = !googleAddress && await reverseGeocode(location);
      if (address) {
        location = { ...location, address, addressResolvedAt: new Date(), addressVersion: ADDRESS_VERSION };
        // A retry must not resurrect an expired location or replace a newer measurement.
        await Attendance.updateOne(
          { _id: row._id, [locationPath + '.tag']: entry.encryptedLocation.tag, [second ? 'faceSecond.locationExpiresAt' : 'locationExpiresAt']: { $gt: new Date() } },
          { $set: { [locationPath]: seal(Buffer.from(JSON.stringify(location)), locationOwner) } },
          { timestamps: false }
        );
      }
    }
    if (location && !location.address && req.query.resolveAddress === '1') {
      const nearbyPlace = await vietnamPlaces.nearbyVietnamPlace(location);
      if (nearbyPlace) location = { ...location, nearbyPlace };
    }
    if (entry?.locationExpiresAt <= new Date()) location = null;
    res.json({ className: row.className, method: row.method || null, status: row.status, date: row.date, recordedAt: entry?.recordedAt || (['sface', 'face'].includes(row.method) && !second ? row.createdAt : null) || null, secondAt: row.faceSecond?.recordedAt || null, location, addressLookupEnabled });
  } catch { res.status(503).json({ message: 'Không thể tải chi tiết điểm danh. Vui lòng thử lại.' }); }
};
