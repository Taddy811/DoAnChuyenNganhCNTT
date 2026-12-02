"use client";

import { useEffect, useState } from 'react';
import ResponsiveTable from '@/components/ResponsiveTable';
import { authenticatedFetch } from '@/lib/api';
import { attendanceTime } from '@/lib/instructorExcel';
import { attendanceTone, Badge, EmptyState, FilterToolbar, LoadingState, SectionCard, StatCards } from '@/app/dashboard/student/StudentUI';
import { Distribution, normalize, Pagination, pageSize } from '@/app/dashboard/admin/AdminTools';
import ui from '@/app/dashboard/admin/admin.module.css';

const schoolDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' });
const methodLabels = { qr: 'QR', face: 'Khuôn mặt', manual: 'Giảng viên điểm danh' };
const dash = '—';

type AttendanceRow = {
  id: string;
  studentCode: string | null;
  studentName: string | null;
  status: string | null;
  method: keyof typeof methodLabels | null;
  recordedAt: string | null;
  secondAt: string | null;
};

type AttendanceGroup = {
  id: string;
  startTime: string | null;
  presentCount: number;
  rows: AttendanceRow[];
};

type History = { sessions: AttendanceGroup[]; unassigned: AttendanceGroup | null };

function AttendanceTable({ group, title, date }: { group: AttendanceGroup; title: string; date: string }) {
  const [requestedPage, setPage] = useState(1);
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(group.rows.length / pageSize)));
  const rows = group.rows.slice((page - 1) * pageSize, page * pageSize);
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-slate-100 px-5 py-4">
        <h2 className="font-extrabold text-slate-900">{title}</h2>
        <p className="text-sm font-semibold text-slate-600">Có mặt cả buổi (gồm đi muộn) · {group.presentCount}</p>
      </div>
      {group.rows.length === 0 ? (
        <p className="px-5 py-5 text-sm text-slate-600">Buổi học này chưa có lượt điểm danh</p>
      ) : (
        <ResponsiveTable aria-label={title} className="w-full min-w-[710px] text-left text-sm">
          <thead className={ui.tableHead}>
            <tr>
              {['STT', 'Mã sinh viên', 'Họ tên', 'Ngày', 'Trạng thái điểm danh', 'Giờ điểm danh', 'Phương thức'].map(label => (
                <th key={label} className="px-5 py-3">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, index) => (
              <tr key={row.id}>
                <td className="px-5 py-3">{(page - 1) * pageSize + index + 1}</td>
                <td className="px-5 py-3">{row.studentCode || dash}</td>
                <td className="px-5 py-3 font-semibold">{row.studentName || dash}</td>
                <td className="px-5 py-3">{date}</td>
                <td className="px-5 py-3"><Badge tone={attendanceTone(row.status ?? undefined)}>{row.status || dash}</Badge></td>
                <td className="px-5 py-3">
                  {row.secondAt ? (
                    <div className="space-y-1">
                      <p>Lần 1 · {attendanceTime(row.recordedAt) || dash}</p>
                      <p>Lần 2 · {attendanceTime(row.secondAt) || dash}</p>
                    </div>
                  ) : attendanceTime(row.recordedAt) || dash}
                </td>
                <td className="px-5 py-3">{row.method ? methodLabels[row.method] : dash}</td>
              </tr>
            ))}
          </tbody>
        </ResponsiveTable>
      )}
      <Pagination count={group.rows.length} page={page} setPage={setPage} />
    </section>
  );
}

