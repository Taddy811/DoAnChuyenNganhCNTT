"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { Icon } from "@/app/dashboard/student/StudentUI";
import {
  AuthField, AuthHeading, AuthLayout, AuthNotice, AuthSubmit, PasswordStrength,
  postAuth, useAuthRequest, validateFields, type FieldErrors,
} from "@/components/auth/AuthUI";
import styles from "@/components/auth/auth.module.css";

const initialFields = { name: "", username: "", email: "", phone: "", password: "", confirmPassword: "" };
const connectionError = "Không thể kết nối với hệ thống. Vui lòng thử lại.";

export default function RegisterPage() {
  const [fields, setFields] = useState(initialFields);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [created, setCreated] = useState(false);
  const { pending, run } = useAuthRequest();

  const field = (name: keyof typeof fields) => ({
    name, value: fields[name], error: errors[name], disabled: pending,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setFields(current => ({ ...current, [name]: value }));
      setErrors(current => ({ ...current, [name]: "", ...(name === "password" ? { confirmPassword: "" } : {}) }));
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || created) return;

    const { name, username, email, phone, password, confirmPassword } = fields;
    const extraErrors: FieldErrors = {};
    if (!name.trim()) extraErrors.name = "Nhập họ và tên.";
    if (!username.trim()) extraErrors.username = "Nhập tên đăng nhập.";
    if (password !== confirmPassword) extraErrors.confirmPassword = "Mật khẩu xác nhận không khớp.";
    const nextErrors = validateFields(event.currentTarget, extraErrors);
    setErrors(nextErrors);
    setError("");
    if (Object.keys(nextErrors).length) return;

    void run(async signal => {
      const response = await postAuth("register", { name, username, email, phone, password, role: "admin" }, signal);
      if (response.ok) {
        setFields(initialFields);
        setCreated(true);
      } else if (response.status === 401 || response.status === 403) {
        setError("Bạn chưa có quyền tạo tài khoản quản trị. Nếu hệ thống đã được khởi tạo, hãy đăng nhập bằng tài khoản quản trị.");
      } else {
        setError(response.status >= 500 ? connectionError : "Không thể tạo tài khoản. Kiểm tra thông tin đã nhập rồi thử lại.");
      }
    }, () => setError(connectionError));
  }

  return <AuthLayout variant="admin">
    {created ? <>
      <AuthHeading title="Đã tạo tài khoản" description="Đăng nhập bằng thông tin vừa đăng ký để mở không gian quản trị." focus success />
      <Link className={styles.primary} href="/login">Đến trang đăng nhập <Icon name="arrow" size={18} /></Link>
    </> : <>
      <AuthHeading title="Tạo tài khoản quản trị" description="Khởi tạo quản trị viên đầu tiên hoặc tạo thêm tài khoản khi đã có quyền quản trị." />
      {error && <AuthNotice>{error}</AuthNotice>}
      <form onSubmit={submit} className={styles.form} noValidate aria-busy={pending}>
        <fieldset>
          <legend>Thông tin tài khoản</legend>
          <div className={styles.fieldGrid}>
            <AuthField {...field("name")} label="Họ và tên" autoComplete="name" required />
            <AuthField {...field("username")} label="Tên đăng nhập" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
            <AuthField {...field("email")} label="Email" type="email" autoComplete="email" autoCapitalize="none" required />
            <AuthField {...field("phone")} label="Số điện thoại (không bắt buộc)" type="tel" autoComplete="tel" />
          </div>
        </fieldset>
        <fieldset>
          <legend>Bảo mật tài khoản</legend>
          <div className={styles.fieldGrid}>
            <AuthField {...field("password")} label="Mật khẩu" type="password" autoComplete="new-password" required>
              <PasswordStrength value={fields.password} />
            </AuthField>
            <AuthField {...field("confirmPassword")} label="Xác nhận mật khẩu" type="password" autoComplete="new-password" required />
          </div>
        </fieldset>
        <fieldset>
          <legend>Vai trò</legend>
          <p className={styles.role}><Icon name="profile" size={17} />Quản trị viên</p>
        </fieldset>
        <AuthSubmit pending={pending} busyLabel="Đang tạo tài khoản…">Tạo tài khoản</AuthSubmit>
      </form>
      <div className={styles.afterForm}><p>Đã có tài khoản? <Link className={styles.link} href="/login">Đăng nhập ngay</Link></p></div>
    </>}
  </AuthLayout>;
}
