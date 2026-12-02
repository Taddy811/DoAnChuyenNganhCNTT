/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useMobileLayout } from '@/lib/useResponsiveLayout';
import { AcademicLayout, type NavigationGroup } from "../student/StudentLayout";
import { Badge, DateRange, EmptyState, FilterToolbar, Icon, LoadingState, Progress, SectionCard, StatCards, attendanceTone } from "../student/StudentUI";
import styles from "../student/student.module.css";
import ui from "./instructor.module.css";
import { DataTable, Facts } from "./InstructorUI";

import ModalFrame from '@/components/ModalFrame';
import { authenticatedFetch } from '@/lib/api';
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from 'qrcode.react';
import QRPresentation from "./QRPresentation";
import ProfileSettings from "@/components/ProfileSettings";
import InstructorAssignments, { submissionCounts, useInstructorAssignments } from "@/components/InstructorAssignments";
import AttendanceDetails from '@/components/AttendanceDetails';
import { attendanceTime, createStudentLookup, exportAttendanceHistory, exportClassRoster, filterAttendanceHistory } from '@/lib/instructorExcel';

const instructorGroups: NavigationGroup[] = [
  { title: "Giảng dạy", items: [
    { id: "schedule", label: "Lịch giảng dạy", icon: "calendar" },
    { id: "classes", label: "Quản lý lớp học", icon: "classes" },
    { id: "sessions", label: "Quản lý buổi học", icon: "clock" },
    { id: "assignments", label: "Bài tập", icon: "assignments" },
  ] },
  { title: "Điểm danh", items: [
    { id: "attendance", label: "Điểm danh", icon: "qr" },
    { id: "history", label: "Lịch sử điểm danh", icon: "history" },
  ] },
  { title: "Tài khoản", items: [{ id: "profile", label: "Thông tin cá nhân", icon: "profile" }] },
];

const methodLabels: Record<string, string> = { qr: "QR", sface: "Khuôn mặt", face: "Khuôn mặt", photo: "Ảnh", manual: "Điểm danh tay" };
const methodName = (method?: string) => methodLabels[method || ""] || "Không rõ phương thức";

