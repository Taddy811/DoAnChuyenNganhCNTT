const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('crypto');
const { gps, evidence } = require('../services/attendanceEvidence');
const { unseal } = require('../utils/dataSecurity');
const { reverseGeocode } = require('../services/reverseGeocode');
const point = () => ({ latitude: 10.8, longitude: 106.7, accuracy: 10, timestamp: Date.now() });

test('server rejects missing, invalid or old GPS before creating evidence', () => {
  for (const invalid of [null, undefined, {}, { ...point(), latitude: 91 }, { ...point(), longitude: Infinity },
    { ...point(), accuracy: 0 }, { ...point(), accuracy: '12' }, { ...point(), accuracy: 10.1 }, { ...point(), accuracy: 94 }, { ...point(), timestamp: Date.now() - 60000 },
    { ...point(), timestamp: Date.now() + 60000 }]) assert.throws(() => gps(invalid), error => error.status === 400);
  const sent = point();
  assert.deepEqual(gps(sent), { latitude: sent.latitude, longitude: sent.longitude, accuracy: sent.accuracy, capturedAt: new Date(sent.timestamp) });
});

test('GPS evidence retains coordinates, accuracy, address and capture time under authenticated encryption', () => {
  process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString('hex');
  const sent = { ...gps(point()), address: 'Test fixture address' };
  const stored = evidence({ _id: 'test-student' }, sent);
  assert.equal(stored.method, 'qr');
  assert(stored.recordedAt instanceof Date);
  assert.equal(JSON.parse(unseal(stored.encryptedLocation, 'test-student')).address, sent.address);
  assert.equal(JSON.parse(unseal(stored.encryptedLocation, 'test-student')).accuracy, sent.accuracy);
  assert.throws(() => unseal(stored.encryptedLocation, 'other-student'));
});

test('reverse geocoder uses supplied GPS; unavailable services never manufacture an address', async () => {
  const oldUrl = process.env.GEOCODING_REVERSE_URL;
  const oldFetch = global.fetch;
  try {
    delete process.env.GEOCODING_REVERSE_URL;
    assert.equal(await reverseGeocode(point()), null);
    process.env.GEOCODING_REVERSE_URL = 'https://geocoder.test.invalid/reverse';
    global.fetch = async (url, options) => {
      assert.equal(url.searchParams.get('lat'), '10.8');
      assert.equal(url.searchParams.get('lon'), '106.7');
      assert(options.signal);
      return { ok: true, json: async () => ({ lat: '10.8', lon: '106.7', address: { road: '  Test fixture address  ' } }) };
    };
    assert.equal(await reverseGeocode(point()), 'Test fixture address');
    for (const result of [
      { ok: false },
      { ok: true, json: async () => ({ display_name: 'Địa danh gần nhất' }) },
      { ok: true, json: async () => ({ lat: '10.8', lon: '106.709', address: { road: 'Đường cách khoảng 1 km' } }) },
    ]) {
      global.fetch = async () => result;
      assert.equal(await reverseGeocode(point()), null);
    }
    global.fetch = async () => { throw new Error('timeout'); };
    assert.equal(await reverseGeocode(point()), null);
  } finally {
    global.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.GEOCODING_REVERSE_URL;
    else process.env.GEOCODING_REVERSE_URL = oldUrl;
  }
});
