export async function authenticatedFetch(input: RequestInfo | URL, { redirectOnUnauthorized = true, ...init }: RequestInit & { redirectOnUnauthorized?: boolean } = {}) {
  const headers = new Headers(init.headers);
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(input, { ...init, headers });
  if (redirectOnUnauthorized && response.status === 401 && typeof window !== 'undefined' && window.location.pathname !== '/login') {
    localStorage.removeItem('user');
    localStorage.removeItem('accessToken');
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Full navigation clears in-memory private state after authentication expires.
    window.location.assign('/login');
  }
  return response;
}
export type GpsPoint = { latitude: number; longitude: number; accuracy: number; timestamp: number };

export function deviceLocation({ signal, onProgress }: {
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
} = {}): Promise<GpsPoint> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    if (!window.isSecureContext) return reject(new Error('Camera và GPS cần HTTPS hoặc localhost.'));
    const geo = navigator.geolocation;
    if (!geo) return reject(new Error('Thiết bị không hỗ trợ định vị. Hãy nhờ giảng viên hỗ trợ.'));

    const startedAt = Date.now();
    let best = Infinity;
    let watchId: number | undefined;
    let finished = false;
    const cleanup = () => {
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (watchId !== undefined) geo.clearWatch(watchId);
    };
    const fail = (error: unknown) => { cleanup(); reject(error); };
    const abort = () => fail(signal?.reason);
    const timer = setTimeout(() => fail(new Error(Number.isFinite(best)
      ? 'Sai số tốt nhất ±' + String(best).replace('.', ',') + ' m. Cần đạt 10 m trở xuống để điểm danh.'
      : 'Chưa lấy được vị trí GPS mới trong 30 giây. Hãy thử lại.')), 30000);
    signal?.addEventListener('abort', abort, { once: true });
    onProgress?.('Đang lấy vị trí · Cần đạt 10 m trở xuống');

    try {
      if (finished) return;
      watchId = geo.watchPosition(p => {
        if (finished) return;
        const { latitude, longitude, accuracy } = p.coords;
        const timestamp = p.timestamp;
        if (![latitude, longitude, accuracy, timestamp].every(Number.isFinite)
            || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy <= 0
            || timestamp < startedAt || timestamp > Date.now() + 5000) return;
        if (accuracy < best) {
          best = accuracy;
          onProgress?.('Đang lấy vị trí · Sai số tốt nhất ±' + String(best).replace('.', ',') + ' m · Cần đạt 10 m trở xuống');
        }
        if (!finished && accuracy <= 10) {
          cleanup();
          resolve({ latitude, longitude, accuracy, timestamp });
        }
      }, error => {
        if (!finished && error.code === 1) fail(new Error('Bạn đã từ chối quyền vị trí. Hãy cấp quyền rồi bấm Lấy lại vị trí.'));
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
      if (finished) geo.clearWatch(watchId);
    } catch (error) {
      if (!finished) fail(error);
    }
  });
}
