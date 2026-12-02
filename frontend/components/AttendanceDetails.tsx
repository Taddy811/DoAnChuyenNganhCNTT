"use client";
import { useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import AttendanceLocationMap, { type AttendanceLocation } from './AttendanceLocationMap';
import ModalFrame from './ModalFrame';
import { Badge, attendanceTone } from '@/app/dashboard/student/StudentUI';

function AddressLookup({ id, round = 1 }: { id: string; round?: number }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; location: AttendanceLocation | null } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function resolve() {
      let location = null;
      try {
        const response = await authenticatedFetch(`/api/attendance/${id}/details?resolveAddress=1&round=${round}`, { signal: controller.signal, cache: 'no-store' });
        if (response.ok) location = (await response.json()).location;
      } catch { /* GPS remains visible when address lookup is offline. */ }
      if (!controller.signal.aborted) setResult({ attempt, location });
    }
    void resolve();
    return () => controller.abort();
  }, [id, attempt, round]);

  if (result?.attempt !== attempt) return <span role="status">Đang tra địa chỉ từ tọa độ đã lưu…</span>;
  const location = result.location;
  if (location?.address) return <>
    {location.address}
    {location.addressSource === 'google' && <small translate="no" className="block whitespace-nowrap text-xs text-[#5e5e5e]">Google Maps</small>}
  </>;
  if (location?.nearbyPlace) {
    const { name, distanceMeters } = location.nearbyPlace;
    const distance = distanceMeters < 1000 ? distanceMeters + ' m'
      : (distanceMeters / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' km';
    return <>
      <span>Gần {name}</span>
      <small className="block text-slate-500">Địa danh cách điểm GPS khoảng {distance} · <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer" className="underline">GeoNames</a></small>
    </>;
  }
  return <>
    <span>Chưa xác định được địa chỉ chi tiết</span>
    <button type="button" className="ml-2 font-semibold text-violet-700 underline" onClick={() => setAttempt(n => n + 1)}>Tra lại</button>
  </>;
}

function SecondAttendance({ id, time }: { id: string; time: string }) {
  const [result, setResult] = useState<{ location: AttendanceLocation | null } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    authenticatedFetch(`/api/attendance/${id}/details?round=2`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error();
        const { location } = await response.json();
        if (!controller.signal.aborted) setResult({ location });
      }).catch(() => { if (!controller.signal.aborted) setResult({ location: null }); });
    return () => controller.abort();
  }, [id]);

  return <section className="space-y-3 rounded-xl border border-slate-200 p-3">
    <h3 className="font-bold">Lần 2 · {new Date(time).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</h3>
    {!result ? <p role="status">Đang tải vị trí lần 2…</p> : result.location ? <>
      <p>{result.location.address || <AddressLookup id={id} round={2} />}</p>
      <AttendanceLocationMap location={result.location} />
    </> : <p>Không có dữ liệu vị trí lần 2</p>}
  </section>;
}

export default function AttendanceDetails({ id, onClose, student = false, emerald = student, drawer = false }: { id: string; onClose: () => void; student?: boolean; emerald?: boolean; drawer?: boolean }) {
  const [result, setResult] = useState<{id: string; data?: {className?: string; date: string; method?: string; status?: string; recordedAt: string | null; secondAt?: string | null; location: AttendanceLocation | null}; error?: string} | null>(null);
  const data = result?.id === id ? result.data : null;
  const error = result?.id === id ? result.error : '';
  useEffect(() => {
    const abort = new AbortController();
    authenticatedFetch(`/api/attendance/${id}/details`, { signal: abort.signal, cache: 'no-store' }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.message || 'Không thể tải chi tiết điểm danh.'); if (!abort.signal.aborted) setResult({ id, data: d }); }).catch(e => { if (!abort.signal.aborted) setResult({ id, error: e.message }); });
    return () => abort.abort();
  }, [id]);
  const method = data?.method === 'sface' ? 'Khuôn mặt' : data?.method === 'qr' ? 'QR Code' : data?.method === 'photo' ? 'Ảnh khuôn mặt' : data?.method === 'face' ? 'Xác thực khuôn mặt (lịch sử cũ)' : data?.method === 'manual' ? 'Giảng viên điểm danh' : 'Không có dữ liệu phương thức';
  return <ModalFrame title="Chi tiết điểm danh" closeLabel="Đóng chi tiết" onClose={onClose} variant={drawer ? "drawer" : undefined}>
    <section className={`w-full max-w-xl space-y-5 p-5 md:p-6 ${emerald ? "student-detail" : "rounded-2xl bg-white"}`}>
      {emerald ? <div className="student-detail-header border-b pb-4"><h2 className="text-lg font-bold">Chi tiết điểm danh</h2></div> : <div className="border-b border-slate-100 pb-4"><p className="text-xs font-bold uppercase text-violet-600">Lịch sử học tập</p><h2 className="mt-1 text-lg font-bold">Chi tiết điểm danh</h2></div>}
      {error ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p> : !data ? <p role="status">Đang tải chi tiết…</p> : <>
        <div className={`rounded-xl p-4 ${emerald ? "student-detail-method" : "bg-violet-50 text-violet-800"}`}>Phương thức: <strong>{method}</strong></div>
        <dl className="space-y-4 text-sm">
          {data.className && <div className="grid gap-2 sm:grid-cols-[100px_minmax(0,1fr)]"><dt className="text-slate-500">Lớp học</dt><dd>{data.className}</dd></div>}
          <div className="grid gap-2 sm:grid-cols-[100px_minmax(0,1fr)]"><dt className="text-slate-500">Tình trạng</dt><dd>{
            emerald ? <Badge tone={attendanceTone(data.status)}>{data.status === 'Muộn' ? 'Đi muộn' : data.status === 'Vắng' ? 'Vắng mặt' : data.status || 'Không có dữ liệu'}</Badge>
              : <span className={`inline-flex rounded-full px-3 py-1 font-bold ${['Vắng', 'Từ chối'].includes(data.status || '') ? 'bg-red-50 text-red-700' : data.status === 'Chờ xác nhận' ? 'bg-amber-50 text-amber-800' : 'bg-green-50 text-green-700'}`}>{data.status || 'Không có dữ liệu'}</span>
          }</dd></div>
          <div className="grid gap-2 sm:grid-cols-[100px_minmax(0,1fr)]"><dt className="text-slate-500">{data.secondAt ? 'Ngày, giờ lần 1' : 'Ngày, giờ'}</dt><dd className="font-semibold">{data.recordedAt ? new Date(data.recordedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : `${data.date} · Không có dữ liệu giờ chính xác`}</dd></div>
          <div className="grid gap-2 sm:grid-cols-[100px_minmax(0,1fr)]">
            <dt className="text-slate-500">Địa chỉ chi tiết</dt>
            <dd className="break-words leading-relaxed">{data.location ? data.location.address || <AddressLookup key={id} id={id} /> : 'Không có dữ liệu vị trí'}</dd>
          </div>
        </dl>
        {data.location && <section aria-label="Vị trí GPS đã lưu" className="space-y-3 rounded-xl border border-slate-200 p-3">
          <h3 className="font-bold text-slate-800">{data.secondAt ? 'Vị trí GPS lần 1' : 'Vị trí GPS đã lưu'}</h3>
          <AttendanceLocationMap location={data.location} />
        </section>}
        {data.secondAt && <SecondAttendance key={id} id={id} time={data.secondAt} />}
        <button type="button" onClick={onClose} className="w-full rounded-xl border border-slate-200 p-3 font-bold text-slate-600">Quay lại</button>
      </>}
    </section>
  </ModalFrame>;
}

