"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { DashboardChrome, DashboardHeader, DashboardSidebar } from "@/components/DashboardChrome";
import { Icon, type StudentIcon } from "./StudentUI";
import styles from "./student.module.css";

const desktopQuery = "(min-width: 1024px)";

export type NavigationGroup = { title: string; items: { id: string; label: string; icon: StudentIcon }[] };
const groups: NavigationGroup[] = [
  { title: "Không gian làm việc", items: [{ id: "dashboard", label: "Tổng quan", icon: "overview" }] },
  { title: "Học tập", items: [
    { id: "myclasses", label: "Lớp học", icon: "classes" },
    { id: "schedule", label: "Lịch học", icon: "calendar" },
    { id: "assignments", label: "Bài tập online", icon: "assignments" },
  ] },
  { title: "Điểm danh", items: [
    { id: "qr-scan", label: "Điểm danh", icon: "qr" },
    { id: "history", label: "Lịch sử điểm danh", icon: "history" },
  ] },
  { title: "Tài khoản", items: [{ id: "profile", label: "Cá nhân", icon: "profile" }] },
];

export const studentShortcuts = groups.flatMap(group => group.items).filter(({ id }) => ["schedule", "assignments", "history"].includes(id));

function readCollapsed(collapseKey: string) {
  try {
    return typeof window !== "undefined" && localStorage.getItem(collapseKey) === "true";
  } catch {
    return false;
  }
}

type LayoutProps = {
  activeTab: string;
  user: { name?: string; email?: string };
  onNavigate: (id: string) => void;
  onLogout: () => void;
  children: ReactNode;
  dialog?: ReactNode;
};

export default function StudentLayout(props: LayoutProps) {
  return <AcademicLayout {...props} groups={groups} role="student" />;
}

export function AcademicLayout({ activeTab, user, onNavigate, onLogout, children, dialog, groups, role, className = "", headerActions }: LayoutProps & {
  groups: NavigationGroup[];
  role: "student" | "instructor" | "admin";
  className?: string;
  headerActions?: ReactNode;
}) {
  const collapseKey = "lms." + role + ".sidebarCollapsed";
  const roleLabel = role === "student" ? "Sinh viên" : role === "admin" ? "Quản trị" : "Giảng viên";
  const roleName = roleLabel.toLocaleLowerCase("vi-VN");
  const [collapsed, setCollapsed] = useState(() => readCollapsed(collapseKey));
  const [tooltip, setTooltip] = useState<{ label: string; top: number } | null>(null);
  const section = groups.find(group => group.items.some(item => item.id === activeTab)) ?? groups[0];
  const title = section.items.find(item => item.id === activeTab)?.label ?? "Tổng quan";

  function toggleSidebar() {
    const next = !collapsed;
    setTooltip(null);
    setCollapsed(next);
    try {
      localStorage.setItem(collapseKey, String(next));
    } catch {
      // Keep the current session usable when browser storage is unavailable.
    }
  }

  function showTooltip(target: EventTarget) {
    const trigger = target instanceof Element ? target.closest<HTMLElement>("[data-rail-label]") : null;
    const label = trigger?.dataset.railLabel;
    if (!trigger || !label || !collapsed || !matchMedia(desktopQuery).matches) {
      setTooltip(null);
      return;
    }
    const rect = trigger.getBoundingClientRect();
    setTooltip({ label, top: rect.top + rect.height / 2 });
  }

  function navigate(id: string) {
    setTooltip(null);
    onNavigate(id);
  }

  const tooltipEvents = {
    onPointerOver: (event: React.PointerEvent<HTMLElement>) => { if (event.pointerType !== "touch") showTooltip(event.target); },
    onPointerLeave: () => setTooltip(null),
    onFocus: (event: React.FocusEvent<HTMLElement>) => showTooltip(event.target),
    onBlur: () => setTooltip(null),
  };

  return <DashboardChrome className={[styles.workspace, collapsed ? styles.rail : "", className].filter(Boolean).join(" ")} legacyTheme={false}>
    <DashboardSidebar footer={<footer className={styles.sidebarFooter} {...tooltipEvents}>
      <Link href="/" className={styles.navItem} aria-label="Trang chủ" data-rail-label="Trang chủ">
        <Icon name="home" size={19} /><span>Trang chủ</span>
      </Link>
      <button type="button" className={styles.navItem} aria-label={"Thông tin tài khoản " + roleName} data-rail-label={"Thông tin tài khoản " + roleName} data-close-dashboard-menu onClick={() => navigate("profile")}>
        <Icon name="profile" size={19} /><span>Thông tin tài khoản</span>
      </button>
      {role !== "admin" && <button type="button" className={styles.navItem} aria-label="Đăng xuất" data-rail-label="Đăng xuất" onClick={onLogout}>
        <Icon name="logout" size={19} /><span>Đăng xuất</span>
      </button>}
    </footer>}>
      <div className={styles.brand} data-admin-brand={role === "admin" ? "" : undefined}>
        <span className={styles.brandMark}><Icon name="book" size={21} /></span>
        <span className={styles.brandText}>E-LEARNING <b>LMS</b></span>
        <button type="button" className={styles.railToggle} aria-controls="lms-navigation" aria-expanded={!collapsed}
          aria-label={collapsed ? "Mở rộng sidebar" : "Thu gọn sidebar"} title={collapsed ? "Mở rộng sidebar" : "Thu gọn sidebar"} onClick={toggleSidebar}>
          {role === "admin" ? <>
            {collapsed && <Icon name="book" size={20} />}
            <Icon name={collapsed ? "right" : "left"} size={16} />
          </> : <Icon name="sidebar" size={20} />}
        </button>
      </div>
      <nav aria-label={"Điều hướng " + roleName} className={styles.studentNav} {...tooltipEvents} onScroll={() => setTooltip(null)}>
        {groups.map(({ title, items }) => <div key={title} className={styles.navGroup}>
          <p>{title}</p>
          {items.map(item => <button key={item.id} type="button" className={styles.navItem} aria-label={item.label}
            aria-current={item.id === activeTab ? "page" : undefined} data-rail-label={item.label} onClick={() => navigate(item.id)}>
            <Icon name={item.icon} size={19} /><span>{item.label}</span>
          </button>)}
        </div>)}
      </nav>
    </DashboardSidebar>
    {tooltip && <div className={styles.railTooltip} aria-hidden="true" style={{ top: tooltip.top }}>{tooltip.label}</div>}
    <main>
      <DashboardHeader title={title} workspaceSection={section.title} roleLabel={roleLabel} user={user} onProfile={() => navigate("profile")} onLogout={onLogout}
        actions={headerActions} accountDropdown={role === "admin"} />
      <div className={styles.content}>{children}</div>
    </main>
    {dialog}
  </DashboardChrome>;
}
