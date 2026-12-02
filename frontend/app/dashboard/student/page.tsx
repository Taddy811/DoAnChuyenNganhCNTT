/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import styles from "./student.module.css";
import { Icon, SectionCard, StatCards, Badge, EmptyState, LoadingState, Progress, AttendanceChart, DateRange, FilterToolbar, attendanceTone } from "./StudentUI";
import { useMobileLayout } from '@/lib/useResponsiveLayout';
import StudentLayout, { studentShortcuts } from "./StudentLayout";
import ResponsiveTable from '@/components/ResponsiveTable';
import AttendanceDetails from '@/components/AttendanceDetails';
import { deviceLocation } from '@/lib/api';
import { authenticatedFetch } from '@/lib/api';
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Scanner } from '@yudiel/react-qr-scanner'; // Thư viện quét QR
import ProfileSettings from "@/components/ProfileSettings";
import FaceScan from "@/components/FaceScan";
import StudentAssignments, { getPendingAssignments, useStudentAssignments } from "@/components/StudentAssignments";

const scannerConstraints: MediaTrackConstraints = { facingMode: "environment" };

const shortShift = (shift?: string) => shift?.split(" (")[0] || "—";

function classPercent(progress: { attended: number; total: number }) {
  return progress.total > 0 ? progress.attended / progress.total * 100 : 0;
}

