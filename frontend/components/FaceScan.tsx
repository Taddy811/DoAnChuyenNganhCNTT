"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { authenticatedFetch, deviceLocation } from "@/lib/api";
import { Badge, Icon, LoadingState, SectionCard } from "@/app/dashboard/student/StudentUI";
import styles from "@/app/dashboard/student/student.module.css";

type FaceProgress = { firstDone: boolean; firstAt: string | null; secondOpen: boolean; secondAt: string | null; blocked: boolean };
type Session = { id: string; label: string } & FaceProgress;
const formatTime = (time: string | null) => time ? new Date(time).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'chưa rõ giờ';
type Challenge = { nonce: string; direction: "left" | "right" };
type Props = { mode: "enroll" | "attend"; onRecorded?: () => void; onProfile?: () => void; onAttendance?: () => void; onHistory?: () => void; support?: ReactNode };
const button = "student-face-primary min-h-11 px-4 py-2.5 font-semibold disabled:opacity-50";

async function api<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await authenticatedFetch("/api/face/" + url, { ...init, cache: "no-store" });
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) throw new Error(result?.message || "Dịch vụ quét khuôn mặt chưa phản hồi. Hãy thử lại.");
  return result;
}

function takeFrame(video: HTMLVideoElement | null): Promise<Blob> {
  if (!video || video.readyState < 2 || !video.videoWidth) throw new Error("Camera đang khởi động. Hãy thử lại.");
  const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không đọc được hình từ camera.");
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Không chụp được ảnh.")), "image/jpeg", 0.86));
}

