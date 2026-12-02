type StudentAccount = {
  _id?: string;
  id?: string;
  name: string;
  role: string;
  studentCode?: string | number;
  username?: string;
  email?: string;
};

type StudentIdentity = { name: string; code: string; email: string };

type AttendanceRow = {
  studentName: string;
  studentCode: string;
  className: string;
  subjectName?: string;
  date: string;
  time: string;
  status: string;
  note: string;
};

type AttendanceFilters = {
  className: string;
  status: string;
  startDate: string;
  endDate: string;
  search: string;
};

function uniqueLookup(accounts: StudentAccount[], keys: (account: StudentAccount) => (string | undefined)[]) {
  const byKey = new Map<string, StudentAccount | null>();
  for (const account of accounts) {
    for (const key of keys(account)) {
      if (key) byKey.set(key, !byKey.has(key) || byKey.get(key) === account ? account : null);
    }
  }
  return byKey;
}

const accountCode = (account?: StudentAccount | null) => String(account?.studentCode ?? '') || account?.username || '';

export function createStudentLookup(accounts: StudentAccount[]) {
  const students = accounts.filter(account => account.role === 'student');
  const byId = uniqueLookup(students, account => [account._id, account.id]);
  const byCode = uniqueLookup(students, account => [accountCode(account), account.username]);
  const byName = uniqueLookup(students, account => [account.name]);

  return {
    rosterEntry(reference: string): StudentIdentity {
      const matches = [byId, byCode, byName].find(index => index.has(reference));
      const account = matches?.get(reference);
      return { name: account?.name || reference, code: accountCode(account), email: account?.email || '' };
    },
    historyCode(name: string, id?: string, code?: string | number) {
      const storedCode = String(code ?? '');
      if (id) return accountCode(byId.get(id)) || storedCode;
      return storedCode || accountCode(byName.get(name));
    },
  };
}

const schoolTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const schoolDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function attendanceTime(recordedAt?: string | null) {
  const time = recordedAt ? new Date(recordedAt).getTime() : NaN;
  return Number.isFinite(time) ? schoolTime.format(time) : '';
}

export function filterAttendanceHistory<T extends AttendanceRow>(rows: T[], filters: AttendanceFilters): T[] {
  const search = filters.search.trim().toLowerCase();
  return rows.filter(row => {
    if (filters.className && row.className !== filters.className) return false;
    if (filters.status && row.status !== filters.status) return false;
    if (search && ![row.studentName, row.studentCode].some(value => value.toLowerCase().includes(search))) return false;
    if (!filters.startDate && !filters.endDate) return true;

    const [day, month, year] = row.date.split('/');
    if (!day || !month || !year) return false;
    const date = [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
    return (!filters.startDate || date >= filters.startDate) && (!filters.endDate || date <= filters.endDate);
  });
}

type Column = readonly [title: string, width: number];

async function downloadWorkbook(fileName: string, sheetName: string, columns: Column[], rows: (string | number)[][]) {
  if (!rows.length) return;
  const { utils, writeFile } = await import('xlsx');
  const sheet = utils.aoa_to_sheet([columns.map(([title]) => title), ...rows]);
  sheet['!cols'] = columns.map(([, width]) => ({ wch: width }));
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, sheet, sheetName);
  writeFile(workbook, fileName, { bookType: 'xlsx', compression: true });
}

const studentColumns: Column[] = [
  ['STT', 6], ['Mã sinh viên/Tên đăng nhập', 28], ['Họ và tên', 32],
];

export function exportClassRoster(className: string, students: StudentIdentity[]) {
  const safeName = className.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().replace(/\.+$/, '').slice(0, 120);
  return downloadWorkbook(
    `Danh_sach_sinh_vien_${safeName || 'Lop_hoc'}.xlsx`,
    'Danh sách sinh viên',
    [...studentColumns, ['Email', 36], ['Tên lớp', 36]],
    students.map((student, index) => [index + 1, student.code, student.name, student.email, className]),
  );
}

export function exportAttendanceHistory(history: AttendanceRow[], now = new Date()) {
  return downloadWorkbook(
    `Lich_su_diem_danh_${schoolDate.format(now)}.xlsx`,
    'Lịch sử điểm danh',
    [
      ...studentColumns, ['Lớp học', 32], ['Môn học', 32],
      ['Ngày điểm danh', 17], ['Giờ điểm danh', 16], ['Trạng thái', 15], ['Ghi chú', 45],
    ],
    history.map((row, index) => [
      index + 1, row.studentCode, row.studentName, row.className, row.subjectName || '',
      row.date, row.time, row.status, row.note,
    ]),
  );
}
