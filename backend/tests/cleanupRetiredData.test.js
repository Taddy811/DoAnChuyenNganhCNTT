const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mongo: { MongoClient, ObjectId } } = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { cleanDatabase } = require('../scripts/cleanup-retired-data');

test('cleanup removes retired data and preserves shared sessions, login limits, avatars and GPS', { timeout: 90000 }, async () => {
  const server = await MongoMemoryServer.create();
  const client = new MongoClient(server.getUri('lms_cleanup_test'), { serverSelectionTimeoutMS: 4000 });
  try {
    await client.connect();
    const db = client.db();
    const attendance = db.collection('attendances');
    const legacySession = new ObjectId();
    const currentSession = new ObjectId();
    const gps = { iv: 'fixture-iv', tag: 'fixture-tag', data: 'fixture-gps' };
    await attendance.insertMany([
      { _id: 'face', method: 'face' },
      { _id: 'photo', method: 'photo' },
      { _id: 'legacy-photo', consentVersion: 'attendance-photo-v1' },
      { _id: 'qr', method: 'qr', faceSessionId: legacySession.toHexString(), encryptedLocation: gps, photoSubmissionId: new ObjectId(), reviewReason: 'old review' },
      { _id: 'manual', method: 'manual', faceSessionId: legacySession, sessionId: currentSession },
      { _id: 'unknown', faceSessionId: legacySession, photoSubmissionId: new ObjectId() },
      { _id: 'invalid-link', faceSessionId: 'unknown-reference' },
    ]);

    const startTime = new Date('2026-11-01T03:00:00Z');
    const endTime = new Date('2026-11-01T05:00:00Z');
    const lesson = { _id: new ObjectId(), startTime, endTime, status: 'completed' };
    await db.collection('sessions').insertOne({ ...lesson, salaryEarned: 400000, duration: 120 });
    for (const name of ['salaryhistories', 'attendancephotos', 'faceprofiles', 'privacyrequests']) {
      await db.collection(name).insertOne({ fixture: true });
    }
    await db.collection('facesessions').insertMany([{ _id: legacySession }, { _id: currentSession }]);
    await db.collection('facerates').insertOne({ _id: 'auth:fixture', count: 1 });
    await db.collection('users').insertOne({ avatarUrl: 'data:image/webp;base64,fixture' });

    await assert.rejects(cleanDatabase(db, { expectedDatabase: 'wrong', apply: true }), /không khớp/);
    const { plan } = await cleanDatabase(db, { expectedDatabase: db.databaseName });
    assert.deepEqual(plan.deleteAttendance, { face: 1, photo: 1, legacyPhoto: 1 });
    assert.equal(plan.moveLegacySessionLink, 2);
    assert.equal(plan.keepUnresolvedSessionLink, 1);
    assert.equal(await attendance.countDocuments(), 7, 'Dry run writes nothing');

    const options = { expectedDatabase: db.databaseName, apply: true };
    const { changes } = await cleanDatabase(db, options);
    assert.deepEqual(changes.deleteAttendance, plan.deleteAttendance);
    assert.deepEqual(changes.dropCollections, { salaryhistories: 1, attendancephotos: 1, faceprofiles: 1, privacyrequests: 1 });
    assert.equal(changes.moveLegacySessionLink, 2);
    assert.equal(changes.clearRedundantSessionLink, 1);
    assert.equal(changes.clearSalaryFields, 1);
    assert.equal(changes.clearReviewFields, 2);
    assert.deepEqual(await attendance.find().sort({ _id: 1 }).toArray(), [
      { _id: 'invalid-link', faceSessionId: 'unknown-reference' },
      { _id: 'manual', method: 'manual', sessionId: currentSession },
      { _id: 'qr', method: 'qr', sessionId: legacySession, encryptedLocation: gps },
      { _id: 'unknown', sessionId: legacySession },
    ]);
    assert.deepEqual(await db.collection('sessions').findOne({ _id: lesson._id }), lesson);
    assert.equal(await db.collection('facesessions').countDocuments(), 2);
    assert.equal(await db.collection('facerates').countDocuments({ _id: 'auth:fixture' }), 1);
    assert.equal(await db.collection('users').countDocuments({ avatarUrl: 'data:image/webp;base64,fixture' }), 1);
    const collections = new Set((await db.listCollections().toArray()).map(item => item.name));
    for (const name of Object.keys(changes.dropCollections)) assert.equal(collections.has(name), false);

    const repeated = await cleanDatabase(db, options);
    assert.deepEqual(repeated.changes.deleteAttendance, { face: 0, photo: 0, legacyPhoto: 0 });
    assert.deepEqual(repeated.changes.dropCollections, {});
    assert.equal(repeated.changes.moveLegacySessionLink, 0);
    assert.equal(repeated.changes.clearRedundantSessionLink, 0);
    assert.equal(repeated.changes.clearReviewFields, 0);
    assert.equal(repeated.changes.clearSalaryFields, 0);
  } finally {
    await client.close();
    await server.stop();
  }
});
