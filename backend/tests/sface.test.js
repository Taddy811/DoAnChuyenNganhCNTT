const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');
const sharp = require('sharp');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { issueToken } = require('../middleware/auth');
const { seal, unseal, schoolDate } = require('../utils/dataSecurity');
const User = require('../models/User');
const Class = require('../models/Class');
const Session = require('../models/Session');
const Attendance = require('../models/Attendance');
const Profile = require('../models/SFaceProfile');
const vision = require('../services/faceVerification');

const vector = index => Array.from({ length: 128 }, (_, i) => Number(index === i));
const pair = (index, tilt) => [{ vector: vector(index), tilt: 0 }, { vector: vector(index), tilt }];
test('pose direction and both SFace matches are required', () => {
  assert.deepEqual(vision.verifyPair(pair(0, 22), 'left'), vector(0));
  assert.deepEqual(vision.verifyPair(pair(0, -22), 'right'), vector(0));
  for (const frames of [pair(0, -22), pair(0, 0), [pair(0, 22)[0], pair(1, 22)[1]]]) {
    assert.throws(() => vision.verifyPair(frames, 'left'), e => e.status === 422);
  }
});
test('malformed image never reaches OpenCV', async () => {
  await assert.rejects(vision.extract([Buffer.from('invalid')]), e => e.status === 400);
});

