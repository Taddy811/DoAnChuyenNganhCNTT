const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { Types } = require('mongoose');
const Attendance = require('../models/Attendance');
const { seal, unseal } = require('../utils/dataSecurity');
const details = require('../controllers/attendanceDetailController');
const vietnamPlaces = require('../services/vietnamPlaces');

test('authorized history resolves older GPS after display, preserves encrypted evidence and skips lookups for missing or expired locations', async t => {
  const oldUrl = process.env.GEOCODING_REVERSE_URL;
  const oldKey = process.env.DATA_ENCRYPTION_KEY;
  const oldGoogleKey = process.env.GOOGLE_MAPS_GEOCODING_API_KEY;
  delete process.env.GOOGLE_MAPS_GEOCODING_API_KEY;
  process.env.GEOCODING_REVERSE_URL = 'https://geo.test.invalid/reverse';
  process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString('hex');
  t.after(() => {
    for (const [key, old] of [['GEOCODING_REVERSE_URL', oldUrl], ['DATA_ENCRYPTION_KEY', oldKey], ['GOOGLE_MAPS_GEOCODING_API_KEY', oldGoogleKey]]) {
      if (old === undefined) delete process.env[key]; else process.env[key] = old;
    }
  });
  const studentId = new Types.ObjectId();
  const location = { latitude: 15, longitude: 105, accuracy: 94, capturedAt: '2026-01-01T10:00:00Z' };
  const row = { _id: new Types.ObjectId(), studentId, method: 'sface', encryptedLocation: seal(Buffer.from(JSON.stringify({ ...location, address: 'Địa danh cũ' })), studentId), locationExpiresAt: new Date(Date.now() + 60000) };
  t.mock.method(Attendance, 'findById', () => ({ select: async () => row }));
  let unavailable = true;
  const lookup = t.mock.method(global, 'fetch', async url => {
    if (url.hostname === 'maps.googleapis.com') {
      assert.equal(url.searchParams.get('latlng'), '15,105');
      assert.equal(url.searchParams.get('language'), 'vi');
      assert.equal(url.searchParams.get('key'), 'test-key');
      return { ok: true, json: async () => ({ status: 'OK', results: [
        { formatted_address: 'Kết quả ở xa', types: ['street_address'], geometry: { location: { lat: 15, lng: 105.01 } } },
        { formatted_address: '12 Đường mẫu', types: ['street_address'], geometry: { location: { lat: 15, lng: 105 } } },
      ] }) };
    }
    assert.equal(url.searchParams.get('lat'), '15');
    assert.equal(url.searchParams.get('lon'), '105');
    if (unavailable) throw new Error('offline');
    return { ok: true, json: async () => ({ lat: '15', lon: '105', address: { road: 'Đường mẫu' } }) };
  });
  const update = t.mock.method(Attendance, 'updateOne', async (filter, change, options) => {
    assert.equal(filter['encryptedLocation.tag'], row.encryptedLocation.tag);
    assert.equal(options.timestamps, false);
    assert(filter.locationExpiresAt.$gt instanceof Date);
    row.encryptedLocation = change.$set.encryptedLocation;
    return { matchedCount: 1 };
  });
  async function read(query, id = studentId) {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
    await details({ params: { id: String(row._id) }, query, user: { role: 'student', _id: id } }, res);
    return res;
  }
  assert.deepEqual((await read({})).data.location, location);
  assert.equal((await read({ resolveAddress: '1' }, new Types.ObjectId())).code, 403);
  assert.equal(lookup.mock.callCount(), 0);
  delete process.env.GEOCODING_REVERSE_URL;
  const nearbyPlace = { name: 'Địa danh mẫu, Việt Nam', distanceMeters: 1048 };
  const originalEvidence = row.encryptedLocation;
  const localLookup = t.mock.method(vietnamPlaces, 'nearbyVietnamPlace', async point => {
    assert.deepEqual(point, location);
    return nearbyPlace;
  });
  const unconfigured = await read({ resolveAddress: '1' });
  assert.equal(unconfigured.data.addressLookupEnabled, false);
  assert.deepEqual(unconfigured.data.location, { ...location, nearbyPlace });
  assert.equal(row.encryptedLocation, originalEvidence);
  assert.equal(localLookup.mock.callCount(), 1);
  localLookup.mock.mockImplementation(async () => null);
  assert.equal(lookup.mock.callCount(), 0);
  process.env.GEOCODING_REVERSE_URL = 'https://geo.test.invalid/reverse';
  assert.equal((await read({})).data.addressLookupEnabled, true);
  assert.deepEqual((await read({ resolveAddress: '1' })).data.location, location);
  unavailable = false;
  assert.equal((await read({ resolveAddress: '1' })).data.location.address, 'Đường mẫu');
  const stored = JSON.parse(unseal(row.encryptedLocation, studentId));
  for (const [key, value] of Object.entries(location)) assert.equal(stored[key], value);
  assert.equal((await read({ resolveAddress: '1' })).data.location.address, 'Đường mẫu');
  delete process.env.GEOCODING_REVERSE_URL;
  process.env.GOOGLE_MAPS_GEOCODING_API_KEY = 'test-key';
  row.encryptedLocation = seal(Buffer.from(JSON.stringify(location)), studentId);
  const fromGoogle = await read({ resolveAddress: '1' });
  assert.equal(fromGoogle.data.addressLookupEnabled, true);
  assert.deepEqual(fromGoogle.data.location, { ...location, address: '12 Đường mẫu', addressSource: 'google' });
  assert.deepEqual(JSON.parse(unseal(row.encryptedLocation, studentId)), location);
  row.locationExpiresAt = new Date(0);
  assert.equal((await read({ resolveAddress: '1' })).data.location, null);
  row.encryptedLocation = undefined;
  assert.equal((await read({ resolveAddress: '1' })).data.location, null);
  assert.equal(lookup.mock.callCount(), 3);
  assert.equal(update.mock.callCount(), 1);
});
