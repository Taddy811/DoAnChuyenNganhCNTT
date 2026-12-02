"use client";

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

type Enrollment = { enrolled: boolean; enrolledAt: string | null; photos: string[] };
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'short',
});

export default function AdminFaceEnrollment({ studentId }: { studentId: string }) {
  const [result, setResult] = useState<Enrollment | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await authenticatedFetch(`/api/face/profile/${encodeURIComponent(studentId)}/enrollment`, {
          cache: 'no-store', signal: controller.signal,
        });
        if (!response.ok) throw new Error('Không thể tải ảnh đăng ký.');
        const enrollment: Enrollment = await response.json();
        if (!controller.signal.aborted) setResult(enrollment);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [studentId, attempt]);

  return (
    <section className="space-y-3 border-t border-slate-100 pt-4">
      <h3 className="font-extrabold text-slate-900">Khuôn mặt đã đăng ký</h3>
      {failed ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-slate-600">Không thể tải ảnh đăng ký.</p>
          <button type="button" className="rounded-xl border border-violet-200 px-3 py-2 text-sm font-bold text-violet-700" onClick={() => {
            setResult(null);
            setFailed(false);
            setAttempt(value => value + 1);
          }}>Thử tải lại</button>
        </div>
      ) : !result ? (
        <p role="status" className="text-sm text-slate-600">Đang tải hồ sơ khuôn mặt…</p>
      ) : !result.enrolled ? (
        <p className="text-sm text-slate-600">Sinh viên chưa đăng ký khuôn mặt</p>
      ) : (
        <>
          {result.enrolledAt && (
            <p className="text-sm text-slate-600">Đăng ký lúc <time dateTime={result.enrolledAt}>{dateTime.format(new Date(result.enrolledAt))}</time></p>
          )}
          {result.photos.length === 0 ? (
            <p className="text-sm text-slate-600">Đã đăng ký khuôn mặt, nhưng hồ sơ này không có ảnh đăng ký để xem lại</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {result.photos.map((photo, index) => (
                <Image
                  key={index}
                  src={`data:image/jpeg;base64,${photo}`}
                  alt={`Ảnh mẫu đăng ký ${index + 1}`}
                  width={640}
                  height={640}
                  unoptimized
                  onError={() => setFailed(true)}
                  className="h-56 w-full rounded-xl border border-slate-200 object-contain"
                />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
