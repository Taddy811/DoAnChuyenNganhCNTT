/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { authenticatedFetch } from '@/lib/api';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge, EmptyState, FilterToolbar, Icon, LoadingState, SectionCard, StatCards } from "@/app/dashboard/student/StudentUI";
import styles from "@/app/dashboard/student/student.module.css";

type StudentAssignmentsProps = {
  user: any;
  myClasses: any[];
  data: ReturnType<typeof useStudentAssignments>;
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

const isOverdue = (assignment: any) => new Date(assignment.dueAt).getTime() < Date.now();

const getMySubmission = (assignment: any, user: any) => (
  assignment?.submissions?.find((submission: any) => (
    !submission.isDeleted
    && submission.status === "submitted"
    && (
      submission.studentName === user?.name
      || (user?.username && submission.studentUsername === user.username)
    )
  ))
);

const getAssignmentStatus = (assignment: any, user: any) => {
  const submission = getMySubmission(assignment, user);
  if (submission?.grade !== undefined && submission?.grade !== null) return "graded";
  if (submission) return "submitted";
  if (assignment.status === "closed" || isOverdue(assignment)) return "overdue";
  return "pending";
};


const statusMeta = {
  pending: { label: "Chưa nộp", tone: "warning" },
  submitted: { label: "Đã nộp", tone: "success" },
  overdue: { label: "Quá hạn", tone: "error" },
  graded: { label: "Đã chấm", tone: "info" },
} as const;

function AssignmentBadge({ status }: { status: keyof typeof statusMeta }) {
  const { label, tone } = statusMeta[status];
  return <Badge tone={tone}>{label}</Badge>;
}

function AssignmentMeta({ assignment, grade, showCreated = false }: { assignment: any; grade?: number | null; showCreated?: boolean }) {
  return <dl className={styles.assignmentMeta}>
    <div><dt>Giảng viên</dt><dd>{assignment.instructorName || "—"}</dd></div>
    <div><dt>Hạn nộp</dt><dd>{formatDateTime(assignment.dueAt)}</dd></div>
    {showCreated && <div><dt>Ngày giao</dt><dd>{formatDateTime(assignment.createdAt)}</dd></div>}
    <div><dt>Điểm tối đa</dt><dd>{assignment.maxScore ?? "—"}</dd></div>
    <div><dt>Điểm đạt được</dt><dd>{grade ?? "Chưa chấm"}</dd></div>
  </dl>;
}

export function useStudentAssignments(user: { name?: string; username?: string } | null) {
  const name = user?.name;
  const username = user?.username;
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const fetchAssignments = useCallback(async () => {
    if (!name && !username) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ studentName: name || "", studentUsername: username || "" });
      const response = await authenticatedFetch("/api/assignments?" + params.toString(), { signal: controller.signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.message || "Không thể tải bài tập.");
      if (!controller.signal.aborted) setAssignments(Array.isArray(data) ? data : []);
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Không thể tải bài tập.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [name, username]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void fetchAssignments(); });
    return () => { active = false; request.current?.abort(); };
  }, [fetchAssignments]);

  return { assignments, loading, error, fetchAssignments };
}

