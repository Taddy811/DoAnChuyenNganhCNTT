/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { Badge, EmptyState, FilterToolbar, Icon, LoadingState, Progress, SectionCard, StatCards } from "@/app/dashboard/student/StudentUI";
import styles from "@/app/dashboard/student/student.module.css";
import ui from "@/app/dashboard/instructor/instructor.module.css";
import { DataTable, Facts } from "@/app/dashboard/instructor/InstructorUI";
import ModalFrame from '@/components/ModalFrame';

import { authenticatedFetch } from '@/lib/api';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type InstructorAssignmentsProps = {
  user: any;
  myClasses: any[];
  usersData: any[];
  assignmentData: ReturnType<typeof useInstructorAssignments>;
};

type AssignmentForm = {
  title: string;
  description: string;
  classId: string;
  subject: string;
  dueAt: string;
  maxScore: string;
  status: "open" | "closed";
};

const emptyForm: AssignmentForm = {
  title: "",
  description: "",
  classId: "",
  subject: "",
  dueAt: "",
  maxScore: "10",
  status: "open",
};

const formatDateTime = (value?: string) => {
  if (!value) return "Chưa đặt";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const toInputDateTime = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const isOverdue = (assignment: any) => new Date(assignment.dueAt).getTime() < Date.now();

const getSubmissionForStudent = (assignment: any, student: any) => (
  assignment?.submissions?.find((submission: any) => (
    !submission.isDeleted
    && submission.status === "submitted"
    && (
      submission.studentName === student.name
      || (student.username && submission.studentUsername === student.username)
    )
  ))
);

function StatusBadge({ status, overdue }: { status: string; overdue?: boolean }) {
  return <Badge tone={status === "closed" || overdue ? "warning" : "success"}>{status === "closed" ? "Đã đóng" : overdue ? "Quá hạn" : "Đang mở"}</Badge>;
}

export function submissionCounts(assignment: any) {
  const active = (assignment.submissions || []).filter((entry: any) => !entry.isDeleted && entry.status === "submitted");
  const submitted = assignment.stats?.submittedCount ?? active.length;
  const graded = assignment.stats?.gradedCount ?? active.filter((entry: any) => entry.grade != null).length;
  const total = assignment.stats?.totalStudents ?? assignment.classStudents?.length ?? null;
  return { submitted, graded, ungraded: Math.max(0, submitted - graded), total };
}

export function useInstructorAssignments(user: { _id?: string; id?: string; name?: string } | null, enabled: boolean) {
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const name = user?.name;
  const id = user?._id || user?.id;
  const reload = useCallback(async () => {
    if (!name && !id) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (name) params.set("instructorName", name);
      if (id) params.set("instructorId", id);
      const res = await authenticatedFetch("/api/assignments?" + params, { signal: controller.signal });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data)) throw new Error(data?.message || "Không thể tải bài tập.");
      if (!controller.signal.aborted) setAssignments(data);
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Không thể tải bài tập.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [name, id]);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    queueMicrotask(() => { if (current) void reload(); });
    return () => { current = false; request.current?.abort(); };
  }, [enabled, reload]);
  return { assignments, loading, error, reload };
}

