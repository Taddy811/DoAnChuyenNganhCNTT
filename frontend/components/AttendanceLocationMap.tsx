export type AttendanceLocation = {
  latitude: number;
  longitude: number;
  accuracy: number;
  capturedAt?: string;
  distanceMeters?: number;
  address?: string;
  addressSource?: 'google';
  nearbyPlace?: { name: string; distanceMeters: number };
};

export default function AttendanceLocationMap({ location }: { location: AttendanceLocation }) {
  const { latitude, longitude } = location;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
      || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;

  const osm = new URL('https://www.openstreetmap.org/');
  osm.searchParams.set('mlat', String(latitude));
  osm.searchParams.set('mlon', String(longitude));
  osm.hash = 'map=18/' + latitude + '/' + longitude;

  const google = new URL('https://www.google.com/maps/search/');
  google.searchParams.set('api', '1');
  google.searchParams.set('query', latitude + ',' + longitude);

  return (
    <div className="flex flex-wrap items-center gap-x-4 text-sm">
      <a href={osm.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-bold text-violet-600 underline">
        Mở bản đồ lớn (OpenStreetMap)
      </a>
      <a href={google.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-bold text-violet-600 underline">
        Mở Google Maps
      </a>
    </div>
  );
}
