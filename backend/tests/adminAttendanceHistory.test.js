const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Attendance = require('../models/Attendance');
const AttendanceSession = require('../models/AttendanceSession');
const Class = require('../models/Class');
const Session = require('../models/Session');
const User = require('../models/User');
const { issueToken } = require('../middleware/auth');

test('Admin attendance history isolates classes and lessons and projects only display fields', { timeout: 90000 }, async () => {
  const db = await MongoMemoryServer.create();
  let server;
  try {
    await mongoose.connect(db.getUri());
    const user = (name, username, role) => User.create({
      name, username, role, email: username + '@test.invalid', password: 'test-password',
    });
    const [admin, teacher, student] = await Promise.all([
      user('Admin', 'admin', 'admin'), user('Giảng viên', 'teacher', 'instructor'), user('Sinh viên A', '00123', 'student'),
      user('Trùng tên', '00301', 'student'), user('Trùng tên', '00302', 'student'),
    ]);
    const [a, b] = await Class.create([
      { name: 'Lớp A', subject: 'A', major: 'CNTT', instructor: teacher.name, students: ['Chỉ có trong danh sách lớp'] },
      { name: 'Lớp B', subject: 'B', major: 'CNTT', instructor: teacher.name },
    ]);
    const at = value => new Date(value + 'Z');
    const date = '09/01/2026';
    const [early, later, other] = await Session.create([
      { classId: a._id, date, startTime: at('2026-01-08T17:30:00'), endTime: at('2026-01-08T19:30:00') },
      { classId: a._id, date, startTime: at('2026-01-09T04:00:00'), endTime: at('2026-01-09T06:00:00') },
      { classId: b._id, date, startTime: at('2026-01-09T04:00:00') },
      { classId: a._id, date, startTime: at('2026-01-09T17:00:00') },
    ]);
    const reusedWindow = await AttendanceSession.create({
      classId: a._id, instructorId: teacher._id, date, sourceSessionId: later._id, expiresAt: at('2026-01-09T06:00:00'),
    });
    const row = (cls, studentName, extra = {}) => ({
      classId: String(cls._id), className: cls.name, date, studentName, ...extra,
    });
    const firstAt = at('2026-01-08T17:45:00');
    const secondAt = at('2026-01-08T18:00:00');
    await Attendance.collection.insertMany([
      row(a, student.name, {
        studentId: student._id, status: 'Có mặt', method: 'sface', lessonSessionId: early._id, recordedAt: firstAt,
        faceSecondSessionId: early._id, faceSecond: { recordedAt: secondAt, encryptedLocation: { data: 'PRIVATE' } },
        encryptedLocation: { data: 'PRIVATE' }, photoSubmissionId: student._id, latitude: 10, longitude: 106,
      }),
      row(a, 'QR cũ', { status: 'Muộn', method: 'qr', faceSessionId: reusedWindow._id, recordedAt: firstAt }),
      row(a, 'Giảng viên đã xác nhận', { status: 'Vắng', method: 'manual', lessonSessionId: later._id }),
      row(a, 'Trùng tên', { date: '9/1/2026' }),
      row(b, 'Sinh viên lớp B', { status: 'Có mặt', method: 'qr', lessonSessionId: other._id, recordedAt: at('2026-01-09T04:15:00') }),
      row(a, 'Khác ngày', { date: '10/01/2026', status: 'Có mặt' }),
    ]);

    const app = express();
    app.use('/api/attendance', require('../routes/attendanceRoutes'));
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}/api/attendance/admin/history`;
    const request = (classId, dateInput, user) => fetch(`${base}?${new URLSearchParams({ classId, date: dateInput })}`, {
      headers: user ? { Authorization: `Bearer ${issueToken(user)}` } : {},
    });

    for (const [caller, status] of [[admin, 200], [teacher, 403], [student, 403], [null, 401]]) {
      const response = await request(a._id, '2026-01-09', caller);
      assert.equal(response.status, status);
      await response.text();
    }
    assert.equal((await request(a._id, '2026-02-30', admin)).status, 400);
    assert.equal((await request(a._id, '2026-01-09&classId=bad', admin)).status, 400);

    const result = await (await request(a._id, '2026-01-09', admin)).json();
    assert.deepEqual(result.sessions.map(group => group.id), [String(early._id), String(later._id)]);
    assert.deepEqual(result.sessions.map(group => group.presentCount), [2, 0]);
    const face = result.sessions[0].rows.find(item => item.method === 'face');
    assert.deepEqual(Object.keys(face).sort(), ['id', 'method', 'recordedAt', 'secondAt', 'status', 'studentCode', 'studentName']);
    assert.equal(face.studentCode, '00123');
    assert.equal(face.recordedAt, firstAt.toISOString());
    assert.equal(face.secondAt, secondAt.toISOString());
    assert.deepEqual(result.sessions[0].rows.map(item => item.method).sort(), ['face', 'qr']);
    assert.deepEqual(result.sessions[1].rows.map(item => [item.status, item.method]), [['Vắng', 'manual']]);
    assert.equal(result.unassigned.rows.length, 1);
    const { id, ...legacy } = result.unassigned.rows[0];
    assert.ok(id);
    assert.deepEqual(legacy, { studentName: 'Trùng tên', studentCode: null, status: null, method: null, recordedAt: null, secondAt: null });
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE|photoSubmission|longitude|latitude|Chỉ có trong danh sách lớp/);

    const otherClass = await (await request(b._id, '2026-01-09', admin)).json();
    assert.deepEqual(otherClass.sessions.map(group => group.rows.map(item => item.studentName)), [['Sinh viên lớp B']]);
    assert.deepEqual(await (await request(b._id, '2026-01-08', admin)).json(), { sessions: [], unassigned: null });
    const emptyLesson = await (await request(a._id, '2026-01-10', admin)).json();
    assert.equal(emptyLesson.sessions.length, 1);
    assert.deepEqual(emptyLesson.sessions[0].rows.map(item => item.studentName), ['Khác ngày']);
    await Attendance.deleteOne({ studentName: 'Khác ngày' });
    const noRecords = await (await request(a._id, '2026-01-10', admin)).json();
    assert.deepEqual(noRecords.sessions[0].rows, []);
    assert.equal(noRecords.sessions[0].presentCount, 0);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    await db.stop();
  }
});
