const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
const { randomBytes } = require('crypto');
const { MongoMemoryServer } = require('mongodb-memory-server');
const User = require('../models/User');
const Class = require('../models/Class');
const Attendance = require('../models/Attendance');
const { issueToken } = require('../middleware/auth');
const { unseal } = require('../utils/dataSecurity');

// All points/addresses are test fixtures; this verifies HTTP + MongoDB, not device GPS.
test('QR GPS: persisted evidence, invalid/missing/stale GPS, history authorization and immutable location', { timeout: 120000 }, async () => {
  process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString('hex');
  const db = await MongoMemoryServer.create();
  const previousGeocoder = process.env.GEOCODING_REVERSE_URL;
  let server, geoServer;
  try {
    await mongoose.connect(db.getUri());
    await Attendance.init();
    const make = (name, role = 'student') => User.create({ name, username: name.toLowerCase(), email: name + '@test.invalid', password: 'test-only', role });
    const [student, second, outsider, teacher, unrelated] = await Promise.all([
      make('QRStudent'), make('SecondQR'), make('OutsiderQR'), make('QRTeacher', 'instructor'), make('OtherQRTeacher', 'instructor'),
    ]);
    const cls = await Class.create({ name: 'QR GPS test', subject: 'Web', major: 'IT', instructor: teacher.name, students: [String(student._id), String(second._id)] });
    const geoQueries = [];
    const geo = express();
    geo.get('/reverse', (req, res) => { geoQueries.push(req.query); res.json({ lat: req.query.lat, lon: req.query.lon, address: { road: 'Test fixture address' } }); });
    geoServer = geo.listen(0, '127.0.0.1');
    await new Promise(resolve => geoServer.on('listening', resolve));
    process.env.GEOCODING_REVERSE_URL = `http://127.0.0.1:${geoServer.address().port}/reverse`;

    const app = express();
    app.use(express.json());
    app.use('/api/instructor', require('../routes/instructorRoutes'));
    app.use('/api/student', require('../routes/studentRoutes'));
    app.use('/api/attendance', require('../routes/attendanceRoutes'));
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.on('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const call = (path, user, body, method = body ? 'POST' : 'GET') => fetch(base + path, {
      method, headers: { ...(user ? { Authorization: 'Bearer ' + issueToken(user) } : {}), 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const opened = await call('/api/instructor/start', teacher, { classId: cls._id, instructorId: teacher._id });
    assert.equal(opened.status, 201);
    const session = await opened.json();
    const qr = await call('/api/instructor/qr/' + session._id, teacher);
    assert.equal(qr.status, 200);
    const { qrToken } = await qr.json();
    const point = () => ({ latitude: 10.812345, longitude: 106.712345, accuracy: 10, timestamp: Date.now() });
    const payload = () => ({ token: qrToken, locationConsent: true, location: point() });
    const invalidPoints = [undefined, null, {}, { ...point(), latitude: 91 }, { ...point(), longitude: -181 },
      { ...point(), latitude: '10.8' }, { ...point(), accuracy: 0 }, { ...point(), accuracy: -1 },
      { ...point(), accuracy: '12' }, { ...point(), accuracy: 10.1 }, { ...point(), accuracy: 94 }, { ...point(), timestamp: Date.now() - 60000 },
      { ...point(), timestamp: Date.now() + 60000 }, { ...point(), timestamp: undefined }];
    for (const location of invalidPoints) {
      assert.equal((await call('/api/student/scan-qr', student, { ...payload(), location })).status, 400);
      assert.equal(await Attendance.countDocuments(), 0, 'Invalid GPS cannot create attendance');
    }
    assert.equal((await call('/api/student/scan-qr', student, { ...payload(), locationConsent: false })).status, 400);
    assert.equal((await call('/api/student/scan-qr', outsider, payload())).status, 403);
    assert.equal((await call('/api/student/scan-qr', teacher, payload())).status, 403);
    assert.equal((await call('/api/student/scan-qr', null, payload())).status, 401);

    const sent = payload();
    const before = Date.now();
    assert.equal((await call('/api/student/scan-qr', student, sent)).status, 200);
    const row = await Attendance.findOne({ studentId: student._id }).select('+encryptedLocation');
    const stored = JSON.parse(unseal(row.encryptedLocation, student._id).toString());
    assert.equal(row.method, 'qr');
    assert(row.recordedAt.getTime() >= before && row.recordedAt.getTime() <= Date.now());
    for (const key of ['latitude', 'longitude', 'accuracy']) assert.equal(stored[key], sent.location[key]);
    assert.equal(stored.capturedAt, new Date(sent.location.timestamp).toISOString());
    assert.equal(stored.address, 'Test fixture address');
    assert.equal(geoQueries[0].lat, String(sent.location.latitude));
    assert.equal(geoQueries[0].lon, String(sent.location.longitude));
    const path = `/api/attendance/${row._id}/details`;
    const details = [];
    for (const user of [student, teacher]) {
      const response = await call(path, user);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('cache-control'), /no-store/);
      details.push(await response.json());
    }
    assert.deepEqual(details[0], details[1]);
    assert.deepEqual(details[0].location, stored);
    assert.equal(details[0].recordedAt, row.recordedAt.toISOString());
    assert.equal(details[0].method, 'qr');
    for (const user of [outsider, unrelated]) assert.equal((await call(path, user)).status, 403);
    assert.equal((await call(path, null)).status, 401);
    assert.equal((await call('/api/attendance/invalid/details', teacher)).status, 400);

    // Renaming the account cannot hide historical records or change ownership.
    await User.updateOne({ _id: student._id }, { $set: { name: 'RenamedQRStudent' } });
    const listed = await (await call('/api/attendance', student)).json();
    assert.equal(listed.length, 1);
    assert.equal(listed[0].encryptedLocation, undefined);
    assert.equal((await call(path, student)).status, 200);
    assert.equal((await call('/api/student/scan-qr', student, payload())).status, 409);
    assert.equal((await call('/api/attendance', student, { records: [], location: point() })).status, 403);
    assert.equal((await call(path, student, { location: point() }, 'PUT')).status, 404);
    assert.deepEqual((await (await call(path, student)).json()).location, stored);

    // A missing geocoder retains the real supplied GPS without inventing an address.
    delete process.env.GEOCODING_REVERSE_URL;
    const secondPayload = { ...payload(), location: { ...point(), latitude: 11.123456, longitude: 107.123456 } };
    assert.equal((await call('/api/student/scan-qr', second, secondPayload)).status, 200);
    const secondRow = await Attendance.findOne({ studentId: second._id });
    const secondDetail = await (await call(`/api/attendance/${secondRow._id}/details`, teacher)).json();
    assert.equal(secondDetail.location.latitude, secondPayload.location.latitude);
    assert.equal(secondDetail.location.address, undefined);

    const legacy = await Attendance.create({ classId: String(cls._id), className: cls.name, date: '01/01/2020', studentId: student._id, studentName: student.name, status: 'Có mặt', method: 'manual' });
    const legacyDetail = await (await call(`/api/attendance/${legacy._id}/details`, student)).json();
    assert.equal(legacyDetail.location, null);
    assert.equal(legacyDetail.recordedAt, null);
    assert.equal(legacyDetail.method, 'manual');

    await Attendance.updateOne({ _id: row._id }, { $set: { locationExpiresAt: new Date(Date.now() - 1000) } });
    assert.equal((await (await call(path, student)).json()).location, null);
    await require('../services/attendanceRetention').cleanup();
    const expired = await Attendance.findById(row._id).select('+encryptedLocation');
    assert.equal(expired.encryptedLocation, undefined);
    await Class.updateOne({ _id: cls._id }, { $set: { instructor: unrelated.name } });
    assert.equal((await call(path, teacher)).status, 403);
    assert.equal((await call(path, unrelated)).status, 200);
    assert.equal((await (await call('/api/attendance', teacher)).json()).length, 0);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (geoServer) await new Promise(resolve => geoServer.close(resolve));
    await mongoose.disconnect();
    await db.stop();
    if (previousGeocoder === undefined) delete process.env.GEOCODING_REVERSE_URL;
    else process.env.GEOCODING_REVERSE_URL = previousGeocoder;
  }
});
