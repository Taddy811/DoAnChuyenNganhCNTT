import { useId, type ReactNode } from "react";
import styles from "./student.module.css";

const paths = {
  book: "M12 6.5C9 4.5 5.5 4.5 3 5.5v13c2.5-1 6-1 9 1 3-2 6.5-2 9-1v-13c-2.5-1-6-1-9 1Zm0 0v13",
  overview: "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z",
  qr: "M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3zm12 0h3v3h3m-6 3h6m-9-9h1",
  assignments: "M6 3h8l4 4v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm7 0v5h5m-10 5h6m-6 4h6",
  classes: "M3 21h18M5 21V7l7-4 7 4v14m-10 0v-6h6v6M9 10h.01M15 10h.01",
  calendar: "M8 3v4m8-4v4M3 10h18M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Zm2 10h2m4 0h2",
  history: "M3 12a9 9 0 1 1 2.6 6.4M3 5v7h7m2-5v5l3 2",
  profile: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0",
  home: "m3 10 9-7 9 7v10H3Zm6 10v-7h6v7",
  sidebar: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm4 0v16",
  logout: "M10 4H4v16h6m5-12 4 4-4 4m4-4H9",
  left: "m14 6-6 6 6 6",
  right: "m10 6 6 6-6 6",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  check: "m5 12 4 4L19 6",
  cross: "m6 6 12 12M18 6 6 18",
  camera: "M3 6h4l2-3h6l2 3h4v14H3Zm13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  face: "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M9 9h.01M15 9h.01m-6 5c2 2 4 2 6 0",
  target: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-5 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2",
  refresh: "M4 9a8 8 0 0 1 14-3l2 2m0-5v5h-5m5 7a8 8 0 0 1-14 3l-2-2m0 5v-5h5",
  pin: "M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
} as const;

export type StudentIcon = keyof typeof paths;
export type Tone = "neutral" | "primary" | "success" | "warning" | "error" | "info";

export function attendanceTone(status?: string): Tone {
  if (status === "Có mặt") return "success";
  if (status === "Muộn" || status === "Chờ xác nhận") return "warning";
  if (status === "Vắng" || status === "Từ chối") return "error";
  return "neutral";
}

export function Icon({ name, size = 20 }: { name: StudentIcon; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

export function SectionCard({ title, description, action, children, className = "" }: {
  title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string;
}) {
  const id = useId();
  return <section className={styles.card + " " + className} aria-labelledby={id}>
    <header className={styles.sectionHead}>
      <div><h2 id={id}>{title}</h2>{description && <p>{description}</p>}</div>
      {action}
    </header>
    {children}
  </section>;
}

export function StatCards({ items }: {
  items: { label: string; value: ReactNode; icon: StudentIcon; detail?: string; tone?: Tone }[];
}) {
  return <dl className={styles.statGrid} data-count={items.length}>
    {items.map(({ label, value, icon, detail, tone = "primary" }) => <div key={label} className={styles.stat}>
      <dt><span className={styles.iconTile} data-tone={tone}><Icon name={icon} size={18} /></span>{label}</dt>
      <dd className={styles.statValue}>{value}</dd>
      {detail && <dd className={styles.muted}>{detail}</dd>}
    </div>)}
  </dl>;
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return <span className={styles.badge} data-tone={tone}>{children}</span>;
}

export function EmptyState({ icon, title, description }: { icon: StudentIcon; title: string; description?: string }) {
  return <div className={styles.empty}><span className={styles.iconTile}><Icon name={icon} /></span><strong>{title}</strong>{description && <p>{description}</p>}</div>;
}

export function LoadingState({ label }: { label: string }) {
  return <div className={styles.loading} role="status"><span aria-hidden="true" />{label}</div>;
}

export function Progress({ value, label }: { value: number; label: string }) {
  return <progress className={styles.progress} max={100} value={Math.min(100, Math.max(0, value))} aria-label={label} />;
}

export function AttendanceChart({ rate, present, late, absent }: { rate: string; present: number; late: number; absent: number }) {
  return <div className={styles.attendanceChart}>
    <div className={styles.donut}>
      <svg viewBox="0 0 104 104" aria-hidden="true">
        <circle cx="52" cy="52" r="44" />
        <circle cx="52" cy="52" r="44" pathLength="100" strokeDasharray={Number(rate) + " 100"} />
      </svg>
      <strong>{rate}%</strong>
    </div>
    <dl className={styles.chartLegend}>
      {([[ "Có mặt", present, "success" ], [ "Đi muộn", late, "warning" ], [ "Vắng mặt", absent, "error" ]] as const).map(([label, value, tone]) => (
        <div key={label}><dt><i data-tone={tone} />{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  </div>;
}

export type DateFilter = { start: string; end: string; onStart: (value: string) => void; onEnd: (value: string) => void };

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className={styles.field}>{label}
    <span className={styles.dateInput}>
      <input type="date" lang="vi-VN" aria-label={label} value={value} onChange={event => onChange(event.target.value)} />
      <span aria-hidden="true">{value ? value.split("-").reverse().join("/") : "dd/mm/yyyy"}</span>
    </span>
  </label>;
}

export function DateRange({ start, end, onStart, onEnd }: DateFilter) {
  return <>
    <DateField label="Từ ngày" value={start} onChange={onStart} />
    <DateField label="Đến ngày" value={end} onChange={onEnd} />
  </>;
}

export function FilterToolbar({ children, onClear }: { children: ReactNode; onClear?: () => void }) {
  return <div className={styles.filters} role="group" aria-label="Bộ lọc">
    {children}
    {onClear && <button type="button" className={styles.button} onClick={onClear}>Xóa bộ lọc</button>}
  </div>;
}
