"use client";
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
let locks = 0, previousOverflow = '';
export function useModalFocus(active: boolean, ref: RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!active) return;
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (locks++ === 0) { previousOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; }
    const controls = () => Array.from(ref.current?.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex="0"]') || []).filter(el => el.getClientRects().length && !el.matches(':disabled'));
    const first = ref.current?.querySelector<HTMLElement>('[autofocus], [data-modal-initial-focus]') || controls()[0] || ref.current;
    first?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close.current(); }
      if (event.key === 'Tab') {
        const list = controls(), start = list[0], end = list[list.length - 1];
        if (!start) { event.preventDefault(); ref.current?.focus(); }
        else if (event.shiftKey && (document.activeElement === start || !ref.current?.contains(document.activeElement))) { event.preventDefault(); end.focus(); }
        else if (!event.shiftKey && (document.activeElement === end || !ref.current?.contains(document.activeElement))) { event.preventDefault(); start.focus(); }
      }
    };
    const node = ref.current;
    node?.addEventListener('keydown', key);
    return () => { node?.removeEventListener('keydown', key); if (--locks === 0) document.body.style.overflow = previousOverflow; requestAnimationFrame(() => { if (!document.querySelector('[aria-modal="true"]') && returnTo?.isConnected && returnTo.getClientRects().length) returnTo.focus(); }); };
  }, [active, ref]);
}
export default function ModalFrame({ children, title, onClose, closeLabel = 'Đóng hộp thoại', variant }: { children: ReactNode; title: string; closeLabel?: string; onClose: () => void; variant?: 'drawer'; }) {
  const ref = useRef<HTMLDivElement>(null);
  useModalFocus(true, ref, onClose);
  return <div ref={ref} className="lms-modal" data-variant={variant} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="lms-modal-panel"><button type="button" className="lms-modal-close" onClick={onClose} aria-label={closeLabel} title={closeLabel}><span aria-hidden="true">×</span></button>{children}</div>
  </div>;
}

