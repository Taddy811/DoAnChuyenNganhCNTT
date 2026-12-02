/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { AcademicLayout, type NavigationGroup } from "../student/StudentLayout";
import { Badge, EmptyState, LoadingState, Progress, SectionCard, StatCards } from "../student/StudentUI";
import shared from "../student/student.module.css";
import ui from "./admin.module.css";
import { CommandPalette, Distribution, normalize, Pagination, pageSize } from "./AdminTools";
import ResponsiveTable from '@/components/ResponsiveTable';
import ModalFrame from '@/components/ModalFrame';
import AdminAttendanceHistory from '@/components/AdminAttendanceHistory';
import AdminFaceEnrollment from '@/components/AdminFaceEnrollment';

import { authenticatedFetch } from '@/lib/api';
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import ProfileSettings from "@/components/ProfileSettings";

type TabId = "overview" | "users" | "majors" | "subjects" | "classes" | "attendanceHistory" | "profile";
type IconName =
  | "logo"
  | "overview"
  | "users"
  | "majors"
  | "subjects"
  | "classes"
  | "profile"
  | "home"
  | "logout"
  | "refresh"
  | "check"
  | "search"
  | "plus"
  | "upload"
  | "edit"
  | "trash"
  | "eye";

const groups: NavigationGroup[] = [
  { title: "Tổng quan", items: [{ id: "overview", label: "Tổng quan", icon: "overview" }] },
  { title: "Quản lý hệ thống", items: [
    { id: "users", label: "Tài khoản", icon: "profile" }, { id: "majors", label: "Chuyên ngành", icon: "classes" },
    { id: "subjects", label: "Môn học", icon: "book" }, { id: "classes", label: "Lớp học", icon: "classes" },
  ] },
  { title: "Báo cáo", items: [{ id: "attendanceHistory", label: "Lịch sử điểm danh", icon: "history" }] },
  { title: "Tài khoản", items: [{ id: "profile", label: "Thông tin cá nhân", icon: "profile" }] },
];
const commandItems = groups.flatMap(group => group.items);
const capacity = (cls: { maxStudents?: number }) => Math.max(0, Number(cls.maxStudents) || 0);
const rosterSize = (cls: { students?: unknown[] }) => Array.isArray(cls.students) ? cls.students.length : 0;
const ACTIVE_STATUS = "Hoạt động";
const INACTIVE_STATUS = "inactive";

const iconPaths: Record<IconName, ReactNode> = {
  logo: (
    <>
      <path d="m4 8 8-4 8 4-8 4-8-4Z" />
      <path d="m6 10 6 3 6-3" />
      <path d="M8 12v4c2.4 1.7 5.6 1.7 8 0v-4" />
    </>
  ),
  overview: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
      <circle cx="9.5" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  majors: (
    <>
      <path d="M4 19.5V5.8A2.8 2.8 0 0 1 6.8 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5" />
      <path d="M8 7h8" />
      <path d="M8 11h6" />
    </>
  ),
  subjects: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5v-12Z" />
      <path d="M8 7h8" />
      <path d="M8 11h8" />
      <path d="M8 15h5" />
    </>
  ),
  classes: (
    <>
      <path d="M3 21h18" />
      <path d="M5 21V7l7-4 7 4v14" />
      <path d="M9 21v-6h6v6" />
      <path d="M9 9h.01" />
      <path d="M15 9h.01" />
      <path d="M9 12h.01" />
      <path d="M15 12h.01" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  home: (
    <>
      <path d="m3 11 9-8 9 8" />
      <path d="M5 10v10h14V10" />
      <path d="M9 20v-6h6v6" />
    </>
  ),
  logout: (
    <>
      <path d="M10 17l5-5-5-5" />
      <path d="M15 12H3" />
      <path d="M21 3v18h-6" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8.1 8.1 0 0 0-15.5-2M4 5v4h4" />
      <path d="M4 13a8.1 8.1 0 0 0 15.5 2M20 19v-4h-4" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 2.5 2.5L16 9" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </>
  ),
  upload: (
    <>
      <path d="M12 16V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M5 20h14" />
    </>
  ),
  edit: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
    </>
  ),
  trash: (
    <>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M6 6l1 15h10l1-15" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
};

function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      {iconPaths[name]}
    </svg>
  );
}

function StatusBadge({ status }: { status?: string }) {
  return <Badge tone={isActiveStatus(status) ? "success" : "neutral"}>{getStatusLabel(status)}</Badge>;
}

function getStatusLabel(status?: string) {
  if (isActiveStatus(status)) return ACTIVE_STATUS;
  if (status === "deleted" || status === "Đã xoá" || status === "Đã xóa") return "Đã ẩn";
  if (isInactiveStatus(status)) return "Ngừng hoạt động";
  return status || "Chưa xác định";
}

function isActiveStatus(status?: string) {
  return ["active", "hoat dong"].includes(normalize(String(status || "")));
}

function isInactiveStatus(status?: string) {
  return [INACTIVE_STATUS, "khong hoat dong", "ngung hoat dong"].includes(normalize(String(status || "")));
}

function getRoleLabel(role?: string) {
  if (role === "admin") return "Quản trị viên";
  if (role === "instructor") return "Giảng viên";
  if (role === "student") return "Sinh viên";
  return role || "Chưa xác định";
}

function getInitials(name?: string) {
  const words = String(name || "Admin").trim().split(/\s+/).filter(Boolean);
  return words.slice(-2).map((word) => word[0]).join("").toUpperCase() || "A";
}

