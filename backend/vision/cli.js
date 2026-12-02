const { spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');

const backend = path.resolve(__dirname, '..');
const windows = process.platform === 'win32';
const python = path.join(backend, '.venv', windows ? 'Scripts/python.exe' : 'bin/python');
const worker = path.join(__dirname, 'face.py');
require('dotenv').config({ path: path.join(backend, '.env'), quiet: true });

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: backend, stdio: 'inherit', windowsHide: true,
    env: { ...process.env, PYTHONUTF8: '1' },
  });
  if (result.error) throw new Error(command + ": " + result.error.message);
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function createEnvironment() {
  if (existsSync(python)) return;
  const candidates = windows
    ? [['py', '-3.12'], ['py', '-3.11'], ['python']]
    : [['python3.12'], ['python3.11'], ['python3']];
  const compatible = 'import sys; sys.exit(0 if (3, 10) <= sys.version_info[:2] <= (3, 12) else 1)';
  for (const [command, ...args] of candidates) {
    if (spawnSync(command, [...args, '-c', compatible], { stdio: 'ignore', windowsHide: true }).status === 0) {
      run(command, [...args, '-m', 'venv', '.venv']);
      return;
    }
  }
  throw new Error('Cần cài Python 3.11 hoặc 3.12, mở lại PowerShell rồi chạy npm run face:setup.');
}

function main() {
  const [command, source] = process.argv.slice(2);
  if (command === 'setup') {
    if (!process.env.FACE_PYTHON) createEnvironment();
    const executable = process.env.FACE_PYTHON || python;
    run(executable, ['-m', 'pip', 'install', '-r', path.join(__dirname, 'requirements.txt')]);
    run(executable, [worker, 'setup']);
    return;
  }
  if (command !== 'dataset') throw new Error('Dùng npm run face:setup hoặc npm run face:dataset.');
  const executable = process.env.FACE_PYTHON || python;
  if (!process.env.FACE_PYTHON && !existsSync(executable)) throw new Error('Hãy chạy npm run face:setup trước.');
  if (!source && spawnSync(executable, ['-c', 'import kagglehub'], { stdio: 'ignore' }).status !== 0) {
    run(executable, ['-m', 'pip', 'install', 'kagglehub']);
  }
  run(executable, [worker, 'dataset', ...(source ? [path.resolve(process.env.INIT_CWD || process.cwd(), source)] : [])]);
}

try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