export default function StudentDashboard() {
  const [detailId, setDetailId] = useState<string | null>(null);
  const qrAttempt = useRef<AbortController | null>(null);
  const gpsConsent = true;
  const [user, setUser] = useState<any>(null);
  const assignmentData = useStudentAssignments(user);
  const router = useRouter();

  const [activeTab, setActiveTab] = useState("dashboard"); 

  // ================= STATE DỮ LIỆU CHUNG =================
  const [myClasses, setMyClasses] = useState<any[]>([]);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [sessionsData, setSessionsData] = useState<any[]>([]);
  const [workspaceData, setWorkspaceData] = useState<{ loading: boolean; failed: string[] }>({ loading: true, failed: [] });

  // ================= STATE QUẢN LÝ QR =================
  const [scanStatus, setScanStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [scanMethod, setScanMethod] = useState<"qr" | "face">("qr");
  const [cameraError, setCameraError] = useState('');
  const [qrGps, setQrGps] = useState<{ token: string; busy: boolean; message: string } | null>(null);

  useEffect(() => () => {
    qrAttempt.current?.abort();
    qrAttempt.current = null;
    setQrGps(null);
  }, [activeTab, scanMethod]);

  // ================= STATE CALENDAR (TAB 1 & TAB 3) =================
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth());
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());

  // ================= STATE LỚP HỌC CỦA TÔI (TAB 2) =================
  const [mcSearch, setMcSearch] = useState("");
  const [mcShift, setMcShift] = useState("");
  const [mcSubject, setMcSubject] = useState("");

  // ================= STATE LỊCH HỌC (TAB 3) =================
  const [preferredScheduleView, setScheduleViewMode] = useState<'calendar' | 'list' | null>(null);
  const mobileLayout = useMobileLayout();
  const scheduleViewMode = preferredScheduleView ?? (mobileLayout ? 'list' : 'calendar');
  const [scheduleStartDate, setScheduleStartDate] = useState("");
  const [scheduleEndDate, setScheduleEndDate] = useState("");
  const [scheduleSubject, setScheduleSubject] = useState("");

  // ================= STATE LỊCH SỬ ĐIỂM DANH (TAB 4) =================
  const [historyFilterClassName, setHistoryFilterClassName] = useState<string | null>(null);
  const [historyFilterStatus, setHistoryFilterStatus] = useState("");
  const [historyFilterStartDate, setHistoryFilterStartDate] = useState("");
  const [historyFilterEndDate, setHistoryFilterEndDate] = useState("");

  const normalizeRole = (role: unknown) => {
    const value = String(role || "").trim().toLowerCase();
    const plainValue = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    if (plainValue.includes("admin") || plainValue.includes("quan tri")) return "admin";
    if (plainValue.includes("instructor") || plainValue.includes("giang") || plainValue.includes("giao")) return "instructor";
    if (plainValue.includes("student") || plainValue.includes("sinh") || plainValue.includes("hoc")) return "student";

    return "student";
  };

  const parseVietnameseDate = (value: unknown) => {
    if (typeof value !== "string") return null;

    const parts = value.split("/");
    if (parts.length !== 3) return null;

    const [day, month, year] = parts.map(Number);
    if (!day || !month || !year) return null;

    const parsedDate = new Date(year, month - 1, day);
    const isValidDate =
      parsedDate.getFullYear() === year &&
      parsedDate.getMonth() === month - 1 &&
      parsedDate.getDate() === day;

    return isValidDate ? parsedDate : null;
  };

  const getHistorySortTime = (item: any) => {
    const updatedDate = item?.recordedAt ? new Date(item.recordedAt) : item?.createdAt ? new Date(item.createdAt) : null;
    if (updatedDate && !Number.isNaN(updatedDate.getTime())) return updatedDate.getTime();

    return parseVietnameseDate(item?.date)?.getTime() ?? 0;
  };

  async function fetchMyClasses(studentName: string, studentUsername: string) {
    try {
      const res = await authenticatedFetch("/api/classes");
      if (res.ok) {
        const allClasses = await res.json();
        const enrolledClasses = allClasses.filter((c: any) =>
          c.students && (c.students.includes(studentName) || c.students.includes(studentUsername))
        );
        setMyClasses(enrolledClasses);
        return true;
      }
    } catch (error) {
      console.error("Lỗi tải lớp học:", error);
    }
    return false;
  }

  async function fetchAttendanceHistory() {
    try {
      const res = await authenticatedFetch("/api/attendance");
      if (res.ok) {
        const data = await res.json();
        const historyList = Array.isArray(data) ? data : [];
        // The authenticated API scopes records by account ID, including earlier names.
        const sortedHistory = historyList.sort((a: any, b: any) => {
            return getHistorySortTime(b) - getHistorySortTime(a);
        });
        setHistoryData(sortedHistory);
        return true;
      }
    } catch (error) {
      console.error("Lỗi tải lịch sử:", error);
    }
    return false;
  }

  async function fetchSessions() {
    try {
      const res = await authenticatedFetch("/api/sessions");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setSessionsData(data);
          return true;
        }
      }
    } catch (error) {
      console.error("Lỗi tải buổi học:", error);
    }
    return false;
  }

  async function loadWorkspaceData(student: { name: string; username: string }) {
    const labels = ["lớp học", "lịch sử điểm danh", "buổi học"];
    const results = await Promise.all([fetchMyClasses(student.name, student.username), fetchAttendanceHistory(), fetchSessions()]);
    setWorkspaceData({ loading: false, failed: labels.filter((_, index) => !results[index]) });
  }

  useEffect(() => {
    const userData = localStorage.getItem("user");
    if (!userData) {
      router.push("/login");
    } else {
      try {
        const parsedUser = JSON.parse(userData);
        const normalizedUser = { ...parsedUser, role: normalizeRole(parsedUser?.role), username: parsedUser?.username || "" };

        if (normalizedUser.role !== 'student') {
          router.push(`/dashboard/${normalizedUser.role}`);
          return;
        }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- Existing effect synchronizes persisted profile or remote data; retain behavior during security dependency upgrade.
        setUser(normalizedUser);
        void loadWorkspaceData(normalizedUser);
      } catch {
        localStorage.removeItem("user"); localStorage.removeItem("accessToken");
        router.push("/login");
        return;
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("user"); localStorage.removeItem("accessToken");
    router.push("/login");
  };

  const getCameraErrorMessage = (error: unknown) => {
    const err = error instanceof Error ? error : null;
    const name = err?.name || "";
    const errorMessage = err?.message || "";
    const normalized = `${name} ${errorMessage}`.toLowerCase();

    if (normalized.includes("notallowed") || normalized.includes("permission")) {
      return "Trình duyệt đang chặn camera. Hãy bấm biểu tượng camera trên thanh địa chỉ, chọn Cho phép, rồi bấm Bật camera lại.";
    }

    if (normalized.includes("notfound") || normalized.includes("device")) {
      return "Không tìm thấy camera khả dụng. Hãy kiểm tra webcam hoặc camera trên thiết bị.";
    }

    if (normalized.includes("secure context")) {
      return "Camera chỉ hoạt động trên localhost hoặc HTTPS.";
    }

    return "Không thể mở camera. Hãy kiểm tra quyền camera và thử lại.";
  };

  const handleScannerError = (error: unknown) => {
    setIsCameraActive(false);
    setScanStatus('idle');
    setMessage('');
    setCameraError(getCameraErrorMessage(error));
  };

  const openQrScanner = () => {
    cancelQrGps();
    setScanMethod("qr");
    setActiveTab('qr-scan');
    setScanStatus('idle');
    setMessage('');
    setCameraError('');
    setIsCameraActive(false);
  };

  const activateCamera = async () => {
    setCameraError('');
    setScanStatus('idle');
    setMessage('');

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setIsCameraActive(false);
      setCameraError("Trình duyệt không hỗ trợ mở camera. Hãy thử bằng Chrome hoặc Edge.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: scannerConstraints,
        audio: false,
      });
      stream.getTracks().forEach((track) => track.stop());
      setIsCameraActive(true);
    } catch (error) {
      setIsCameraActive(false);
      setCameraError(getCameraErrorMessage(error));
    }
  };

  const stopCamera = () => {
    setIsCameraActive(false);
  };

  // ================= LOGIC XỬ LÝ QUÉT QR =================
  function cancelQrGps() {
    qrAttempt.current?.abort();
    qrAttempt.current = null;
    setQrGps(null);
  }

  const handleScan = async (text: string) => {
    if (!text || scanStatus === 'success' || qrAttempt.current) return;
    if (!gpsConsent) return;
    const controller = new AbortController();
    qrAttempt.current = controller;
    const { signal } = controller;
    setIsCameraActive(false);
    setCameraError('');
    setScanStatus('idle');
    setQrGps({ token: text, busy: true, message: 'Đang lấy vị trí…' });
    try {
      const location = await deviceLocation({
        signal,
        onProgress: message => setQrGps({ token: text, busy: true, message }),
      });
      if (signal.aborted) return;
      setQrGps({ token: text, busy: true, message: 'Đang xác nhận điểm danh…' });
      const res = await authenticatedFetch("/api/student/scan-qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: text, location, locationConsent: gpsConsent }),
        signal,
      });
      const data = await res.json();
      if (signal.aborted) return;
      setQrGps(null);
      setScanStatus(res.ok ? 'success' : 'error');
      setMessage(res.ok ? 'Thành công! Đã ghi nhận có mặt: ' + data.className : data.message);
      if (res.ok) void fetchAttendanceHistory();
      setTimeout(() => { setScanStatus('idle'); setMessage(''); }, 3000);
    } catch (error) {
      if (!signal.aborted) setQrGps({
        token: text, busy: false,
        message: error instanceof Error ? error.message : 'Không thể lấy vị trí. Vui lòng thử lại.',
      });
    } finally {
      if (qrAttempt.current === controller) qrAttempt.current = null;
    }
  };

  // ================= LOGIC GỘP LỊCH HỌC TỰ ĐỘNG & THỦ CÔNG =================
  const dayMap: { [key: string]: number } = { 'Chủ nhật': 0, 'Thứ 2': 1, 'Thứ 3': 2, 'Thứ 4': 3, 'Thứ 5': 4, 'Thứ 6': 5, 'Thứ 7': 6, 'Thứ bảy': 6 };
  
  const today = new Date();
  const todayReset = new Date(today.getFullYear(), today.getMonth(), today.getDate()); 
  const todayStr = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
  const daysOfWeek = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const currentDayName = daysOfWeek[today.getDay()];

  const generateMySchedule = () => {
    let allSessions: any[] = [];
    
    myClasses.forEach(cls => {
      const autoSessions: any[] = [];
      if (cls.startDate && cls.totalSessions && cls.scheduleDays && cls.scheduleDays.length > 0) {
        const currentDate = new Date(cls.startDate);
        const targetDays = cls.scheduleDays.map((d: string) => dayMap[d]);
        const total = Number(cls.totalSessions) || 0;
        let count = 0; let maxIter = 365;

        while (count < total && maxIter > 0) {
          if (targetDays.includes(currentDate.getDay())) {
            const dd = String(currentDate.getDate()).padStart(2, '0');
            const mm = String(currentDate.getMonth() + 1).padStart(2, '0');
            const yyyy = currentDate.getFullYear();
            
            autoSessions.push({
              classId: cls._id, 
              className: cls.name, 
              subject: cls.subject, 
              instructor: cls.instructor, 
              room: cls.room, 
              shift: cls.shift,
              date: `${dd}/${mm}/${yyyy}`, 
              dateObj: new Date(yyyy, currentDate.getMonth(), currentDate.getDate()), 
              isAuto: true
            });
            count++;
          }
          currentDate.setDate(currentDate.getDate() + 1);
          maxIter--;
        }
      }

      const manualSessions = sessionsData.filter(s => s.classId === cls._id);
      const mergedSessions = [...autoSessions];
      manualSessions.forEach(ms => {
        const idx = mergedSessions.findIndex(s => s.date === ms.date);
        const dateObj = parseVietnameseDate(ms?.date);
        if (!dateObj) return;

        const sessionDataToPush = {
          classId: cls._id, 
          className: cls.name, 
          subject: cls.subject, 
          instructor: cls.instructor, 
          room: cls.room, 
          shift: cls.shift,
          date: ms.date, 
          dateObj: dateObj, 
          isAuto: false
        };
        if (idx !== -1) mergedSessions[idx] = { ...mergedSessions[idx], ...sessionDataToPush };
        else mergedSessions.push(sessionDataToPush);
      });
      allSessions = [...allSessions, ...mergedSessions];
    });
    return allSessions.sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());
  };

  const mySchedule = generateMySchedule();
  const classesToday = mySchedule.filter(s => s.date === todayStr);
  const upcomingClasses = mySchedule.filter(s => {
    const diffTime = s.dateObj.getTime() - todayReset.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays > 0 && diffDays <= 7;
  });

  // ================= THỐNG KÊ (CHUNG) =================
  const totalClassesEnrolled = myClasses.length;
  const totalClassesToday = classesToday.length;
  const totalAttended = historyData.filter(h => h.status === 'Có mặt').length;
  const totalLate = historyData.filter(h => h.status === 'Muộn').length;
  const totalAbsent = historyData.filter(h => h.status === 'Vắng').length;
  const totalHistoryCount = historyData.length;
  const attendanceRate = totalHistoryCount > 0 ? ((totalAttended / totalHistoryCount) * 100).toFixed(1) : "0.0";

  // ================= LOGIC CALENDAR (TAB 1 & TAB 3) =================
  const getDaysInMonth = (month: number, year: number) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (month: number, year: number) => new Date(year, month, 1).getDay(); 
  
  const daysInCurrentMonth = getDaysInMonth(currentMonth, currentYear);
  const firstDay = (getFirstDayOfMonth(currentMonth, currentYear) + 6) % 7;
  const dayNames = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
  
  const handlePrevMonth = () => { if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(currentYear - 1); } else setCurrentMonth(currentMonth - 1); };
  const handleNextMonth = () => { if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(currentYear + 1); } else setCurrentMonth(currentMonth + 1); };
  const handleToday = () => { setCurrentMonth(new Date().getMonth()); setCurrentYear(new Date().getFullYear()); };

  // ================= LOGIC LỚP HỌC CỦA TÔI (TAB 2) =================
  const uniqueSubjectsMyClasses = Array.from(new Set(myClasses.map(c => c.subject)));
  const filteredMyClasses = myClasses.filter(cls => {
    const matchSearch = mcSearch === "" || [cls.name, cls.subject, cls.room, cls.instructor].some(value => String(value || "").toLowerCase().includes(mcSearch.trim().toLowerCase()));
    const matchShift = mcShift === "" || (cls.shift && cls.shift.startsWith(mcShift));
    const matchSubject = mcSubject === "" || cls.subject === mcSubject;
    return matchSearch && matchShift && matchSubject;
  });
  
  const clearMcFilters = () => { setMcSearch(""); setMcShift(""); setMcSubject(""); };

  const getClassProgress = (className: string, totalSessions: number) => {
    const attendedSessions = historyData.filter(h => h.className === className).length;
    return { attended: attendedSessions, total: totalSessions || 0 };
  };

  const handleViewAttendanceDetails = (className: string) => {
    setHistoryFilterClassName(className); 
    setActiveTab('history'); 
  };

  // ================= LOGIC LỊCH HỌC (TAB 3) =================
  const filteredScheduleSessions = mySchedule.filter(s => {
    const matchSub = scheduleSubject === "" || s.subject === scheduleSubject;
    let matchDate = true;
    if (scheduleStartDate && scheduleEndDate) {
      const sessDate = s.dateObj.getTime();
      const start = new Date(scheduleStartDate).getTime();
      const end = new Date(scheduleEndDate).getTime();
      matchDate = sessDate >= start && sessDate <= end;
    }
    return matchSub && matchDate;
  });

  const clearScheduleFilters = () => { setScheduleStartDate(""); setScheduleEndDate(""); setScheduleSubject(""); };

  // ================= LOGIC LỊCH SỬ ĐIỂM DANH (TAB 4) =================
  const displayedHistoryData = historyData.filter(item => {
    const matchClass = historyFilterClassName ? item.className === historyFilterClassName : true;
    const matchStatus = historyFilterStatus === "" || item.status === historyFilterStatus;
    
    let matchDate = true;
    if (historyFilterStartDate && historyFilterEndDate) {
      const itemDateObj = parseVietnameseDate(item?.date);
      if (!itemDateObj) return false;

      const itemDate = itemDateObj.getTime();
      const start = new Date(historyFilterStartDate).getTime();
      const end = new Date(historyFilterEndDate).getTime();
      matchDate = itemDate >= start && itemDate <= end;
    }

    return matchClass && matchStatus && matchDate;
  });

  const hTotalSessions = displayedHistoryData.length; 
  const hOnTime = displayedHistoryData.filter(h => h.status === 'Có mặt').length;
  const hAbsent = displayedHistoryData.filter(h => h.status === 'Vắng').length;
  const hLate = displayedHistoryData.filter(h => h.status === 'Muộn').length;
  const hRate = hTotalSessions > 0 ? (((hOnTime + hLate) / hTotalSessions) * 100).toFixed(1) : "0.0";
  
  const historyFilteredClassData = historyFilterClassName ? myClasses.find(c => c.name === historyFilterClassName) : null;

  function navigate(id: string) {
    if (id === "qr-scan") {
      openQrScanner();
      return;
    }
    if (id === "history") setHistoryFilterClassName(null);
    setActiveTab(id);
  }

  const dashboardStats = [
    { label: "Lớp đang học", icon: "classes" as const, value: totalClassesEnrolled, detail: "Đã ghi danh" },
    { label: "Lịch học hôm nay", icon: "calendar" as const, value: totalClassesToday, detail: todayStr },
    { label: "Số buổi có mặt", icon: "check" as const, value: totalAttended, detail: totalHistoryCount + " buổi đã ghi nhận" },
    { label: "Tỷ lệ tham gia", icon: "target" as const, value: attendanceRate + "%", detail: "Tính theo số buổi có mặt" },
  ];

  const nextClass = mySchedule.find(session => session.dateObj > todayReset);
  const pendingAssignments = getPendingAssignments(assignmentData.assignments, user).slice(0, 3);
  const calendarSubjects = [...new Set(mySchedule.map(session => session.subject || session.className))];
  const subjectTone = (subject: string) => calendarSubjects.indexOf(subject) % 6;

  if (!user) return <div className={styles.workspace}><LoadingState label="Đang tải dữ liệu sinh viên…" /></div>;

  const viewSchedule = () => setActiveTab("schedule");
  const agendaRows = (sessions: typeof mySchedule) => <ul className={styles.agendaRows}>
    {sessions.map((session, index) => <li key={session.classId + "-" + session.date + "-" + index}>
      <div className={styles.dateTile} aria-label={session.date}><strong>{session.date.slice(0, 2)}</strong><span>Thg {session.dateObj.getMonth() + 1}</span></div>
      <div><strong>{session.subject || session.className}</strong><p>{session.className}{session.instructor && " · " + session.instructor}</p></div>
      <div className={styles.agendaMeta}><Badge>{shortShift(session.shift)}</Badge>{session.room && <span><Icon name="pin" size={14} />{session.room}</span>}</div>
    </li>)}
  </ul>;

  const scanGuide = (
    <SectionCard title="Hướng dẫn điểm danh">
      <ol className={styles.instructions}>
        <li><Icon name="calendar" size={18} /><span>Chờ giảng viên mở phiên của buổi học.</span></li>
        <li><Icon name="camera" size={18} /><span>{scanMethod === "qr" ? "Bật camera và hướng vào mã QR của buổi học." : "Chọn buổi học và làm theo hướng dẫn trên khung camera."}</span></li>
        <li><Icon name="pin" size={18} /><span>Cho phép truy cập vị trí khi hệ thống cần xác nhận điểm danh.</span></li>
      </ol>
    </SectionCard>
  );

  return (
    <StudentLayout activeTab={activeTab} user={user} onNavigate={navigate} onLogout={handleLogout}
      dialog={detailId && <AttendanceDetails id={detailId} onClose={() => setDetailId(null)} student />}>
          {["dashboard", "myclasses", "schedule", "history"].includes(activeTab) && (workspaceData.loading
            ? <LoadingState label="Đang tải lớp học, lịch và điểm danh…" />
            : workspaceData.failed.length > 0 && <div className={styles.notice} data-tone="error">
              <p role="alert">Không tải được {workspaceData.failed.join(", ")}. Số liệu có thể chưa đầy đủ.</p>
              <button type="button" className={styles.button} onClick={() => {
                setWorkspaceData({ loading: true, failed: [] });
                void loadWorkspaceData(user);
              }}>Tải lại dữ liệu</button>
            </div>)}
          {activeTab === "dashboard" && <>
            <section className={styles.welcome}>
              <div>
                <p><Icon name="calendar" size={17} />{currentDayName}, {todayStr}</p>
                <h2>Chào {user.name}</h2>
                <p>{totalClassesToday ? "Bạn có " + totalClassesToday + " buổi học hôm nay." : "Bạn chưa có lịch học hôm nay."}</p>
              </div>
              <button type="button" className={styles.lightAction} onClick={openQrScanner}><Icon name="qr" size={18} />Điểm danh ngay</button>
            </section>
            <StatCards items={dashboardStats} />
            <div className={styles.overviewGrid}>
              <div className={styles.stack}>
                <SectionCard title="Lịch học hôm nay" action={<button type="button" className={styles.button} onClick={viewSchedule}>Xem lịch <Icon name="arrow" size={16} /></button>}>
                  {classesToday.length ? agendaRows(classesToday) : <EmptyState icon="calendar" title="Hôm nay chưa có lịch học" />}
                </SectionCard>
                <SectionCard title="Lịch học sắp tới" description="7 ngày tiếp theo">
                  {upcomingClasses.length ? agendaRows(upcomingClasses.slice(0, 7)) : <EmptyState icon="calendar" title="Chưa có lịch học trong 7 ngày tới" />}
                </SectionCard>
                {pendingAssignments.length > 0 && <SectionCard title="Bài tập cần hoàn thành" action={<button type="button" className={styles.button} onClick={() => setActiveTab("assignments")}>Xem bài tập <Icon name="arrow" size={16} /></button>}>
                  <ul className={styles.classRows}>{pendingAssignments.map(assignment => <li key={assignment._id}>
                    <div><strong>{assignment.title}</strong><p>{assignment.subject || assignment.className}</p></div>
                    {assignment.dueAt && <Badge tone="warning">{new Date(assignment.dueAt).toLocaleDateString("vi-VN")}</Badge>}
                  </li>)}</ul>
                </SectionCard>}
                <SectionCard title="Lớp đang học" action={<button type="button" className={styles.button} onClick={() => setActiveTab("myclasses")}>Xem tất cả <Icon name="arrow" size={16} /></button>}>
                  {myClasses.length ? <ul className={styles.classRows}>{myClasses.slice(0, 5).map(cls => {
                    const progress = getClassProgress(cls.name, cls.totalSessions);
                    return <li key={cls._id}>
                      <div><strong>{cls.name}</strong><p>{cls.subject}</p></div>
                      <div><Progress value={classPercent(progress)} label={"Tiến độ lớp " + cls.name} /><small>{progress.attended}/{progress.total} buổi</small></div>
                    </li>;
                  })}</ul> : <EmptyState icon="classes" title="Bạn chưa tham gia lớp học nào" />}
                </SectionCard>
              </div>
              <div className={styles.stack}>
                <SectionCard title="Tình hình điểm danh" description="Theo lịch sử đã ghi nhận">
                  <AttendanceChart rate={attendanceRate} present={totalAttended} late={totalLate} absent={totalAbsent} />
                </SectionCard>
                <SectionCard title="Lối tắt">
                  <ul className={styles.shortcuts}>{studentShortcuts.map(item => (
                    <li key={item.id}><button type="button" onClick={() => navigate(item.id)}><Icon name={item.icon} size={17} />{item.label}<Icon name="right" size={16} /></button></li>
                  ))}</ul>
                </SectionCard>
                {nextClass && <SectionCard title="Buổi học sắp tới">
                  <div className={styles.nextClass}><strong>{nextClass.subject || nextClass.className}</strong><p>{nextClass.date} · {shortShift(nextClass.shift)}{nextClass.room && " · " + nextClass.room}</p></div>
                </SectionCard>}
              </div>
            </div>
          </>}

          {activeTab === "qr-scan" && <>
            <div className={styles.tabs} role="group" aria-label="Phương thức điểm danh">
              {(["qr", "face"] as const).map(method => <button key={method} type="button" aria-pressed={scanMethod === method}
                onClick={() => { cancelQrGps(); setIsCameraActive(false); setScanMethod(method); }}>
                <Icon name={method} size={18} />{method === "qr" ? "Quét mã QR" : "Quét khuôn mặt"}
              </button>)}
            </div>
            {scanMethod === "face" ? <FaceScan mode="attend" onProfile={() => setActiveTab("profile")} onRecorded={fetchAttendanceHistory} onHistory={() => setActiveTab("history")} support={scanGuide} /> : (
              <div className={styles.twoColumns}>
              <SectionCard title="Máy quét QR" description="Đặt mã điểm danh của giảng viên vào giữa khung hình.">
                <div className={styles.scanBody}>
                  <div data-testid="qr-viewport" className={styles.scanner} data-active={isCameraActive}>
                    <div className={styles.corners} aria-hidden="true" />
                    {isCameraActive ? <Scanner constraints={scannerConstraints} components={{ finder: false }}
                      styles={{ container: { width: "100%", height: "100%" }, video: { width: "100%", height: "100%", objectFit: "contain" } }}
                      onScan={result => { if (result?.length) void handleScan(result[0].rawValue); }} onError={handleScannerError} />
                      : <div className={styles.scannerIdle}><span className={styles.iconTile}><Icon name="camera" size={25} /></span><strong>Camera chưa bật</strong><p>Camera chỉ mở khi bạn bấm nút.</p></div>}
                  </div>
                  <div className={styles.scanActions}>
                    {isCameraActive ? <button type="button" onClick={stopCamera} className={styles.button}>Tắt camera</button>
                      : <button type="button" disabled={qrGps?.busy} onClick={() => { cancelQrGps(); void activateCamera(); }} className={styles.primary}><Icon name="camera" size={18} />Bật camera</button>}
                  </div>
                </div>
              </SectionCard>
                <div className={styles.stack}>
                  {scanGuide}
                  <SectionCard title="Trạng thái điểm danh">
                <div className={styles.scanStatus}>
                  <div className={styles.statusLine}><span>Camera</span><Badge tone={isCameraActive ? "success" : cameraError ? "error" : "neutral"}>{isCameraActive ? "Đang mở" : cameraError ? "Lỗi truy cập" : "Chưa bật"}</Badge></div>
                  {cameraError && <p role="alert" className={styles.notice} data-tone="error">{cameraError}</p>}
                  <div className={styles.statusLine}><span>Vị trí</span><Badge tone={qrGps?.busy ? "info" : qrGps ? "warning" : "neutral"}>{qrGps?.busy ? "Đang xử lý" : qrGps ? "Cần thử lại" : "Yêu cầu khi quét mã"}</Badge></div>
                  {qrGps && <div className={styles.notice} data-tone={qrGps.busy ? "info" : "warning"}>
                    <p role="status">{qrGps.message}</p>
                    <div className={styles.inlineActions}>
                      {!qrGps.busy && <button type="button" className={styles.button} onClick={() => void handleScan(qrGps.token)}>Lấy lại vị trí</button>}
                      <button type="button" className={styles.button} onClick={cancelQrGps}>Hủy</button>
                    </div>
                  </div>}
                  {scanStatus !== "idle" && <p role={scanStatus === "error" ? "alert" : "status"} className={styles.notice} data-tone={scanStatus}><Icon name={scanStatus === "success" ? "check" : "cross"} size={18} />{message}</p>}
                  {!qrGps && scanStatus === "idle" && <p className={styles.muted}>Kết quả xuất hiện sau khi xử lý mã QR.</p>}
                </div>
              </SectionCard>
                </div>
              </div>
            )}
          </>}

          {activeTab === "assignments" && <StudentAssignments user={user} myClasses={myClasses} data={assignmentData} />}

          {activeTab === "myclasses" && <>
            <StatCards items={[
              { label: "Lớp đang học", value: totalClassesEnrolled, icon: "classes" },
              { label: "Môn học", value: uniqueSubjectsMyClasses.length, icon: "book" },
              { label: "Ca học", value: new Set(myClasses.map(cls => shortShift(cls.shift)).filter(shift => shift !== "—")).size, icon: "clock" },
            ]} />
            <SectionCard title="Danh sách lớp" description={filteredMyClasses.length + " lớp phù hợp với bộ lọc"}>
              <FilterToolbar onClear={clearMcFilters}>
                <label className={styles.field}>Tìm kiếm<input type="search" placeholder="Tên lớp, môn học, giảng viên…" value={mcSearch} onChange={event => setMcSearch(event.target.value)} /></label>
                <label className={styles.field}>Môn học<select value={mcSubject} onChange={event => setMcSubject(event.target.value)}>
                  <option value="">Tất cả môn học</option>{uniqueSubjectsMyClasses.map(subject => <option key={subject} value={subject}>{subject}</option>)}
                </select></label>
                <label className={styles.field}>Ca học<select value={mcShift} onChange={event => setMcShift(event.target.value)}>
                  <option value="">Tất cả ca học</option>{[1, 2, 3, 4, 5, 6].map(n => <option key={n}>Ca {n}</option>)}
                </select></label>
              </FilterToolbar>
              {filteredMyClasses.length ? <ResponsiveTable className={styles.table} aria-label="Danh sách lớp học">
                <thead><tr>{["Tên lớp / Môn học", "Phòng", "Giảng viên", "Ca học", "Lịch học", "Tiến độ", "Thao tác"].map(label => <th key={label}>{label}</th>)}</tr></thead>
                <tbody>{filteredMyClasses.map(cls => {
                  const progress = getClassProgress(cls.name, cls.totalSessions);
                  return <tr key={cls._id}>
                    <td><div><strong>{cls.name}</strong><small>{cls.subject}</small></div></td>
                    <td><Badge>{cls.room || "—"}</Badge></td>
                    <td><span>{cls.instructor || "—"}</span></td>
                    <td><Badge>{shortShift(cls.shift)}</Badge></td>
                    <td><span>{cls.scheduleDays?.join(", ") || "—"}</span></td>
                    <td><div className={styles.tableProgress}><Progress value={classPercent(progress)} label={"Tiến độ lớp " + cls.name} /><small>{progress.attended}/{progress.total} buổi</small></div></td>
                    <td><button type="button" className={styles.button} onClick={() => handleViewAttendanceDetails(cls.name)}>Xem lịch sử</button></td>
                  </tr>;
                })}</tbody>
              </ResponsiveTable> : <EmptyState icon="classes" title="Không tìm thấy lớp phù hợp" description="Thử đổi môn học, ca học hoặc từ khóa." />}
            </SectionCard>
          </>}

          {activeTab === "schedule" && <SectionCard title={scheduleViewMode === "calendar" ? "Tháng " + (currentMonth + 1) + "/" + currentYear : "Danh sách buổi học"}
            action={<div className={styles.tabs} role="group" aria-label="Chế độ xem lịch">
              <button type="button" aria-pressed={scheduleViewMode === "calendar"} onClick={() => setScheduleViewMode("calendar")}><Icon name="calendar" size={17} />Lịch</button>
              <button type="button" aria-pressed={scheduleViewMode === "list"} onClick={() => setScheduleViewMode("list")}><Icon name="history" size={17} />Danh sách</button>
            </div>}>
            <FilterToolbar onClear={clearScheduleFilters}>
              <DateRange start={scheduleStartDate} end={scheduleEndDate} onStart={setScheduleStartDate} onEnd={setScheduleEndDate} />
              <label className={styles.field}>Môn học<select value={scheduleSubject} onChange={event => setScheduleSubject(event.target.value)}>
                <option value="">Tất cả môn học</option>{uniqueSubjectsMyClasses.map(subject => <option key={subject} value={subject}>{subject}</option>)}
              </select></label>
            </FilterToolbar>
            {scheduleViewMode === "calendar" ? <>
              <div className={styles.calendarTools}>
                <div className={styles.inlineActions}>
                  <button type="button" className={styles.button} aria-label="Tháng trước" onClick={handlePrevMonth}><Icon name="left" size={18} /></button>
                  <button type="button" className={styles.button} onClick={handleToday}>Hôm nay</button>
                  <button type="button" className={styles.button} aria-label="Tháng sau" onClick={handleNextMonth}><Icon name="right" size={18} /></button>
                </div>
                {calendarSubjects.length > 0 && <ul className={styles.calendarLegend} aria-label="Chú thích màu môn học">
                  {calendarSubjects.map(subject => <li key={subject} data-subject-tone={subjectTone(subject)}><i />{subject}</li>)}
                </ul>}
              </div>
              <div className={"lms-calendar-scroll " + styles.calendarScroll} tabIndex={0} role="region" aria-label="Lịch học theo tháng">
                <div className={styles.calendarDays}>{dayNames.map(day => <div key={day}>{day}</div>)}</div>
                <div className={styles.calendarGrid}>
                  {Array.from({ length: firstDay }, (_, index) => <div key={"start-" + index} className={styles.calendarBlank} />)}
                  {Array.from({ length: daysInCurrentMonth }, (_, index) => {
                    const day = index + 1;
                    const date = String(day).padStart(2, "0") + "/" + String(currentMonth + 1).padStart(2, "0") + "/" + currentYear;
                    return <div key={date} className={styles.calendarDay} data-today={date === todayStr}>
                      <time dateTime={currentYear + "-" + String(currentMonth + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0")} aria-current={date === todayStr ? "date" : undefined}>{day}</time>
                      {filteredScheduleSessions.filter(session => session.date === date).map((session, sessionIndex) =>
                        <div key={session.classId + "-" + sessionIndex} className={styles.calendarEvent} data-subject-tone={subjectTone(session.subject || session.className)} title={session.className + " · " + (session.subject || "")}>
                          <strong>{session.subject || session.className}</strong><span>{session.room || "—"} · {shortShift(session.shift)}</span>
                        </div>
                      )}
                    </div>;
                  })}
                  {Array.from({ length: (7 - (firstDay + daysInCurrentMonth) % 7) % 7 }, (_, index) => <div key={"end-" + index} className={styles.calendarBlank} />)}
                </div>
              </div>
            </> : filteredScheduleSessions.length ? <ResponsiveTable className={styles.table} aria-label="Danh sách lịch học">
              <thead><tr>{["Ngày", "Lớp / Môn học", "Ca học", "Phòng", "Giảng viên"].map(label => <th key={label}>{label}</th>)}</tr></thead>
              <tbody>{filteredScheduleSessions.map((session, index) => <tr key={session.classId + "-" + session.date + "-" + index}>
                <td><div><strong>{session.date}</strong><small>{daysOfWeek[session.dateObj.getDay()]}</small></div></td>
                <td><div><strong>{session.className}</strong><small>{session.subject}</small></div></td>
                <td><Badge>{session.shift || "—"}</Badge></td>
                <td><Badge>{session.room || "—"}</Badge></td>
                <td><span>{session.instructor || "—"}</span></td>
              </tr>)}</tbody>
            </ResponsiveTable> : <EmptyState icon="calendar" title="Không tìm thấy lịch học phù hợp" />}
          </SectionCard>}

          {activeTab === "history" && <>
            <StatCards items={[
              { label: "Tổng buổi học", value: hTotalSessions, icon: "calendar" },
              { label: "Có mặt", value: hOnTime, icon: "check", tone: "success" },
              { label: "Đi muộn", value: hLate, icon: "clock", tone: "warning" },
              { label: "Vắng mặt", value: hAbsent, icon: "cross", tone: "error" },
              { label: "Tỷ lệ tham gia", value: hRate + "%", icon: "target" },
            ]} />
            <SectionCard title="Phân bố điểm danh" description="Tỷ lệ gồm các buổi có mặt và đi muộn theo bộ lọc hiện tại">
              <div className={styles.historyChart}><AttendanceChart rate={hRate} present={hOnTime} late={hLate} absent={hAbsent} /></div>
            </SectionCard>
            <SectionCard title={historyFilterClassName || "Các buổi đã ghi nhận"}
              description={historyFilteredClassData ? historyFilteredClassData.subject + " · " + historyFilteredClassData.instructor : displayedHistoryData.length + " bản ghi"}
              action={historyFilterClassName && <button type="button" className={styles.button} onClick={() => setActiveTab("myclasses")}><Icon name="left" size={16} />Về danh sách lớp</button>}>
              <FilterToolbar onClear={() => { setHistoryFilterClassName(null); setHistoryFilterStatus(""); setHistoryFilterStartDate(""); setHistoryFilterEndDate(""); }}>
                <label className={styles.field}>Lớp học<select value={historyFilterClassName || ""} onChange={event => setHistoryFilterClassName(event.target.value || null)}>
                  <option value="">Tất cả lớp học</option>{myClasses.map(cls => <option key={cls._id} value={cls.name}>{cls.name}</option>)}
                </select></label>
                <label className={styles.field}>Trạng thái<select value={historyFilterStatus} onChange={event => setHistoryFilterStatus(event.target.value)}>
                  <option value="">Tất cả trạng thái</option><option value="Có mặt">Có mặt</option><option value="Muộn">Đi muộn</option><option value="Vắng">Vắng mặt</option>
                </select></label>
                <DateRange start={historyFilterStartDate} end={historyFilterEndDate} onStart={setHistoryFilterStartDate} onEnd={setHistoryFilterEndDate} />
              </FilterToolbar>
              {displayedHistoryData.length ? <ResponsiveTable className={styles.table} aria-label="Lịch sử điểm danh">
                <thead><tr>{["Ngày", "Lớp", "Môn học", "Ca học", "Trạng thái", "Thao tác"].map(label => <th key={label}>{label}</th>)}</tr></thead>
                <tbody>{displayedHistoryData.map(item => <tr key={item._id}>
                  <td><strong>{item.date}</strong></td><td><span>{item.className || "—"}</span></td><td><span>{item.subjectName || "—"}</span></td>
                  <td><span>{item.lessonPeriod || myClasses.find(cls => cls.name === item.className)?.shift || "—"}</span></td>
                  <td><Badge tone={attendanceTone(item.status)}>{item.status === "Muộn" ? "Đi muộn" : item.status === "Vắng" ? "Vắng mặt" : item.status || "—"}</Badge></td>
                  <td><button type="button" className={styles.button} onClick={() => setDetailId(item._id)}>Xem chi tiết</button></td>
                </tr>)}</tbody>
              </ResponsiveTable> : <EmptyState icon="history" title="Chưa có dữ liệu điểm danh phù hợp" />}
            </SectionCard>
          </>}

          {activeTab === "profile" && <div className={styles.profileGrid}>
            <ProfileSettings student onNameChange={name => setUser((current: typeof user) => ({ ...current, name }))} />
            <div className={styles.profileFace}><FaceScan mode="enroll" onAttendance={() => { setScanMethod("face"); setActiveTab("qr-scan"); }} /></div>
          </div>}
    </StudentLayout>
  );
}
