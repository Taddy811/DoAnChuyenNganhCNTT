import type { ReactNode } from "react";
import ResponsiveTable from "@/components/ResponsiveTable";
import styles from "../student/student.module.css";
import ui from "./instructor.module.css";

export function DataTable({ label, columns, children }: { label: string; columns: string[]; children: ReactNode }) {
  return <ResponsiveTable aria-label={label} className={styles.table + " " + ui.dataTable}>
    <thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </ResponsiveTable>;
}

export function Facts({ entries }: { entries: [string, ReactNode][] }) {
  return <dl className={ui.facts}>{entries.map(([label, value]) => <div key={label}>
    <dt>{label}</dt><dd>{value ?? "—"}</dd>
  </div>)}</dl>;
}
