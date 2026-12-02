/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const xlsx = require('xlsx');

const source = fs.readFileSync(path.join(__dirname, '../lib/instructorExcel.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const sandbox = { exports: {}, require };
vm.runInNewContext(compiled, sandbox, { filename: 'lib/instructorExcel.ts' });
const { createStudentLookup, attendanceTime, filterAttendanceHistory, exportClassRoster, exportAttendanceHistory } = sandbox.exports;

function temporaryWorkingDirectory() {
  const previous = process.cwd();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lms-excel-'));
  process.chdir(directory);
  return () => {
    process.chdir(previous);
    for (const file of fs.readdirSync(directory)) fs.unlinkSync(path.join(directory, file));
    fs.rmdirSync(directory);
  };
}

function readFirstSheet(file) {
  const workbook = xlsx.readFile(file, { cellStyles: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  return { sheet, rows: xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' }) };
}

test('exports two separate class rosters including students with no attendance, in roster order', async () => {
  const cleanup = temporaryWorkingDirectory();
  try {
    const studentLookup = createStudentLookup([
      { _id: 'account-a', studentCode: '0007', username: 'user-a', name: 'Nguyễn Ánh', email: 'a@example.invalid', role: 'student' },
      { _id: 'account-b', username: '0012', name: 'Nguyễn Ánh', email: 'b@example.invalid', role: 'student' },
      { _id: 'account-c', username: '0023', name: 'Trần Bảo', email: 'c@example.invalid', role: 'student' },
      { _id: 'teacher', username: 'teacher', name: 'Trần Bảo', email: 'teacher@example.invalid', role: 'instructor' },
    ]);
    assert.equal(studentLookup.historyCode('Nguyễn Ánh', 'account-b'), '0012');
    assert.equal(studentLookup.historyCode('Nguyễn Ánh'), '');
    assert.equal(studentLookup.historyCode('Trần Bảo', 'former-account'), '');
    const headers = ['STT', 'Mã sinh viên/Tên đăng nhập', 'Họ và tên', 'Email', 'Tên lớp'];
    await exportClassRoster('Lớp Điện tử', ['account-a', 'Nguyễn Ánh', 'Chưa có tài khoản'].map(studentLookup.rosterEntry));
    const first = readFirstSheet('Danh_sach_sinh_vien_Lớp Điện tử.xlsx');
    assert.deepEqual(first.rows, [
      headers,
      [1, '0007', 'Nguyễn Ánh', 'a@example.invalid', 'Lớp Điện tử'],
      [2, '', 'Nguyễn Ánh', '', 'Lớp Điện tử'],
      [3, '', 'Chưa có tài khoản', '', 'Lớp Điện tử'],
    ]);
    assert.equal(first.sheet.B2.t, 's');
    assert.equal(first.sheet['!cols'].length, 5);

    await exportClassRoster('Lớp Lập trình', ['0012', 'Trần Bảo'].map(studentLookup.rosterEntry));
    assert.deepEqual(readFirstSheet('Danh_sach_sinh_vien_Lớp Lập trình.xlsx').rows, [
      headers,
      [1, '0012', 'Nguyễn Ánh', 'b@example.invalid', 'Lớp Lập trình'],
      [2, '0023', 'Trần Bảo', 'c@example.invalid', 'Lớp Lập trình'],
    ]);
    await exportClassRoster('Lớp trống', []);
    assert.equal(fs.existsSync('Danh_sach_sinh_vien_Lớp trống.xlsx'), false);
  } finally {
    cleanup();
  }
});

test('exports exactly the history rows selected by class, status, dates and search', async () => {
  const cleanup = temporaryWorkingDirectory();
  try {
    const at = new Date('2026-11-20T17:30:00Z');
    const time = attendanceTime('2026-11-21T02:05:06Z');
    assert.equal(time, '09:05:06');
    assert.equal(attendanceTime(null), '');
    const rows = [
      { studentCode: '0007', studentName: 'Nguyễn Ánh', className: 'Lớp A', subjectName: 'Cơ sở dữ liệu', date: '21/11/2026', time, status: 'Có mặt', note: 'Điểm danh bằng QR' },
      { studentCode: '0007', studentName: 'Nguyễn Ánh', className: 'Lớp A', subjectName: 'Cơ sở dữ liệu', date: '20/11/2026', time, status: 'Vắng', note: '-' },
      { studentCode: '0012', studentName: 'Trần Bảo', className: 'Lớp B', subjectName: 'Mạng máy tính', date: '21/11/2026', time: '', status: 'Muộn', note: 'Giảng viên ghi nhận' },
    ];
    const filters = { className: '', status: '', startDate: '', endDate: '', search: '' };
    const file = 'Lich_su_diem_danh_2026-11-21.xlsx';
    const headers = ['STT', 'Mã sinh viên/Tên đăng nhập', 'Họ và tên', 'Lớp học', 'Môn học', 'Ngày điểm danh', 'Giờ điểm danh', 'Trạng thái', 'Ghi chú'];
    const expected = [
      [1, '0007', 'Nguyễn Ánh', 'Lớp A', 'Cơ sở dữ liệu', '21/11/2026', '09:05:06', 'Có mặt', 'Điểm danh bằng QR'],
      [2, '0007', 'Nguyễn Ánh', 'Lớp A', 'Cơ sở dữ liệu', '20/11/2026', '09:05:06', 'Vắng', '-'],
      [3, '0012', 'Trần Bảo', 'Lớp B', 'Mạng máy tính', '21/11/2026', '', 'Muộn', 'Giảng viên ghi nhận'],
    ];
    for (const [key, value, count] of [
      ['className', 'Lớp A', 2], ['status', 'Vắng', 1], ['startDate', '2026-11-21', 2],
      ['endDate', '2026-11-20', 1], ['search', '0012', 1], ['search', 'Nguyễn', 2],
    ]) {
      assert.equal(filterAttendanceHistory(rows, { ...filters, [key]: value }).length, count, key);
    }
    await exportAttendanceHistory(filterAttendanceHistory(rows, filters), at);
    assert.deepEqual(readFirstSheet(file).rows, [headers, ...expected]);

    const filtered = filterAttendanceHistory(rows, {
      className: 'Lớp A', status: 'Có mặt', startDate: '2026-11-21', endDate: '2026-11-21', search: '0007',
    });
    await exportAttendanceHistory(filtered, at);
    assert.deepEqual(readFirstSheet(file).rows, [headers, expected[0]]);
    assert.equal(readFirstSheet(file).sheet.B2.t, 's');

    fs.unlinkSync(file);
    const empty = filterAttendanceHistory(rows, { ...filters, search: 'không có' });
    assert.equal(empty.length, 0);
    await exportAttendanceHistory(empty, at);
    assert.equal(fs.existsSync(file), false);
  } finally {
    cleanup();
  }
});