export default function FaceScan({ mode, onRecorded, onProfile, onAttendance, onHistory, support }: Props) {
  const enroll = mode === "enroll";
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const task = useRef<AbortController | null>(null);
  const front = useRef<Blob | null>(null);
  const capturing = useRef<AbortController | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [step, setStep] = useState<"idle" | "front" | "tilt" | "location">("idle");
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [enrolled, setEnrolled] = useState<boolean | null>(null);
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [sessionId, setSessionId] = useState("");
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState("");
  const [retryLocation, setRetryLocation] = useState<FormData | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const init = { signal: controller.signal };
    let timer: ReturnType<typeof setTimeout>;
    async function refreshSessions() {
      try {
        const open = await api<Session[]>("sessions", init);
        if (controller.signal.aborted) return;
        setSessions(open);
        setSessionId(prev => open.some(session => session.id === prev) ? prev : open[0]?.id || "");
      } catch (error) {
        if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Không tải được buổi điểm danh.");
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refreshSessions, 5000);
      }
    }
    api<{ enrolled: boolean }>("profile", init).then(profile => {
      if (controller.signal.aborted) return;
      setEnrolled(profile.enrolled);
      if (!enroll && profile.enrolled) void refreshSessions();
    }).catch(error => { if (!controller.signal.aborted) setMessage(error.message); });
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [enroll, reload]);

  useEffect(() => () => {
    task.current?.abort();
    stream.current?.getTracks().forEach(t => t.stop());
    front.current = null;
  }, []);

  function close() {
    task.current?.abort();
    task.current = null;
    capturing.current = null;
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    front.current = null;
    setChallenge(null);
    setRetryLocation(null);
    setBusy(false);
    setStep("idle");
  }

  async function start() {
    if (task.current || !consent || !eligible) return;
    const controller = new AbortController();
    task.current = controller;
    setBusy(true);
    setSuccess(false);
    setMessage("");
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error("Camera cần HTTPS hoặc localhost.");
      const issued = await api<Challenge>("challenge", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(enroll ? {} : { sessionId }), signal: controller.signal,
      });
      const camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } }, audio: false });
      if (controller.signal.aborted) { camera.getTracks().forEach(t => t.stop()); return; }
      stream.current = camera;
      if (video.current) { video.current.srcObject = camera; await video.current.play(); }
      if (controller.signal.aborted) return;
      setChallenge(issued);
      setStep("front");
      setBusy(false);
    } catch (e) {
      if (controller.signal.aborted) return;
      const messages: Record<string, string> = {
        NotAllowedError: "Hãy cấp quyền camera cho trang rồi thử lại.",
        NotFoundError: "Không tìm thấy camera. Hãy kiểm tra camera của thiết bị.",
        NotReadableError: "Không đọc được camera. Hãy đóng ứng dụng khác đang dùng camera rồi thử lại.",
      };
      setMessage(e instanceof Error ? messages[e.name] || e.message : "Không mở được camera.");
      close();
    }
  }

  async function capture() {
    const controller = task.current;
    if (!controller || !challenge || capturing.current) return;
    capturing.current = controller;
    setBusy(true);
    try {
      const frame = await takeFrame(video.current);
      if (controller.signal.aborted) return;
      if (enroll && step === "front") {
        front.current = frame;
        setStep("tilt");
        setBusy(false);
        return;
      }
      const form = new FormData();
      form.append("nonce", challenge.nonce);
      form.append("consent", "yes");
      if (enroll) {
        if (!front.current) throw new Error("Hãy bắt đầu lượt chụp mới.");
        form.append("enrollmentPhotoConsent", "yes");
        form.append("front", front.current, "front.jpg");
        form.append("tilt", frame, "tilt.jpg");
      } else {
        form.append("front", frame, "front.jpg");
      }
      stream.current?.getTracks().forEach(t => t.stop());
      setMessage(enroll ? "Đang tạo mẫu khuôn mặt…" : "Đang lấy GPS và đối chiếu khuôn mặt…");
      if (!enroll) {
        setStep("location");
        if (!await attachLocation(form, controller.signal)) return;
      }
      if (controller.signal.aborted) return;
      await submitCapture(form, controller.signal);
    } catch (e) {
      if (controller.signal.aborted) return;
      setMessage(e instanceof Error ? e.message : "Không thể hoàn thành lượt chụp.");
      close();
    } finally {
      if (capturing.current === controller) capturing.current = null;
    }
  }

  async function attachLocation(form: FormData, signal: AbortSignal) {
    try {
      const location = await deviceLocation({ signal, onProgress: setMessage });
      form.set("location", JSON.stringify(location));
      return !signal.aborted;
    } catch (error) {
      if (!signal.aborted) {
        setMessage(error instanceof Error ? error.message : "Không thể lấy vị trí. Vui lòng thử lại.");
        setRetryLocation(form);
        setBusy(false);
      }
      return false;
    }
  }

  async function submitCapture(form: FormData, signal: AbortSignal) {
    if (!enroll) setMessage("Đang đối chiếu khuôn mặt…");
    const result = await api<{ message: string; sessionId?: string } & FaceProgress>("capture", { method: "POST", body: form, signal });
    if (signal.aborted) return;
    if (enroll) {
      setEnrolled(true);
    } else {
      setSessions(previous => previous?.map(session => session.id === result.sessionId ? { ...session, ...result } : session) ?? null);
      setReload(n => n + 1);
      onRecorded?.();
    }
    setSuccess(true);
    setMessage(result.message);
    close();
  }

  async function retryGps() {
    const controller = task.current;
    if (!controller || !retryLocation || capturing.current) return;
    capturing.current = controller;
    setBusy(true);
    try {
      if (await attachLocation(retryLocation, controller.signal)) await submitCapture(retryLocation, controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage(error instanceof Error ? error.message : "Không thể xác nhận điểm danh.");
        close();
      }
    } finally {
      if (capturing.current === controller) capturing.current = null;
    }
  }

  const selected = sessions?.find(session => session.id === sessionId);
  const eligible = enroll ? enrolled === false : enrolled && selected && !selected.blocked && (!selected.firstDone || selected.secondOpen);
  const cameraOn = step === "front" || step === "tilt";
  const result = message && <p role="status" className={styles.notice} data-tone={success ? "success" : busy ? "info" : retryLocation ? "warning" : "neutral"}>{message}</p>;
  const panel = <section className="student-face-panel space-y-4">
    <h2 className="text-lg font-bold">{enroll ? "Xác thực khuôn mặt" : "Điểm danh bằng khuôn mặt"}</h2>
    {enrolled === null && !message && <LoadingState label="Đang kiểm tra đăng ký khuôn mặt…" />}
    {enroll && enrolled !== null && <div className="space-y-2">
      <Badge tone={enrolled ? "success" : "neutral"}>{enrolled ? "Đã đăng ký" : "Chưa đăng ký"}</Badge>
      <p>{enrolled ? "Liên hệ quản trị viên nếu cần đăng ký lại." : "Dùng camera để chụp chính diện và nghiêng đầu theo hướng dẫn."}</p>
    </div>}
    {!enroll && step === "idle" && enrolled !== null && !success && <div className="student-face-preview">
      <Icon name="face" /><span>{busy ? "Đang mở camera…" : "Camera chưa bật"}</span>
    </div>}
    {enroll && enrolled && <button type="button" className={button} onClick={onAttendance}>Quay lại điểm danh</button>}
    {!enroll && enrolled === false && <button type="button" className={button} onClick={onProfile}>Đăng ký khuôn mặt</button>}
    {!enroll && enrolled && sessions && sessions.length > 0 && <label className="block text-sm font-semibold">Buổi điểm danh đang mở
      <select disabled={busy || step !== "idle"} value={sessionId} onChange={e => setSessionId(e.target.value)} className="mt-1 w-full rounded-lg border p-2">
        {sessions.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
    </label>}
    {!enroll && enrolled && sessions?.length === 0 && (
      <p role="status" className="text-sm text-slate-600">
        Chưa có buổi đang mở cho lớp của bạn. Nhờ giảng viên chọn lớp và bấm <strong>Mở buổi và tạo QR</strong>.
        Danh sách tự cập nhật sau khi buổi được mở.
      </p>
    )}
    {!enroll && enrolled && sessions === null && !message && <p role="status">Đang tải buổi điểm danh…</p>}
    {((!enroll && enrolled) || enrolled === null) && step === "idle" && <button type="button" disabled={busy} className="student-face-reload text-sm font-semibold" onClick={() => { setMessage(""); setReload(n => n + 1); }}>Tải lại</button>}
    {eligible && step === "idle" && <div className="space-y-3">
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} className="mt-1"/>
        {enroll ? "Tôi đồng ý dùng hai ảnh camera để tạo mẫu khuôn mặt. Sau khi đăng ký thành công, hai ảnh mẫu được lưu mã hóa và Admin có thể xem lại." : "Tôi đồng ý đối chiếu khuôn mặt và lưu vị trí hiện tại cho lần điểm danh này."}</label>
      <button type="button" className={button} disabled={!consent || busy} onClick={start}>{busy ? "Đang mở camera…" : enroll ? "Mở camera trước" : selected?.secondOpen ? "Điểm danh khuôn mặt lần 2" : "Bắt đầu quét"}</button>
    </div>}
    {step === "idle" && busy && <button type="button" className="min-h-11 text-sm font-semibold" onClick={close}>Hủy</button>}
    <div className={cameraOn ? styles.scanner : "hidden"} data-active="true">
      <div className={styles.corners} aria-hidden="true" />
      <video ref={video} muted playsInline autoPlay className="h-full w-full -scale-x-100 object-contain" />
    </div>
    {(step === "front" || step === "tilt") && <div className="space-y-3">
      <p className="font-semibold">{step === "front" ? "Nhìn thẳng, giữ đầu thẳng và đặt một khuôn mặt trong khung." : `Nghiêng đầu để tai ${challenge?.direction === "left" ? "trái gần vai trái" : "phải gần vai phải"} của bạn. Giữ mắt nhìn camera, rồi chụp lần hai.`}</p>
      <button type="button" className={button} disabled={busy} onClick={capture}>{enroll && step === "front" ? "Chụp chính diện" : "Chụp và xác nhận"}</button>
      <button type="button" className="ml-3 text-sm font-semibold" onClick={() => { close(); setMessage(""); }}>Hủy</button>
    </div>}
    {enroll && result}
    {step === "location" && <div className="flex flex-wrap items-center gap-3">
      {retryLocation && <button type="button" className={button} disabled={busy} onClick={retryGps}>Lấy lại vị trí</button>}
      <button type="button" className="min-h-11 text-sm font-semibold" onClick={() => { close(); setMessage(""); }}>Hủy</button>
    </div>}
  </section>;
  if (enroll) return panel;

  return <div className={styles.twoColumns}>
    {panel}
    <div className={styles.stack}>
      {support}
      <SectionCard title="Trạng thái điểm danh">
        <div className={styles.scanStatus}>
          <div className={styles.statusLine}><span>Camera</span><Badge tone={cameraOn ? "success" : "neutral"}>{cameraOn ? "Đang mở" : "Chưa bật"}</Badge></div>
          <div className={styles.statusLine}><span>Vị trí</span><Badge tone={success ? "success" : retryLocation ? "warning" : step === "location" ? "info" : "neutral"}>{
            success ? "Đã xác nhận" : retryLocation ? "Cần thử lại" : step === "location" ? "Đang xử lý" : "Yêu cầu khi đối chiếu"
          }</Badge></div>
          {selected && <p className={styles.muted}>Buổi điểm danh: <strong>{selected.label}</strong></p>}
          {selected?.firstDone && <div role="status" className={styles.notice} data-tone="success">
            <div><p>Lần 1 lúc {formatTime(selected.firstAt)}</p>{selected.secondAt && <p>Lần 2 lúc {formatTime(selected.secondAt)}</p>}</div>
          </div>}
          {selected?.blocked && <p role="status">Bạn đã điểm danh buổi này.</p>}
          {result}
          {success && <button type="button" className={styles.button} onClick={onHistory}>Xem lịch sử</button>}
        </div>
      </SectionCard>
    </div>
  </div>;
}
