const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Attendance = require('../models/Attendance');
const { seal, unseal } = require('../utils/dataSecurity');
const { randomBytes } = require('crypto');

test('real MongoDB: concurrent attendance is unique, evidence is private and manual pipeline preserves it', { timeout: 180000 }, async () => {
  const db = await MongoMemoryServer.create();
  try {
    await mongoose.connect(db.getUri()); await Attendance.init();
    process.env.FACE_ENCRYPTION_KEY = randomBytes(32).toString('hex');
    const owner = new mongoose.Types.ObjectId();
    const base = { classId: String(new mongoose.Types.ObjectId()), date: '28/10/2026', studentName: 'Test Student' };
    const payload = { ...base, className: 'Test Class', status: 'Có mặt', method: 'qr', studentId: owner, sessionId: new mongoose.Types.ObjectId(), recordedAt: new Date(), encryptedLocation: seal(Buffer.from(JSON.stringify({ latitude: 10.8, longitude: 106.7, accuracy: 10 })), owner) };
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => Attendance.findOneAndUpdate({ ...base, status: { $nin: ['Có mặt', 'Muộn'] } }, { $set: payload }, { upsert: true, returnDocument: 'after' })));
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(await Attendance.countDocuments(base), 1);
    await assert.rejects(Attendance.create({ ...payload, studentName: 'Renamed Student', method: 'qr', sessionId: undefined }), e => e.code === 11000);

    const publicRow = await Attendance.findOne(base).lean();
    assert.equal(publicRow.encryptedLocation, undefined);
    const privateRow = await Attendance.findOne(base).select('+encryptedLocation');
    assert.equal(JSON.parse(unseal(privateRow.encryptedLocation, owner)).latitude, 10.8);
    await Attendance.bulkWrite([{ updateOne: { filter: base, update: [{ $set: { status: { $cond: [{ $eq: ['$method', 'qr'] }, '$status', { $literal: 'Vắng' }] } } }], upsert: true } }]);
    assert.equal((await Attendance.findOne(base)).status, 'Có mặt');
    // A preexisting absent record upgrades in place, not a second document.
    const second = { ...base, studentName: 'Another Student' };
    await Attendance.create({ ...second, className: 'Test Class', status: 'Vắng' });
    await Attendance.findOneAndUpdate({ ...second, status: { $nin: ['Có mặt', 'Muộn'] } }, { $set: { status: 'Có mặt', method: 'qr', sessionId: payload.sessionId, studentId: new mongoose.Types.ObjectId() } }, { upsert: true });
    assert.equal(await Attendance.countDocuments(second), 1);
  } finally { await mongoose.disconnect(); await db.stop(); }
});
