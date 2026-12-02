"use client";

import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import Link from "next/link";
import { Icon } from "@/app/dashboard/student/StudentUI";
import { authenticatedFetch } from "@/lib/api";
import ThemeToggle from "@/components/ThemeToggle";
import styles from "./auth.module.css";

const illustrations = {
  learning: {
    heading: ["Lớp học trong tầm tay.", "Việc học liền mạch."],
    description: "Xem lịch, nộp bài và điểm danh ngay trong không gian học tập và giảng dạy của bạn.",
    title: "Không gian học tập",
    active: "Lịch học",
    second: "Bài tập trực tuyến",
    accent: "Điểm danh QR",
  },
  admin: {
    heading: ["Quản lý đào tạo", "từ một nơi."],
    description: "Quản lý tài khoản, tổ chức lớp học và theo dõi điểm danh trong cùng một hệ thống.",
    title: "Không gian quản trị",
    active: "Lớp học",
    second: "Quản lý tài khoản",
    accent: "Lịch sử điểm danh",
  },
} as const;

function Brand({ compact = false }: { compact?: boolean }) {
  return <div className={compact ? styles.mobileBrand : styles.brand}>
    <span className={styles.brandMark}><Icon name="book" size={23} /></span>
    <span>E-LEARNING <b>LMS</b></span>
  </div>;
}

function Showcase({ variant }: { variant: keyof typeof illustrations }) {
  const content = illustrations[variant];
  const admin = variant === "admin";
  return <div className={styles.showcase} aria-hidden="true">
    <div className={styles.preview}>
      <div className={styles.previewBar}><span><i /><i /><i /></span><span>{content.title}</span></div>
      <div className={styles.previewWorkspace}>
        <div className={styles.previewRail}>
          <span><Icon name="overview" size={15} />Tổng quan</span>
          <span className={styles.previewActive}><Icon name={admin ? "classes" : "calendar"} size={15} />{content.active}</span>
          <span><Icon name={admin ? "profile" : "assignments"} size={15} />{content.second}</span>
        </div>
        <div className={styles.previewMain}>
          <strong>{content.active}</strong>
          {admin ? <div className={styles.previewRows}>
            <span><Icon name="book" size={15} />Môn học<i /></span>
            <span><Icon name="classes" size={15} />Chuyên ngành<i /></span>
            <span><Icon name="profile" size={15} />Giảng viên<i /></span>
          </div> : <div className={styles.previewCalendar}>
            {["T2", "T3", "T4", "T5", "T6"].map(day => <div key={day}><span>{day}</span><i /><i /><i /></div>)}
          </div>}
        </div>
      </div>
    </div>
    <div className={styles.previewFloat}><span><Icon name={admin ? "history" : "qr"} size={22} /></span>
      <div><strong>{content.accent}</strong><small>{admin ? "Theo lớp và buổi học" : "Ghi nhận ngay tại lớp"}</small></div>
    </div>
  </div>;
}

export function AuthLayout({ variant, children }: { variant: keyof typeof illustrations; children: ReactNode }) {
  const content = illustrations[variant];
  return <main className={styles.shell} data-auth={variant}>
    <aside className={styles.brandPanel} aria-label="Giới thiệu E-LEARNING LMS">
      <div className={styles.brandInner}>
        <Brand />
        <div className={styles.brandStory}>
          <h2>{content.heading[0]}<span>{content.heading[1]}</span></h2>
          <p>{content.description}</p>
          <Showcase variant={variant} />
        </div>
      </div>
    </aside>
    <section className={styles.panel}>
      <header className={styles.utility}>
        <Brand compact />
        <Link className={styles.home} href="/"><Icon name="left" size={17} />Trang chủ</Link>
        <ThemeToggle className={styles.themeButton} />
      </header>
      <div className={styles.formArea}><div className={styles.formContent}>{children}</div></div>
    </section>
  </main>;
}

export function AuthHeading({ title, description, focus = false, success = false }: { title: string; description: string; focus?: boolean; success?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (focus) ref.current?.focus({ preventScroll: true }); }, [focus]);
  return <header className={styles.heading}>
    {success && <span className={styles.successMark}><Icon name="check" size={24} /></span>}
    <h1 ref={ref} tabIndex={focus ? -1 : undefined}>{title}</h1>
    <p>{description}</p>
  </header>;
}

