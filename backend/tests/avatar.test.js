const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
const sharp = require('sharp');
const { MongoMemoryServer } = require('mongodb-memory-server');
const User = require('../models/User');
const { issueToken } = require('../middleware/auth');

test('student can upload and remove an avatar', { timeout: 120000 }, async () => {
  const db = await MongoMemoryServer.create();
  let server;
  try {
    await mongoose.connect(db.getUri());
    const student = await User.create({
      name: 'Avatar Student', username: 'avatarstudent', email: 'avatar@test.invalid', password: 'test', role: 'student',
    });
    const app = express();
    app.use('/api/user/avatar', require('../routes/avatarRoutes'));
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.on('listening', resolve));
    const api = 'http://127.0.0.1:' + server.address().port + '/api/user/avatar';
    const headers = { Authorization: 'Bearer ' + issueToken(student) };
    const bytes = await sharp({ create: { width: 1280, height: 720, channels: 3, background: '#7766aa' } }).jpeg().toBuffer();
    const body = new FormData();
    body.append('avatar', new Blob([bytes], { type: 'image/jpeg' }), 'avatar.jpg');
    const uploaded = await fetch(api, { method: 'POST', headers, body });
    assert.equal(uploaded.status, 200);
    assert.match((await uploaded.json()).avatarUrl, /^data:image\/webp;base64,/);
    const removed = await fetch(api, { method: 'DELETE', headers });
    assert.equal(removed.status, 200);
    assert.equal((await removed.json()).avatarUrl, null);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    await db.stop();
  }
});