function Results({ selectedClass, date, onRetry, retryClass }: {
  selectedClass: ClassSummary;
  date: string;
  onRetry: () => void;
  retryClass: string;
}) {
  const [history, setHistory] = useState<History | null>(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const classId = selectedClass._id;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const query = new URLSearchParams({ classId, date });
        const response = await authenticatedFetch(`/api/attendance/admin/history?${query}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Không thể tải lịch sử điểm danh');
        const data: History = await response.json();
        if (!controller.signal.aborted) setHistory(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [classId, date]);

  if (failed) return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5">
      <p role="alert" className="text-sm text-slate-600">Không thể tải lịch sử điểm danh.</p>
      <button type="button" onClick={onRetry} className={retryClass}>Thử lại</button>
    </div>
  );
  if (!history) return <LoadingState label="Đang tải lịch sử điểm danh…" />;

  const groups = [...history.sessions, ...(history.unassigned ? [history.unassigned] : [])];
  const allRows = groups.flatMap(group => group.rows);
  const match = (row: AttendanceRow) => (!status || row.status === status)
    && normalize([row.studentName, row.studentCode].join(' ')).includes(normalize(search));
  const rows = allRows.filter(match);
  const count = (value: string) => rows.filter(row => row.status === value).length;
  const present = count('Có mặt'), late = count('Muộn'), absent = count('Vắng');
  const segments = [
    { label: 'Có mặt', count: present, color: 'var(--admin-active)' },
    { label: 'Đi muộn', count: late, color: 'var(--admin-gold)' },
    { label: 'Vắng mặt', count: absent, color: '#dc2626' },
  ];
  const other = rows.length - present - late - absent;
  if (other > 0) segments.push({ label: 'Trạng thái khác', count: other, color: 'var(--admin-blue)' });
  const formattedDate = date.split('-').reverse().join('/');
  return (
    <>
      <SectionCard title={selectedClass.name}
        description={[selectedClass.subject, selectedClass.instructor, selectedClass.shift, formattedDate, selectedClass.students && selectedClass.students.length + ' sinh viên'].filter(Boolean).join(' · ')}>
        <FilterToolbar onClear={() => { setStatus(''); setSearch(''); }}>
          <label className="grid gap-1 text-sm">Tìm sinh viên<input className={ui.input} value={search} onChange={event => setSearch(event.target.value)} placeholder="Họ tên hoặc mã số" /></label>
          <label className="grid gap-1 text-sm">Trạng thái<select className={ui.input} value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">Tất cả</option>{[...new Set(allRows.map(row => row.status))].filter(Boolean).map(value => <option key={value} value={value!}>{value}</option>)}
          </select></label>
        </FilterToolbar>
      </SectionCard>
      <StatCards items={[
        { label: 'Tổng bản ghi', value: rows.length, icon: 'assignments' },
        { label: 'Có mặt', value: present, icon: 'check', tone: 'success' },
        { label: 'Đi muộn', value: late, icon: 'clock', tone: 'warning' },
        { label: 'Vắng mặt', value: absent, icon: 'cross', tone: 'error' },
      ]} />
      {rows.length > 0 && <SectionCard title="Phân bố trạng thái"><Distribution label="bản ghi" segments={segments} /></SectionCard>}
      {!rows.length && allRows.length > 0 && <SectionCard title="Kết quả"><EmptyState icon="history" title="Không có bản ghi phù hợp" /></SectionCard>}
      {history.sessions.length === 0 && (
        <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
          Lớp không có buổi học trong ngày đã chọn
        </p>
      )}
      {groups.map((group, index) => {
        const filteredRows = group.rows.filter(match);
        if ((status || search) && !filteredRows.length) return null;
        return <AttendanceTable key={group.id + '/' + search + '/' + status} group={{ ...group, rows: filteredRows }}
          date={formattedDate} title={index < history.sessions.length ? `Buổi ${index + 1} · Bắt đầu ${attendanceTime(group.startTime) || dash}` : 'Lượt điểm danh chưa xác định được buổi'} />;
      })}
    </>
  );
}

type ClassSummary = { _id: string; name: string; subject?: string; instructor?: string; shift?: string; students?: unknown[] };

export default function AdminAttendanceHistory({ classes, classesError, onRetryClasses, inputClass, retryClass }: {
  classes: ClassSummary[];
  classesError: boolean;
  onRetryClasses: () => void;
  inputClass: string;
  retryClass: string;
}) {
  const [classId, setClassId] = useState('');
  const [date, setDate] = useState(() => schoolDate.format(new Date()));
  const [attempt, setAttempt] = useState(0);
  const selectedClass = classes.find(item => item._id === classId);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-3">
        <div className="grid min-w-0 gap-2 text-sm font-extrabold text-slate-700">
          <label htmlFor="attendance-history-class">Lớp học</label>
          <select id="attendance-history-class" value={selectedClass?._id ?? ''} onChange={event => setClassId(event.target.value)} className={inputClass}>
            <option value="">Chọn lớp học</option>
            {classes.map(item => (
              <option key={item._id} value={item._id}>{[item.name, item.subject?.trim()].filter(Boolean).join(' - ')}</option>
            ))}
          </select>
        </div>
        <div className="grid min-w-0 gap-2 text-sm font-extrabold text-slate-700">
          <label htmlFor="attendance-history-date">Ngày điểm danh</label>
          <input id="attendance-history-date" type="date" value={date} onChange={event => setDate(event.target.value)} className={inputClass} />
        </div>
        <div className="self-end"><button className={retryClass} type="button" onClick={() => { setClassId(''); setDate(schoolDate.format(new Date())); }}>Xóa bộ lọc</button></div>
      </div>
      {classesError && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-slate-600">Không thể tải danh sách lớp học.</p>
          <button type="button" onClick={onRetryClasses} className={retryClass}>Thử lại</button>
        </div>
      )}
      {selectedClass && date ? (
        <Results
          key={`${selectedClass._id}/${date}/${attempt}`}
          selectedClass={selectedClass}
          date={date}
          onRetry={() => setAttempt(count => count + 1)}
          retryClass={retryClass}
        />
      ) : !classesError && <SectionCard title="Báo cáo theo lớp và ngày">
        <EmptyState icon="history" title="Chọn lớp học để xem báo cáo điểm danh" description="Chọn lớp học và ngày điểm danh ở bộ lọc phía trên." />
      </SectionCard>}
    </div>
  );
}