function PasswordEye({ visible }: { visible: boolean }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    {visible ? <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M8.5 6.6A10 10 0 0 1 12 6c6 0 9.5 6 9.5 6a15 15 0 0 1-3 3.4M6.2 8.2A15.5 15.5 0 0 0 2.5 12S6 18 12 18a9.7 9.7 0 0 0 4.4-1.1" />
      : <><path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.4" /></>}
  </svg>;
}

export function AuthField({ name, label, error, extra, children, type = "text", ...props }: ComponentPropsWithoutRef<"input"> & {
  name: string; label: string; error?: string; extra?: ReactNode; children?: ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  const password = type === "password";
  return <div className={styles.field}>
    <div className={styles.fieldLabel}><label htmlFor={name}>{label}</label>{extra}</div>
    <div className={styles.inputWrap}>
      <input {...props} id={name} name={name} type={password && visible ? "text" : type} data-password={password || undefined}
        aria-invalid={error ? true : undefined} aria-describedby={error ? name + "-error" : props["aria-describedby"]} />
      {password && <button type="button" className={styles.eye} onClick={() => setVisible(!visible)}
        disabled={props.disabled} aria-label={(visible ? "Ẩn " : "Hiện ") + label.toLocaleLowerCase("vi")}>
        <PasswordEye visible={visible} />
      </button>}
    </div>
    {error && <p id={name + "-error"} className={styles.fieldError}>{error}</p>}
    {children}
  </div>;
}

export function AuthSubmit({ children, pending, busyLabel }: { children: ReactNode; pending: boolean; busyLabel: string }) {
  return <button className={styles.primary} type="submit" disabled={pending}>
    {pending ? <><i className={styles.spinner} aria-hidden="true" />{busyLabel}</> : <>{children}<Icon name="arrow" size={18} /></>}
  </button>;
}

export function AuthNotice({ children, success = false }: { children: ReactNode; success?: boolean }) {
  return <div className={styles.notice} data-success={success} role={success ? "status" : "alert"}>
    <Icon name={success ? "check" : "target"} size={18} />{children}
  </div>;
}

export function PasswordStrength({ value }: { value: string }) {
  if (!value) return null;
  const variety = [/[a-z]/.test(value), /[A-Z]/.test(value), /\d/.test(value), /[^\p{L}\p{N}\s]/u.test(value)].filter(Boolean).length;
  const level = value.length >= 12 && variety >= 3 ? 3 : value.length >= 8 && variety >= 2 ? 2 : 1;
  const label = ["", "Yếu", "Trung bình", "Mạnh"][level];
  return <div className={styles.strength} data-level={level}>
    <div className={styles.strengthTrack} aria-hidden="true"><i /><i /><i /></div>
    <p>Độ mạnh gợi ý <strong>{label}</strong></p>
  </div>;
}

export type FieldErrors = Record<string, string>;

export function validateFields(form: HTMLFormElement, errors: FieldErrors = {}): FieldErrors {
  const fields = Array.from(form.elements).filter((field): field is HTMLInputElement => field instanceof HTMLInputElement);
  const result = { ...errors };
  for (const field of fields) {
    if (field.validity.valueMissing) result[field.name] = "Vui lòng điền trường này.";
    else if (field.validity.typeMismatch) result[field.name] = "Nhập địa chỉ email hợp lệ.";
  }
  fields.find(field => result[field.name])?.focus();
  return result;
}

export function useAuthRequest() {
  const guard = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => () => guard.current?.abort(), []);

  async function run(action: (signal: AbortSignal) => Promise<void>, onError: () => void) {
    if (guard.current) return;
    const controller = new AbortController();
    guard.current = controller;
    setPending(true);
    try { await action(controller.signal); }
    catch { if (!controller.signal.aborted) onError(); }
    finally {
      guard.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }
  return { pending, run };
}

export function postAuth(path: string, body: object, signal: AbortSignal) {
  return authenticatedFetch("/api/auth/" + path, {
    method: "POST", body: JSON.stringify(body), signal,
    headers: { "Content-Type": "application/json" }, redirectOnUnauthorized: false,
  });
}
