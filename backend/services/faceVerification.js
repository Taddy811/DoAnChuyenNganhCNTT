const path = require('node:path');
const fs = require('node:fs');
const { execFile } = require('node:child_process');
const sharp = require('sharp');
const { fail } = require('../utils/dataSecurity');

const root = path.resolve(__dirname, '..');
const localPython = path.join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const unavailable = () => fail('OpenCV chưa sẵn sàng. Hãy dùng QR hoặc liên hệ quản trị viên.', 503);
const messages = {
  invalid: 'Ảnh không hợp lệ. Hãy chụp lại.',
  missing: 'Chưa thấy khuôn mặt. Hãy nhìn vào camera ở nơi đủ sáng.',
  multiple: 'Trong khung hình chỉ được có một người.',
  small: 'Hãy đưa khuôn mặt gần camera hơn.',
};
let running = 0;

function requireModels() {
  const files = ['face_detection_yunet_2023mar.onnx', 'face_recognition_sface_2021dec.onnx'];
  if (!files.every(file => fs.existsSync(path.join(root, 'vision', 'models', file)))) throw unavailable();
}

async function normalizeFrame(image) {
  try {
    const input = sharp(image, { limitInputPixels: 2000000 });
    if ((await input.metadata()).format !== 'jpeg') throw Error();
    return await input.rotate().resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true }).jpeg().toBuffer();
  } catch { throw fail(messages.invalid); }
}

async function extract(images) {
  if (running >= 2) throw fail('Máy chủ đang xử lý lượt khác. Vui lòng thử lại.', 429);
  running++;
  try {
    const frames = [];
    for (const image of images) {
      frames.push((await normalizeFrame(image)).toString('base64'));
    }
    const python = process.env.FACE_PYTHON || (fs.existsSync(localPython) ? localPython : 'python');
    const stdout = await new Promise((resolve, reject) => {
      const child = execFile(python, [path.join(root, 'vision', 'face.py'), 'extract'], { timeout: 20000, windowsHide: true, maxBuffer: 65536 }, (err, output) => err ? reject(unavailable()) : resolve(output));
      child.stdin.on('error', () => reject(unavailable()));
      child.stdin.end(JSON.stringify(frames));
    });
    let result;
    try { result = JSON.parse(stdout); } catch { throw unavailable(); }
    if (Object.hasOwn(messages, result.error)) {
      const label = result.frame === 0 ? 'Ảnh chính diện' : 'Ảnh nghiêng đầu';
      throw fail(label + ': ' + messages[result.error], 422);
    }
    if (!Array.isArray(result.frames) || result.frames.length !== frames.length ||
        result.frames.some(f => !Number.isFinite(f.tilt) || !Array.isArray(f.vector) || f.vector.length !== 128 || !f.vector.every(Number.isFinite))) throw unavailable();
    return result.frames;
  } finally { running--; }
}

function matches(a, b) {
  // Worker returns L2-normalized SFace embeddings.
  const threshold = Number(process.env.FACE_COSINE_THRESHOLD || 0.45);
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold >= 1) throw unavailable();
  return a.reduce((dot, value, index) => dot + value * b[index], 0) >= threshold;
}

function verifyPair([front, turned], direction) {
  const change = (turned.tilt - front.tilt) * (direction === 'left' ? 1 : -1);
  if (Math.abs(front.tilt) > 12) throw fail('Ảnh đầu bị nghiêng. Hãy giữ đầu thẳng khi chụp chính diện.', 422);
  const side = direction === 'left' ? 'trái' : 'phải';
  if (change < 11) throw fail('Ảnh thứ hai: đưa tai ' + side + ' gần vai ' + side + ' thêm một chút, mắt vẫn nhìn camera.', 422);
  if (change > 50) throw fail('Ảnh thứ hai nghiêng quá nhiều. Hãy nghiêng đầu nhẹ hơn.', 422);
  if (!matches(front.vector, turned.vector)) throw fail('Khuôn mặt chưa khớp. Hãy thử lại ở nơi đủ sáng.', 422);
  return front.vector;
}

function verifyAttendance(front, registered) {
  if (Math.abs(front.tilt) > 12) throw fail('Hãy giữ đầu thẳng và nhìn vào camera khi chụp.', 422);
  if (!matches(front.vector, registered)) throw fail('Khuôn mặt chưa khớp với mẫu đã đăng ký.', 422);
}

module.exports = { extract, normalizeFrame, verifyPair, verifyAttendance, requireModels };