test('SFace enrollment, one-use challenge, scoped sessions, encrypted GPS, duplicate prevention and admin reset', { timeout: 120000 }, async t => {
  process.env.DATA_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  const db = await MongoMemoryServer.create();
  let server;
  try {
    await mongoose.connect(db.getUri(), { serverSelectionTimeoutMS: 4000 });
    const app = express();
    app.use(express.json());
    app.use('/face', require('../routes/faceRoutes'));
    app.use('/auth', require('../routes/authRoutes'));
    app.use('/attendance', require('../routes/attendanceRoutes'));
    app.use('/student', require('../routes/studentRoutes'));
    app.use('/instructor', require('../routes/instructorRoutes'));
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const make = (name, role = 'student') => User.create({ name, username: name, email: name + '@test.invalid', password: 'test-only', role });
    const [student, outsider, teacher, admin] = await Promise.all([make('student'), make('other'), make('teacher', 'instructor'), make('admin', 'admin')]);
    const wrongTeacher = await make('other-teacher', 'instructor');
    const classmate = await make('classmate');
    const cls = await Class.create({ name: 'ClassA', students: [String(student._id), classmate.id], major: 'IT', subject: 'Lab', instructor: teacher.name });
    function call(user, url, method = 'GET', body) {
      const headers = { Authorization: 'Bearer ' + issueToken(user) };
      if (body && !(body instanceof FormData)) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
      return fetch(base + url, { method, headers, body });
    }
    assert.deepEqual(await (await call(student, '/face/sessions')).json(), []);
    const opened = await call(teacher, '/instructor/start', 'POST', { classId: cls.id, instructorId: teacher.id });
    assert.equal(opened.status, 201);
    const session = await Session.findById((await opened.json())._id);
    let tilt, identity = 0;
    const enrollmentNonces = new Set();
    const samples = Object.fromEntries(await Promise.all(['front', 'tilt'].map(async (name, index) => [
      name,
      await sharp({ create: { width: 64, height: 48, channels: 3, background: index ? '#1874cd' : '#cd7418' } }).jpeg().toBuffer(),
    ])));
    // Only the model inference is simulated. Pose/match, HTTP, authentication and MongoDB are real.
    t.mock.method(vision, 'requireModels', () => {});
    t.mock.method(vision, 'extract', async images => pair(identity, tilt).slice(0, images.length));
    async function begin(attend, sessionId = session.id) {
      const res = await call(student, '/face/challenge', 'POST', attend ? { sessionId } : {});
      assert.equal(res.status, 200);
      const { direction, nonce } = await res.json();
      tilt = direction === 'left' ? 22 : -22;
      if (!attend) enrollmentNonces.add(nonce);
      return nonce;
    }
    let longitude = 106;
    function capture(nonce, user = student, validGPS = true, accuracy = 10, consentToStore = true) {
      const form = new FormData();
      const images = enrollmentNonces.has(nonce) ? ['front', 'tilt'] : ['front'];
      for (const name of images) form.append(name, new Blob([samples[name]], { type: 'image/jpeg' }), name + '.jpg');
      form.append('consent', 'yes');
      form.append('nonce', nonce);
      if (images.length === 2 && consentToStore) form.append('enrollmentPhotoConsent', 'yes');
      form.append('location', JSON.stringify({ latitude: 11, longitude, accuracy, timestamp: validGPS ? Date.now() : 0 }));
      return call(user, '/face/capture', 'POST', form);
    }
    assert.deepEqual(await (await call(outsider, '/face/sessions')).json(), []);
    assert.equal((await (await call(student, '/face/sessions')).json())[0].id, session.id);
    assert.equal((await call(teacher, '/face/profile')).status, 403);
    assert.equal((await call(student, '/face/challenge', 'POST', { sessionId: session.id })).status, 409);
    assert.equal((await capture(await begin(false), student, true, 10, false)).status, 400);
    assert.equal(await Profile.exists({ _id: student._id }), null);
    const enrollment = await begin(false);
    assert.equal((await capture(enrollment, outsider)).status, 409);
    assert.equal((await capture(enrollment)).status, 201);
    assert.equal((await capture(enrollment)).status, 409);
    assert.equal((await call(student, '/face/challenge', 'POST', {})).status, 409);
    const profile = await Profile.findById(student.id).select('+descriptor');
    assert.deepEqual(JSON.parse(unseal(profile.descriptor, 'sface-v1:' + student.id)), vector(0));
    assert.deepEqual(await (await call(student, '/face/profile')).json(), { enrolled: true });
    const photoPath = id => '/face/profile/' + id + '/enrollment';
    const response = await call(admin, photoPath(student.id));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const registration = await response.json();
    const expectedPhotos = await Promise.all(Object.values(samples).map(async sample => (await vision.normalizeFrame(sample)).toString('base64')));
    assert.deepEqual(registration, { enrolled: true, enrolledAt: profile.createdAt.toISOString(), photos: expectedPhotos });
    const encrypted = await Profile.collection.findOne({ _id: student._id });
    assert.equal(encrypted.enrollmentPhotos.length, 2);
    assert(encrypted.enrollmentPhotos.every((photo, index) => photo.tag && photo.data !== expectedPhotos[index]));
    assert.deepEqual(await (await call(admin, photoPath(outsider.id))).json(), { enrolled: false, enrolledAt: null, photos: [] });
    assert.equal((await call(student, photoPath(student.id))).status, 403);
    assert.equal((await call(teacher, photoPath(student.id))).status, 403);
    assert.equal((await fetch(base + photoPath(student.id))).status, 401);
    const adminUsers = await (await call(admin, '/auth/users')).json();
    assert.equal(adminUsers.find(user => user._id === student.id).faceEnrolled, true);
    assert.equal(adminUsers.find(user => user._id === outsider.id).faceEnrolled, false);
    assert.doesNotMatch(JSON.stringify(adminUsers), /enrollmentPhotos|descriptor|enrolledAt/);
    const teacherUsers = await (await call(teacher, '/auth/users')).json();
    assert.equal(teacherUsers.some(user => Object.hasOwn(user, 'faceEnrolled')), false);
    identity = 1;
    assert.equal((await capture(await begin(true))).status, 422);
    identity = 0;
    assert.equal((await capture(await begin(true), student, false)).status, 400);
    for (const accuracy of [10.1, 94]) {
      const inaccurate = await capture(await begin(true), student, true, accuracy);
      assert.equal(inaccurate.status, 400);
      assert.match((await inaccurate.json()).message, /10 m/);
    }
    assert.equal(await Attendance.countDocuments(), 0);
    // Allow the remaining independent scenarios to run within the same test clock window.
    await require('../models/RateLimit').deleteMany({ _id: /^auth:sface:/ });
    const nonce = await begin(true);
    const simultaneous = await Promise.all([capture(nonce), capture(nonce)]);
    assert.deepEqual(simultaneous.map(result => result.status).sort(), [200, 409]);
    assert.equal((await simultaneous.find(result => result.ok).json()).className, cls.name);
    const challengeAgain = user => call(user, '/face/challenge', 'POST', { sessionId: session.id });
    assert.equal((await challengeAgain(student)).status, 409);
    const row = await Attendance.findOne();
    assert.equal(row.method, 'sface');
    assert.equal(row.date, schoolDate());
    for (const viewer of [teacher, student]) {
      const details = await (await call(viewer, '/attendance/' + row.id + '/details')).json();
      assert.equal(details.location.latitude, 11);
      assert.equal(details.location.accuracy, 10);
      assert(details.location.capturedAt);
      assert.equal(details.recordedAt, row.recordedAt.toISOString());
      assert.equal(details.method, 'sface');
      assert.equal(details.className, cls.name);
    }
    const qr = await (await call(teacher, '/instructor/qr/' + session.id)).json();
    const qrBody = () => ({
      token: qr.qrToken, locationConsent: true,
      location: { latitude: 11, longitude: 106, accuracy: 8, timestamp: Date.now() },
    });
    const scanQR = () => call(student, '/student/scan-qr', 'POST', qrBody());
    assert.equal((await scanQR()).status, 409, 'Face then QR');
    const otherClass = await Class.create({ name: 'ClassB', students: [student.id], major: 'IT', subject: 'Lab', instructor: teacher.name });
    const otherSession = await Session.create({ classId: otherClass._id, instructorId: teacher._id, startTime: new Date(), source: 'qr' });
    await require('../services/attendanceSessions').syncSession(otherSession);
    const otherQr = await (await call(teacher, '/instructor/qr/' + otherSession.id)).json();
    assert.equal((await call(student, '/student/scan-qr', 'POST', { ...qrBody(), token: otherQr.qrToken })).status, 200);
    const duplicate = await call(student, '/face/challenge', 'POST', { sessionId: otherSession.id });
    assert.equal(duplicate.status, 409, 'QR then face');
    const { record } = require('../services/attendanceEvidence');
    await assert.rejects(record(cls, row.date, student, { latitude: 11, longitude: 106 }), e => e.code === 11000);
    assert.equal(await Attendance.countDocuments(), 2);
    await Profile.create({
      _id: classmate._id,
      descriptor: seal(Buffer.from(JSON.stringify(vector(0))), 'sface-v1:' + classmate.id),
      consentVersion: 'sface-v1',
    });
    const legacyEnrollment = await (await call(admin, photoPath(classmate.id))).json();
    assert.equal(legacyEnrollment.enrolled, true);
    assert(legacyEnrollment.enrolledAt);
    assert.deepEqual(legacyEnrollment.photos, []);
    const legacy = await Attendance.collection.insertOne({
      classId: cls.id, className: cls.name, date: row.date, studentName: classmate.name,
      status: 'Có mặt', method: 'face', createdAt: new Date(),
    });
    const route = '/face/instructor/' + cls.id + '/rounds';
    const query = '?date=' + encodeURIComponent(row.date);
    const unlock = (user, id = row.id) => call(user, route + '/' + id + query, 'PUT');
    assert.equal((await unlock(wrongTeacher)).status, 403);
    assert.equal((await unlock(student)).status, 403);
    assert.equal((await unlock(teacher)).status, 200);
    assert.equal((await unlock(teacher)).status, 200);
    const teacherRows = (await (await call(teacher, route + query)).json()).rows;
    assert.equal(teacherRows.find(item => item.id === row.id).secondOpen, true);
    assert.equal(teacherRows.find(item => item.id === String(legacy.insertedId)).firstDone, true);
    assert.equal((await challengeAgain(classmate)).status, 409);
    const progress = async () => (await (await call(student, '/face/sessions')).json()).find(item => item.id === session.id);
    assert.equal((await progress()).secondOpen, true);
    identity = 1;
    assert.equal((await capture(await begin(true))).status, 422);
    identity = 0;
    assert.equal((await progress()).secondOpen, true);
    longitude = 106.25;
    const firstDevice = await begin(true);
    let entered, release;
    const inInference = new Promise(resolve => { entered = resolve; });
    const wait = new Promise(resolve => { release = resolve; });
    let paused = false;
    vision.extract.mock.mockImplementation(async images => {
      if (!paused) {
        paused = true;
        entered();
        await wait;
      }
      return pair(identity, tilt).slice(0, images.length);
    });
    const firstCapture = capture(firstDevice);
    const secondCapture = (async () => {
      await inInference;
      try { return await capture(await begin(true)); }
      finally { release(); }
    })();
    const parallel = await Promise.all([firstCapture, secondCapture]);
    assert.deepEqual(parallel.map(result => result.status).sort(), [200, 409]);
    assert.equal((await progress()).secondOpen, false);
    assert((await progress()).secondAt);
    assert.equal(await Attendance.countDocuments({ classId: cls.id, studentId: student._id }), 1);
    assert.equal((await unlock(teacher)).status, 409);
    assert.equal((await challengeAgain(student)).status, 409);
    for (const viewer of [teacher, student]) {
      const secondDetail = await (await call(viewer, '/attendance/' + row.id + '/details?round=2')).json();
      assert.equal(secondDetail.location.latitude, 11);
      assert.equal(secondDetail.location.longitude, 106.25);
      const firstDetail = await (await call(viewer, '/attendance/' + row.id + '/details')).json();
      assert.equal(firstDetail.location.longitude, 106);
      assert.equal(secondDetail.location.accuracy, 10);
      assert.equal(secondDetail.recordedAt, secondDetail.secondAt);
      const listing = await (await call(viewer, '/attendance')).json();
      assert.equal(listing.find(item => item._id === row.id).faceSecond.encryptedLocation, undefined);
    }
    const newClass = await Class.create({ name: 'ClassC', students: [student.id], major: 'IT', subject: 'Lab', instructor: teacher.name });
    const newLesson = await call(teacher, '/instructor/start', 'POST', { classId: newClass.id, instructorId: teacher.id });
    assert.equal(newLesson.status, 201);
    assert.equal((await capture(await begin(true, (await newLesson.json())._id))).status, 200);
    await Session.updateOne({ _id: session.id }, { status: 'completed' });
    assert.equal((await unlock(teacher, legacy.insertedId)).status, 409);
    assert.equal((await call(student, '/face/profile/' + student.id, 'DELETE')).status, 403);
    assert.equal((await call(admin, '/face/profile/' + student.id, 'DELETE')).status, 204);
    assert.deepEqual(await (await call(admin, photoPath(student.id))).json(), { enrolled: false, enrolledAt: null, photos: [] });
    assert.deepEqual(await (await call(student, '/face/profile')).json(), { enrolled: false });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    await db.stop();
  }
});
