"use client";
import AccountAvatar from './AccountAvatar';
import { authenticatedFetch } from '@/lib/api';
import { useState, useEffect } from "react";
import { Badge, LoadingState, SectionCard } from "@/app/dashboard/student/StudentUI";
import styles from "@/app/dashboard/student/student.module.css";

export default function ProfileSettings({ student = false, instructor = false, admin = false, onNameChange }: { student?: boolean; instructor?: boolean; admin?: boolean; onNameChange?: (name: string) => void }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [user, setUser] = useState<any>(null);
  const [name, setName] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [visiblePasswords, setVisiblePasswords] = useState<string[]>([]);

  useEffect(() => {
    const userData = localStorage.getItem("user");
    if (userData) {
      const parsed = JSON.parse(userData);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- Existing effect synchronizes persisted profile or remote data; retain behavior during security dependency upgrade.
      setUser(parsed);
      setName(parsed.name || "");
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });

    if (newPassword && newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'Mật khẩu mới và xác nhận không khớp!' });
      return;
    }

    try {
      setLoading(true);
      const res = await authenticatedFetch("/api/user/update-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user._id || user.id,
          role: user.role,
          name,
          oldPassword: oldPassword || undefined,
          newPassword: newPassword || undefined
        })
      });

      const data = await res.json();
      if (res.ok) {
        setMessage({ type: 'success', text: data.message });
        localStorage.setItem("user", JSON.stringify(data.user));
        setUser(data.user);
        onNameChange?.(data.user.name);
        setOldPassword(""); 
        setNewPassword(""); 
        setConfirmPassword("");
      } else {
        setMessage({ type: 'error', text: data.message });
      }
    } catch {
      setMessage({ type: 'error', text: 'Lỗi kết nối đến máy chủ!' });
    } finally {
      setLoading(false);
    }
  };

  if (student || instructor || admin) {
    const role = admin ? "Quản trị viên" : instructor ? "Giảng viên" : "Sinh viên";
    const roleName = role.toLocaleLowerCase("vi-VN");
    if (!user) return <LoadingState label={"Đang tải hồ sơ " + roleName + "…"} />;
    const passwordFields = [
      { id: "current", label: "Mật khẩu hiện tại", value: oldPassword, update: setOldPassword, autoComplete: "current-password" },
      { id: "new", label: "Mật khẩu mới", value: newPassword, update: setNewPassword, autoComplete: "new-password" },
      { id: "confirm", label: "Xác nhận mật khẩu", value: confirmPassword, update: setConfirmPassword, autoComplete: "new-password" },
    ];
    return <div className={styles.stack}>
      <SectionCard title={"Hồ sơ " + roleName}>
        <div className={styles.profileBody + " " + styles.profileIdentity}>
          <div className="lms-profile-avatar"><AccountAvatar editable initials={user.name || user.username || "SV"} /></div>
          <dl className={styles.assignmentMeta}>
            <div><dt>Họ và tên</dt><dd>{user.name || "Chưa cập nhật"}</dd></div>
            <div><dt>Vai trò</dt><dd><Badge tone="primary">{role}</Badge></dd></div>
            {user.username && <div><dt>Tên đăng nhập</dt><dd>{user.username}</dd></div>}
            {student && (user.studentCode || user.studentId) && <div><dt>Mã sinh viên</dt><dd>{user.studentCode || user.studentId}</dd></div>}
            {instructor && user.instructorCode && <div><dt>Mã giảng viên</dt><dd>{user.instructorCode}</dd></div>}
            {admin && user.username && <div><dt>Mã tài khoản</dt><dd>{user.username}</dd></div>}
            {user.email && <div><dt>Email</dt><dd>{user.email}</dd></div>}
            {user.major && <div><dt>Chuyên ngành</dt><dd>{user.major}</dd></div>}
            {user.phone && <div><dt>Điện thoại</dt><dd>{user.phone}</dd></div>}
          </dl>
        </div>
      </SectionCard>
      <form onSubmit={handleSubmit} className={styles.stack}>
        <SectionCard title="Thông tin tài khoản">
          <div className={styles.profileForm}><label className={styles.field}>Tên hiển thị<input type="text" value={name} onChange={event => setName(event.target.value)} autoComplete="name" /></label></div>
        </SectionCard>
        <SectionCard title="Bảo mật" description="Chỉ điền các ô bên dưới khi bạn muốn đổi mật khẩu.">
          <div className={styles.profileForm}>
            <div className={styles.profileColumns}>
            {passwordFields.map(({ id, label, value, update, autoComplete }) => {
              const visible = visiblePasswords.includes(id);
              return <div key={id} className={styles.field}>
                <label htmlFor={"student-password-" + id}>{label}</label>
                <div className={styles.passwordField}>
                  <input id={"student-password-" + id} type={visible ? "text" : "password"} value={value} autoComplete={autoComplete} onChange={event => update(event.target.value)} />
                  <button className={styles.button} type="button" aria-label={(visible ? "Ẩn " : "Hiện ") + label.toLowerCase()} onClick={() => setVisiblePasswords(current => visible ? current.filter(field => field !== id) : [...current, id])}>{visible ? "Ẩn" : "Hiện"}</button>
                </div>
              </div>;
            })}
            </div>
            {message.text && <p className={styles.notice} data-tone={message.type} role={message.type === "error" ? "alert" : "status"}>{message.text}</p>}
            <button type="submit" disabled={loading} className={styles.primary}>{loading ? "Đang lưu…" : "Lưu thay đổi"}</button>
          </div>
        </SectionCard>
      </form>
    </div>;
  }

  if (!user) return <div className="p-10 text-center text-gray-500 font-semibold flex items-center justify-center h-full">Đang tải dữ liệu...</div>;

  return (
    <div className="max-w-6xl mx-auto w-full animate-fade-in">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* CỘT TRÁI: THẺ PROFILE */}
        <div className="xl:col-span-1">
          <div className="bg-white rounded-2xl shadow-[0_12px_28px_rgba(15,23,42,0.06)] border border-slate-200 p-8 flex flex-col items-center text-center sticky top-6">
            {/* Avatar */}
            <div className="lms-profile-avatar"><AccountAvatar editable /></div>
            
            <h3 className="text-xl font-bold text-gray-800 mb-1 break-words">{user.name || "Chưa cập nhật tên"}</h3>
            <p className="text-sm text-gray-500 mb-4 break-all">{user.username || user.email}</p>
            
            <span className="px-4 py-1.5 bg-violet-50 text-violet-600 rounded-full text-xs font-extrabold uppercase tracking-widest border border-violet-100">
              {user.role === 'admin' ? 'Quản trị viên' : user.role === 'instructor' ? 'Giảng viên' : 'Sinh viên'}
            </span>
          </div>
        </div>

        {/* CỘT PHẢI: FORM CHỈNH SỬA */}
        <div className="xl:col-span-2">
          <div className="bg-white rounded-2xl shadow-[0_12px_28px_rgba(15,23,42,0.06)] border border-slate-200 overflow-hidden">
            <form onSubmit={handleSubmit}>
              
              {/* Header Form */}
              <div className="px-8 py-5 border-b border-violet-100 bg-gradient-to-r from-violet-600 to-indigo-500">
                <h3 className="text-lg font-bold text-white flex items-center gap-2"> Thông tin chi tiết </h3>
              </div>
              <div className="p-8 space-y-8">
                {/* Thông báo */}
                {message.text && (
                  <div role="status" aria-live="polite" className={`p-4 rounded-xl text-sm font-bold flex items-center gap-3 ${message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-600 border border-red-200'}`}>
                    <span>{message.type === 'success' ? '✅' : '❌'}</span>
                    {message.text}
                  </div>
                )}

                {/* Section 1: Thông tin chung */}
                <div>
                  <label htmlFor="profile-name" className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Tên hiển thị công khai</label>
                  <input 
                    type="text" 
                    id="profile-name" value={name} 
                    onChange={e => setName(e.target.value)} 
                    className="w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:bg-white focus:border-violet-400 focus:ring-4 focus:ring-violet-100 transition-all font-medium text-gray-800" 
                  />
                </div>

                <hr className="border-gray-100" />

                {/* Section 2: Mật khẩu */}
                <div className="space-y-5">
                  <div>
                    <h4 className="text-sm font-bold text-gray-800 uppercase tracking-wide">Thay đổi mật khẩu</h4>
                  </div>
                  
                  <div>
                    <label htmlFor="profile-old-password" className="block text-xs font-bold text-gray-500 mb-2">MẬT KHẨU HIỆN TẠI</label>
                    <input 
                      type="password" 
                      id="profile-old-password" value={oldPassword} 
                      onChange={e => setOldPassword(e.target.value)} 
                      placeholder="••••••••" 
                      className="w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:bg-white focus:border-violet-400 focus:ring-4 focus:ring-violet-100 transition-all text-gray-800" 
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <label htmlFor="profile-new-password" className="block text-xs font-bold text-gray-500 mb-2">MẬT KHẨU MỚI</label>
                      <input 
                        type="password" 
                        id="profile-new-password" value={newPassword} 
                        onChange={e => setNewPassword(e.target.value)} 
                        placeholder="••••••••" 
                        className="w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:bg-white focus:border-violet-400 focus:ring-4 focus:ring-violet-100 transition-all text-gray-800" 
                      />
                    </div>
                    <div>
                      <label htmlFor="profile-confirm-password" className="block text-xs font-bold text-gray-500 mb-2">XÁC NHẬN MẬT KHẨU</label>
                      <input 
                        type="password" 
                        id="profile-confirm-password" value={confirmPassword} 
                        onChange={e => setConfirmPassword(e.target.value)} 
                        placeholder="••••••••" 
                        className="w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:bg-white focus:border-violet-400 focus:ring-4 focus:ring-violet-100 transition-all text-gray-800" 
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer Form */}
              <div className="px-8 py-5 border-t border-gray-100 bg-gray-50/50 flex justify-end">
                <button 
                  type="submit" 
                  disabled={loading} 
                  className="bg-violet-600 hover:bg-violet-700 text-white font-bold py-3 px-8 rounded-xl text-sm transition-all shadow-lg shadow-violet-500/25 hover:shadow-violet-500/35 active:scale-95 disabled:opacity-50 disabled:active:scale-100 flex items-center gap-2"
                >
                  {loading ? "⏳ Đang cập nhật..." : "Lưu thay đổi"}
                </button>
              </div>

            </form>

          </div>
        </div>
      </div>
    </div>
  );
}
