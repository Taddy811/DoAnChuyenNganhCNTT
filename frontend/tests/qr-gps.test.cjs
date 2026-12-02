/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../lib/api.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function fixture(secure = true, supported = true) {
  let success, error, timeout;
  const cleared = [];
  const geolocation = {
    watchPosition(onSuccess, onError, options) {
      assert.equal(options.enableHighAccuracy, true);
      assert.equal(options.maximumAge, 0);
      assert.equal(options.timeout, 30000);
      success = onSuccess;
      error = onError;
      return 0;
    },
    clearWatch(id) { cleared.push(id); },
  };
  const sandbox = {
    exports: {}, window: { isSecureContext: secure }, navigator: { geolocation: supported ? geolocation : undefined },
    setTimeout(fn, ms) { assert.equal(ms, 30000); timeout = fn; return 1; },
    clearTimeout() { timeout = undefined; },
  };
  vm.runInNewContext(compiled, sandbox, { filename: 'lib/api.ts' });
  return {
    acquire: sandbox.exports.deviceLocation,
    measure: (accuracy, timestamp = Date.now()) => success({ coords: { latitude: 10.8, longitude: 106.7, accuracy }, timestamp }),
    deny: () => error({ code: 1 }), timeOut: () => timeout(), cleared,
  };
}

test('94 → 24 → 8 m: show improvements, send only the accepted point and clear the watch', async () => {
  const gps = fixture();
  const progress = [];
  const sent = [];
  const pending = gps.acquire({ onProgress: message => progress.push(message) }).then(point => sent.push(point));
  gps.measure(94);
  gps.measure(24);
  await Promise.resolve();
  assert.equal(sent.length, 0);
  const timestamp = Date.now();
  gps.measure(8, timestamp);
  gps.measure(5);
  await pending;
  assert.equal(sent.length, 1);
  assert.equal(sent[0].accuracy, 8);
  assert.equal(sent[0].timestamp, timestamp);
  assert.match(progress.join(' '), /±94 m.*±24 m.*±8 m/);
  assert.deepEqual(gps.cleared, [0]);
});

test('10 m inclusive; 10.1 m and 94 m expire with the actual best value; retry starts fresh', async () => {
  const gps = fixture();
  for (const accuracy of [10.1, 94]) {
    const pending = gps.acquire();
    gps.measure(accuracy);
    gps.timeOut();
    await assert.rejects(pending, { message: new RegExp(String(accuracy).replace('.', ',') + ' m') });
  }
  const last = gps.acquire();
  gps.measure(10);
  assert.equal((await last).accuracy, 10);
  assert.deepEqual(gps.cleared, [0, 0, 0]);
});

test('stale, future and invalid fixes are ignored; cancelling and denying permission clear the watch', async () => {
  const gps = fixture();
  const controller = new AbortController();
  const pending = gps.acquire({ signal: controller.signal });
  gps.measure(3, Date.now() - 10000);
  gps.measure(3, Date.now() + 60000);
  gps.measure(0);
  gps.measure(NaN);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  const denied = gps.acquire();
  gps.deny();
  await assert.rejects(denied, /từ chối quyền vị trí/);
  assert.deepEqual(gps.cleared, [0, 0]);
});

test('HTTPS and geolocation support are required', async () => {
  await assert.rejects(fixture(false).acquire(), /HTTPS/);
  await assert.rejects(fixture(true, false).acquire(), /không hỗ trợ/);
});