export function getPendingAssignments(assignments: any[], user: any) {
  return assignments.filter(assignment => getAssignmentStatus(assignment, user) === "pending")
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
}
export default function StudentAssignments({ user, myClasses, data }: StudentAssignmentsProps) {
  const { assignments, loading, error, fetchAssignments } = data;
  const [selectedAssignment, setSelectedAssignment] = useState<any | null>(null);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "submitted" | "overdue">("all");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [privateComment, setPrivateComment] = useState("");
  const [search, setSearch] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error" | ""; text: string }>({ type: "", text: "" });

  useEffect(() => {
    if (!selectedAssignment) return;
    const fresh = assignments.find((assignment) => assignment._id === selectedAssignment._id);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- Existing effect synchronizes persisted profile or remote data; retain behavior during security dependency upgrade.
    if (fresh) setSelectedAssignment(fresh);
  }, [assignments, selectedAssignment?._id]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter((assignment) => {
      const status = getAssignmentStatus(assignment, user);
      const matchClass = selectedClassId === "" || assignment.classId === selectedClassId;
      const matchStatus = statusFilter === "all"
        || (statusFilter === "submitted" ? status === "submitted" || status === "graded" : status === statusFilter);

      const matchSearch = [assignment.title, assignment.className, assignment.subject].some(value =>
        String(value || "").toLocaleLowerCase("vi-VN").includes(search.trim().toLocaleLowerCase("vi-VN"))
      );
      return matchClass && matchStatus && matchSearch;
    }).sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  }, [assignments, selectedClassId, statusFilter, user, search]);

  const counts = useMemo(() => {
    return assignments.reduce((acc, assignment) => {
      const status = getAssignmentStatus(assignment, user);
      acc.all += 1;
      if (status === "graded") acc.submitted += 1;
      else acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, { all: 0, pending: 0, submitted: 0, overdue: 0 } as Record<string, number>);
  }, [assignments, user]);

  const openDetail = (assignment: any) => {
    setSelectedAssignment(assignment);
    setSelectedFile(null);
    setPrivateComment(getMySubmission(assignment, user)?.privateComment || "");
    setMessage({ type: "", text: "" });
  };

  const submitAssignment = async () => {
    if (!selectedAssignment) return;
    if (!selectedFile) {
      setMessage({ type: "error", text: "Vui lòng chọn file bài làm trước khi nộp." });
      return;
    }

    try {
      setActionLoading(true);
      setMessage({ type: "", text: "" });
      const payload = new FormData();
      payload.append("studentName", user?.name || "");
      payload.append("studentUsername", user?.username || "");
      payload.append("privateComment", privateComment);
      payload.append("submissionFile", selectedFile);

      const res = await authenticatedFetch(`/api/assignments/${selectedAssignment._id}/submit`, {
        method: "POST",
        body: payload,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Không thể nộp bài.");

      setMessage({ type: "success", text: data.message || "Nộp bài thành công." });
      setSelectedFile(null);
      await fetchAssignments();
      if (data.assignment) setSelectedAssignment(data.assignment);
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Không thể nộp bài." });
    } finally {
      setActionLoading(false);
    }
  };

  const unsubmitAssignment = async () => {
    if (!selectedAssignment) return;
    if (!confirm("Hủy nộp bài tập này?")) return;

    try {
      setActionLoading(true);
      setMessage({ type: "", text: "" });
      const res = await authenticatedFetch(`/api/assignments/${selectedAssignment._id}/unsubmit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentName: user?.name || "", studentUsername: user?.username || "" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Không thể hủy nộp bài.");

      setMessage({ type: "success", text: data.message || "Đã hủy nộp bài." });
      await fetchAssignments();
      if (data.assignment) setSelectedAssignment(data.assignment);
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : "Không thể hủy nộp bài." });
    } finally {
      setActionLoading(false);
    }
  };


  if (selectedAssignment) {
    const submission = getMySubmission(selectedAssignment, user);
    const status = getAssignmentStatus(selectedAssignment, user);
    const locked = status === "overdue" || selectedAssignment.status === "closed";
    const canUnsubmit = Boolean(submission) && !locked;
    const graded = submission?.grade !== undefined && submission?.grade !== null;

    return <div className={styles.stack}>
      <button type="button" className={styles.button} onClick={() => setSelectedAssignment(null)}><Icon name="left" size={17} />Quay lại danh sách bài tập</button>
      {message.text && <p className={styles.notice} data-tone={message.type} role={message.type === "error" ? "alert" : "status"}>{message.text}</p>}
      <div className={styles.twoColumns}>
        <article className={styles.card}>
          <header className={"lms-assignment-banner " + styles.assignmentBanner}>
            <h2>{selectedAssignment.title}</h2>
            <p>{selectedAssignment.className} · {selectedAssignment.subject}</p>
          </header>
          <div className={styles.assignmentBody}>
            <AssignmentMeta assignment={selectedAssignment} grade={submission?.grade} showCreated />
            <section>
              <h3>Yêu cầu bài tập</h3>
              <p className="whitespace-pre-wrap">{selectedAssignment.description || "Giảng viên chưa nhập mô tả bài tập."}</p>
            </section>
            <section>
              <h3>Tệp đính kèm từ giảng viên</h3>
              {selectedAssignment.attachment?.url ? <a href={selectedAssignment.attachment.url} target="_blank" rel="noopener noreferrer">{selectedAssignment.attachment.originalName || "Mở tệp đính kèm"}</a>
                : <p className={styles.muted}>Bài tập này chưa có tệp đính kèm.</p>}
            </section>
            {submission?.privateComment && <section>
              <h3>Nhận xét riêng tư đã gửi</h3><p className="whitespace-pre-wrap">{submission.privateComment}</p>
            </section>}
          </div>
        </article>
        <div className={styles.stack}>
          <SectionCard title="Bài làm của bạn" action={<AssignmentBadge status={status} />}>
            <div className={styles.assignmentBody}>
              {submission ? <div className={styles.notice} data-tone="success">
                <div><strong>Đã nộp bài</strong>
                  {submission.file?.url && <p><a href={submission.file.url} target="_blank" rel="noopener noreferrer">{submission.file.originalName || "Tệp bài làm"}</a></p>}
                  <p>Nộp lúc {formatDateTime(submission.submittedAt)}</p>
                </div>
              </div> : <p className={styles.notice} data-tone={locked ? "error" : "neutral"}>{locked ? "Đã quá hạn nộp hoặc bài tập đã đóng." : "Chọn tệp bài làm để nộp cho giảng viên."}</p>}
              {!locked && <>
                <label className={styles.field}>Tệp bài làm<input type="file" onChange={event => setSelectedFile(event.target.files?.[0] || null)} /></label>
                <label className={styles.field}>Nhận xét riêng tư<textarea value={privateComment} rows={3} placeholder="Ghi chú gửi kèm bài nộp" onChange={event => setPrivateComment(event.target.value)} /></label>
                <button type="button" className={styles.primary} disabled={actionLoading || !selectedFile} onClick={submitAssignment}>
                  {actionLoading ? "Đang xử lý…" : submission ? "Nộp lại bài" : "Nộp bài"}
                </button>
              </>}
              {canUnsubmit && <button type="button" className={styles.button} disabled={actionLoading} onClick={unsubmitAssignment}>Hủy nộp bài</button>}
              {graded && <div className={styles.notice} data-tone="info">
                <div><strong>Điểm đạt được {submission.grade}/{selectedAssignment.maxScore}</strong>
                  {submission.feedback && <p className="mt-1">{submission.feedback}</p>}
                </div>
              </div>}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>;
  }

  return <div className={styles.stack}>
    <StatCards items={[
      { label: "Tổng bài tập", icon: "assignments", value: counts.all },
      { label: "Chưa nộp", icon: "clock", value: counts.pending, tone: "warning" },
      { label: "Đã nộp", icon: "check", value: counts.submitted, tone: "success" },
      { label: "Quá hạn", icon: "cross", value: counts.overdue, tone: "error" },
    ]} />
    <SectionCard title="Bộ lọc bài tập" action={<button type="button" className={styles.button} disabled={loading} onClick={() => void fetchAssignments()}><Icon name="refresh" size={16} />Tải lại</button>}>
      <FilterToolbar>
        <div className={styles.tabs} role="group" aria-label="Trạng thái bài tập">
          {(["all", "pending", "submitted", "overdue"] as const).map(key =>
            <button key={key} type="button" aria-pressed={statusFilter === key} onClick={() => setStatusFilter(key)}>{key === "all" ? "Tất cả" : statusMeta[key].label}</button>
          )}
        </div>
        <label className={styles.field}>Tìm kiếm<input type="search" placeholder="Tên bài tập hoặc môn học…" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label className={styles.field}>Lớp học<select value={selectedClassId} onChange={event => setSelectedClassId(event.target.value)}>
          <option value="">Tất cả lớp học</option>{myClasses.map(cls => <option key={cls._id} value={cls._id}>{cls.name} · {cls.subject}</option>)}
        </select></label>
      </FilterToolbar>
    </SectionCard>
    {(message.text || error) && <p className={styles.notice} data-tone={message.text ? message.type : "error"} role={message.type === "success" ? "status" : "alert"}>{message.text || error}</p>}
    {loading ? <LoadingState label="Đang tải bài tập…" /> : filteredAssignments.length ? (
      <div className={styles.assignmentGrid}>{filteredAssignments.map(assignment => {
        const status = getAssignmentStatus(assignment, user);
        return <article key={assignment._id} className={styles.card + " " + styles.assignmentCard}>
          <header><div><h3>{assignment.title}</h3><p className={styles.muted}>{assignment.className} · {assignment.subject}</p></div><AssignmentBadge status={status} /></header>
          <AssignmentMeta assignment={assignment} grade={getMySubmission(assignment, user)?.grade} />
          <footer><button type="button" className={styles.button} onClick={() => openDetail(assignment)}>Xem chi tiết <Icon name="arrow" size={17} /></button></footer>
        </article>;
      })}</div>
    ) : !error && <div className={styles.card}><EmptyState icon="assignments" title="Chưa có bài tập phù hợp" description="Bài tập được giao sẽ xuất hiện tại đây." /></div>}
  </div>;
}