export default function InstructorAssignments({ user, myClasses, usersData, assignmentData }: InstructorAssignmentsProps) {
  const { assignments, loading, error, reload } = assignmentData;
  const [selectedClassId, setSelectedClassId] = useState("");
  const [activeSection, setActiveSection] = useState<"list" | "create" | "submissions">("list");
  const [selectedAssignment, setSelectedAssignment] = useState<any | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<any | null>(null);
  const [form, setForm] = useState<AssignmentForm>(emptyForm);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error" | ""; text: string }>({ type: "", text: "" });
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, { grade: string; feedback: string }>>({});
  const [submissionFilter, setSubmissionFilter] = useState("");
  const [submissionSearch, setSubmissionSearch] = useState("");
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [quickAssignment, setQuickAssignment] = useState<any>(null);

  const filteredAssignments = useMemo(() => {
    const source = selectedClassId
      ? assignments.filter((assignment) => assignment.classId === selectedClassId)
      : assignments;

    return [...source].sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  }, [assignments, selectedClassId]);

  const submissionRows = selectedAssignment?.classStudents?.map((student: any, index: number) => {
    const submission = getSubmissionForStudent(selectedAssignment, student);
    const studentInfo = usersData.find((item: any) => item.name === student.name || item.username === student.username);
    return {
      index,
      student: { ...student, username: student.username || studentInfo?.username || "", email: student.email || studentInfo?.email || "" },
      submission,
    };
  }) || [];
  const visibleSubmissions = submissionRows.filter(({ student, submission }: any) => {
    const query = submissionSearch.trim().toLocaleLowerCase("vi-VN");
    if (![student.name, student.studentCode, student.username].some(value => String(value || "").toLocaleLowerCase("vi-VN").includes(query))) return false;
    switch (submissionFilter) {
      case "missing": return !submission;
      case "submitted": return Boolean(submission);
      case "ungraded": return Boolean(submission) && submission.grade == null;
      case "graded": return submission?.grade != null;
      default: return true;
    }
  });
  const gradingRow = submissionRows.find(({ submission }: any) => submission?._id === gradingId);

  useEffect(() => {
    if (!selectedAssignment) return;

    const fresh = assignments.find((assignment) => assignment._id === selectedAssignment._id);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- Existing effect synchronizes persisted profile or remote data; retain behavior during security dependency upgrade.
    if (fresh) setSelectedAssignment(fresh);
  }, [assignments, selectedAssignment?._id]);

  const openCreateModal = () => {
    const firstClass = selectedClassId || myClasses[0]?._id || "";
    const cls = myClasses.find((item) => item._id === firstClass);
    setMessage({ type: "", text: "" });
    setEditingAssignment(null);
    setForm({
      ...emptyForm,
      classId: firstClass,
      subject: cls?.subject || "",
      dueAt: toInputDateTime(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()),
      maxScore: "7",
    });
    setAttachment(null);
    setActiveSection("create");
    setIsModalOpen(true);
  };

  const openEditModal = (assignment: any) => {
    setMessage({ type: "", text: "" });
    setEditingAssignment(assignment);
    setForm({
      title: assignment.title || "",
      description: assignment.description || "",
      classId: assignment.classId || "",
      subject: assignment.subject || "",
      dueAt: toInputDateTime(assignment.dueAt),
      maxScore: String(assignment.maxScore ?? 10),
      status: assignment.status === "closed" ? "closed" : "open",
    });
    setAttachment(null);
    setIsModalOpen(true);
  };

  const handleClassChange = (classId: string) => {
    const cls = myClasses.find((item) => item._id === classId);
    setForm((prev) => ({ ...prev, classId, subject: cls?.subject || prev.subject }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage({ type: "", text: "" });

    if (!form.title.trim() || !form.classId || !form.dueAt) {
      setMessage({ type: "error", text: "Vui lòng nhập tiêu đề, lớp học và hạn nộp." });
      return;
    }

    try {
      setActionLoading(true);
      const payload = new FormData();
      payload.append("title", form.title.trim());
      payload.append("description", form.description);
      payload.append("classId", form.classId);
      payload.append("subject", form.subject);
      payload.append("dueAt", new Date(form.dueAt).toISOString());
      payload.append("maxScore", form.maxScore);
      payload.append("status", form.status);
      payload.append("instructorName", user?.name || "");
      payload.append("instructorId", user?._id || user?.id || "");
      if (attachment) payload.append("attachment", attachment);

      const url = editingAssignment ? `/api/assignments/${editingAssignment._id}` : "/api/assignments";
      const res = await authenticatedFetch(url, {
        method: editingAssignment ? "PUT" : "POST",
        body: payload,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Không thể lưu bài tập.");

      setMessage({ type: "success", text: data.message || "Lưu bài tập thành công." });
      setIsModalOpen(false);
      setActiveSection("list");
      await reload();
      if (selectedAssignment?._id === data.assignment?._id) setSelectedAssignment(data.assignment);
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Không thể lưu bài tập." });
    } finally {
      setActionLoading(false);
    }
  };

  const deleteAssignment = async (assignment: any) => {
    if (!confirm(`Ẩn bài tập "${assignment.title}" khỏi danh sách?\n\nDữ liệu sẽ được ẩn khỏi danh sách nhưng vẫn được lưu trong hệ thống để tra cứu lịch sử.`)) return;

    try {
      setActionLoading(true);
      const res = await authenticatedFetch(`/api/assignments/${assignment._id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Không thể xóa bài tập.");

      setMessage({ type: "success", text: data.message || "Đã ẩn dữ liệu thành công." });
      if (selectedAssignment?._id === assignment._id) setSelectedAssignment(null);
      await reload();
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Không thể xóa bài tập." });
    } finally {
      setActionLoading(false);
    }
  };

  const openDetail = (assignment: any) => {
    setQuickAssignment(null);
    setSubmissionFilter("");
    setSubmissionSearch("");
    setSelectedAssignment(assignment);
    setActiveSection("submissions");
  };

  const updateGrade = async (submission: any) => {
    const draft = gradeDrafts[submission._id] || { grade: "", feedback: "" };
    const grade = Number(draft.grade);
    if (draft.grade.trim() && (!Number.isFinite(grade) || grade < 0 || grade > Number(selectedAssignment.maxScore))) {
      setMessage({ type: "error", text: "Điểm phải nằm trong khoảng từ 0 đến " + selectedAssignment.maxScore + "." });
      return;
    }

    try {
      setActionLoading(true);
      const res = await authenticatedFetch(`/api/assignments/${selectedAssignment._id}/submissions/${submission._id}/grade`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grade: draft.grade, feedback: draft.feedback }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Không thể cập nhật điểm.");

      setMessage({ type: "success", text: data.message || "Đã cập nhật điểm." });
      setGradingId(null);
      await reload();
      if (data.assignment) setSelectedAssignment(data.assignment);
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Không thể cập nhật điểm." });
    } finally {
      setActionLoading(false);
    }
  };

const totals = assignments.reduce((counts, assignment) => {
    if (isOverdue(assignment)) counts.overdue += 1;
    const { submitted, ungraded, graded } = submissionCounts(assignment);
    counts.submitted += submitted;
    counts.ungraded += ungraded;
    counts.graded += graded;
    return counts;
  }, { submitted: 0, overdue: 0, ungraded: 0, graded: 0 });

  function closeEditor() {
    setIsModalOpen(false);
    if (activeSection === "create") setActiveSection("list");
    setMessage({ type: "", text: "" });
  }

  const notice = message.text && <p className={styles.notice} role={message.type === "error" ? "alert" : "status"} data-tone={message.type}>{message.text}</p>;
  const quickView = quickAssignment && <ModalFrame title="Chi tiết bài tập" variant="drawer" onClose={() => setQuickAssignment(null)}>
    <div><header className={ui.modalHead}><h2>{quickAssignment.title}</h2><p>{quickAssignment.className} · {quickAssignment.subject}</p></header>
      <Facts entries={[["Ngày giao",formatDateTime(quickAssignment.createdAt)],["Hạn nộp",formatDateTime(quickAssignment.dueAt)],["Điểm tối đa",quickAssignment.maxScore]]} />
      <div className={ui.form}><p className="whitespace-pre-wrap">{quickAssignment.description || "Chưa có mô tả."}</p>
        {quickAssignment.attachment?.url && <a className={ui.mutedLink} href={quickAssignment.attachment.url} target="_blank" rel="noopener noreferrer">{quickAssignment.attachment.originalName || "Mở tệp"}</a>}
        <button type="button" className={styles.primary} onClick={() => openDetail(quickAssignment)}>Mở danh sách bài nộp</button>
      </div>
    </div>
  </ModalFrame>;
  const editor = isModalOpen && <ModalFrame title="Thông tin bài tập" onClose={closeEditor}>
    <form className="max-w-3xl" onSubmit={handleSubmit}>
      <header className={ui.modalHead}><h2>{editingAssignment ? "Chỉnh sửa bài tập" : "Tạo bài tập mới"}</h2></header>
      <div className={ui.form}>
        {notice}
        <label className={styles.field}>Tiêu đề bài tập<input required value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} placeholder="Tên bài tập" /></label>
        <label className={styles.field}>Yêu cầu bài tập<textarea rows={5} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
        <div className={ui.formGrid}>
          <label className={styles.field}>Lớp học<select required value={form.classId} onChange={event => handleClassChange(event.target.value)}>
            <option value="">Chọn lớp</option>{myClasses.map(cls => <option key={cls._id} value={cls._id}>{cls.name} · {cls.subject}</option>)}
          </select></label>
          <label className={styles.field}>Môn học<input value={form.subject} onChange={event => setForm({ ...form, subject: event.target.value })} /></label>
          <label className={styles.field}>Hạn nộp<input required type="datetime-local" value={form.dueAt} onChange={event => setForm({ ...form, dueAt: event.target.value })} /></label>
          <label className={styles.field}>Điểm tối đa<input type="number" min="0" step="0.1" value={form.maxScore} onChange={event => setForm({ ...form, maxScore: event.target.value })} /></label>
          <label className={styles.field}>Trạng thái<select value={form.status} onChange={event => setForm({ ...form, status: event.target.value as AssignmentForm["status"] })}>
            <option value="open">Đang mở</option><option value="closed">Đã đóng</option>
          </select></label>
        </div>
        <label className={styles.field + " " + ui.fileZone}>Tệp đính kèm<input type="file" onChange={event => setAttachment(event.target.files?.[0] || null)} />
          {editingAssignment?.attachment?.originalName && <span className={styles.muted}>Tệp hiện tại: {editingAssignment.attachment.originalName}</span>}
        </label>
        <div className={ui.formActions}>
          <button type="button" className={styles.button} onClick={closeEditor}>Hủy</button>
          <button type="submit" className={styles.primary} disabled={actionLoading}>{actionLoading ? "Đang lưu…" : editingAssignment ? "Cập nhật bài tập" : "Tạo bài tập"}</button>
        </div>
      </div>
    </form>
  </ModalFrame>;

  if (selectedAssignment && activeSection === "submissions") {
    const summary = submissionCounts(selectedAssignment);
    const grading = gradingRow?.submission;
    const draft = grading && gradeDrafts[grading._id];
    return <div className={styles.stack}>
      <div className={styles.card + " " + ui.body + " " + ui.detailHeader}>
        <div><button type="button" className={styles.button} onClick={() => { setSelectedAssignment(null); setActiveSection("list"); }}><Icon name="left" size={16} />Quay lại danh sách</button>
          <h2>{selectedAssignment.title}</h2><p>{selectedAssignment.className} · {selectedAssignment.subject}</p>
        </div>
        <div className={styles.inlineActions}><StatusBadge status={selectedAssignment.status} overdue={isOverdue(selectedAssignment)} /><button type="button" className={styles.button} onClick={() => openEditModal(selectedAssignment)}>Sửa</button></div>
      </div>
      {!isModalOpen && notice}
      <div className={ui.assignmentOverview}>
        <SectionCard title="Yêu cầu bài tập">
          <div className={ui.body}><p className="whitespace-pre-wrap">{selectedAssignment.description || "Chưa có mô tả."}</p></div>
          <div className={ui.body}>
            {selectedAssignment.attachment?.url ? <a className={ui.mutedLink} href={selectedAssignment.attachment.url} target="_blank" rel="noopener noreferrer">Mở tệp: {selectedAssignment.attachment.originalName}</a>
              : <p className={styles.muted}>Không có tệp đính kèm.</p>}
          </div>
        </SectionCard>
        <SectionCard title="Tiến độ nộp bài">
          <Facts entries={[["Đã nộp",summary.submitted],["Cần chấm",summary.ungraded],["Đã chấm",summary.graded],["Chưa nộp",summary.total == null ? "—" : Math.max(0,summary.total-summary.submitted)]]} />
          {summary.total > 0 && <div className={ui.body}><Progress label="Tỷ lệ nộp bài" value={summary.submitted / summary.total * 100} /></div>}
          <Facts entries={[["Ngày giao",formatDateTime(selectedAssignment.createdAt)],["Hạn nộp",formatDateTime(selectedAssignment.dueAt)],["Điểm tối đa",selectedAssignment.maxScore]]} />
        </SectionCard>
      </div>
      <SectionCard title="Bài nộp của sinh viên" description={submissionRows.length + " sinh viên"}>
        <FilterToolbar onClear={() => { setSubmissionFilter(""); setSubmissionSearch(""); }}>
          <label className={styles.field}>Tìm sinh viên<input type="search" value={submissionSearch} onChange={e => setSubmissionSearch(e.target.value)} placeholder="Họ tên hoặc mã sinh viên" /></label>
          <label className={styles.field}>Trạng thái bài nộp<select aria-label="Trạng thái bài nộp" value={submissionFilter} onChange={e => setSubmissionFilter(e.target.value)}>
            <option value="">Tất cả</option><option value="missing">Chưa nộp</option><option value="submitted">Đã nộp</option><option value="ungraded">Chưa chấm</option><option value="graded">Đã chấm</option>
          </select></label>
        </FilterToolbar>
        {visibleSubmissions.length ? <DataTable label="Bài nộp và chấm điểm" columns={["STT", "Sinh viên", "Trạng thái", "Giờ nộp", "Tệp bài làm", "Điểm đã lưu", "Nhận xét", "Cập nhật"]}>
          {visibleSubmissions.map(({index,student,submission}: any) => <tr key={student.name + "-" + (student.username || index)}>
            <td><span>{index + 1}</span></td><td><div><strong>{student.name}</strong>{student.username && <small>{student.username}</small>}</div></td>
            <td><Badge tone={submission ? submission.grade != null ? "info" : "success" : "neutral"}>{submission ? submission.grade != null ? "Đã chấm" : "Đã nộp" : "Chưa nộp"}</Badge></td>
            <td><span>{submission ? formatDateTime(submission.submittedAt) : "—"}</span></td>
            <td>{submission?.file?.url ? <a className={ui.mutedLink} href={submission.file.url} target="_blank" rel="noopener noreferrer">{submission.file.originalName || "Mở tệp"}</a> : <span>—</span>}</td>
            <td><span>{submission?.grade ?? "—"}</span></td><td><span>{submission?.feedback || "—"}</span></td>
            <td>{submission ? <button type="button" className={styles.primary} disabled={actionLoading} onClick={() => {
              setGradeDrafts(prev => ({ ...prev, [submission._id]: { grade: String(submission.grade ?? ""), feedback: submission.feedback || "" } }));
              setMessage({ type: "", text: "" });
              setGradingId(submission._id);
            }}>Chấm/cập nhật</button> : <span>—</span>}</td>
          </tr>)}
        </DataTable> : <EmptyState icon="assignments" title={submissionRows.length ? "Không có bài nộp phù hợp" : "Lớp chưa có danh sách sinh viên"} />}
      </SectionCard>
      {grading && <ModalFrame title="Chấm bài nộp" variant="drawer" onClose={() => { if (!actionLoading) setGradingId(null); }}>
        <div><header className={ui.modalHead}><h2>{gradingRow.student.name}</h2><p>{selectedAssignment.title}</p></header>
          <Facts entries={[["Mã sinh viên",gradingRow.student.username || "—"],["Giờ nộp",formatDateTime(grading.submittedAt)],["Điểm tối đa",selectedAssignment.maxScore]]} />
          <form className={ui.form} onSubmit={e => { e.preventDefault(); void updateGrade(grading); }}>
            {message.type === "error" && notice}
            {grading.file?.url && <a className={ui.mutedLink} href={grading.file.url} target="_blank" rel="noopener noreferrer">{grading.file.originalName || "Mở bài nộp"}</a>}
            <label className={styles.field}>Điểm<input type="number" min="0" max={selectedAssignment.maxScore} step="any" value={draft?.grade || ""}
              onChange={e => setGradeDrafts(prev => ({...prev,[grading._id]:{...prev[grading._id],grade:e.target.value}}))} /></label>
            <label className={styles.field}>Nhận xét<textarea rows={4} value={draft?.feedback || ""}
              onChange={e => setGradeDrafts(prev => ({...prev,[grading._id]:{...prev[grading._id],feedback:e.target.value}}))} /></label>
            <div className={ui.formActions}><button type="submit" className={styles.primary} disabled={actionLoading}>{actionLoading ? "Đang lưu…" : "Lưu kết quả"}</button></div>
          </form>
        </div>
      </ModalFrame>}
      {editor}
    </div>;
  }

  return <div className={styles.stack}>
    <StatCards items={[
      { label: "Bài đã giao", value: assignments.length, icon: "assignments" },
      { label: "Tổng bài đã nộp", value: totals.submitted, icon: "check" },
      { label: "Bài nộp cần chấm", value: totals.ungraded, icon: "clock", tone: "warning" },
      { label: "Bài nộp đã chấm", value: totals.graded, icon: "check", tone: "success" },
      { label: "Bài tập quá hạn", value: totals.overdue, icon: "calendar", tone: "error" },
    ]} />
    <SectionCard title={activeSection === "submissions" ? "Chọn bài tập để chấm" : "Danh sách bài tập"} action={<button type="button" className={styles.primary} onClick={openCreateModal}>Tạo bài tập</button>}>
      <FilterToolbar>
        <div className={styles.tabs} role="group" aria-label="Chế độ bài tập">
          <button type="button" aria-pressed={activeSection !== "submissions"} onClick={() => setActiveSection("list")}>Bài tập đã giao</button>
          <button type="button" aria-pressed={activeSection === "submissions"} onClick={() => setActiveSection("submissions")}>Bài nộp của sinh viên</button>
        </div>
        <label className={styles.field}>Lớp học<select value={selectedClassId} onChange={event => setSelectedClassId(event.target.value)}>
          <option value="">Tất cả lớp phụ trách</option>{myClasses.map(cls => <option key={cls._id} value={cls._id}>{cls.name} · {cls.subject}</option>)}
        </select></label>
        <button type="button" className={styles.button} disabled={loading} onClick={() => void reload()}><Icon name="refresh" size={16} />Tải lại</button>
      </FilterToolbar>
      {loading ? <LoadingState label="Đang tải bài tập…" /> : filteredAssignments.length ? <DataTable label="Bài tập đã giao"
        columns={["Bài tập / Lớp", "Ngày giao", "Hạn nộp", "Điểm tối đa", "Đã nộp / Được giao", "Tiến độ chấm", "Trạng thái", "Thao tác"]}>
        {filteredAssignments.map(assignment => {
          const summary = submissionCounts(assignment);
          return <tr key={assignment._id}>
            <td><div><strong>{assignment.title}</strong><small>{assignment.className} · {assignment.subject}</small></div></td>
            <td><span>{formatDateTime(assignment.createdAt)}</span></td><td><span>{formatDateTime(assignment.dueAt)}</span></td><td><span>{assignment.maxScore ?? "—"}</span></td>
            <td><div><span>{summary.submitted}{summary.total != null ? "/" + summary.total : ""}</span>
              {summary.total > 0 && <Progress value={summary.submitted / summary.total * 100} label={"Tỷ lệ nộp " + assignment.title} />}
            </div></td>
            <td><div><Badge tone={summary.ungraded ? "warning" : "neutral"}>{summary.ungraded} cần chấm</Badge>
              {summary.submitted > 0 && <><small>{summary.graded}/{summary.submitted} đã chấm</small><Progress value={summary.graded / summary.submitted * 100} label={"Tiến độ chấm " + assignment.title} /></>}
            </div></td>
            <td><StatusBadge status={assignment.status} overdue={isOverdue(assignment)} /></td>
            <td><div className={styles.inlineActions}>
              <button type="button" className={styles.button} onClick={() => openDetail(assignment)}>Xem chi tiết</button>
              <button type="button" className={styles.button} onClick={() => setQuickAssignment(assignment)}>Xem nhanh</button>
              <button type="button" className={styles.button} onClick={() => openEditModal(assignment)}>Sửa</button>
              <button type="button" className={styles.button} disabled={actionLoading} onClick={() => void deleteAssignment(assignment)}>Xóa</button>
            </div></td>
          </tr>;
        })}
      </DataTable> : !error && <EmptyState icon="assignments" title={assignments.length ? "Lớp đã chọn chưa có bài tập" : "Chưa có bài tập đã giao"} description="Bài tập đã tạo sẽ xuất hiện trong danh sách này." />}
    </SectionCard>
    {error && <p role="alert" className={styles.notice} data-tone="error">{error}</p>}
    {!isModalOpen && notice}
    {editor}
    {quickView}
  </div>;
}
