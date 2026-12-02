"use client";

import { useState, type CSSProperties } from "react";
import ModalFrame from "@/components/ModalFrame";
import { Icon, type StudentIcon } from "../student/StudentUI";
import shared from "../student/student.module.css";
import styles from "./admin.module.css";

export function CommandPalette({ items, onClose, onNavigate }: {
  items: { id: string; label: string; icon: StudentIcon }[]; onClose: () => void; onNavigate: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const matches = items.filter(item => normalize(item.label).includes(normalize(query)));
  const choose = (id: string) => { onClose(); onNavigate(id); };
  return <ModalFrame title="Điều hướng nhanh" onClose={onClose}>
    <div className={styles.dialogBody}>
      <h2>Điều hướng nhanh</h2>
      <input className={styles.input} data-modal-initial-focus role="combobox" aria-label="Tìm chức năng"
        aria-expanded="true" aria-controls="admin-command-results" aria-autocomplete="list"
        aria-activedescendant={matches[selected] ? "admin-command-" + matches[selected].id : undefined}
        placeholder="Tìm tên chức năng…" value={query}
        onChange={event => { setSelected(0); setQuery(event.target.value); }}
        onKeyDown={event => {
          if (!matches.length) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const offset = event.key === "ArrowDown" ? 1 : -1;
            setSelected((selected + offset + matches.length) % matches.length);
          }
          if (event.key === "Enter") { event.preventDefault(); choose(matches[selected].id); }
        }} />
      <ul id="admin-command-results" className={styles.commandList} role="listbox">
        {matches.map((item, index) => <li key={item.id} id={"admin-command-" + item.id} role="option" aria-selected={index === selected}>
          <button type="button" tabIndex={-1} onClick={() => choose(item.id)}><Icon name={item.icon} size={18} />{item.label}<Icon name="arrow" size={16} /></button>
        </li>)}
      </ul>
      {!matches.length && <p role="status">Không tìm thấy chức năng phù hợp.</p>}
    </div>
  </ModalFrame>;
}

export function normalize(value: string) {
  return value.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim();
}

export const pageSize = 15;

export function Pagination({ count, page, setPage }: { count: number; page: number; setPage: (page: number) => void }) {
  const last = Math.max(1, Math.ceil(count / pageSize));
  if (!count) return null;
  return <div className={styles.pagination}>
    <p>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, count)} / {count} kết quả</p>
    {last > 1 && <div><button className={shared.button} type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Trước</button>
      <span>Trang {page}/{last}</span><button className={shared.button} type="button" disabled={page === last} onClick={() => setPage(page + 1)}>Sau</button></div>}
  </div>;
}

export function Distribution({ label, segments }: { label: string; segments: { label: string; count: number; color: string }[] }) {
  const total = segments.reduce((sum, segment) => sum + segment.count, 0);
  if (!total) return <p className={styles.body}>Chưa có dữ liệu để biểu diễn.</p>;
  let start = 0;
  const stops: string[] = [];
  for (const item of segments) {
    if (!item.count) continue;
    const end = start + item.count / total * 100;
    stops.push(item.color + " " + start + "% " + end + "%");
    start = end;
  }
  return <div className={styles.distribution}>
    <div className={styles.donut} aria-hidden="true" style={{ "--sectors": stops.join(", ") } as CSSProperties}><span><strong>{total}</strong>{label}</span></div>
    <ul>{segments.map(item => <li key={item.label}><i style={{ background: item.color }} /><span>{item.label}</span><strong>{item.count}</strong><small>{Math.round(item.count / total * 100)}%</small></li>)}</ul>
  </div>;
}
