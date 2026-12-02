"use client";
import { useEffect, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useModalFocus } from "@/components/ModalFrame";
import { Icon } from "../student/StudentUI";
import ui from "./instructor.module.css";

export default function QRPresentation({ token, seconds, open, className, subject, date, shift, onClose, onRenew, renewing, error }: {
  token: string; seconds: number; open?: boolean; className: string; subject?: string; date: string; shift?: string; onClose: () => void;
  onRenew?: () => void; renewing: boolean; error?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const requested = useRef(false);
  useModalFocus(true, panel, onClose);

  const enterFullscreen = async () => {
    const element = panel.current;
    if (!element?.requestFullscreen || document.fullscreenElement === element) return;
    requested.current = true;
    try {
      await element.requestFullscreen();
    } catch {
      requested.current = false;
    }
  };

  useEffect(() => {
    const element = panel.current;
    const change = () => {
      if (!document.fullscreenElement && requested.current) onClose();
    };
    document.addEventListener("fullscreenchange", change);
    return () => {
      document.removeEventListener("fullscreenchange", change);
      if (document.fullscreenElement === element) void document.exitFullscreen().catch(() => {});
    };
  }, [onClose]);

  return <div ref={panel} className={ui.presentation} role="dialog" aria-modal="true" aria-label="Trình chiếu QR" tabIndex={-1}>
    <header>
      <strong><Icon name="book" /> E-LEARNING LMS</strong>
      <div>
        {typeof document !== "undefined" && document.fullscreenEnabled && <button type="button" onClick={() => void enterFullscreen()}>Toàn màn hình</button>}
        <button type="button" onClick={onClose}>Thoát trình chiếu</button>
      </div>
    </header>
    <section>
      <h2>Điểm danh lớp học</h2>
      <p>{className}{subject && " · " + subject}</p>
      <p>{date}{shift && " · " + shift}</p>
      {token && open !== false ? <QRCodeSVG value={token} size={480} marginSize={4} title="Mã QR điểm danh" />
        : <div className={ui.expired}><Icon name="qr" size={40} /><strong>Mã QR không còn hiệu lực</strong></div>}
      <p>{open === true ? "Phiên đang mở" : open === false ? "Phiên đã đóng" : "Đang kiểm tra phiên"}{token && open !== false && " · QR còn " + seconds + " giây"}</p>
      {!token && onRenew && <button className={ui.renewQr} type="button" disabled={renewing} onClick={onRenew}>{renewing ? "Đang tạo mã…" : "Tạo mã QR mới"}</button>}
      {error && <p role="alert">{error}</p>}
    </section>
  </div>;
}