export default function AdminDashboard() {
  const [user, setUser] = useState<any>(null);
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [commandOpen, setCommandOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ url: string; label: string; refresh: () => Promise<unknown> } | null>(null);
  const [saving, setSaving] = useState(false);
  const [catalogDetail, setCatalogDetail] = useState<{ title: string; code: string; status: string; description?: string } | null>(null);
  const [roleFilter, setRoleFilter] = useState("");
  const [userStatus, setUserStatus] = useState("");
  const [faceFilter, setFaceFilter] = useState("");
  const [majorStatus, setMajorStatus] = useState("");
  const [subjectStatus, setSubjectStatus] = useState("");
  const [sort, setSort] = useState<{ tab: TabId; direction: "ascending" | "descending" } | null>(null);
  const [paging, setPaging] = useState({ key: "", page: 1 });
  const [classView, setClassView] = useState(() => {
    try { return typeof window !== "undefined" && localStorage.getItem("lms.admin.classView") === "grid" ? "grid" : "table"; }
    catch { return "table"; }
  });
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k" || document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      setCommandOpen(true);
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  const notify = (text: string, error = false) => setNotice({ text, error });

  // ================= STATE DỮ LIỆU =================
  const [usersData, setUsersData] = useState<any[]>([]);
  const [majorsData, setMajorsData] = useState<any[]>([]);
  const [subjectsData, setSubjectsData] = useState<any[]>([]);
  const [classesData, setClassesData] = useState<any[]>([]);
  const [classesLoadError, setClassesLoadError] = useState(false);

  // ================= STATE MODAL =================
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [studentDetail, setStudentDetail] = useState<{ _id: string; name: string; username?: string; email: string; role?: string; status?: string } | null>(null);
  const [isMajorModalOpen, setIsMajorModalOpen] = useState(false);
  const [isSubjectModalOpen, setIsSubjectModalOpen] = useState(false);
  const [isClassModalOpen, setIsClassModalOpen] = useState(false);
  const [isClassDetailModalOpen, setIsClassDetailModalOpen] = useState(false);
  const [selectedClassDetail, setSelectedClassDetail] = useState<any>(null);

  const [isUserEdit, setIsUserEdit] = useState(false);
  const [isMajorEdit, setIsMajorEdit] = useState(false);
  const [isSubjectEdit, setIsSubjectEdit] = useState(false);
  const [isClassEdit, setIsClassEdit] = useState(false);

  const [editUserId, setEditUserId] = useState<string | null>(null);
  async function resetFaceProfile() {
    if (!editUserId || !window.confirm("Xóa mẫu khuôn mặt để sinh viên này đăng ký lại?")) return;
    try {
      const response = await authenticatedFetch(`/api/face/profile/${editUserId}`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json()).message);
      setUsersData(current => current.map(account => account._id === editUserId ? { ...account, faceEnrolled: false } : account));
      notify("Sinh viên có thể đăng ký lại khuôn mặt trong mục Cá nhân.");
    } catch (error) { notify(error instanceof Error ? error.message : "Không thể đặt lại mẫu."); }
  }
  const [editMajorId, setEditMajorId] = useState<string | null>(null);
  const [editSubjectId, setEditSubjectId] = useState<string | null>(null);
  const [editClassId, setEditClassId] = useState<string | null>(null);

  // ================= STATE TÌM KIẾM CƠ BẢN =================
  const [userSearch, setUserSearch] = useState("");
  const [majorSearch, setMajorSearch] = useState("");
  const [subjectSearch, setSubjectSearch] = useState("");

  // ================= STATE BỘ LỌC LỚP HỌC =================
  const [classSearch, setClassSearch] = useState("");
  const [filterSubject, setFilterSubject] = useState("");
  const [filterMajor, setFilterMajor] = useState("");
  const [filterInstructor, setFilterInstructor] = useState("");
  const [filterShift, setFilterShift] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  const [studentSearchInput, setStudentSearchInput] = useState("");
  const [showStudentDropdown, setShowStudentDropdown] = useState(false);

  // ================= STATE FORM =================
  const [userForm, setUserForm] = useState({ role: "student", username: "", major: "", name: "", email: "", phone: "" });
  const [majorForm, setMajorForm] = useState({ code: "", name: "", description: "", status: ACTIVE_STATUS });
  const [subjectForm, setSubjectForm] = useState({ code: "", name: "", description: "", status: ACTIVE_STATUS });

  const [classForm, setClassForm] = useState({
    name: "",
    subject: "",
    major: "",
    instructor: "",
    startDate: "",
    shift: "",
    totalSessions: "",
    maxStudents: "",
    room: "",
    scheduleDays: [] as string[],
    students: [] as string[],
    onlineLink: "",
    description: "",
    status: ACTIVE_STATUS,
  });
  const [studentInput, setStudentInput] = useState("");

  // ================= THAM CHIẾU FILE EXCEL =================
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ================= FETCH DỮ LIỆU =================
  const loadList = async (path: string, name: string, setData: (rows: any[]) => void) => {
    try {
      const res = await authenticatedFetch(path);
      if (!res.ok) throw new Error();
      const rows = await res.json();
      if (!Array.isArray(rows)) throw new Error();
      setData(rows);
      setLoadErrors(errors => errors.filter(error => error !== name));
      return true;
    } catch {
      setLoadErrors(errors => errors.includes(name) ? errors : [...errors, name]);
      return false;
    }
  };
  const fetchUsers = () => loadList("/api/auth/users", "tài khoản", setUsersData);
  const fetchMajors = () => loadList("/api/majors", "chuyên ngành", setMajorsData);
  const fetchSubjects = () => loadList("/api/subjects", "môn học", setSubjectsData);
  const fetchClasses = async () => setClassesLoadError(!await loadList("/api/classes", "lớp học", setClassesData));

  const refreshAllData = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([fetchUsers(), fetchMajors(), fetchSubjects(), fetchClasses()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    const loadData = async () => {
      const userData = localStorage.getItem("user");
      if (!userData) {
        router.push("/login");
      } else {
        setUser(JSON.parse(userData));
        await refreshAllData();
      }
    };

    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const handleLogout = () => {
    localStorage.removeItem("user"); localStorage.removeItem("accessToken");
    router.push("/login");
  };

  const softDeleteConfirmText = "Dữ liệu sẽ được ẩn khỏi danh sách nhưng vẫn được lưu trong hệ thống để tra cứu lịch sử.";

  const handleSoftDelete = (url: string, label: string, refresh: () => Promise<unknown>) => {
    setPendingDelete({ url, label, refresh });
  };

  const confirmDelete = async () => {
    if (!pendingDelete || saving) return;
    setSaving(true);
    try {
      const res = await authenticatedFetch(pendingDelete.url, { method: "DELETE" });
      const data = await res.json().catch(() => null);
      if (!res.ok) { notify(data?.message || "Không thể ẩn dữ liệu.", true); return; }
      notify(data?.message || "Đã ẩn dữ liệu.");
      setPendingDelete(null);
      await pendingDelete.refresh();
    } catch {
      notify("Lỗi mạng khi ẩn dữ liệu.", true);
    } finally {
      setSaving(false);
    }
  };

  // ================= XỬ LÝ UPLOAD EXCEL =================
  const [importOpen, setImportOpen] = useState(false);
  const [importResult, setImportResult] = useState<{ name: string; size: number; skipped: number; rows: Record<string, string>[] } | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const [importMessage, setImportMessage] = useState("");

  const readExcel = async (file?: File) => {
    if (!file || readingFile || saving) return;
    setReadingFile(true);
    setImportResult(null);
    setImportMessage("");
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", ...(/\.csv$/i.test(file.name) ? { codepage: 65001 } : {}) });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = sheet ? XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet) : [];
      const candidates = rows.flatMap(row => {
        const rawRole = normalize(String(row["Vai trò"] || row.Role || ""));
        const role = ["giang vien", "instructor", "giao vien"].includes(rawRole) ? "instructor"
          : ["hoc sinh", "sinh vien", "student"].includes(rawRole) ? "student" : "";
        const name = row["Họ tên"] || row.HoTen || row.Name;
        const email = row.Email || row.email;
        if (!name || !email || !role) return [];
        return [{ name: String(name), email: String(email), role, phone: String(row["SĐT"] || row.SDT || row.Phone || ""), major: String(row["Chuyên ngành"] || row.ChuyenNganh || "") }];
      });
      setImportResult({ name: file.name, size: file.size, skipped: rows.length - candidates.length, rows: candidates });
    } catch {
      setImportMessage("Không thể đọc file. Hãy chọn file Excel hoặc CSV hợp lệ.");
    } finally {
      setReadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const importExcel = async () => {
    if (!importResult?.rows.length || saving) return;
    setSaving(true);
    setImportMessage("");
    try {
      const res = await authenticatedFetch("/api/auth/import", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(importResult.rows.map(row => ({ ...row, username: (row.role === "instructor" ? "GV" : "SV") + Math.floor(100000 + Math.random() * 900000) }))),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok) { setImportMessage("Không thể nhập dữ liệu. Hãy kiểm tra file và thử lại."); return; }
      setImportMessage(typeof result?.insertedCount === "number" ? "Đã thêm " + result.insertedCount + " tài khoản." : "Hệ thống đã xử lý tệp Excel.");
      setImportResult(null);
      await fetchUsers();
    } catch {
      setImportMessage("Lỗi kết nối khi nạp Excel.");
    } finally {
      setSaving(false);
    }
  };

  // ================= HANDLERS LỚP HỌC =================
  const toggleDay = (day: string) => {
    const currentDays = [...classForm.scheduleDays];
    if (currentDays.includes(day)) setClassForm({ ...classForm, scheduleDays: currentDays.filter((d) => d !== day) });
    else setClassForm({ ...classForm, scheduleDays: [...currentDays, day] });
  };

  const handleAddStudent = (e: any) => {
    e.preventDefault();
    if (studentInput.trim() !== "" && !classForm.students.includes(studentInput.trim())) {
      setClassForm({ ...classForm, students: [...classForm.students, studentInput.trim()] });
      setStudentInput("");
    }
  };

  const handleSelectStudentFromDropdown = (studentName: string) => {
    if (!classForm.students.includes(studentName)) {
      setClassForm({ ...classForm, students: [...classForm.students, studentName] });
    }
    setStudentSearchInput("");
    setShowStudentDropdown(false);
  };

  const removeStudent = (index: number) => {
    const newStudents = [...classForm.students];
    newStudents.splice(index, 1);
    setClassForm({ ...classForm, students: newStudents });
  };

  const handleClassSubmit = async (e: any) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      let url = "/api/classes";
      let method = "POST";
      if (isClassEdit && editClassId) {
        url = `/api/classes/${editClassId}`;
        method = "PUT";
      }
      const res = await authenticatedFetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(classForm) });
      if (res.ok) {
        notify("Đã lưu thay đổi.");
        setIsClassModalOpen(false);
        fetchClasses();
      } else notify("Không thể lưu lớp học.", true);
    } catch {
      notify("Lỗi kết nối khi lưu dữ liệu.", true);
    } finally {
      setSaving(false);
    }
  };

  const deleteClass = async (id: string, name: string) => handleSoftDelete(`/api/classes/${id}`, `lớp ${name}`, fetchClasses);

  const openClassAdd = () => {
    setIsClassEdit(false);
    setEditClassId(null);
    setClassForm({
      name: "",
      subject: "",
      major: "",
      instructor: "",
      startDate: "",
      shift: "",
      totalSessions: "",
      maxStudents: "",
      room: "",
      scheduleDays: [],
      students: [],
      onlineLink: "",
      description: "",
      status: ACTIVE_STATUS,
    });
    setStudentInput("");
    setStudentSearchInput("");
    setIsClassModalOpen(true);
  };

  const openClassEdit = (cls: any) => {
    setIsClassEdit(true);
    setEditClassId(cls._id);
    setClassForm({ ...cls, scheduleDays: cls.scheduleDays || [], students: cls.students || [] });
    setStudentInput("");
    setStudentSearchInput("");
    setIsClassModalOpen(true);
  };

  const openClassDetail = (cls: any) => {
    setSelectedClassDetail(cls);
    setIsClassDetailModalOpen(true);
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return "N/A";
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return dateString;
    return d.toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  // ================= CÁC HANDLER KHÁC =================
  const handleUserSubmit = async (e: any) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const payload: any = { ...userForm, major: userForm.role === "student" ? userForm.major : "" };
      let url = "/api/auth/register";
      let method = "POST";
      if (isUserEdit && editUserId) {
        url = `/api/auth/users/${editUserId}`;
        method = "PUT";
      } else {
        payload.password = "123456";
      }
      const res = await authenticatedFetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (res.ok) {
        notify("Đã lưu thay đổi.");
        setIsUserModalOpen(false);
        fetchUsers();
      } else {
        const result = await res.json().catch(() => null);
        notify(result?.message || "Không thể lưu dữ liệu.", true);
      }
    } catch {
      notify("Lỗi kết nối khi lưu dữ liệu.", true);
    } finally {
      setSaving(false);
    }
  };

  const deleteUser = async (id: string, name: string) => handleSoftDelete(`/api/auth/users/${id}`, name, fetchUsers);

  const openUserEdit = (usr: any) => {
    setIsUserEdit(true);
    setEditUserId(usr._id);
    setUserForm({ role: usr.role, username: usr.username || "", major: usr.major || "", name: usr.name, email: usr.email, phone: usr.phone || "" });
    setIsUserModalOpen(true);
  };

  const openUserAdd = () => {
    setIsUserEdit(false);
    setEditUserId(null);
    setUserForm({ role: "student", username: "", major: "", name: "", email: "", phone: "" });
    setIsUserModalOpen(true);
  };

  const handleMajorSubmit = async (e: any) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      let url = "/api/majors";
      let method = "POST";
      if (isMajorEdit && editMajorId) {
        url = `/api/majors/${editMajorId}`;
        method = "PUT";
      }
      const res = await authenticatedFetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(majorForm) });
      if (res.ok) {
        notify("Đã lưu thay đổi.");
        setIsMajorModalOpen(false);
        fetchMajors();
      } else {
        const result = await res.json().catch(() => null);
        notify(result?.message || "Không thể lưu dữ liệu.", true);
      }
    } catch {
      notify("Lỗi kết nối khi lưu dữ liệu.", true);
    } finally {
      setSaving(false);
    }
  };

  const deleteMajor = async (id: string, name: string) => handleSoftDelete(`/api/majors/${id}`, name, fetchMajors);
  const openMajorEdit = (major: any) => {
    setIsMajorEdit(true);
    setEditMajorId(major._id);
    setMajorForm({ code: major.code, name: major.name, description: major.description || "", status: major.status || ACTIVE_STATUS });
    setIsMajorModalOpen(true);
  };

  const openMajorAdd = () => {
    setIsMajorEdit(false);
    setEditMajorId(null);
    setMajorForm({ code: "", name: "", description: "", status: ACTIVE_STATUS });
    setIsMajorModalOpen(true);
  };

  const handleSubjectSubmit = async (e: any) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      let url = "/api/subjects";
      let method = "POST";
      if (isSubjectEdit && editSubjectId) {
        url = `/api/subjects/${editSubjectId}`;
        method = "PUT";
      }
      const res = await authenticatedFetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(subjectForm) });
      if (res.ok) {
        notify("Đã lưu thay đổi.");
        setIsSubjectModalOpen(false);
        fetchSubjects();
      } else {
        const result = await res.json().catch(() => null);
        notify(result?.message || "Không thể lưu dữ liệu.", true);
      }
    } catch {
      notify("Lỗi kết nối khi lưu dữ liệu.", true);
    } finally {
      setSaving(false);
    }
  };

  const deleteSubject = async (id: string, name: string) => handleSoftDelete(`/api/subjects/${id}`, `môn ${name}`, fetchSubjects);
  const openSubjectEdit = (sub: any) => {
    setIsSubjectEdit(true);
    setEditSubjectId(sub._id);
    setSubjectForm({ code: sub.code, name: sub.name, description: sub.description || "", status: sub.status || ACTIVE_STATUS });
    setIsSubjectModalOpen(true);
  };

  const openSubjectAdd = () => {
    setIsSubjectEdit(false);
    setEditSubjectId(null);
    setSubjectForm({ code: "", name: "", description: "", status: ACTIVE_STATUS });
    setIsSubjectModalOpen(true);
  };

  if (!user) return <p className="min-h-screen p-10 text-center" role="status">Đang tải trang quản trị…</p>;

  // LỌC DỮ LIỆU TÌM KIẾM BẢNG KHÁC
  const filteredUsers = usersData.filter(u =>
    normalize([u.name,u.email,u.phone,u.username].join(" ")).includes(normalize(userSearch))
    && (!roleFilter || u.role === roleFilter)
    && (!userStatus || (userStatus === "active" ? isActiveStatus(u.status) : isInactiveStatus(u.status)))
    && (!faceFilter || (u.role === "student" && typeof u.faceEnrolled === "boolean" && u.faceEnrolled === (faceFilter === "enrolled"))));
  const filteredMajors = majorsData.filter(item => normalize([item.name,item.code].join(' ')).includes(normalize(majorSearch)) && (!majorStatus || (majorStatus === 'active' ? isActiveStatus(item.status) : isInactiveStatus(item.status))));
  const filteredSubjects = subjectsData.filter(item => normalize([item.name,item.code].join(' ')).includes(normalize(subjectSearch)) && (!subjectStatus || (subjectStatus === 'active' ? isActiveStatus(item.status) : isInactiveStatus(item.status))));

  // ================= LOGIC LỌC LỚP HỌC =================
  const filteredClasses = classesData.filter((c) => {
    const matchText = normalize([c.name, c.subject, c.instructor, c.room, c.description].join(" ")).includes(normalize(classSearch));
    const matchSubject = filterSubject === "" || c.subject === filterSubject;
    const matchMajor = filterMajor === "" || c.major === filterMajor;
    const matchInstructor = filterInstructor === "" || c.instructor === filterInstructor;
    const matchShift = filterShift === "" || c.shift === filterShift;
    const matchStatus = filterStatus === "" || (filterStatus === ACTIVE_STATUS ? isActiveStatus(c.status) : isInactiveStatus(c.status));

    return matchText && matchSubject && matchMajor && matchInstructor && matchShift && matchStatus;
  });

  const clearClassFilters = () => {
    setClassSearch("");
    setFilterSubject("");
    setFilterMajor("");
    setFilterInstructor("");
    setFilterShift("");
    setFilterStatus("");
  };

  const instructors = usersData.filter((u) => u.role === "instructor");
  const studentsList = usersData.filter((u) => u.role === "student");
  const currentUserId = user.id || user._id;
  const activeUsers = usersData.filter(item => isActiveStatus(item.status)).length;
  const totalStudents = studentsList.length;
  const totalInstructors = instructors.length;
  const activeClasses = classesData.filter(item => isActiveStatus(item.status)).length;
  const activeMajors = majorsData.filter(item => isActiveStatus(item.status)).length;
  const activeSubjects = subjectsData.filter(item => isActiveStatus(item.status)).length;
  const assignedClasses = classesData.filter(cls => String(cls.instructor || "").trim()).length;
  const capacityClasses = classesData.filter(cls => capacity(cls) > 0 && Array.isArray(cls.students));
  const totalCapacity = capacityClasses.reduce((sum, cls) => sum + capacity(cls), 0);
  const assignedStudents = capacityClasses.reduce((sum, cls) => sum + rosterSize(cls), 0);
  const remaining = capacityClasses.reduce((sum, cls) => sum + Math.max(0, capacity(cls) - rosterSize(cls)), 0);
  const occupancyRate = totalCapacity ? Math.round(assignedStudents / totalCapacity * 100) : null;
  const recentClasses = [...classesData].sort((a, b) => new Date(b.createdAt || b.updatedAt || 0).getTime() - new Date(a.createdAt || a.updatedAt || 0).getTime()).slice(0, 5);
  const roleColors: Record<string,string> = { student: "var(--admin-active)", instructor: "var(--admin-blue)", admin: "var(--admin-gold)" };
  const roles = [...new Set(usersData.map(item => String(item.role || "")))].map(role => ({
    label: getRoleLabel(role), count: usersData.filter(item => String(item.role || "") === role).length, color: roleColors[role] || "var(--muted)",
  }));

  const filtered = { users: filteredUsers, majors: filteredMajors, subjects: filteredSubjects, classes: filteredClasses };
  const available = activeTab in filtered ? filtered[activeTab as keyof typeof filtered] : [];
  const direction = sort?.tab === activeTab ? sort.direction : undefined;
  const rows = direction ? [...available].sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? ""), "vi", { numeric: true }) * (direction === "ascending" ? 1 : -1)) : available;
  const pageKey = JSON.stringify([activeTab,direction,userSearch,roleFilter,userStatus,faceFilter,majorSearch,majorStatus,subjectSearch,subjectStatus,classSearch,filterSubject,filterMajor,filterInstructor,filterShift,filterStatus]);
  const page = Math.min(paging.key === pageKey ? paging.page : 1, Math.max(1, Math.ceil(rows.length / pageSize)));
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
  const pagination = <Pagination count={rows.length} page={page} setPage={page => setPaging({ key: pageKey, page })} />;
  const navigate = (id: string) => {
    if (commandItems.some(item => item.id === id)) setActiveTab(id as TabId);
  };
  const openImport = () => { setImportResult(null); setImportMessage(""); setImportOpen(true); };
  const inputClass = ui.input;
  const primaryButtonClass = shared.primary;
  const secondaryButtonClass = shared.button;
  const tableHeadClass = ui.tableHead;
  const tableCellClass = ui.cell;
  const actionButtonClass = ui.rowAction;
  const nameHeading = (label: string) => <th className={tableCellClass} aria-sort={direction || "none"}><button type="button" className={ui.sort} onClick={() => setSort({ tab: activeTab, direction: direction === "ascending" ? "descending" : "ascending" })}>
    {label}<span aria-hidden="true">{direction === "ascending" ? "↑" : direction === "descending" ? "↓" : "↕"}</span>
  </button></th>;
  const capacityProgress = (cls: any) => capacity(cls) > 0 && Array.isArray(cls.students)
    ? <div className={ui.seatCell}><strong>{rosterSize(cls)}/{capacity(cls)}</strong><Progress value={rosterSize(cls) / capacity(cls) * 100} label={"Sức chứa " + cls.name} /></div>
    : <span>—</span>;

  return <AcademicLayout activeTab={activeTab} user={user} onNavigate={navigate} onLogout={handleLogout} groups={groups} role="admin" className={ui.workspace}
    headerActions={<button type="button" className={shared.button} onClick={() => setCommandOpen(true)} aria-label="Điều hướng nhanh" title="Ctrl + K"><Icon name="search" className="h-4 w-4" /><kbd className={ui.shortcut}>Ctrl K</kbd></button>}>
        <section className={shared.stack + " " + ui.legacyForms}>
          {loadErrors.length > 0 && <div className={shared.notice} data-tone="error" role="alert">
            Không tải được: {loadErrors.join(", ")}. <button type="button" className={secondaryButtonClass} onClick={refreshAllData}>Thử lại</button>
          </div>}
          {isRefreshing && <LoadingState label="Đang tải dữ liệu quản trị…" />}
          {activeTab === "overview" && <>
            <section className={ui.welcome}>
              <div><p>E-LEARNING LMS · {new Date().toLocaleDateString("vi-VN")}</p><h2>Chào {user.name}</h2><p>Theo dõi tài khoản, danh mục đào tạo và sức chứa lớp học.</p></div>
              <button type="button" className={secondaryButtonClass} disabled={isRefreshing} onClick={refreshAllData}><Icon name="refresh" className="h-4 w-4" />Làm mới dữ liệu</button>
            </section>
            {(!isRefreshing || usersData.length + classesData.length + majorsData.length + subjectsData.length > 0) && <StatCards items={[
              { label: "Tài khoản", value: loadErrors.includes("tài khoản") ? "—" : usersData.length, icon: "profile", detail: loadErrors.includes("tài khoản") ? undefined : activeUsers + " đang hoạt động" },
              { label: "Sinh viên", value: loadErrors.includes("tài khoản") ? "—" : totalStudents, icon: "profile" },
              { label: "Giảng viên", value: loadErrors.includes("tài khoản") ? "—" : totalInstructors, icon: "assignments" },
              { label: "Lớp học", value: loadErrors.includes("lớp học") ? "—" : classesData.length, icon: "classes", detail: loadErrors.includes("lớp học") ? undefined : activeClasses + " đang hoạt động" },
              { label: "Môn học", value: loadErrors.includes("môn học") ? "—" : subjectsData.length, icon: "book", detail: loadErrors.includes("môn học") ? undefined : activeSubjects + " đang hoạt động" },
              { label: "Chuyên ngành", value: loadErrors.includes("chuyên ngành") ? "—" : majorsData.length, icon: "overview", detail: loadErrors.includes("chuyên ngành") ? undefined : activeMajors + " đang hoạt động" },
            ]} />}
            <div className={ui.twoColumns}>
              <SectionCard title="Phân bố tài khoản"><Distribution label="tài khoản" segments={roles} /></SectionCard>
              <SectionCard title="Sức chứa lớp học" description="Tổng hợp từ các lớp có sĩ số và sức chứa hợp lệ">
                <div className={ui.capacity}><dl>
                  <div><dt>Sĩ số đã xếp</dt><dd>{totalCapacity ? assignedStudents : "—"}</dd></div>
                  <div><dt>Sức chứa</dt><dd>{totalCapacity || "—"}</dd></div>
                  <div><dt>Chỗ còn lại</dt><dd>{totalCapacity ? remaining : "—"}</dd></div>
                </dl>{occupancyRate !== null && <><Progress value={occupancyRate} label="Tỷ lệ lấp đầy" /><p>{occupancyRate}% lấp đầy</p></>}</div>
              </SectionCard>
            </div>
            <SectionCard title="Thao tác nhanh"><div className={ui.body + " " + ui.actions}>
              <button className={primaryButtonClass} type="button" onClick={() => { navigate("users"); openUserAdd(); }}>Thêm tài khoản</button>
              <button className={secondaryButtonClass} type="button" onClick={() => { navigate("users"); openImport(); }}>Nạp Excel</button>
              <button className={secondaryButtonClass} type="button" onClick={() => { navigate("classes"); openClassAdd(); }}>Thêm lớp học</button>
              <button className={secondaryButtonClass} type="button" onClick={() => { navigate("subjects"); openSubjectAdd(); }}>Thêm môn học</button>
              <button className={secondaryButtonClass} type="button" onClick={() => { navigate("majors"); openMajorAdd(); }}>Thêm chuyên ngành</button>
              <button className={secondaryButtonClass} type="button" onClick={() => navigate("attendanceHistory")}>Xem lịch sử điểm danh</button>
            </div></SectionCard>
            <SectionCard title="Lớp học gần đây" description={!loadErrors.includes("lớp học") ? assignedClasses + " lớp có giảng viên · " + (classesData.length - assignedClasses) + " lớp chưa phân công" : undefined}
              action={<button type="button" className={secondaryButtonClass} onClick={() => navigate("classes")}>Xem tất cả</button>}>
              {recentClasses.length ? <ResponsiveTable aria-label="Lớp học gần đây" className="w-full text-sm">
                <thead className={tableHeadClass}><tr>{["Tên lớp","Môn học","Giảng viên","Sĩ số","Trạng thái","Thao tác"].map(label => <th className={tableCellClass} key={label}>{label}</th>)}</tr></thead>
                <tbody>{recentClasses.map(cls => <tr key={cls._id}>
                  <td className={tableCellClass}><strong>{cls.name}</strong></td><td className={tableCellClass}>{cls.subject}</td>
                  <td className={tableCellClass}>{cls.instructor || "—"}</td><td className={tableCellClass}>{capacityProgress(cls)}</td>
                  <td className={tableCellClass}><StatusBadge status={cls.status} /></td>
                  <td className={tableCellClass}><button type="button" className={actionButtonClass} onClick={() => openClassDetail(cls)}>Chi tiết</button></td></tr>)}</tbody>
              </ResponsiveTable> : !isRefreshing && !classesLoadError && <EmptyState icon="classes" title="Chưa có lớp học" />}
            </SectionCard>
          </>}

          {activeTab === "classes" && (
            <article className={ui.surface}>
              <div className="space-y-4 border-b border-slate-100 p-5">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-lg font-bold">Danh sách lớp học</h2>
                  </div>
                  <button type="button" onClick={openClassAdd} className={primaryButtonClass}>
                    <Icon name="plus" className="h-4 w-4" />
                    Thêm lớp học
                  </button>
                </div>

                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
                  <div className="relative md:col-span-2 xl:col-span-2">
                    <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input aria-label="Tìm kiếm theo tên lớp, mô tả..."
                      type="text"
                      placeholder="Tìm kiếm theo tên lớp, mô tả..."
                      value={classSearch}
                      onChange={(e) => setClassSearch(e.target.value)}
                      className={`${inputClass} w-full pl-9`}
                    />
                  </div>
                  <select value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)} className={inputClass}>
                    <option value="">Chọn môn học</option>
                    {subjectsData.map((s) => (
                      <option key={s._id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <select value={filterMajor} onChange={(e) => setFilterMajor(e.target.value)} className={inputClass}>
                    <option value="">Chọn chuyên ngành</option>
                    {majorsData.map((m) => (
                      <option key={m._id} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <select value={filterInstructor} onChange={(e) => setFilterInstructor(e.target.value)} className={inputClass}>
                    <option value="">Chọn giảng viên</option>
                    {instructors.map((i) => (
                      <option key={i._id} value={i.name}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                  <select value={filterShift} onChange={(e) => setFilterShift(e.target.value)} className={inputClass}>
                    <option value="">Chọn ca học</option>
                    <option value="Ca 1 (07:15-09:15)">Ca 1</option>
                    <option value="Ca 2 (09:20-11:20)">Ca 2</option>
                    <option value="Ca 3 (12:00-14:00)">Ca 3</option>
                    <option value="Ca 4 (14:10-16:10)">Ca 4</option>
                    <option value="Ca 5 (16:20-18:20)">Ca 5</option>
                    <option value="Ca 6 (18:30-20:30)">Ca 6</option>
                  </select>
                  <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className={inputClass}>
                    <option value="">Trạng thái</option>
                    <option value={ACTIVE_STATUS}>Hoạt động</option>
                    <option value={INACTIVE_STATUS}>Ngừng hoạt động</option>
                  </select>
                </div>

                {(classSearch || filterSubject || filterMajor || filterInstructor || filterShift || filterStatus) && (
                  <button type="button" onClick={clearClassFilters} className="text-sm font-extrabold text-rose-500 hover:underline">
                    Xóa bộ lọc
                  </button>
                )}
              </div>

              <div className={ui.body + " " + ui.actions}><Badge tone="primary">{classesData.length} lớp</Badge><Badge tone="success">{activeClasses} hoạt động</Badge><Badge>{assignedClasses} đã phân công</Badge><Badge>{classesData.reduce((sum, cls) => sum + rosterSize(cls), 0)} sinh viên đã xếp</Badge>
      <div className={shared.tabs} role="group" aria-label="Chế độ xem lớp học">{["table","grid"].map(view => <button type="button" key={view} aria-pressed={classView === view} onClick={() => { setClassView(view); try { localStorage.setItem("lms.admin.classView",view); } catch {} }}>{view === "table" ? "Bảng" : "Lưới"}</button>)}</div></div>{classView === "grid" && rows.length > 0 ? <div className={ui.grid}>
        {pageRows.map(cls => <article key={cls._id}><StatusBadge status={cls.status} /><h3>{cls.name}</h3><p>{cls.subject} · {cls.room || "Chưa có phòng"}</p>
        <p>{cls.instructor || "Chưa phân công"} · {cls.shift || "Chưa có ca"}</p>{capacityProgress(cls)}
        <div className={ui.actions}><button type="button" className={secondaryButtonClass} onClick={() => openClassDetail(cls)}>Chi tiết</button><button type="button" className={secondaryButtonClass} onClick={() => openClassEdit(cls)}>Sửa</button><button type="button" className={actionButtonClass} onClick={() => deleteClass(cls._id,cls.name)}>Ẩn</button></div></article>)}
        </div> : <div className="overflow-x-auto">
                <ResponsiveTable aria-label="Lớp học" className="w-full min-w-[980px] text-left text-sm">
                  <thead className={tableHeadClass}>
                    <tr>
                      {nameHeading("Tên lớp")}
                      <th className={tableCellClass}>Môn học</th>
                      <th className={tableCellClass}>Chuyên ngành</th>
                      <th className={tableCellClass}>Giảng viên</th>
                      <th className={tableCellClass}>Ngày bắt đầu</th><th className={tableCellClass}>Ca học / Sĩ số</th>
                      <th className={tableCellClass}>Trạng thái</th>
                      <th className={`${tableCellClass} text-center`}>Hành động</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pageRows.map((cls) => (
                      <tr key={cls._id} className="hover:bg-slate-50/70">
                        <td className={`${tableCellClass} font-black text-slate-800`}>{cls.name}</td>
                        <td className={tableCellClass}>{cls.subject}</td>
                        <td className={`${tableCellClass} text-slate-500`}>{cls.major}</td>
                        <td className={`${tableCellClass} font-extrabold text-emerald-600`}>{cls.instructor}</td>
                        <td className={tableCellClass}>{formatDate(cls.startDate)}</td><td className={tableCellClass}>{cls.shift || "—"}{capacityProgress(cls)}</td>
                        <td className={tableCellClass}>
                          <StatusBadge status={cls.status} />
                        </td>
                        <td className={`${tableCellClass} text-center`}>
                          <div className="flex justify-center gap-3">
                            <button type="button" onClick={() => openClassDetail(cls)} className={`${actionButtonClass} text-emerald-600 hover:text-emerald-800`}>
                              <Icon name="eye" className="h-4 w-4" />
                              Chi tiết
                            </button>
                            <button type="button" onClick={() => openClassEdit(cls)} className={`${actionButtonClass} text-slate-500 hover:text-emerald-700`}>
                              <Icon name="edit" className="h-4 w-4" />
                              Sửa
                            </button>
                            <button type="button" onClick={() => deleteClass(cls._id, cls.name)} className={`${actionButtonClass} text-rose-500 hover:text-rose-700`}>
                              <Icon name="trash" className="h-4 w-4" />
                              Ẩn
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!rows.length && (
                      <tr>
                        <td colSpan={8} className="px-5 py-12 text-center text-sm font-bold text-slate-400">
                          {isRefreshing ? "Đang tải dữ liệu…" : loadErrors.includes("lớp học") ? "Không thể tải dữ liệu." : classesData.length ? "Không có kết quả phù hợp." : "Chưa có lớp học."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </ResponsiveTable>
              </div>
            }{pagination}</article>
          )}

          {activeTab === "attendanceHistory" && (
            <AdminAttendanceHistory
              classes={classesData}
              classesError={classesLoadError}
              onRetryClasses={fetchClasses}
              inputClass={inputClass}
              retryClass={secondaryButtonClass}
            />
          )}

          {activeTab === "users" && (
            <article className={ui.surface}>
              <div className="flex flex-col gap-4 border-b border-slate-100 p-5 xl:flex-row xl:items-center xl:justify-between">
                <div>
                  <h2 className="text-lg font-bold">Danh sách tài khoản</h2>
                </div>
                <div className="flex flex-col gap-3 md:flex-row md:items-center">
                  <div className="relative">
                    <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input aria-label="Tìm theo tên, mã số, email..."
                      type="text"
                      placeholder="Tìm theo tên, mã số, email..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      className={`${inputClass} w-full pl-9 md:w-72`}
                    />
                  </div>
                  
                  <button type="button" onClick={openImport} className={secondaryButtonClass}>
                    <Icon name="upload" className="h-4 w-4" />
                    Nạp Excel
                  </button>
                  <button type="button" onClick={openUserAdd} className={primaryButtonClass}>
                    <Icon name="plus" className="h-4 w-4" />
                    Thêm người dùng
                  </button>
                </div>
              </div>

              <div className={ui.body + " " + ui.actions}><select aria-label="Tất cả vai trò" value={roleFilter} onChange={event => setRoleFilter(event.target.value)} className={inputClass}><option value="">Tất cả vai trò</option><option value="student">Sinh viên</option><option value="instructor">Giảng viên</option><option value="admin">Quản trị viên</option></select><select aria-label="Tất cả trạng thái" value={userStatus} onChange={event => setUserStatus(event.target.value)} className={inputClass}><option value="">Tất cả trạng thái</option><option value="active">Hoạt động</option><option value="inactive">Ngừng hoạt động</option></select><select aria-label="Trạng thái khuôn mặt" value={faceFilter} onChange={event => setFaceFilter(event.target.value)} className={inputClass}><option value="">Trạng thái khuôn mặt</option><option value="enrolled">Đã đăng ký</option><option value="missing">Chưa đăng ký</option></select><button type="button" className={secondaryButtonClass} onClick={() => {setUserSearch("");setRoleFilter("");setUserStatus("");setFaceFilter("");}}>Xóa bộ lọc</button></div><div className="overflow-x-auto">
                <ResponsiveTable aria-label="Tài khoản" className="w-full min-w-[1000px] text-left text-sm">
                  <thead className={tableHeadClass}>
                    <tr>
                      <th className={tableCellClass}>Mã số</th>
                      {nameHeading("Họ tên")}
                      <th className={tableCellClass}>Email</th>
                      <th className={tableCellClass}>SĐT</th>
                      <th className={tableCellClass}>Vai trò</th>
                      <th className={tableCellClass}>Trạng thái</th><th className={tableCellClass}>Khuôn mặt</th>
                      <th className={`${tableCellClass} text-center`}>Hành động</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pageRows.map((usr) => (
                      <tr key={usr._id} className="hover:bg-slate-50/70">
                        <td className={`${tableCellClass} font-black text-emerald-700`}>{usr.username || `CF${usr._id.substring(18, 24).toUpperCase()}`}</td>
                        <td className={`${tableCellClass} font-extrabold text-slate-800`}>{usr.name}</td>
                        <td className={tableCellClass}>{usr.email}</td>
                        <td className={tableCellClass}>{usr.phone || "-"}</td>
                        <td className={tableCellClass}>
                          <Badge tone={usr.role === "admin" ? "primary" : usr.role === "instructor" ? "success" : "info"}>{getRoleLabel(usr.role)}</Badge>
                        </td>
                        <td className={tableCellClass}><StatusBadge status={usr.status} /></td><td className={tableCellClass}>
                          {usr.role === 'student' ? (usr.faceEnrolled === true ? 'Đã đăng ký' : usr.faceEnrolled === false ? 'Chưa đăng ký' : '—') : '—'}
                        </td>
                        <td className={`${tableCellClass} text-center`}>
                          <div className="flex justify-center gap-3">
                            <button type="button" onClick={() => setStudentDetail(usr)} className={`${actionButtonClass} text-emerald-700`} title="Xem chi tiết" aria-label={`Xem chi tiết ${usr.name}`}>
                                <Icon name="eye" className="h-4 w-4" />
                              </button>
                            <button type="button" onClick={() => openUserEdit(usr)} className={`${actionButtonClass} text-slate-500 hover:text-emerald-700`} title="Sửa">
                              <Icon name="edit" className="h-4 w-4" />
                            </button>
                            {currentUserId !== usr._id && (
                              <button
                                type="button"
                                title="Ẩn người dùng"
                                onClick={() => deleteUser(usr._id, usr.name)}
                                className={`${actionButtonClass} text-rose-500 hover:text-rose-700`}
                              >
                                <Icon name="trash" className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!rows.length && (
                      <tr>
                        <td colSpan={8} className="px-5 py-12 text-center text-sm font-bold text-slate-400">
                          {isRefreshing ? "Đang tải dữ liệu…" : loadErrors.includes("tài khoản") ? "Không thể tải tài khoản." : usersData.length ? "Không có kết quả phù hợp." : "Chưa có tài khoản."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </ResponsiveTable>
              </div>
            {pagination}</article>
          )}

          {activeTab === "majors" && (
            <article className={ui.surface}>
              <div className="flex flex-col gap-4 border-b border-slate-100 p-5 md:flex-row md:items-center md:justify-between">
                <div>
                  <h3 className="mt-1 text-xl font-black text-slate-800">Quản lý chuyên ngành</h3>
                </div>
                <div className="flex flex-col gap-3 md:flex-row md:items-center">
                  <div className="relative">
                    <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input aria-label="Tìm kiếm chuyên ngành..." type="text" placeholder="Tìm kiếm chuyên ngành..." value={majorSearch} onChange={(e) => setMajorSearch(e.target.value)} className={`${inputClass} w-full pl-9 md:w-72`} />
                  </div>
                  <button type="button" onClick={openMajorAdd} className={primaryButtonClass}>
                    <Icon name="plus" className="h-4 w-4" />
                    Thêm chuyên ngành
                  </button>
                </div>
              </div>

              <div className={ui.body + " " + ui.actions}><select aria-label="Tất cả trạng thái" value={majorStatus} onChange={event => setMajorStatus(event.target.value)} className={inputClass}><option value="">Tất cả trạng thái</option><option value="active">Hoạt động</option><option value="inactive">Ngừng hoạt động</option></select><Badge tone="success">{activeMajors} hoạt động</Badge></div><div className="overflow-x-auto">
                <ResponsiveTable aria-label="Chuyên ngành" className="w-full min-w-[820px] text-left text-sm">
                  <thead className={tableHeadClass}>
                    <tr>
                      <th className={tableCellClass}>Mã</th>
                      {nameHeading("Tên chuyên ngành")}
                      <th className={tableCellClass}>Mô tả chi tiết</th><th className={tableCellClass}>Số lớp</th>
                      <th className={tableCellClass}>Trạng thái</th>
                      <th className={`${tableCellClass} text-right`}>Hành động</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pageRows.map((mjr) => (
                      <tr key={mjr._id} className="hover:bg-slate-50/70">
                        <td className={`${tableCellClass} font-black text-slate-800`}>{mjr.code}</td>
                        <td className={`${tableCellClass} font-extrabold text-slate-700`}>{mjr.name}</td>
                        <td className={tableCellClass}><span className={ui.clamp}>{mjr.description || "—"}</span></td><td className={tableCellClass}>{classesData.filter(cls => cls.major === mjr.name).length}</td>
                        <td className={tableCellClass}>
                          <StatusBadge status={mjr.status} />
                        </td>
                        <td className={`${tableCellClass} text-right`}>
                          <div className="flex justify-end gap-3">
                            <button type="button" className={actionButtonClass} onClick={() => setCatalogDetail({ title: mjr.name, code: mjr.code, status: mjr.status, description: mjr.description })}>Chi tiết</button>
                            <button type="button" onClick={() => openMajorEdit(mjr)} className={`${actionButtonClass} text-slate-500 hover:text-emerald-700`} title="Sửa">
                              <Icon name="edit" className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Ẩn chuyên ngành"
                              onClick={() => deleteMajor(mjr._id, mjr.name)}
                              className={`${actionButtonClass} text-rose-500 hover:text-rose-700`}
                            >
                              <Icon name="trash" className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!rows.length && (
                      <tr>
                        <td colSpan={6} className="px-5 py-12 text-center text-sm font-bold text-slate-400">
                          {isRefreshing ? "Đang tải dữ liệu…" : loadErrors.includes("chuyên ngành") ? "Không thể tải dữ liệu." : majorsData.length ? "Không có kết quả phù hợp." : "Chưa có chuyên ngành."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </ResponsiveTable>
              </div>
            {pagination}</article>
          )}

          {activeTab === "subjects" && (
            <article className={ui.surface}>
              <div className="flex flex-col gap-4 border-b border-slate-100 p-5 md:flex-row md:items-center md:justify-between">
                <div>
                  <h3 className="mt-1 text-xl font-black text-slate-800">Quản lý môn học</h3>
                </div>
                <div className="flex flex-col gap-3 md:flex-row md:items-center">
                  <div className="relative">
                    <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input aria-label="Tìm kiếm môn học..." type="text" placeholder="Tìm kiếm môn học..." value={subjectSearch} onChange={(e) => setSubjectSearch(e.target.value)} className={`${inputClass} w-full pl-9 md:w-72`} />
                  </div>
                  <button type="button" onClick={openSubjectAdd} className={primaryButtonClass}>
                    <Icon name="plus" className="h-4 w-4" />
                    Thêm môn học
                  </button>
                </div>
              </div>

              <div className={ui.body + " " + ui.actions}><select aria-label="Tất cả trạng thái" value={subjectStatus} onChange={event => setSubjectStatus(event.target.value)} className={inputClass}><option value="">Tất cả trạng thái</option><option value="active">Hoạt động</option><option value="inactive">Ngừng hoạt động</option></select><Badge tone="success">{activeSubjects} hoạt động</Badge></div><div className="overflow-x-auto">
                <ResponsiveTable aria-label="Môn học" className="w-full min-w-[820px] text-left text-sm">
                  <thead className={tableHeadClass}>
                    <tr>
                      <th className={tableCellClass}>Mã</th>
                      {nameHeading("Tên môn học")}
                      <th className={tableCellClass}>Mô tả</th><th className={tableCellClass}>Số lớp</th>
                      <th className={tableCellClass}>Trạng thái</th>
                      <th className={`${tableCellClass} text-right`}>Hành động</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pageRows.map((sub) => (
                      <tr key={sub._id} className="hover:bg-slate-50/70">
                        <td className={`${tableCellClass} font-black text-slate-800`}>{sub.code}</td>
                        <td className={`${tableCellClass} font-extrabold text-slate-700`}>{sub.name}</td>
                        <td className={tableCellClass}><span className={ui.clamp}>{sub.description || "—"}</span></td><td className={tableCellClass}>{classesData.filter(cls => cls.subject === sub.name).length}</td>
                        <td className={tableCellClass}>
                          <StatusBadge status={sub.status} />
                        </td>
                        <td className={`${tableCellClass} text-right`}>
                          <div className="flex justify-end gap-3">
                            <button type="button" className={actionButtonClass} onClick={() => setCatalogDetail({ title: sub.name, code: sub.code, status: sub.status, description: sub.description })}>Chi tiết</button>
                            <button type="button" onClick={() => openSubjectEdit(sub)} className={`${actionButtonClass} text-slate-500 hover:text-emerald-700`} title="Sửa">
                              <Icon name="edit" className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Ẩn môn học"
                              onClick={() => deleteSubject(sub._id, sub.name)}
                              className={`${actionButtonClass} text-rose-500 hover:text-rose-700`}
                            >
                              <Icon name="trash" className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!rows.length && (
                      <tr>
                        <td colSpan={6} className="px-5 py-12 text-center text-sm font-bold text-slate-400">
                          {isRefreshing ? "Đang tải dữ liệu…" : loadErrors.includes("môn học") ? "Không thể tải dữ liệu." : subjectsData.length ? "Không có kết quả phù hợp." : "Chưa có môn học."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </ResponsiveTable>
              </div>
            {pagination}</article>
          )}

          {activeTab === "profile" && (
            <div className="rounded-2xl">
              <ProfileSettings admin onNameChange={name => setUser({ ...user, name })} />
            </div>
          )}
        </section>
      <div className={ui.legacyForms}>

      {/* ================= MODAL LỚP HỌC ================= */}
      {isClassModalOpen && (
        <ModalFrame title="Thông tin lớp học" onClose={() => setIsClassModalOpen(false)}>
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
              <h3 className="text-lg font-black text-slate-800">{isClassEdit ? "Cập nhật lớp học" : "Thêm lớp học"}</h3>
              
            </div>

            <form id="classForm" onSubmit={handleClassSubmit} className="space-y-5 overflow-y-auto p-6 text-sm">
              <div className="grid gap-5 md:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="font-extrabold text-slate-700">* Tên lớp học</span>
                  <input aria-label="Nhập tên lớp học"
                    type="text"
                    placeholder="Nhập tên lớp học"
                    required
                    value={classForm.name}
                    onChange={(e) => setClassForm({ ...classForm, name: e.target.value.toUpperCase() })}
                    className={`${inputClass} w-full uppercase`}
                    disabled={isClassEdit}
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="font-extrabold text-slate-700">* Môn học</span>
                  <select required value={classForm.subject} onChange={(e) => setClassForm({ ...classForm, subject: e.target.value })} className={`${inputClass} w-full`}>
                    <option value="">Chọn môn học</option>
                    {subjectsData.map((s) => (
                      <option key={s._id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="font-extrabold text-slate-700">* Chuyên ngành</span>
                  <select required value={classForm.major} onChange={(e) => setClassForm({ ...classForm, major: e.target.value })} className={`${inputClass} w-full`}>
                    <option value="">Chọn chuyên ngành</option>
                    {majorsData.map((m) => (
                      <option key={m._id} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="font-extrabold text-slate-700">* Giảng viên</span>
                  <select required value={classForm.instructor} onChange={(e) => setClassForm({ ...classForm, instructor: e.target.value })} className={`${inputClass} w-full`}>
                    <option value="">Chọn giảng viên</option>
                    {instructors.map((i) => (
                      <option key={i._id} value={i.name}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="font-extrabold text-slate-700">* Ngày bắt đầu</span>
                  <input type="date" required value={classForm.startDate} onChange={(e) => setClassForm({ ...classForm, startDate: e.target.value })} className={`${inputClass} w-full`} />
                </label>
                <label className="space-y-1.5">
                  <span className="font-extrabold text-slate-700">* Ca học</span>
                  <select required value={classForm.shift} onChange={(e) => setClassForm({ ...classForm, shift: e.target.value })} className={`${inputClass} w-full`}>
                    <option value="">Chọn ca học</option>
                    <option value="Ca 1 (07:15-09:15)">Ca 1 (07:15-09:15)</option>
                    <option value="Ca 2 (09:20-11:20)">Ca 2 (09:20-11:20)</option>
                    <option value="Ca 3 (12:00-14:00)">Ca 3 (12:00-14:00)</option>
                    <option value="Ca 4 (14:10-16:10)">Ca 4 (14:10-16:10)</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-5 md:grid-cols-3">
                <label className="space-y-1.5">
                  <span className="font-extrabold text-slate-700">* Số buổi học</span>
                  <input type="number" placeholder="15" value={classForm.totalSessions} onChange={(e) => setClassForm({ ...classForm, totalSessions: e.target.value })} className={`${inputClass} w-full`} />
                </label>
                <label className="space-y-1.5">
                  <span className="font-extrabold text-slate-700">* Sĩ số tối đa</span>
                  <input type="number" placeholder="30" value={classForm.maxStudents} onChange={(e) => setClassForm({ ...classForm, maxStudents: e.target.value })} className={`${inputClass} w-full`} />
                </label>
                <label className="space-y-1.5">
                  <span className="font-extrabold text-slate-700">* Phòng học</span>
                  <input aria-label="B201" type="text" placeholder="B201" value={classForm.room} onChange={(e) => setClassForm({ ...classForm, room: e.target.value })} className={`${inputClass} w-full`} />
                </label>
              </div>

              <div>
                <p className="mb-2 font-extrabold text-slate-700">* Ngày học trong tuần</p>
                <div className="flex flex-wrap gap-3">
                  {["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"].map((day) => (
                    <label key={day} className="flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-600 hover:border-emerald-200 hover:bg-emerald-50">
                      <input type="checkbox" checked={classForm.scheduleDays.includes(day)} onChange={() => toggleDay(day)} className="h-4 w-4 accent-emerald-600" />
                      <span>{day}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 font-extrabold text-slate-700">Sinh viên tham gia (tùy chọn)</p>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1.5 text-sm font-extrabold text-emerald-600">
                    Sinh viên: {classForm.students.length}/{classForm.maxStudents || 0}
                  </div>

                  <div className="mb-3 flex flex-col gap-3 md:flex-row">
                    <input aria-label="Nhập nhanh tên sinh viên..."
                      type="text"
                      placeholder="Nhập nhanh tên sinh viên..."
                      value={studentInput}
                      onChange={(e) => setStudentInput(e.target.value)}
                      className={`${inputClass} w-full bg-white`}
                    />
                    <button type="button" onClick={handleAddStudent} className={primaryButtonClass}>
                      <Icon name="plus" className="h-4 w-4" />
                      Thêm
                    </button>
                  </div>

                  <div className="relative">
                    <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input aria-label="Tìm và chọn sinh viên..."
                      type="text"
                      placeholder="Tìm và chọn sinh viên..."
                      value={studentSearchInput}
                      onChange={(e) => {
                        setStudentSearchInput(e.target.value);
                        setShowStudentDropdown(true);
                      }}
                      onFocus={() => setShowStudentDropdown(true)}
                      onBlur={() => setTimeout(() => setShowStudentDropdown(false), 200)}
                      className={`${inputClass} w-full bg-white pl-9`}
                    />
                    {showStudentDropdown && (
                      <div className="absolute z-10 mt-2 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                        {studentsList
                          .filter((s) => s.name.toLowerCase().includes(studentSearchInput.toLowerCase()) || (s.username && s.username.toLowerCase().includes(studentSearchInput.toLowerCase())))
                          .map((stu) => (
                            <button
                              type="button"
                              key={stu._id}
                              className="flex w-full items-center justify-between gap-3 border-b border-slate-50 px-3 py-2.5 text-left transition hover:bg-emerald-50"
                              onClick={() => handleSelectStudentFromDropdown(stu.name)}
                            >
                              <span className="font-extrabold text-slate-800">{stu.name}</span>
                              <span className="text-xs font-bold text-slate-400">{stu.username || stu.email}</span>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  {classForm.students.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {classForm.students.map((stu, index) => (
                        <div key={`${stu}-${index}`} className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-600 shadow-sm">
                          {stu}
                          <button type="button" onClick={() => removeStudent(index)} aria-label={`Xóa ${stu} khỏi danh sách lớp`} className="rounded-lg text-emerald-700 hover:bg-emerald-100">×</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="font-extrabold text-slate-700">Link học online (tùy chọn)</span>
                <input aria-label="Nhập link học online" type="text" placeholder="Nhập link học online" value={classForm.onlineLink} onChange={(e) => setClassForm({ ...classForm, onlineLink: e.target.value })} className={`${inputClass} w-full`} />
              </label>
              <label className="block space-y-1.5">
                <span className="font-extrabold text-slate-700">Mô tả</span>
                <textarea placeholder="Nhập mô tả lớp học" rows={3} value={classForm.description} onChange={(e) => setClassForm({ ...classForm, description: e.target.value })} className={`${inputClass} w-full resize-none`} />
              </label>
              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setIsClassModalOpen(false)} className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-extrabold text-slate-600 hover:bg-slate-50">
                  Hủy
                </button>
                <button type="submit" disabled={saving} form="classForm" className={primaryButtonClass}>
                  {isClassEdit ? "Cập nhật" : "Thêm mới"}
                </button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {/* ================= MODAL CHI TIẾT LỚP HỌC ================= */}
      {isClassDetailModalOpen && selectedClassDetail && (
        <ModalFrame variant="drawer" title="Chi tiết lớp học" onClose={() => setIsClassDetailModalOpen(false)}>
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
              <h3 className="flex items-center gap-2 text-lg font-black text-slate-800">
                <Icon name="classes" className="h-5 w-5 text-emerald-600" />
                Chi tiết lớp học
              </h3>
              
            </div>

            <div className="overflow-y-auto p-6 md:p-8">
              <h2 className="mb-6 text-3xl font-black text-emerald-600">{selectedClassDetail.name}</h2>
              <div className="mb-8 grid gap-4 text-sm md:grid-cols-2">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Môn học</span>
                  <span className="font-extrabold text-slate-800">{selectedClassDetail.subject}</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Chuyên ngành</span>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-black text-emerald-600">{selectedClassDetail.major}</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Giảng viên</span>
                  <span className="font-extrabold text-slate-800">{selectedClassDetail.instructor}</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Ca học</span>
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-black text-amber-600">{selectedClassDetail.shift || "-"}</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Ngày học</span>
                  <span className="font-extrabold text-emerald-600">{selectedClassDetail.scheduleDays?.join(", ") || selectedClassDetail.days || "-"}</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Phòng học</span>
                  <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-black text-sky-600">{selectedClassDetail.room || "-"}</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Ngày bắt đầu</span>
                  <span className="font-extrabold text-slate-800">{selectedClassDetail.startDate || "-"}</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Số buổi học</span>
                  <span className="rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-black text-cyan-600">{selectedClassDetail.totalSessions || 0} buổi</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Sĩ số</span>
                  <span className="font-black text-emerald-600">
                    {selectedClassDetail.students?.length || 0} / {selectedClassDetail.maxStudents || 0} sinh viên
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Trạng thái</span>
                  <StatusBadge status={selectedClassDetail.status} />
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Ngày tạo</span>
                  <span className="font-semibold text-slate-600">{formatDate(selectedClassDetail.createdAt)}</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Cập nhật lần cuối</span>
                  <span className="font-semibold text-slate-600">{formatDate(selectedClassDetail.updatedAt)}</span>
                </div>
              </div>

              <div className="mb-8">
                <h4 className="mb-2 font-black text-slate-800">Mô tả</h4>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">{selectedClassDetail.description || "Không có mô tả."}</div>
              </div>

              <div>
                <h4 className="mb-4 font-black text-slate-800">Danh sách sinh viên ({selectedClassDetail.students?.length || 0})</h4>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="max-h-60 overflow-y-auto">
                    {!selectedClassDetail.students || selectedClassDetail.students.length === 0 ? (
                      <div className="bg-slate-50 p-4 text-center text-sm font-bold text-slate-400">Lớp học chưa có sinh viên nào.</div>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {selectedClassDetail.students.map((studentName: string, index: number) => {
                          const studentInfo = usersData.find((u) => u.name === studentName);
                          return (
                            <li key={`${studentName}-${index}`} className="flex items-center gap-4 p-4 transition hover:bg-slate-50">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 font-black text-emerald-600">{getInitials(studentName)}</div>
                              <div>
                                <div className="text-sm font-black text-slate-800">
                                  <span className="mr-1 font-semibold text-slate-400">{index + 1}.</span>
                                  {studentName}
                                  {studentInfo?.username && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-600">{studentInfo.username}</span>}
                                </div>
                                <div className="mt-0.5 text-xs font-semibold text-slate-400">{studentInfo?.email || "N/A"}</div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ModalFrame>
      )}

      {/* ================= CÁC MODAL ẨN KHÁC ================= */}
      {studentDetail && (
        <ModalFrame variant="drawer" title="Chi tiết tài khoản" onClose={() => setStudentDetail(null)}>
          <div className="w-full max-w-3xl space-y-4 p-5 sm:p-6">
            <div className="space-y-1 pr-10">
              <h2 className="text-xl font-extrabold text-slate-900">{studentDetail.name}</h2>
              {studentDetail.username && <p className="text-sm text-slate-600">{studentDetail.username}</p>}
              <p className="break-all text-sm text-slate-600">{studentDetail.email}</p>
            </div>
            {studentDetail.role === "student" && <AdminFaceEnrollment key={studentDetail._id} studentId={studentDetail._id} />}
          </div>
        </ModalFrame>
      )}

      {isUserModalOpen && (
        <ModalFrame title="Thông tin tài khoản" onClose={() => setIsUserModalOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="mb-4 text-lg font-black text-slate-800">{isUserEdit ? "Sửa" : "Thêm"} người dùng</h3>
            <form onSubmit={handleUserSubmit} className="space-y-3">
              <select aria-label="Vai trò" value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })} className={`${inputClass} w-full`}>
                <option value="student">Sinh viên</option>
                <option value="instructor">Giảng viên</option>
                <option value="admin">Quản trị viên</option>
              </select>

              {userForm.role === "student" && (
                <select aria-label="Chuyên ngành" value={userForm.major} onChange={(e) => setUserForm({ ...userForm, major: e.target.value })} className={`${inputClass} w-full`}>
                  <option value="">-- Chọn chuyên ngành --</option>
                  {majorsData.map((m) => (
                    <option key={m._id} value={m.name}>
                      {m.name} ({m.code})
                    </option>
                  ))}
                </select>
              )}

              <input aria-label="Mã số (Để trống tự tạo ngẫu nhiên)" placeholder="Mã số (Để trống tự tạo ngẫu nhiên)" disabled={isUserEdit} value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} className={`${inputClass} w-full disabled:bg-slate-50`} />
              <input aria-label="Họ tên" placeholder="Họ tên" required value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} className={`${inputClass} w-full`} />
              <input aria-label="Email" type="email" placeholder="Email" required disabled={isUserEdit} value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} className={`${inputClass} w-full disabled:bg-slate-50`} />
              <input aria-label="SĐT" type="tel" placeholder="SĐT" value={userForm.phone} onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} className={`${inputClass} w-full`} />
              {isUserEdit && userForm.role === "student" && <button type="button" onClick={resetFaceProfile} className="rounded-lg border px-3 py-2 text-sm font-semibold">Đặt lại mẫu khuôn mặt</button>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsUserModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-extrabold text-slate-600 hover:bg-slate-50">
                  Hủy
                </button>
                <button type="submit" disabled={saving} className={primaryButtonClass}>
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {isMajorModalOpen && (
        <ModalFrame title="Thông tin chuyên ngành" onClose={() => setIsMajorModalOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="mb-4 text-lg font-black text-slate-800">{isMajorEdit ? "Sửa" : "Thêm"} chuyên ngành</h3>
            <form onSubmit={handleMajorSubmit} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase text-slate-500">Mã chuyên ngành</span>
                <input aria-label="VD: CNTT" placeholder="VD: CNTT" required value={majorForm.code} onChange={(e) => setMajorForm({ ...majorForm, code: e.target.value.toUpperCase() })} className={`${inputClass} w-full uppercase`} disabled={isMajorEdit} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase text-slate-500">Tên chuyên ngành</span>
                <input aria-label="Nhập tên chuyên ngành" placeholder="Nhập tên chuyên ngành" required value={majorForm.name} onChange={(e) => setMajorForm({ ...majorForm, name: e.target.value })} className={`${inputClass} w-full`} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase text-slate-500">Mô tả</span>
                <textarea placeholder="Nhập mô tả chuyên ngành" rows={4} value={majorForm.description} onChange={(e) => setMajorForm({ ...majorForm, description: e.target.value })} className={`${inputClass} w-full resize-none`} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase text-slate-500">Trạng thái</span>
                <select value={majorForm.status} onChange={(e) => setMajorForm({ ...majorForm, status: e.target.value })} className={`${inputClass} w-full`}>
                  <option value={ACTIVE_STATUS}>Hoạt động</option>
                  <option value={INACTIVE_STATUS}>Ngừng hoạt động</option>
                </select>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsMajorModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-extrabold text-slate-600 hover:bg-slate-50">
                  Hủy
                </button>
                <button type="submit" disabled={saving} className={primaryButtonClass}>
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {isSubjectModalOpen && (
        <ModalFrame title="Thông tin môn học" onClose={() => setIsSubjectModalOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="mb-4 text-lg font-black text-slate-800">{isSubjectEdit ? "Sửa" : "Thêm"} môn học</h3>
            <form onSubmit={handleSubjectSubmit} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase text-slate-500">Mã môn học</span>
                <input aria-label="VD: WEB101" placeholder="VD: WEB101" required value={subjectForm.code} onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value.toUpperCase() })} className={`${inputClass} w-full uppercase`} disabled={isSubjectEdit} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase text-slate-500">Tên môn học</span>
                <input aria-label="Nhập tên môn học" placeholder="Nhập tên môn học" required value={subjectForm.name} onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })} className={`${inputClass} w-full`} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase text-slate-500">Mô tả</span>
                <textarea placeholder="Nhập mô tả môn học" rows={4} value={subjectForm.description} onChange={(e) => setSubjectForm({ ...subjectForm, description: e.target.value })} className={`${inputClass} w-full resize-none`} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase text-slate-500">Trạng thái</span>
                <select value={subjectForm.status} onChange={(e) => setSubjectForm({ ...subjectForm, status: e.target.value })} className={`${inputClass} w-full`}>
                  <option value={ACTIVE_STATUS}>Hoạt động</option>
                  <option value={INACTIVE_STATUS}>Ngừng hoạt động</option>
                </select>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsSubjectModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-extrabold text-slate-600 hover:bg-slate-50">
                  Hủy
                </button>
                <button type="submit" disabled={saving} className={primaryButtonClass}>
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}
      </div>
      {commandOpen && <CommandPalette items={commandItems} onClose={() => setCommandOpen(false)} onNavigate={navigate} />}
      {pendingDelete && <ModalFrame title="Xác nhận ẩn dữ liệu" onClose={() => { if (!saving) setPendingDelete(null); }}>
        <div className={ui.dialogBody}><h2>Ẩn {pendingDelete.label}?</h2><p>{softDeleteConfirmText}</p>
          <div className={ui.actions}><button className={secondaryButtonClass} type="button" disabled={saving} onClick={() => setPendingDelete(null)}>Hủy</button>
            <button className={primaryButtonClass} type="button" disabled={saving} onClick={confirmDelete}>{saving ? "Đang xử lý…" : "Xác nhận ẩn"}</button></div>
        </div>
      </ModalFrame>}
      {catalogDetail && <ModalFrame variant="drawer" title={catalogDetail.title} onClose={() => setCatalogDetail(null)}>
        <div className={ui.dialogBody}><h2>{catalogDetail.title}</h2><p>Mã: {catalogDetail.code}</p><div><StatusBadge status={catalogDetail.status} /></div><p className="whitespace-pre-wrap">{catalogDetail.description || "Chưa có mô tả."}</p></div>
      </ModalFrame>}
      {importOpen && <ModalFrame title="Nạp Excel" onClose={() => { if (!saving && !readingFile) setImportOpen(false); }}>
        <div className={ui.dialogBody}><h2>Nạp tài khoản từ Excel</h2>
          <p>Hỗ trợ .xlsx, .xls và .csv. Dùng các cột Họ tên, Email và Vai trò (Sinh viên hoặc Giảng viên). Có thể thêm SĐT và Chuyên ngành.</p>
          <label className={ui.drop} onDragOver={event => event.preventDefault()} onDrop={event => {event.preventDefault(); void readExcel(event.dataTransfer.files[0]);}}>
            Kéo tệp vào đây hoặc chọn tệp<input aria-label="Chọn tệp Excel" type="file" accept=".xlsx,.xls,.csv" ref={fileInputRef} disabled={saving || readingFile} onChange={event => void readExcel(event.target.files?.[0])} />
          </label>
          {readingFile && <LoadingState label="Đang đọc tệp…" />}
          {importResult && <>
            <p><strong>{importResult.name}</strong> · {Math.ceil(importResult.size / 1024)} KB</p>
            <p role="status">{importResult.rows.length} dòng đủ cột bắt buộc · {importResult.skipped} dòng bị bỏ qua. Máy chủ sẽ kiểm tra khi nhập.</p>
            {importResult.rows.length > 0 && <ResponsiveTable aria-label="Xem trước tệp Excel" className="w-full text-sm"><thead className={tableHeadClass}><tr><th className={tableCellClass}>Họ tên</th><th className={tableCellClass}>Vai trò</th></tr></thead>
              <tbody>{importResult.rows.slice(0,8).map((row,index) => <tr key={index}><td className={tableCellClass}>{row.name}</td><td className={tableCellClass}>{getRoleLabel(row.role)}</td></tr>)}</tbody></ResponsiveTable>}
            {importResult.rows.length > 8 && <p>Đang xem 8 dòng đầu.</p>}
          </>}
          {importMessage && <p role="status">{importMessage}</p>}
          <div className={ui.actions}><button type="button" className={secondaryButtonClass} disabled={saving || readingFile} onClick={() => setImportOpen(false)}>Đóng</button>
            <button type="button" className={primaryButtonClass} disabled={saving || readingFile || !importResult?.rows.length} onClick={importExcel}>{saving ? "Đang nhập…" : "Xác nhận nhập"}</button></div>
        </div>
      </ModalFrame>}
      {notice && <div className={ui.toast} role={notice.error ? "alert" : "status"} data-error={notice.error}>{notice.text}</div>}
    </AcademicLayout>
}
