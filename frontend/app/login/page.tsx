"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AuthField, AuthHeading, AuthLayout, AuthNotice, AuthSubmit,
  postAuth, useAuthRequest, validateFields, type FieldErrors,
} from "@/components/auth/AuthUI";
import styles from "@/components/auth/auth.module.css";

type Mode = "login" | "email" | "reset" | "done";
const connectionError = "Không thể kết nối với hệ thống. Vui lòng thử lại.";
const rateLimitError = "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.";

function normalizeRole(role: unknown) {
  const plainValue = String(role || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (plainValue.includes("admin") || plainValue.includes("quan tri")) return "admin";
  if (plainValue.includes("instructor") || plainValue.includes("giang") || plainValue.includes("giao")) return "instructor";
  return "student";
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [fields, setFields] = useState({ loginId: "", password: "", email: "", otp: "", newPassword: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [otpMessage, setOtpMessage] = useState("");
  const { pending, run } = useAuthRequest();

  const field = (name: keyof typeof fields) => ({
    name, value: fields[name], error: errors[name], disabled: pending, required: true,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setFields(current => ({ ...current, [name]: value }));
      if (errors[name]) setErrors(current => ({ ...current, [name]: "" }));
    },
  });

  function switchMode(next: Mode) {
    setMode(next);
    setErrors({});
    setMessage("");
    setOtpMessage("");
    setFields(current => ({ ...current, password: "", otp: "", newPassword: "" }));
  }

  function sendOtp() {
    setMessage("");
    setOtpMessage("");
    void run(async signal => {
      const response = await postAuth("forgot-password", { email: fields.email }, signal);
      if (response.ok || response.status === 404) {
        if (mode === "email") switchMode("reset");
        setOtpMessage("Nếu email khớp với tài khoản, bạn sẽ nhận được mã xác nhận.");
      } else {
        setMessage(response.status === 429 ? rateLimitError : "Chưa thể gửi mã xác nhận. Vui lòng thử lại sau.");
      }
    }, () => setMessage(connectionError));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const extraErrors: FieldErrors = {};
    if (mode === "reset") {
      if (!/^\d{6}$/.test(fields.otp)) extraErrors.otp = "Nhập mã OTP gồm 6 chữ số.";
      if (fields.newPassword.length < 6) extraErrors.newPassword = "Mật khẩu mới cần ít nhất 6 ký tự.";
    }
    const nextErrors = validateFields(event.currentTarget, extraErrors);
    setErrors(nextErrors);
    setMessage("");
    if (Object.keys(nextErrors).length) return;

    if (mode === "email") {
      sendOtp();
      return;
    }

    void run(async signal => {
      if (mode === "login") {
        const response = await postAuth("login", { loginId: fields.loginId, password: fields.password }, signal);
        if (!response.ok) {
          setMessage(response.status === 429 ? rateLimitError : response.status >= 500 ? connectionError : "Mã số, email hoặc mật khẩu không đúng, hoặc tài khoản chưa khả dụng.");
          return;
        }
        const data = await response.json();
        if (!data.user || typeof data.accessToken !== "string" || !data.accessToken) throw new Error();
        const user = { ...data.user, role: normalizeRole(data.user.role) };
        localStorage.setItem("user", JSON.stringify(user));
        localStorage.setItem("accessToken", data.accessToken);
        router.push(`/dashboard/${user.role}`);
        return;
      }
      const response = await postAuth("reset-password", {
        email: fields.email, otp: fields.otp, newPassword: fields.newPassword,
      }, signal);
      if (response.ok) {
        switchMode("done");
        setFields(current => ({ ...current, loginId: current.email }));
      } else {
        setMessage(response.status === 429 ? rateLimitError : response.status >= 500 ? connectionError : "Mã OTP không hợp lệ hoặc đã hết hạn.");
      }
    }, () => setMessage(connectionError));
  }

  return <AuthLayout variant="learning">
    {mode === "done" ? <>
      <AuthHeading title="Đã đổi mật khẩu" description="Bạn có thể dùng mật khẩu mới để đăng nhập." focus success />
      <button type="button" className={styles.primary} onClick={() => switchMode("login")}>Quay lại đăng nhập</button>
    </> : <div key={mode}>
      {mode === "login" && <AuthHeading title="Đăng nhập" description="Sử dụng tài khoản của bạn để mở không gian học tập và làm việc." />}
      {mode === "email" && <AuthHeading title="Quên mật khẩu" description="Nhập email đã đăng ký để yêu cầu mã xác nhận." focus />}
      {mode === "reset" && <AuthHeading title="Đặt lại mật khẩu" description="Nhập mã OTP và đặt mật khẩu mới cho tài khoản." focus />}

      {message && <AuthNotice>{message}</AuthNotice>}
      {otpMessage && <AuthNotice success>{otpMessage}</AuthNotice>}
      <form className={styles.form} onSubmit={submit} noValidate aria-busy={pending}>
        {mode === "login" && <>
          <AuthField {...field("loginId")} label="Mã số hoặc email" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Nhập mã số hoặc email" />
          <AuthField {...field("password")} label="Mật khẩu" type="password" autoComplete="current-password" placeholder="Nhập mật khẩu"
            extra={<button type="button" className={styles.link} disabled={pending} onClick={() => switchMode("email")}>Quên mật khẩu?</button>} />
          <AuthSubmit pending={pending} busyLabel="Đang đăng nhập…">Đăng nhập</AuthSubmit>
        </>}
        {mode === "email" && <>
          <AuthField {...field("email")} label="Email đã đăng ký" type="email" autoComplete="email" autoCapitalize="none" placeholder="Nhập địa chỉ email" />
          <AuthSubmit pending={pending} busyLabel="Đang gửi mã…">Gửi mã xác nhận</AuthSubmit>
        </>}
        {mode === "reset" && <>
          <AuthField {...field("otp")} label="Mã OTP (6 chữ số)" inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
          <AuthField {...field("newPassword")} label="Mật khẩu mới" type="password" autoComplete="new-password" placeholder="Ít nhất 6 ký tự" />
          <AuthSubmit pending={pending} busyLabel="Đang xử lý…">Lưu mật khẩu mới</AuthSubmit>
        </>}
      </form>
      {mode !== "login" && <div className={styles.afterForm}>
        {mode === "reset" && <p>Chưa nhận được mã? <button type="button" className={styles.link} disabled={pending} onClick={sendOtp}>Gửi lại mã OTP</button></p>}
        <button type="button" className={styles.link} disabled={pending} onClick={() => switchMode("login")}>Quay lại đăng nhập</button>
      </div>}
    </div>}
  </AuthLayout>;
}
