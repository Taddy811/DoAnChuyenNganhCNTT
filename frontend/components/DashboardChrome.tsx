"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import AccountAvatar from './AccountAvatar';
import ThemeToggle from './ThemeToggle';
import { useModalFocus } from './ModalFrame';
const Navigation = createContext<{ open: boolean; setOpen: (value: boolean) => void }>({ open: false, setOpen: () => {} });
export function DashboardChrome({ children, className = '', legacyTheme = true }: { children: ReactNode; className?: string; legacyTheme?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = matchMedia('(min-width: 1024px)');
    const resize = () => { if (media.matches) setOpen(false); };
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  useEffect(() => { const main = root.current?.querySelector('main'); if (main) main.inert = open; return () => { if (main) main.inert = false; }; }, [open]);
  return <Navigation.Provider value={{ open, setOpen }}><div ref={root} className={`lms-shell ${legacyTheme ? 'dashboard-theme' : ''} ${className}`}>{children}</div></Navigation.Provider>;
}
export function DashboardSidebar({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const { open, setOpen } = useContext(Navigation);
  const ref = useRef<HTMLElement>(null);
  useModalFocus(open, ref, () => setOpen(false));
  return <>
    {open && <div className="lms-menu-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />}
    <aside ref={ref} id="lms-navigation" className="lms-sidebar" data-open={open} role={open ? 'dialog' : undefined} aria-modal={open || undefined} aria-label="Menu điều hướng" tabIndex={-1} onClickCapture={e => { if ((e.target as HTMLElement).closest('nav button, [data-close-dashboard-menu]')) setOpen(false); }}>
      <div className="lms-sidebar-mobile-bar"><span>Menu</span><button type="button" onClick={() => setOpen(false)} aria-label="Đóng menu"><span aria-hidden="true">×</span></button></div>
      {children}
      {footer ?? <>
      <Link href="/" className="lms-sidebar-home">⌂ <span>Trang chủ</span></Link>
      <div className="lms-sidebar-theme"><span>Giao diện</span><ThemeToggle /></div>
      </>}
    </aside>
  </>;
}
export function DashboardHeader({ title, roleLabel, user, onLogout, onProfile, workspaceSection, actions, accountDropdown }: {
  title: string; roleLabel: string; user: { name?: string; email?: string }; onLogout: () => void; onProfile: () => void; workspaceSection?: string;
  actions?: ReactNode; accountDropdown?: boolean;
}) {
  const { open, setOpen } = useContext(Navigation);
  return <header className="lms-dashboard-header">
    <button type="button" className="lms-hamburger" aria-label="Mở menu" aria-controls="lms-navigation" aria-expanded={open} onClick={() => setOpen(!open)}><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg></button>
    <div className="lms-header-title">
      {workspaceSection ? <ol className="student-breadcrumb" aria-label="Đường dẫn">
        <li>{roleLabel}</li><li><span aria-hidden="true">/</span> {workspaceSection}</li>
      </ol> : <p>{roleLabel}</p>}
      <h1 title={title}>{title}</h1>
    </div>
    {workspaceSection ? <div className="lms-header-actions">
      {actions}
      <div className="lms-header-theme"><ThemeToggle /></div>
      {roleLabel === "Giảng viên" || accountDropdown ? <details className="instructor-account-menu" onKeyDown={event => {
        if (event.key === "Escape") { event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus(); }
      }} onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}>
        <summary className="lms-account" aria-label={"Thông tin tài khoản " + roleLabel.toLocaleLowerCase("vi-VN")}>
          <AccountAvatar initials={user.name || user.email || roleLabel} /><span>{user.name || user.email || roleLabel}</span>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
        </summary>
        <div><button type="button" onClick={event => { const menu = event.currentTarget.closest("details"); if (menu) { menu.open = false; menu.querySelector("summary")?.focus(); } onProfile(); }}>Thông tin cá nhân</button>
          {accountDropdown && <button type="button" onClick={onLogout}>Đăng xuất</button>}
        </div>
      </details> : <button type="button" onClick={onProfile} className="lms-account" aria-label={"Thông tin tài khoản " + roleLabel.toLocaleLowerCase("vi-VN")}>
        <AccountAvatar initials={user.name || user.email || roleLabel} /><span>{user.name || user.email || roleLabel}</span>
      </button>}
    </div> :
    <div className="lms-header-actions">{roleLabel === 'Quản trị' && <Link href="/" className="lms-header-home" aria-label="Trang chủ">⌂ Trang chủ</Link>}<div className="lms-header-theme"><ThemeToggle /></div><button type="button" onClick={onProfile} className="lms-account" aria-label={`Thông tin tài khoản ${user.name || user.email || ''}`} title={user.email || user.name}><AccountAvatar /><span>{user.name || user.email}</span></button><button type="button" onClick={onLogout} className="lms-logout" aria-label="Đăng xuất" title="Đăng xuất"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 4H4v16h5M14 8l4 4-4 4M8 12h12" /></svg><span>Đăng xuất</span></button></div>
    }
  </header>;
}