async function readWorkspace(endpoint: string, signal?: AbortSignal) {
  try {
    const response = await authenticatedFetch(endpoint, { signal });
    if (!response.ok) return null;
    const data = await response.json();
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function ExcelExportButton({ empty, emptyMessage, onExport }: {
  empty: boolean;
  emptyMessage: string;
  onExport: () => Promise<void>;
}) {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  async function download() {
    setExporting(true);
    setError('');
    try {
      await onExport();
    } catch {
      setError('Không thể xuất Excel. Vui lòng thử lại.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={empty || exporting}
        onClick={download}
        className={styles.button}
      >
        {exporting ? 'Đang xuất Excel…' : 'Xuất Excel'}
      </button>
      {(empty || error) && <p role="status" className={styles.muted}>{empty ? emptyMessage : error}</p>}
    </div>
  );
}

export default function InstructorDashboard() {
  const [detailId, setDetailId] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const router = useRouter();

  const [activeTab, setActiveTab] = useState("schedule");
  const assignmentData = useInstructorAssignments(user, activeTab === "schedule" || activeTab === "assignments");

  // ================= STATE DỮ LIỆU =================
  const [myClasses, setMyClasses] = useState<any[]>([]);
  const [usersData, setUsersData] = useState<any[]>([]);
  const studentLookup = useMemo(() => createStudentLookup(usersData), [usersData]);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [sessionsData, setSessionsData] = useState<any[]>([]);
  const [workspaceLoad, setWorkspaceLoad] = useState<{ pending: boolean; failed: string[] }>({ pending: true, failed: [] });
  const [actionNotice, setActionNotice] = useState<{ area: "attendance" | "sessions"; text: string; tone: "error" | "success" } | null>(null);

  // ================= STATE QUẢN LÝ LỚP HỌC =================
  const [searchQuery, setSearchQuery] = useState("");
  const [shiftFilter, setShiftFilter] = useState("");
  const [classView, setClassView] = useState<"table" | "grid">(() => {
    try { return localStorage.getItem("lms.instructor.classView") === "grid" ? "grid" : "table"; } catch { return "table"; }
  });
  const [sessionView, setSessionView] = useState<"table" | "timeline">("table");
  const [rosterSearch, setRosterSearch] = useState("");
  const [rosterStatus, setRosterStatus] = useState("");
  const [lessonDetail, setLessonDetail] = useState<{ date: string; status?: string; note?: string; classId?: string; className?: string; subject?: string; shift?: string; room?: string } | null>(null);
  const [presenting, setPresenting] = useState(false);
  const closePresentation = useCallback(() => setPresenting(false), []);
  const [isClassDetailModalOpen, setIsClassDetailModalOpen] = useState(false);
  const [selectedClassDetail, setSelectedClassDetail] = useState<any>(null);
  const classRoster = (selectedClassDetail?.students as string[] | undefined)?.map(studentLookup.rosterEntry) ?? [];

  // ================= STATE ĐIỂM DANH =================
  const [attSelectedClass, setAttSelectedClass] = useState("");
  const [attSelectedDate, setAttSelectedDate] = useState("");
  type FaceRoundRow = { id: string; studentId?: string; studentName: string; firstDone: boolean; firstAt?: string | null; secondOpen: boolean; secondAt: string | null };
  const [faceRounds, setFaceRounds] = useState<{ url: string; open: boolean; rows: FaceRoundRow[] } | null>(null);
  const [faceRoundError, setFaceRoundError] = useState('');
  const [faceRoundReload, setFaceRoundReload] = useState(0);
  const [openingSecond, setOpeningSecond] = useState<string | null>(null);
  const roundsPath = attSelectedClass && attSelectedDate ? '/api/face/instructor/' + attSelectedClass + '/rounds' : '';
  const roundsQuery = '?date=' + encodeURIComponent(attSelectedDate);
  const roundsUrl = roundsPath ? roundsPath + roundsQuery : '';
  const selectedRounds = faceRounds?.url === roundsUrl ? faceRounds : null;

  async function openSecond(row: FaceRoundRow) {
    if (!selectedRounds?.open || openingSecond) return;
    setOpeningSecond(row.id);
    setFaceRoundError('');
    try {
      const response = await authenticatedFetch(roundsPath + '/' + row.id + roundsQuery, { method: 'PUT' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);
      setFaceRounds(current => current?.url === roundsUrl
        ? { ...current, rows: current.rows.map(item => item.id === row.id ? { ...item, ...data } : item) }
        : current);
    } catch (error) {
      setFaceRoundError(error instanceof Error ? error.message : 'Không mở được lần 2.');
    } finally {
      setOpeningSecond(null);
      setFaceRoundReload(n => n + 1);
    }
  }

  const [attendanceList, setAttendanceList] = useState<any[]>([]);
  const [qrToken, setQrToken] = useState("");
  const [qrExpires, setQrExpires] = useState(0);
  const [qrTimeLeft, setQrTimeLeft] = useState(0);
  const [qrSize, setQrSize] = useState(148);
  const [creatingQr, setCreatingQr] = useState(false);
  const [closingSession, setClosingSession] = useState(false);
  const [qrScope, setQrScope] = useState<{ id: string; classId: string; date: string } | null>(null);

  // ================= STATE LỊCH SỬ ĐIỂM DANH =================
  const [historyFilterClass, setHistoryFilterClass] = useState("");
  const [historyFilterStatus, setHistoryFilterStatus] = useState("");
  const [historyStartDate, setHistoryStartDate] = useState("");
  const [historyEndDate, setHistoryEndDate] = useState("");
  const [historySearch, setHistorySearch] = useState("");

  // ================= STATE QUẢN LÝ BUỔI HỌC =================
  const [sessionSelectedClass, setSessionSelectedClass] = useState("");
  const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
  const [isSessionEdit, setIsSessionEdit] = useState(false);
  const [editSessionId, setEditSessionId] = useState<string | null>(null);
  const [sessionForm, setSessionForm] = useState({
    classId: "", dateInput: "", date: "", dayOfWeek: "", note: "", status: "Chưa điểm danh"
  });

  // ================= STATE LỊCH GIẢNG DẠY =================
  const [scheduleStartDate, setScheduleStartDate] = useState("");
  const [scheduleEndDate, setScheduleEndDate] = useState("");
  const [scheduleSubject, setScheduleSubject] = useState("");
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth());
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [preferredScheduleView, setScheduleViewMode] = useState<'calendar' | 'list' | null>(null);
  const mobileLayout = useMobileLayout();
  const scheduleViewMode = preferredScheduleView ?? (mobileLayout ? 'list' : 'calendar');
  const selectedSession = qrScope?.classId === attSelectedClass && qrScope.date === attSelectedDate ? qrScope : null;
  const canRenewQr = Boolean(selectedSession && selectedRounds?.open);

  const handleGenerateQR = async () => {
    if (creatingQr || closingSession) return;
    if (!attSelectedClass) return alert("Vui lòng chọn lớp học trước khi tạo mã QR!");
    if (!user?._id && !user?.id) return alert("Không tìm thấy thông tin giảng viên!");

    setActionNotice(null);
    setCreatingQr(true);
    try {
      let sessionId = canRenewQr ? selectedSession?.id : undefined;
      if (!sessionId) {
        const sessionRes = await authenticatedFetch("/api/instructor/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            classId: attSelectedClass,
            instructorId: user._id || user.id,
          }),
        });

        if (!sessionRes.ok) {
          const errorData = await sessionRes.json().catch(() => null);
          setActionNotice({ area: "attendance", tone: "error", text: errorData?.message || "Không thể mở phiên điểm danh." });
          return;
        }

        const session = await sessionRes.json();
        sessionId = session._id;
        setQrToken("");
        setQrTimeLeft(0);
        setQrScope({ id: session._id, classId: attSelectedClass, date: session.date });
        setAttSelectedDate(session.date);
        setFaceRoundReload(n => n + 1);
      }
      const qrRes = await authenticatedFetch(`/api/instructor/qr/${sessionId}`);

      if (!qrRes.ok) {
        const errorData = await qrRes.json().catch(() => null);
        setActionNotice({ area: "attendance", tone: "error", text: errorData?.message || "Không thể tạo mã QR." });
        return;
      }

      const data = await qrRes.json();
      setQrToken(data.qrToken);
      let expires = Date.now() + 60_000;
      try {
        const claim = JSON.parse(atob(data.qrToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
        if (Number.isFinite(claim.exp)) expires = claim.exp * 1000;
      } catch { /* Older responses still use the established 60-second display. */ }
      setQrExpires(expires);
      setQrTimeLeft(Math.max(0, Math.ceil((expires - Date.now()) / 1000)));
    } catch {
      setActionNotice({ area: "attendance", tone: "error", text: "Lỗi kết nối khi tạo mã QR." });
    } finally {
      setCreatingQr(false);
    }
  };

  async function closeSelectedSession() {
    if (!selectedSession || closingSession || !confirm("Đóng phiên điểm danh của lớp đã chọn?")) return;
    setClosingSession(true);
    setActionNotice(null);
    try {
      const response = await authenticatedFetch("/api/instructor/end/" + selectedSession.id, { method: "PUT" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.message || "Không thể đóng phiên điểm danh.");
      setQrToken("");
      setQrTimeLeft(0);
      setQrScope(null);
      setFaceRounds(current => current?.url === roundsUrl ? { ...current, open: false } : current);
      setFaceRoundReload(count => count + 1);
      setActionNotice({ area: "attendance", tone: "success", text: "Đã đóng phiên điểm danh." });
    } catch (error) {
      setActionNotice({ area: "attendance", tone: "error", text: error instanceof Error ? error.message : "Không thể đóng phiên điểm danh." });
    } finally {
      setClosingSession(false);
    }
  }

  useEffect(() => {
    if (!qrToken || activeTab !== "attendance") return;
    function update() {
      const remaining = Math.max(0, Math.ceil((qrExpires - Date.now()) / 1000));
      setQrTimeLeft(remaining);
      if (!remaining) setQrToken("");
    }
    const timer = setInterval(update, 500);
    return () => clearInterval(timer);
  }, [activeTab, qrToken, qrExpires]);

  const fetchUsers = useCallback(async () => {
    const data = await readWorkspace("/api/auth/users");
    if (data) setUsersData(data);
    return data !== null;
  }, []);

  const fetchMyClasses = useCallback(async (instructorName: string) => {
    const allClasses = await readWorkspace("/api/classes");
    if (allClasses) {
      setMyClasses(allClasses.filter((c: any) => c.instructor === instructorName));
    }
    return allClasses !== null;
  }, []);

  const fetchAttendanceHistory = useCallback(async (signal?: AbortSignal) => {
    const data = await readWorkspace("/api/attendance", signal);
    if (data && !signal?.aborted) {
      // The API scopes history to classes currently assigned to this teacher.
      const myHistory = Array.isArray(data) ? data : [];
      const formatted = myHistory.map((item: any) => ({
        id: item._id, studentName: item.studentName, classId: item.classId, className: item.className, subjectName: item.subjectName,
        studentId: item.studentId, storedStudentCode: item.studentCode,
        date: item.date, shift: item.lessonPeriod, status: item.status, method: item.method, note: item.note || "-", time: attendanceTime(item.recordedAt)
      }));
      setHistoryData(formatted);
    }
    return data !== null;
  }, []);

  useEffect(() => {
    if (activeTab !== 'attendance' || !roundsUrl) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const response = await authenticatedFetch(roundsUrl, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted && Array.isArray(data?.rows)) {
          setFaceRounds({ ...data, url: roundsUrl });
          if (data.open) await fetchAttendanceHistory(controller.signal);
        }
      } catch { /* The next refresh retries any temporary connection failure. */ }
      finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 5000);
      }
    }
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [activeTab, roundsUrl, faceRoundReload, fetchAttendanceHistory]);

  const fetchSessions = useCallback(async () => {
    const data = await readWorkspace("/api/sessions");
    if (data) setSessionsData(data);
    return data !== null;
  }, []);

  const loadWorkspace = useCallback(async (name: string) => {
    const labels = ["danh sách tài khoản", "lớp học", "lịch sử điểm danh", "buổi học"];
    const results = await Promise.all([fetchUsers(), fetchMyClasses(name), fetchAttendanceHistory(), fetchSessions()]);
    setWorkspaceLoad({ pending: false, failed: labels.filter((_, index) => !results[index]) });
  }, [fetchUsers, fetchMyClasses, fetchAttendanceHistory, fetchSessions]);

  // ================= FETCH DỮ LIỆU BAN ĐẦU =================
  useEffect(() => {
    const userData = localStorage.getItem("user");
    if (!userData) {
      router.push("/login");
    } else {
      const parsedUser = JSON.parse(userData);
      if (parsedUser.role !== 'instructor') {
        router.push(`/dashboard/${parsedUser.role}`);
        return;
      }
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUser(parsedUser);
      void loadWorkspace(parsedUser.name);
    }
  }, [router, loadWorkspace]);

  const handleLogout = () => { localStorage.removeItem("user"); localStorage.removeItem("accessToken"); router.push("/login"); };

  const formatDate = (dateString: string) => {
    if (!dateString) return "N/A";
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    return d.toLocaleString("vi-VN", { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  // ================= HANDLERS LỚP HỌC =================
  const handleClearClassFilters = () => { setSearchQuery(""); setShiftFilter(""); };

  const openClassDetail = (cls: any) => {
    setSelectedClassDetail(cls);
    setIsClassDetailModalOpen(true);
  };

  const displayedClasses = myClasses.filter(c => {
    const matchSearch = [c.name, c.subject, c.room].some(value => String(value ?? "").toLocaleLowerCase("vi-VN").includes(searchQuery.trim().toLocaleLowerCase("vi-VN")));
    const matchShift = shiftFilter === "" || c.shift === shiftFilter;
    return matchSearch && matchShift;
  });

  // ================= HANDLERS ĐIỂM DANH TAY =================
  const getUpcomingDates = () => {
    const dates = []; const today = new Date();
    for (let i = 0; i <= 7; i++) {
      const d = new Date(today); d.setDate(today.getDate() + i);
      dates.push(`${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`);
    }
    return dates;
  };
  const upcomingDates = getUpcomingDates();

  const handleSelectClassForAttendance = (classId: string) => {
    setAttSelectedClass(classId);
    const cls = myClasses.find(c => c._id === classId);
    if (cls && cls.students) setAttendanceList(cls.students.map((stuName: string) => ({ studentName: stuName, status: "Vắng", note: "" })));
    else setAttendanceList([]);
  };

  const handleBulkAttendance = (status: string) => { setAttendanceList(prev => prev.map(item => ({ ...item, status }))); };
  const handleStatusChange = (index: number, status: string) => { const newData = [...attendanceList]; newData[index].status = status; setAttendanceList(newData); };
  const handleNoteChange = (index: number, note: string) => { const newData = [...attendanceList]; newData[index].note = note; setAttendanceList(newData); };

  const handleSaveAttendance = async () => {
    if (!attSelectedClass || !attSelectedDate) { 
      alert("Vui lòng chọn lớp và ngày điểm danh trước khi lưu!"); 
      return; 
    }
    const cls = myClasses.find(c => c._id === attSelectedClass);
    
    const payload = { 
      classId: cls._id, 
      className: cls.name, 
      subjectName: cls.subject, 
      date: attSelectedDate, 
      instructor: user.name, 
      instructorId: user._id || user.id,
      records: attendanceList 
    };

    try {
      const res = await authenticatedFetch("/api/attendance", {
        method: "POST", 
        headers: { "Content-Type": "application/json" }, 
        body: JSON.stringify(payload) 
      });
      
      if (res.ok) { 
        setActionNotice({ area: "attendance", tone: "success", text: "Đã lưu kết quả điểm danh." });
        fetchAttendanceHistory();
      } else {
        setActionNotice({ area: "attendance", tone: "error", text: "Không thể lưu kết quả điểm danh." });
      }
    } catch { setActionNotice({ area: "attendance", tone: "error", text: "Mất kết nối khi lưu điểm danh." }); }
  };

  function faceRoundFor(reference: string) {
    const matchingUsers = usersData.filter(user => user.role === 'student' &&
      [user._id, user.id, user.name, user.username].includes(reference));
    const candidates = selectedRounds?.rows.filter(row => row.studentId
      ? row.studentId === reference || (matchingUsers.length === 1 &&
        [matchingUsers[0]._id, matchingUsers[0].id].includes(row.studentId))
      : row.studentName === reference && matchingUsers.length <= 1);
    return candidates?.length === 1 ? candidates[0] : null;
  }

  const displayedAttendance = attendanceList.map(item => {
    const round = faceRoundFor(item.studentName);
    return { ...item, round, status: round ? 'Có mặt' : item.status };
  });
  const attTotalStudents = displayedAttendance.length;
  const selectedClassData = myClasses.find(c => c._id === attSelectedClass);

  // ================= HANDLERS LỊCH SỬ ĐIỂM DANH =================
  const filteredHistory = filterAttendanceHistory(historyData.map(item => ({
    ...item,
    studentCode: studentLookup.historyCode(item.studentName, item.studentId, item.storedStudentCode),
  })), {
    className: historyFilterClass, status: historyFilterStatus, startDate: historyStartDate,
    endDate: historyEndDate, search: historySearch,
  });
  const clearHistoryFilters = () => { setHistoryFilterClass(""); setHistoryFilterStatus(""); setHistoryStartDate(""); setHistoryEndDate(""); setHistorySearch(""); };

  const histTotal = filteredHistory.length;
  const histPresent = filteredHistory.filter(x => x.status === 'Có mặt').length;
  const histAbsent = filteredHistory.filter(x => x.status === 'Vắng').length;
  const histLate = filteredHistory.filter(x => x.status === 'Muộn').length;
  const historyGroups = (field: "className" | "date") => {
    const counts = new Map<string, number>();
    for (const row of filteredHistory) if (row[field]) counts.set(row[field], (counts.get(row[field]) || 0) + 1);
    return [...counts];
  };

  // ================= BUỔI HỌC =================
  const dayMap: { [key: string]: number } = { 'Chủ nhật': 0, 'Thứ 2': 1, 'Thứ 3': 2, 'Thứ 4': 3, 'Thứ 5': 4, 'Thứ 6': 5, 'Thứ 7': 6, 'Thứ bảy': 6 };

  const generateAutoSessions = (cls: any) => {
    if (!cls || !cls.startDate || !cls.totalSessions || !cls.scheduleDays || cls.scheduleDays.length === 0) return [];
    const sessions = [];
    const currentDate = new Date(cls.startDate);
    const targetDays = cls.scheduleDays.map((d: string) => dayMap[d]);
    const total = Number(cls.totalSessions) || 0;
    let count = 0; let maxIterations = 365;
    while (count < total && maxIterations > 0) {
      if (targetDays.includes(currentDate.getDay())) {
        const dd = String(currentDate.getDate()).padStart(2, '0');
        const mm = String(currentDate.getMonth() + 1).padStart(2, '0');
        const yyyy = currentDate.getFullYear();
        const dateStr = `${dd}/${mm}/${yyyy}`;
        const isAttended = historyData.some(h => h.className === cls.name && h.date === dateStr);
        sessions.push({
          id: `auto-${count}-${cls._id}`, classId: cls._id, date: dateStr,
          dayOfWeek: cls.scheduleDays.find((d: string) => dayMap[d] === currentDate.getDay()),
          status: isAttended ? 'Đã điểm danh' : 'Chưa điểm danh', note: '-', isAuto: true
        });
        count++;
      }
      currentDate.setDate(currentDate.getDate() + 1);
      maxIterations--;
    }
    return sessions;
  };

  const selectedSessionClassData = myClasses.find(c => c._id === sessionSelectedClass);
  const manualSessionsForSelectedClass = sessionsData.filter(s => s.classId === sessionSelectedClass);
  const autoSessionsForSelectedClass = generateAutoSessions(selectedSessionClassData);
  const mergedSessionsForClass = [...autoSessionsForSelectedClass];
  manualSessionsForSelectedClass.forEach(manualSess => {
    const isAttended = historyData.some(h => h.className === selectedSessionClassData?.name && h.date === manualSess.date);
    const syncedStatus = isAttended ? 'Đã điểm danh' : manualSess.status;
    const idx = mergedSessionsForClass.findIndex(s => s.date === manualSess.date);
    if (idx !== -1) mergedSessionsForClass[idx] = { ...mergedSessionsForClass[idx], ...manualSess, status: syncedStatus, id: manualSess._id, isAuto: false };
    else mergedSessionsForClass.push({ ...manualSess, status: syncedStatus, id: manualSess._id, isAuto: false });
  });
  mergedSessionsForClass.sort((a, b) => {
    const [d1, m1, y1] = a.date.split('/'); const [d2, m2, y2] = b.date.split('/');
    return new Date(`${y1}-${m1}-${d1}`).getTime() - new Date(`${y2}-${m2}-${d2}`).getTime();
  });
  const sessionAttendedCount = mergedSessionsForClass.filter(s => s.status === 'Đã điểm danh').length;
  const sessionUpcomingCount = mergedSessionsForClass.filter(s => s.status === 'Chưa điểm danh').length;

  const handleDateChange = (e: any) => {
    const val = e.target.value;
    if (!val) return setSessionForm({ ...sessionForm, dateInput: "", date: "", dayOfWeek: "" });
    const dateObj = new Date(val);
    const days = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ bảy'];
    const [y, m, d] = val.split('-');
    setSessionForm({ ...sessionForm, dateInput: val, date: `${d}/${m}/${y}`, dayOfWeek: days[dateObj.getDay()] });
  };

  const handleSessionSubmit = async (e: any) => {
    e.preventDefault();
    try {
      const payload = { ...sessionForm, classId: sessionSelectedClass };
      let url = "/api/sessions", method = "POST";
      if (isSessionEdit && editSessionId) { url = `/api/sessions/${editSessionId}`; method = "PUT"; }
      const res = await authenticatedFetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (res.ok) {
        setActionNotice({ area: "sessions", tone: "success", text: "Đã lưu thông tin buổi học." });
        setIsSessionModalOpen(false);
        void fetchSessions();
      } else {
        setActionNotice({ area: "sessions", tone: "error", text: "Không thể lưu thông tin buổi học." });
      }
    } catch { setActionNotice({ area: "sessions", tone: "error", text: "Mất kết nối khi lưu buổi học." }); }
  };

  const deleteSession = async (id: string, isAuto: boolean) => {
    if (isAuto) return alert("Không thể xóa buổi học tự động. Bạn chỉ có thể sửa nó.");
    if (confirm("Xoá buổi học này?")) { await authenticatedFetch(`/api/sessions/${id}`, { method: "DELETE" }); fetchSessions(); }
  };

  const openEditSession = (sess: any) => {
    setActionNotice(null);
    const [d, m, y] = sess.date.split('/');
    setSessionForm({ classId: sessionSelectedClass, dateInput: `${y}-${m}-${d}`, date: sess.date, dayOfWeek: sess.dayOfWeek, note: sess.note || "-", status: sess.status });
    if (sess.isAuto === false || sess._id) { setIsSessionEdit(true); setEditSessionId(sess._id || sess.id); }
    else { setIsSessionEdit(false); setEditSessionId(null); }
    setIsSessionModalOpen(true);
  };

  // ================= LỊCH GIẢNG DẠY =================
  const getAllInstructorSessions = () => {
    let all: any[] = [];
    myClasses.forEach(cls => {
      const autoSess = generateAutoSessions(cls);
      const manual = sessionsData.filter(s => s.classId === cls._id);
      let merged = [...autoSess];
      manual.forEach(ms => {
        const isAttended = historyData.some(h => h.className === cls.name && h.date === ms.date);
        const syncedStatus = isAttended ? 'Đã điểm danh' : ms.status;
        const idx = merged.findIndex(s => s.date === ms.date);
        if (idx !== -1) merged[idx] = { ...merged[idx], ...ms, status: syncedStatus, isAuto: false };
        else merged.push({ ...ms, status: syncedStatus, isAuto: false });
      });
      merged = merged.map(m => ({ ...m, classId: cls._id, className: cls.name, subject: cls.subject, shift: cls.shift, room: cls.room }));
      all = [...all, ...merged];
    });
    return all;
  };

  const allInstructorSessions = getAllInstructorSessions();

  const filteredScheduleSessions = allInstructorSessions.filter(s => {
    const matchSub = scheduleSubject === "" || s.subject === scheduleSubject;
    let matchDate = true;
    if (scheduleStartDate && scheduleEndDate) {
      const [d, m, y] = s.date.split('/');
      const sessDate = new Date(`${y}-${m}-${d}`).getTime();
      matchDate = sessDate >= new Date(scheduleStartDate).getTime() && sessDate <= new Date(scheduleEndDate).getTime();
    }
    return matchSub && matchDate;
  });

  const sortedScheduleSessions = [...filteredScheduleSessions].sort((a, b) => {
    const [d1, m1, y1] = a.date.split('/'); const [d2, m2, y2] = b.date.split('/');
    return new Date(`${y1}-${m1}-${d1}`).getTime() - new Date(`${y2}-${m2}-${d2}`).getTime();
  });

  const clearScheduleFilters = () => { setScheduleStartDate(""); setScheduleEndDate(""); setScheduleSubject(""); };

  const getDaysInMonth = (month: number, year: number) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (month: number, year: number) => new Date(year, month, 1).getDay();
  const daysInCurrentMonth = getDaysInMonth(currentMonth, currentYear);
  const firstDay = (getFirstDayOfMonth(currentMonth, currentYear) + 6) % 7;
  const monthNames = ["Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6", "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12"];
  const dayNames = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

  const handlePrevMonth = () => { if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(currentYear - 1); } else setCurrentMonth(currentMonth - 1); };
  const handleNextMonth = () => { if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(currentYear + 1); } else setCurrentMonth(currentMonth + 1); };
  const handleToday = () => { setCurrentMonth(new Date().getMonth()); setCurrentYear(new Date().getFullYear()); };

  const extractTimeFromShift = (shiftStr: string) => { if (!shiftStr) return "-"; const match = shiftStr.match(/\((.*?)\)/); return match ? match[1] : shiftStr; };
  const extractCaFromShift = (shiftStr: string) => { if (!shiftStr) return "-"; return shiftStr.split(' ')[0] + ' ' + shiftStr.split(' ')[1]; };

  const handleJumpToAttendance = (sess: any) => {
    setActiveTab('attendance');
    handleSelectClassForAttendance(sess.classId);
    setAttSelectedDate(sess.date);
  };

  const uniqueSubjects = Array.from(new Set(myClasses.map(c => c.subject)));
  const schedTotalClasses = myClasses.length;
  const schedTotalSessions = allInstructorSessions.length;
  const schedTotalSubjects = uniqueSubjects.length;
  const schedTotalStudents = Array.from(new Set(myClasses.flatMap(c => c.students || []))).length;

if (!user) return <div className={styles.workspace}><LoadingState label="Đang tải không gian giảng viên…" /></div>;

  const todayKey = upcomingDates[0];
  const byDate = (value: string) => value.split("/").reverse().join("-");
  const byShift = (shift?: string) => shift?.match(/Ca\s*(\d+)/i)?.[1] ?? "";
  const agenda = [...allInstructorSessions].sort((a,b) => byDate(a.date).localeCompare(byDate(b.date)) || byShift(a.shift).localeCompare(byShift(b.shift)));
  const todaySessions = agenda.filter(item => item.date === todayKey);
  const nextSession = agenda.find(item => {
    if (byDate(item.date) > byDate(todayKey)) return true;
    const time = item.shift?.match(/(\d{1,2}):(\d{2})/);
    const now = new Date();
    return item.date === todayKey && time && Number(time[1]) * 60 + Number(time[2]) > now.getHours() * 60 + now.getMinutes();
  });
  const sessionRate = mergedSessionsForClass.length ? Math.round(sessionAttendedCount / mergedSessionsForClass.length * 100) : 0;
  const nextClassSession = agenda.find(item => item.classId === sessionSelectedClass && byDate(item.date) >= byDate(todayKey)
    && !["Đã điểm danh", "completed", "cancelled"].includes(item.status));
  const classProgress = (classId: string) => {
    const sessions = agenda.filter(item => item.classId === classId);
    const recorded = sessions.filter(item => item.status === "Đã điểm danh" || item.status === "completed").length;
    const next = sessions.find(item => byDate(item.date) >= byDate(todayKey) && !["Đã điểm danh", "completed", "cancelled"].includes(item.status));
    return { total: sessions.length, recorded, next };
  };
  const visibleQr = selectedSession && qrTimeLeft > 0 && qrExpires > new Date().getTime() && selectedRounds?.open !== false ? qrToken : "";
  const byClass = historyGroups("className").sort((a,b) => b[1] - a[1]);
  const byDay = historyGroups("date").sort((a,b) => byDate(a[0]).localeCompare(byDate(b[0])));
  const dailyMaximum = byDay.reduce((max, [, count]) => Math.max(max, count), 1);
  const degree = (value: number) => histTotal ? value / histTotal * 360 : 0;
  const attendanceByReference = new Map(historyData.filter(row => (row.classId ? row.classId === attSelectedClass : row.className === selectedClassData?.name) && row.date === attSelectedDate)
    .map(row => [studentLookup.historyCode(row.studentName, row.studentId, row.storedStudentCode) || row.studentId || row.studentName, row]));
  const rosterWithRecords = displayedAttendance.map((item, index) => {
    const identity = studentLookup.rosterEntry(item.studentName);
    const stored = attendanceByReference.get(identity.code || item.studentName);
    return { item, index, identity, stored, recordedStatus: item.round ? "Có mặt" : stored?.status };
  });
  const rosterVisible = rosterWithRecords.filter(({ identity, recordedStatus }) =>
    (rosterStatus === "" || (recordedStatus || "unrecorded") === rosterStatus)
    && [identity.name, identity.code].some(value => value.toLocaleLowerCase("vi-VN").includes(rosterSearch.trim().toLocaleLowerCase("vi-VN"))));
  const recordedCount = rosterWithRecords.filter(row => row.recordedStatus).length;
  const classCount = myClasses.filter(cls => cls.status === "Hoạt động").length;

  const classOptions = myClasses.map(cls => <option key={cls._id} value={cls._id}>{cls.name} · {cls.subject}</option>);
  const feedback = actionNotice && <p className={styles.notice} data-tone={actionNotice.tone} role={actionNotice.tone === "success" ? "status" : "alert"}>{actionNotice.text}</p>;
  const viewClass = (classId: string) => {
    const cls = myClasses.find(item => item._id === classId);
    if (cls) openClassDetail(cls);
  };
  const navigate = (tab: string) => {
    setActiveTab(tab);
    if (tab === "history") void fetchAttendanceHistory();
  };
  const stats = (total: number, present: number, late: number, absent: number, label = "Tổng lượt") => [
    { label, value: total, icon: "profile" as const },
    { label: "Có mặt", value: present, icon: "check" as const, tone: "success" as const },
    { label: "Đi muộn", value: late, icon: "clock" as const, tone: "warning" as const },
    { label: "Vắng mặt", value: absent, icon: "cross" as const, tone: "error" as const },
  ];

  return <AcademicLayout className={ui.workspace} activeTab={activeTab} user={user} onLogout={handleLogout} onNavigate={navigate} groups={instructorGroups} role="instructor" dialog={<>
    {presenting && activeTab === "attendance" && selectedSession && selectedClassData && <QRPresentation token={visibleQr} seconds={qrTimeLeft} open={selectedRounds?.open} className={selectedClassData.name} subject={selectedClassData.subject} date={attSelectedDate} shift={selectedClassData.shift} onClose={closePresentation}
      onRenew={canRenewQr ? handleGenerateQR : undefined} renewing={creatingQr} error={actionNotice?.area === "attendance" && actionNotice.tone === "error" ? actionNotice.text : undefined} />}
    {detailId && <AttendanceDetails id={detailId} onClose={() => setDetailId(null)} emerald drawer />}
    {lessonDetail && <ModalFrame title="Chi tiết buổi học" variant="drawer" onClose={() => setLessonDetail(null)}>
      <div><header className={ui.modalHead}><h2>{lessonDetail.subject || "Chi tiết buổi học"}</h2><p>{lessonDetail.className}</p></header>
        <Facts entries={[["Ngày học",lessonDetail.date],["Ca học",lessonDetail.shift],["Phòng",lessonDetail.room],["Trạng thái",lessonDetail.status],["Ghi chú",lessonDetail.note]]} />
        {lessonDetail.classId && <div className={ui.body}><button className={styles.primary} onClick={() => { handleJumpToAttendance(lessonDetail); setLessonDetail(null); }}>Xem bảng điểm danh</button></div>}
      </div>
    </ModalFrame>}
    {isSessionModalOpen && <ModalFrame title="Thông tin buổi học" variant="drawer" onClose={() => setIsSessionModalOpen(false)}>
      <div className="max-w-lg">
        <header className={ui.modalHead}><h2>{isSessionEdit ? "Sửa buổi học" : "Thông tin buổi học"}</h2></header>
        <form className={ui.form} onSubmit={handleSessionSubmit}>
          {actionNotice?.area === "sessions" && feedback}
          <label className={styles.field}>Ngày học<input type="date" lang="vi-VN" required value={sessionForm.dateInput} onChange={handleDateChange} disabled={!isSessionEdit && editSessionId !== null} /></label>
          {sessionForm.dayOfWeek && <p className={styles.muted}>{sessionForm.dayOfWeek} · {sessionForm.date}</p>}
          <label className={styles.field}>Ghi chú<textarea rows={3} value={sessionForm.note} onChange={event => setSessionForm({ ...sessionForm, note: event.target.value })} /></label>
          <label className={styles.field}>Trạng thái điểm danh<select value={sessionForm.status} onChange={event => setSessionForm({ ...sessionForm, status: event.target.value })}>
            <option>Chưa điểm danh</option><option>Đã điểm danh</option>
          </select></label>
          <div className={ui.formActions}><button type="button" className={styles.button} onClick={() => setIsSessionModalOpen(false)}>Hủy</button><button type="submit" className={styles.primary}>Lưu buổi học</button></div>
        </form>
      </div>
    </ModalFrame>}
    {isClassDetailModalOpen && selectedClassDetail && <ModalFrame title="Chi tiết lớp học" variant="drawer" onClose={() => setIsClassDetailModalOpen(false)}>
      <div className="max-w-3xl">
        <header className={ui.modalHead}><h2>{selectedClassDetail.name}</h2><p className={styles.muted}>{selectedClassDetail.subject}</p></header>
        <Facts entries={[
          ["Chuyên ngành", selectedClassDetail.major], ["Giảng viên", selectedClassDetail.instructor], ["Phòng học", selectedClassDetail.room],
          ["Ca học", selectedClassDetail.shift], ["Ngày học", selectedClassDetail.scheduleDays?.join(", ") || selectedClassDetail.days],
          ["Ngày bắt đầu", formatDate(selectedClassDetail.startDate)], ["Tổng buổi", selectedClassDetail.totalSessions ?? "—"],
          ["Sĩ số", selectedClassDetail.students?.length || 0], ["Sức chứa", selectedClassDetail.maxStudents], ["Trạng thái", selectedClassDetail.status],
          ["Ngày tạo", formatDate(selectedClassDetail.createdAt)], ["Cập nhật", formatDate(selectedClassDetail.updatedAt)],
        ]} />
        <div className={ui.body}><h3>Mô tả</h3><p className={styles.muted}>{selectedClassDetail.description || "Chưa có mô tả."}</p></div>
        <div className={ui.body}>
          <div className={ui.detailHeader}><h3>Danh sách sinh viên ({classRoster.length})</h3>
            <ExcelExportButton empty={!classRoster.length} emptyMessage="Lớp chưa có sinh viên để xuất" onExport={() => exportClassRoster(selectedClassDetail.name, classRoster)} />
          </div>
          <ol className={ui.classRoster}>{classRoster.map((student,index) => <li key={index}>
            <strong>{index + 1}. {student.name}</strong> {student.code && <Badge>{student.code}</Badge>}
            {student.email && <p className={styles.muted}>{student.email}</p>}
          </li>)}</ol>
        </div>
      </div>
    </ModalFrame>}
  </>}>
    {actionNotice?.area === activeTab && !isSessionModalOpen && feedback}
    {activeTab !== "profile" && activeTab !== "assignments" && (workspaceLoad.pending
      ? <LoadingState label="Đang tải lớp học, buổi học và điểm danh…" />
      : workspaceLoad.failed.length > 0 && <div className={styles.notice} data-tone="error">
        <p role="alert">Không tải được {workspaceLoad.failed.join(", ")}. Số liệu có thể chưa đầy đủ.</p>
        <button type="button" className={styles.button} onClick={() => { setWorkspaceLoad({ pending: true, failed: [] }); void loadWorkspace(user.name); }}>Tải lại dữ liệu</button>
      </div>)}

    {activeTab === "schedule" && !workspaceLoad.pending && <>
      <section className={styles.welcome + " " + ui.banner}>
        <div><p><Icon name="calendar" size={17} />{todayKey}</p><h2>Chào {user.name}</h2>
          <p>{todaySessions.length ? "Hôm nay có " + todaySessions.length + " buổi giảng dạy." : "Hôm nay không có buổi giảng dạy."}</p>
          {nextSession && <p>Tiếp theo: {nextSession.subject} · {nextSession.date} · {extractCaFromShift(nextSession.shift)}</p>}
        </div>
        <button type="button" className={styles.lightAction} onClick={() => navigate("attendance")}><Icon name="qr" size={18} />Đến trang điểm danh</button>
      </section>
      <StatCards items={[
        { label: "Lớp đang dạy", value: schedTotalClasses, icon: "classes" },
        { label: "Tổng số buổi học", value: schedTotalSessions, icon: "calendar" },
        { label: "Môn học", value: schedTotalSubjects, icon: "book" },
        { label: "Sinh viên", value: schedTotalStudents, icon: "profile" },
      ]} />
      <div className={ui.scheduleGrid}>
        <SectionCard title={scheduleViewMode === "calendar" ? monthNames[currentMonth] + " · " + currentYear : "Danh sách buổi giảng"}
          action={<div className={styles.inlineActions}>
            {scheduleViewMode === "calendar" && <>
              <button type="button" className={styles.button} aria-label="Tháng trước" onClick={handlePrevMonth}><Icon name="left" size={18} /></button>
              <button type="button" className={styles.button} onClick={handleToday}>Hôm nay</button>
              <button type="button" className={styles.button} aria-label="Tháng sau" onClick={handleNextMonth}><Icon name="right" size={18} /></button>
            </>}
            <div className={styles.tabs} role="group" aria-label="Chế độ xem lịch">
              <button type="button" aria-pressed={scheduleViewMode === "calendar"} onClick={() => setScheduleViewMode("calendar")}><Icon name="calendar" size={17} />Lịch</button>
              <button type="button" aria-pressed={scheduleViewMode === "list"} onClick={() => setScheduleViewMode("list")}><Icon name="history" size={17} />Danh sách</button>
            </div>
          </div>}>
          <FilterToolbar onClear={clearScheduleFilters}>
            <DateRange start={scheduleStartDate} end={scheduleEndDate} onStart={setScheduleStartDate} onEnd={setScheduleEndDate} />
            <label className={styles.field}>Môn học<select value={scheduleSubject} onChange={event => setScheduleSubject(event.target.value)}>
              <option value="">Tất cả môn học</option>{uniqueSubjects.map(subject => <option key={subject} value={subject}>{subject}</option>)}
            </select></label>
          </FilterToolbar>
          {scheduleViewMode === "calendar" ? <>
            <div className={ui.calendarKey}>
              <ul className={styles.calendarLegend} aria-label="Màu theo ca học"><li data-subject-tone="0"><i />Ca 1–2</li><li data-subject-tone="1"><i />Ca 3–4</li><li data-subject-tone="2"><i />Ca 5–6</li></ul>
            </div>
            <div className={"lms-calendar-scroll " + styles.calendarScroll} tabIndex={0} role="region" aria-label="Lịch giảng dạy theo tháng">
              <div className={styles.calendarDays}>{dayNames.map(day => <div key={day}>{day}</div>)}</div>
              <div className={styles.calendarGrid}>
                {Array.from({ length: firstDay }, (_,index) => <div className={styles.calendarBlank} key={"start-" + index} />)}
                {Array.from({ length: daysInCurrentMonth }, (_,index) => {
                  const day = index + 1;
                  const date = String(day).padStart(2,"0") + "/" + String(currentMonth + 1).padStart(2,"0") + "/" + currentYear;
                  return <div className={styles.calendarDay} data-today={date === todayKey} key={date}>
                    <time dateTime={byDate(date)} aria-current={date === todayKey ? "date" : undefined}>{day}</time>
                    {filteredScheduleSessions.filter(session => session.date === date).map((session,i) => {
                      const shift = Number(byShift(session.shift));
                      return <button type="button" key={session.classId + "-" + i} className={styles.calendarEvent + " " + ui.event}
                        data-subject-tone={shift >= 1 ? Math.min(2,Math.floor((shift - 1) / 2)) : 4} onClick={() => handleJumpToAttendance(session)} title={"Điểm danh " + session.className}>
                        <strong>{session.className}</strong><span>{session.subject}</span><span>{session.room || "—"} · {extractCaFromShift(session.shift)}</span>
                      </button>;
                    })}
                  </div>;
                })}
                {Array.from({ length: (7 - (firstDay + daysInCurrentMonth) % 7) % 7 }, (_,index) => <div className={styles.calendarBlank} key={"end-" + index} />)}
              </div>
            </div>
          </> : sortedScheduleSessions.length ? <DataTable label="Danh sách buổi giảng" columns={["Ngày", "Lớp / Môn học", "Ca học", "Phòng", "Ghi chú", "Thao tác"]}>
            {sortedScheduleSessions.map((session,index) => <tr key={session.classId + "-" + session.date + "-" + index}>
              <td><div><strong>{session.date}</strong><small>{session.dayOfWeek}</small></div></td>
              <td><div><strong>{session.className}</strong><small>{session.subject}</small></div></td>
              <td><div><Badge>{extractCaFromShift(session.shift)}</Badge><small>{extractTimeFromShift(session.shift)}</small></div></td>
              <td><Badge>{session.room || "—"}</Badge></td><td><span>{session.note || "—"}</span></td>
              <td><div className={styles.inlineActions}><button type="button" className={styles.button} onClick={() => viewClass(session.classId)}>Chi tiết lớp</button><button type="button" className={styles.button} onClick={() => handleJumpToAttendance(session)}>Điểm danh</button></div></td>
            </tr>)}
          </DataTable> : <EmptyState icon="calendar" title={myClasses.length ? "Không có buổi giảng phù hợp" : "Chưa được phân công lớp"} />}
        </SectionCard>
        <div className={styles.stack}>
          <SectionCard title="Lịch dạy hôm nay">
            {todaySessions.length ? <ul className={ui.agenda + " " + ui.todayAgenda}>{todaySessions.map((item,index) => <li key={item.classId + "-" + index}>
              <div><strong>{item.subject}</strong><p>{item.className} · {item.room || "Chưa có phòng"}</p><p>{extractTimeFromShift(item.shift)}</p></div>
              <div><Badge tone="primary">{extractCaFromShift(item.shift)}</Badge><button type="button" className={styles.button} onClick={() => handleJumpToAttendance(item)}>Điểm danh</button></div>
            </li>)}</ul> : <EmptyState icon="calendar" title="Hôm nay không có lịch dạy" />}
          </SectionCard>
          {nextSession && <SectionCard title="Buổi dạy tiếp theo" action={<button type="button" className={styles.button} onClick={() => setLessonDetail(nextSession)}>Chi tiết</button>}>
            <div className={ui.body}><strong>{nextSession.subject} · {nextSession.className}</strong><p>{nextSession.date} · {extractTimeFromShift(nextSession.shift)} · {nextSession.room || "Chưa có phòng"}</p>
              {(() => {
                const time = nextSession.shift?.match(/(\d{1,2}):(\d{2})/);
                if (!time) return null;
                const start = new Date(byDate(nextSession.date) + "T" + time[1].padStart(2,"0") + ":" + time[2] + ":00");
                const minutes = Math.ceil((start.getTime() - new Date().getTime()) / 60_000);
                if (!Number.isFinite(minutes) || minutes < 0) return null;
                return <p className={styles.muted}>Còn {minutes >= 1440 ? Math.floor(minutes/1440) + " ngày " : ""}{minutes >= 60 ? Math.floor(minutes/60)%24 + " giờ " : ""}{minutes%60} phút</p>;
              })()}
            </div>
          </SectionCard>}
          {!assignmentData.loading && !assignmentData.error && <SectionCard title="Bài nộp cần chấm" action={<button type="button" className={styles.button} onClick={() => navigate("assignments")}>Mở Bài tập</button>}>
            <div className={ui.body}><strong>{assignmentData.assignments.reduce((total, item) => total + submissionCounts(item).ungraded, 0)}</strong> bài nộp đang chờ chấm</div>
          </SectionCard>}
          {myClasses.length > 0 && <SectionCard title="Lớp phụ trách" action={<button className={styles.button} type="button" onClick={() => navigate("classes")}>Xem tất cả</button>}>
            <ul className={ui.agenda}>{myClasses.slice(0,5).map(cls => <li key={cls._id}><div><strong>{cls.name}</strong><p>{cls.subject}</p></div><div><Badge>{cls.students?.length || 0} SV</Badge></div></li>)}</ul>
          </SectionCard>}
        </div>
      </div>
    </>}

    {activeTab === "classes" && !workspaceLoad.pending && <>
      <StatCards items={[
        { label: "Lớp phụ trách", icon: "classes", value: schedTotalClasses },
        { label: "Sinh viên", icon: "profile", value: schedTotalStudents },
        { label: "Lớp hoạt động", icon: "check", value: classCount },
        { label: "Buổi đã lên lịch", icon: "calendar", value: schedTotalSessions },
      ]} />
      <SectionCard title="Danh sách lớp" description={displayedClasses.length + " lớp phù hợp"}
        action={<div className={styles.tabs} role="group" aria-label="Kiểu xem lớp học">
          {(["table", "grid"] as const).map(view => <button key={view} type="button" aria-pressed={classView === view} onClick={() => {
            setClassView(view);
            try { localStorage.setItem("lms.instructor.classView", view); } catch { /* Storage is optional. */ }
          }}>{view === "table" ? "Dạng bảng" : "Dạng lưới"}</button>)}
        </div>}>
        <FilterToolbar onClear={handleClearClassFilters}>
          <label className={styles.field}>Tìm lớp<input type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Tên lớp, môn học hoặc phòng…" /></label>
          <label className={styles.field}>Ca học<select value={shiftFilter} onChange={event => setShiftFilter(event.target.value)}>
            <option value="">Tất cả ca</option>{Array.from(new Set<string>(myClasses.map(cls => cls.shift).filter(Boolean))).map(shift => <option key={shift} value={shift}>{shift}</option>)}
          </select></label>
        </FilterToolbar>
        {displayedClasses.length ? classView === "grid" ? <div className={ui.classGrid}>
          {displayedClasses.map(cls => {
            const { total, recorded, next } = classProgress(cls._id);
            return <article key={cls._id} className={styles.card + " " + ui.classTile}>
              <h3>{cls.name}</h3><p className={styles.muted}>{cls.subject}</p>
              <p>{cls.room || "Chưa có phòng"} · {extractCaFromShift(cls.shift)} · {cls.students?.length || 0} sinh viên</p>
              {total > 0 && <><Progress value={recorded / total * 100} label={"Tiến độ " + cls.name} /><p>{recorded}/{total} buổi đã ghi nhận · {Math.round(recorded / total * 100)}%</p></>}
              {next && <p className={styles.muted}>Buổi theo lịch: {next.date}</p>}
              <button type="button" className={styles.button} onClick={() => openClassDetail(cls)}>Chi tiết</button>
            </article>;
          })}
        </div> : <DataTable label="Lớp phụ trách" columns={["Tên lớp / Môn học", "Chuyên ngành", "Ca học", "Ngày học", "Phòng", "Sĩ số", "Ngày bắt đầu / Tiến độ", "Thao tác"]}>
          {displayedClasses.map(cls => {
            const { total, recorded } = classProgress(cls._id);
            return <tr key={cls._id}>
              <td><div><strong>{cls.name}</strong><small>{cls.subject}</small></div></td><td><span>{cls.major || "—"}</span></td>
              <td><Badge>{extractCaFromShift(cls.shift)}</Badge></td><td><span>{cls.scheduleDays?.join(", ") || cls.days || "—"}</span></td>
              <td><Badge>{cls.room || "—"}</Badge></td><td><span>{cls.students?.length || 0}{cls.maxStudents ? "/" + cls.maxStudents : ""}</span></td>
              <td><div>{formatDate(cls.startDate)}{total > 0 && <><small>{recorded}/{total} buổi đã ghi nhận</small><Progress value={recorded / total * 100} label={"Tiến độ " + cls.name} /></>}</div></td>
              <td><button type="button" className={styles.button} onClick={() => openClassDetail(cls)}>Chi tiết</button></td>
            </tr>;
          })}
        </DataTable> : workspaceLoad.failed.length === 0 && <EmptyState icon="classes" title={myClasses.length ? "Không tìm thấy lớp phù hợp" : "Chưa được phân công lớp"} description={myClasses.length ? "Thử đổi ca học hoặc từ khóa." : "Các lớp được phân công sẽ xuất hiện tại đây."} />}
      </SectionCard>
    </>}

    {activeTab === "sessions" && !workspaceLoad.pending && <>
      <SectionCard title="Chọn lớp để xem buổi học">
        <FilterToolbar><label className={styles.field}>Lớp học<select aria-label="Lớp học" value={sessionSelectedClass} onChange={event => setSessionSelectedClass(event.target.value)}>
          <option value="">Chọn lớp học…</option>{classOptions}
        </select></label></FilterToolbar>
      </SectionCard>
      {selectedSessionClassData ? <>
        <StatCards items={[
          { label: "Tổng buổi học", value: mergedSessionsForClass.length, icon: "calendar" },
          { label: "Đã điểm danh", value: sessionAttendedCount, icon: "check", tone: "success" },
          { label: "Chưa điểm danh", value: sessionUpcomingCount, icon: "clock", tone: "warning" },
          { label: "Tỷ lệ đã điểm danh", value: sessionRate + "%", icon: "target" },
        ]} />
        <SectionCard title={selectedSessionClassData.name} description={selectedSessionClassData.subject}
          action={<div className={styles.tabs} role="group" aria-label="Kiểu xem buổi học">
            <button type="button" aria-pressed={sessionView === "table"} onClick={() => setSessionView("table")}>Dạng bảng</button>
            <button type="button" aria-pressed={sessionView === "timeline"} onClick={() => setSessionView("timeline")}>Dòng thời gian</button>
          </div>}>
          <Facts entries={[["Phòng",selectedSessionClassData.room],["Ca học",selectedSessionClassData.shift],["Ngày học",selectedSessionClassData.scheduleDays?.join(", ")],
            ["Buổi kế tiếp theo lịch",nextClassSession?.date]]} />
          <div className={ui.body}><Progress value={sessionRate} label="Tỷ lệ buổi đã điểm danh" /></div>
          {mergedSessionsForClass.length ? sessionView === "timeline" ? <ol className={ui.timeline}>
            {mergedSessionsForClass.map((session,index) => <li key={session.id || session.date}>
              <div><strong>Buổi {index+1} · {session.date}</strong><p>{session.dayOfWeek} · {extractCaFromShift(selectedSessionClassData.shift)} · {selectedSessionClassData.room || "—"}</p>
                <Badge tone={session.status === "Đã điểm danh" ? "success" : "neutral"}>{session.status || "—"}</Badge>
                {historyData.some(row => (row.classId ? row.classId === sessionSelectedClass : row.className === selectedSessionClassData.name) && row.date === session.date) && <p>{historyData.filter(row => (row.classId ? row.classId === sessionSelectedClass : row.className === selectedSessionClassData.name) && row.date === session.date).length} bản ghi điểm danh</p>}
              </div>
              <div className={styles.inlineActions}>
                <button type="button" className={styles.button} onClick={() => setLessonDetail({ ...session, classId: sessionSelectedClass, className: selectedSessionClassData.name, subject: selectedSessionClassData.subject, shift: selectedSessionClassData.shift, room: selectedSessionClassData.room })}>Chi tiết buổi</button>
                <button type="button" className={styles.button} onClick={() => openEditSession(session)}>Sửa buổi</button>
                {!session.isAuto && <button type="button" className={styles.button} onClick={() => void deleteSession(session.id, session.isAuto)}>Xóa buổi bổ sung</button>}
              </div>
            </li>)}
          </ol> : <DataTable label="Buổi học của lớp" columns={["Buổi", "Ngày học", "Ca / Phòng", "Trạng thái", "Ghi chú", "Thao tác"]}>
            {mergedSessionsForClass.map((session,index) => <tr key={session.id || session.date}>
              <td><span>{index + 1}</span></td><td><div><strong>{session.date}</strong><small>{session.dayOfWeek}</small></div></td>
              <td><div><Badge>{extractCaFromShift(selectedSessionClassData.shift)}</Badge><small>{selectedSessionClassData.room || "—"}</small></div></td>
              <td><Badge tone={session.status === "Đã điểm danh" ? "success" : "neutral"}>{session.status || "—"}</Badge></td>
              <td><span>{session.note || "—"}</span></td>
              <td><div className={styles.inlineActions}>
                <button type="button" className={styles.button} onClick={() => viewClass(session.classId || sessionSelectedClass)}>Chi tiết lớp</button>
                <button type="button" className={styles.button} onClick={() => setLessonDetail({ ...session, classId: sessionSelectedClass, className: selectedSessionClassData.name, subject: selectedSessionClassData.subject, shift: selectedSessionClassData.shift, room: selectedSessionClassData.room })}>Chi tiết buổi</button>
                <button type="button" className={styles.button} onClick={() => openEditSession(session)}>Sửa buổi</button>
                {!session.isAuto && <button type="button" className={styles.button} onClick={() => void deleteSession(session.id, session.isAuto)}>Xóa buổi bổ sung</button>}
              </div></td>
            </tr>)}
          </DataTable> : <EmptyState icon="calendar" title="Lớp chưa có buổi học" description="Kiểm tra ngày bắt đầu và lịch học của lớp." />}
        </SectionCard>
      </> : <div className={styles.card}><EmptyState icon="classes" title="Chưa chọn lớp học" description="Chọn một lớp để xem lịch, trạng thái và ghi chú từng buổi." /></div>}
    </>}

    {activeTab === "attendance" && !workspaceLoad.pending && <>
      <SectionCard title="Điều khiển phiên" description={selectedClassData && attSelectedDate ? selectedClassData.name + " · " + selectedClassData.subject : undefined}
        action={<button type="button" className={styles.button} onClick={() => navigate("history")}>Xem lịch sử</button>}>
        <FilterToolbar>
          <label className={styles.field}>Lớp học<select aria-label="Lớp học" disabled={creatingQr || closingSession} value={attSelectedClass} onChange={event => { closePresentation(); handleSelectClassForAttendance(event.target.value); }}><option value="">Chọn lớp học…</option>{classOptions}</select></label>
          <label className={styles.field}>Buổi học / Ngày<select aria-label="Buổi học / Ngày" disabled={creatingQr || closingSession} value={attSelectedDate} onChange={event => { closePresentation(); setAttSelectedDate(event.target.value); }}>
            <option value="">Chọn ngày…</option>
            {attSelectedDate && !upcomingDates.includes(attSelectedDate) && <option>{attSelectedDate}</option>}
            {upcomingDates.map(date => <option key={date}>{date}</option>)}
          </select></label>
          <button type="button" className={styles.button} disabled={!attSelectedClass || !attSelectedDate} onClick={() => { setFaceRoundReload(n => n + 1); void fetchAttendanceHistory(); }}><Icon name="refresh" size={17} />Tải lại</button>
          <button type="button" className={styles.primary} disabled={!attSelectedClass || Boolean(visibleQr) || creatingQr || closingSession || Boolean(selectedSession && !selectedRounds)} onClick={handleGenerateQR}><Icon name="qr" size={17} />{creatingQr ? "Đang tạo mã QR…" : canRenewQr ? "Tạo mã QR mới" : "Mở buổi và tạo QR"}</button>
        </FilterToolbar>
        {selectedClassData && attSelectedDate && <Facts entries={[["Phòng học",selectedClassData.room],["Ca học",selectedClassData.shift],["Sĩ số",attTotalStudents]]} />}
      </SectionCard>
      {selectedClassData && attSelectedDate ? <>
        <div className={ui.attendanceGrid}>
          <SectionCard title="Mã QR điểm danh">
            <div className={ui.qrPanel}>
              <Badge tone={selectedRounds?.open ? "success" : "neutral"}>{selectedRounds ? selectedRounds.open ? "Phiên đang mở" : "Phiên chưa mở hoặc đã đóng" : "Chưa xác định phiên"}</Badge>
              {visibleQr ? <>
                <QRCodeSVG className={ui.qrCode} value={visibleQr} size={qrSize} marginSize={4} title="Mã QR điểm danh của phiên hiện tại" />
                <p role="status">QR còn hiệu lực <strong>{qrTimeLeft} giây</strong></p>
                <button type="button" className={styles.primary} onClick={() => setPresenting(true)}><Icon name="qr" size={18} />Trình chiếu QR</button>
                <Progress value={qrTimeLeft / 60 * 100} label="Thời gian hiệu lực QR" />
                <div className={styles.inlineActions}>
                  <button type="button" className={styles.button} aria-label="Thu nhỏ QR" onClick={() => setQrSize(size => Math.max(56, size - 24))}>−</button>
                  <span className={styles.muted}>{qrSize}px</span>
                  <button type="button" className={styles.button} aria-label="Phóng to QR" onClick={() => setQrSize(size => Math.min(180, size + 24))}>+</button>
                </div>
              </> : <EmptyState icon="qr" title="Chưa có mã QR còn hiệu lực" description="Bấm Mở buổi và tạo QR để lấy mã cho phiên do máy chủ xác định." />}
              {selectedSession && selectedRounds?.open !== false && <button type="button" className={styles.button} disabled={closingSession || creatingQr} onClick={() => void closeSelectedSession()}>
                {closingSession ? "Đang đóng phiên…" : "Đóng phiên"}
              </button>}
            </div>
          </SectionCard>
          <div className={styles.stack}>
            <StatCards items={[
              ...stats(attTotalStudents, rosterWithRecords.filter(row => row.recordedStatus === "Có mặt").length,
                rosterWithRecords.filter(row => row.recordedStatus === "Muộn").length,
                rosterWithRecords.filter(row => row.recordedStatus === "Vắng").length, "Sĩ số"),
              { label: "Chưa ghi nhận", value: rosterWithRecords.filter(row => !row.recordedStatus).length, icon: "history" },
            ]} />
            <SectionCard title="Danh sách điểm danh" description="Trạng thái chỉnh sửa là bản nháp cho đến khi lưu."
              action={<button type="button" className={styles.primary} disabled={!attendanceList.length} onClick={handleSaveAttendance}>Lưu điểm danh</button>}>
              <FilterToolbar>
                {["Có mặt","Vắng","Muộn"].map(status => <button type="button" key={status} className={styles.button} onClick={() => handleBulkAttendance(status)}>Tất cả {status.toLocaleLowerCase("vi-VN")}</button>)}
              </FilterToolbar>
              <div className={ui.body}><p><strong>{recordedCount}/{attTotalStudents}</strong> sinh viên có bản ghi</p><Progress value={attTotalStudents ? recordedCount / attTotalStudents * 100 : 0} label="Tỷ lệ sinh viên có bản ghi điểm danh" /></div>
              <FilterToolbar onClear={() => { setRosterSearch(""); setRosterStatus(""); }}>
                <label className={styles.field}>Tìm sinh viên<input type="search" value={rosterSearch} onChange={event => setRosterSearch(event.target.value)} placeholder="Họ tên hoặc mã sinh viên" /></label>
                <label className={styles.field}>Trạng thái ghi nhận<select aria-label="Trạng thái ghi nhận" value={rosterStatus} onChange={event => setRosterStatus(event.target.value)}>
                  <option value="">Tất cả</option><option value="Có mặt">Có mặt</option><option value="Muộn">Đi muộn</option><option value="Vắng">Vắng mặt</option><option value="unrecorded">Chưa điểm danh</option>
                </select></label>
              </FilterToolbar>
              {faceRoundError && <p className={styles.notice} data-tone="error" role="alert">{faceRoundError}</p>}
              {rosterVisible.length ? <DataTable label="Danh sách điểm danh" columns={["STT", "Sinh viên", "Đã ghi nhận", "Bản nháp", "Ghi chú"]}>
                {rosterVisible.map(({item,index,identity,stored}) => {
                  const round = item.round;
                  return <tr key={index}>
                    <td><span>{index + 1}</span></td>
                    <td><div><strong>{identity.name || item.studentName}</strong>{identity.code && <small>{identity.code}</small>}</div></td>
                    <td><div>
                      {round ? <><Badge tone="success">{round.secondAt ? "Khuôn mặt · lần 2" : "Khuôn mặt · lần 1"}</Badge>
                        {(round.secondAt || round.firstAt || stored?.time) && <small>{attendanceTime(round.secondAt || round.firstAt) || stored?.time}</small>}
                        {selectedRounds?.open && !round.secondOpen && !round.secondAt && <button type="button" className={styles.button} disabled={Boolean(openingSecond)} onClick={() => void openSecond(round)}>Mở điểm danh lần 2</button>}
                        {round.secondOpen && !round.secondAt && selectedRounds?.open && <small>Đã mở lần 2</small>}
                      </> : stored ? <><Badge tone={attendanceTone(stored.status)}>{stored.status}</Badge><small>{methodName(stored.method)}{stored.time && " · " + stored.time}</small></> : <span className={styles.muted}>Chưa ghi nhận</span>}
                    </div></td>
                    <td><label className={styles.field}><select aria-label={"Trạng thái của " + identity.name} disabled={Boolean(round)} value={item.status} onChange={event => handleStatusChange(index, event.target.value)}><option>Có mặt</option><option>Vắng</option><option>Muộn</option></select></label></td>
                    <td><label className={styles.field}><input aria-label={"Ghi chú cho " + identity.name} value={item.note} onChange={event => handleNoteChange(index, event.target.value)} placeholder="Ghi chú…" /></label></td>
                  </tr>;
                })}
              </DataTable> : <EmptyState icon="profile" title={attTotalStudents ? "Không có sinh viên phù hợp" : "Lớp chưa có sinh viên"} />}
            </SectionCard>
          </div>
        </div>
      </> : <div className={styles.card}><EmptyState icon="qr" title={selectedClassData ? "Chưa chọn ngày" : "Chưa chọn lớp học"} description="Chọn lớp và ngày để xem danh sách hoặc mở phiên điểm danh." /></div>}
    </>}

    {activeTab === "history" && !workspaceLoad.pending && <>
      <StatCards items={stats(histTotal, histPresent, histLate, histAbsent)} />
      {histTotal > 0 && <div className={ui.analyticsGrid}><SectionCard title="Phân bố trạng thái" description="Theo bộ lọc đang áp dụng">
        <div className={ui.distribution}>
          <div className={ui.donut} aria-hidden="true" style={{ background: "conic-gradient(var(--success) 0 " + degree(histPresent) +
              "deg, var(--warning) 0 " + degree(histPresent + histLate) + "deg, var(--error) 0 " + degree(histPresent + histLate + histAbsent) +
              "deg, var(--line) 0 360deg)" }}><strong>{histTotal}</strong></div>
          <div className={styles.inlineActions}><Badge tone="success">Có mặt {histPresent}</Badge><Badge tone="warning">Đi muộn {histLate}</Badge><Badge tone="error">Vắng {histAbsent}</Badge>
            {histTotal > histPresent + histLate + histAbsent && <Badge>Khác {histTotal - histPresent - histLate - histAbsent}</Badge>}
          </div>
        </div>
      </SectionCard>
      {byClass.length > 0 && <SectionCard title="Bản ghi theo lớp">
        <ul className={ui.chartRows}>{byClass.map(([label,count]) => <li key={label}><div><strong>{label}</strong> <span>· {count} bản ghi</span></div>
          <Progress value={count/byClass[0][1]*100} label={label + ": " + count + " bản ghi"} /></li>)}</ul>
      </SectionCard>}
      {byDay.length > 1 && <SectionCard title="Xu hướng ghi nhận" description="Số bản ghi theo ngày">
        <ul className={ui.chartRows}>{byDay.map(([label,count]) => <li key={label}><div><strong>{label}</strong> <span>· {count} bản ghi</span></div>
          <Progress value={count/dailyMaximum*100} label={label + ": " + count + " bản ghi"} /></li>)}</ul>
      </SectionCard>}</div>}
      <SectionCard title="Bản ghi điểm danh" action={<ExcelExportButton empty={!filteredHistory.length}
        emptyMessage="Không có dữ liệu điểm danh để xuất" onExport={() => exportAttendanceHistory(filteredHistory)} />}>
        <FilterToolbar onClear={clearHistoryFilters}>
          <label className={styles.field}>Lớp học<select value={historyFilterClass} onChange={event => setHistoryFilterClass(event.target.value)}>
            <option value="">Tất cả lớp học</option>{myClasses.map(cls => <option key={cls._id} value={cls.name}>{cls.name}</option>)}
          </select></label>
          <label className={styles.field}>Trạng thái<select value={historyFilterStatus} onChange={event => setHistoryFilterStatus(event.target.value)}>
            <option value="">Tất cả</option><option>Có mặt</option><option value="Muộn">Đi muộn</option><option>Vắng</option>
          </select></label>
          <DateRange start={historyStartDate} end={historyEndDate} onStart={setHistoryStartDate} onEnd={setHistoryEndDate} />
          <label className={styles.field}>Sinh viên<input type="search" value={historySearch} onChange={event => setHistorySearch(event.target.value)} placeholder="Họ tên hoặc mã sinh viên…" /></label>
        </FilterToolbar>
        {filteredHistory.length ? <DataTable label="Lịch sử điểm danh" columns={["STT","Sinh viên","Lớp học","Ngày / Ca","Trạng thái","Ghi chú","Giờ ghi nhận","Thao tác"]}>
          {filteredHistory.map((item,index) => <tr key={item.id}>
            <td><span>{index + 1}</span></td><td><div><strong>{item.studentName}</strong>{item.studentCode && <small>{item.studentCode}</small>}</div></td>
            <td><div><strong>{item.className}</strong><small>{item.subjectName}</small></div></td><td><div>{item.date}{item.shift && <small>{item.shift}</small>}</div></td>
            <td><Badge tone={attendanceTone(item.status)}>{item.status}</Badge></td><td><span>{item.note || "—"}</span></td>
            <td><span>{item.time || "—"}</span></td><td><button className={styles.button} type="button" onClick={() => setDetailId(item.id)}>Xem chi tiết</button></td>
          </tr>)}
        </DataTable> : !workspaceLoad.failed.includes("lịch sử điểm danh") && <EmptyState icon="history" title={historyData.length ? "Không có bản ghi phù hợp" : "Chưa có dữ liệu điểm danh"} description={historyData.length ? "Đổi ngày, lớp hoặc từ khóa để tìm lại." : "Các lượt đã lưu sẽ xuất hiện ở đây."} />}
      </SectionCard>
    </>}

    {activeTab === "assignments" && <InstructorAssignments user={user} myClasses={myClasses} usersData={usersData} assignmentData={assignmentData} />}
    {activeTab === "profile" && <div className={ui.profileLayout}><ProfileSettings instructor onNameChange={name => setUser((current: typeof user) => ({ ...current, name }))} /></div>}
  </AcademicLayout>;
}
