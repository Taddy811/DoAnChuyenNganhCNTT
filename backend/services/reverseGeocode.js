const { distanceMeters } = require('../utils/dataSecurity');

const ADDRESS_VERSION = 'nominatim-detail-v1';

function detailedAddress(result, location) {
  const address = result?.address;
  if (!address || result.lat == null || result.lon == null || result.lat === '' || result.lon === '') return null;
  const point = { latitude: Number(result.lat), longitude: Number(result.lon) };
  if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)
      || Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180) return null;

  if (distanceMeters(location, point) > 10) return null;
  const road = address.road || address.pedestrian || address.residential;
  const ward = address.city_district || address.suburb || address.quarter || address.village || address.commune || address.municipality;
  if (!road && !ward) return null;
  const street = road ? [address.house_number, road].filter(Boolean).join(' ') : '';
  return [...new Set([street, ward, address.city || address.county, address.state]
    .filter(part => typeof part === 'string' && part.trim()).map(part => part.trim()))].join(', ').slice(0, 1000) || null;
}

// Configure a private or contracted Nominatim-compatible endpoint.
async function reverseGeocode(location) {
  if (!process.env.GEOCODING_REVERSE_URL) return null;
  try {
    const url = new URL(process.env.GEOCODING_REVERSE_URL);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) return null;
    url.searchParams.set('lat', String(location.latitude));
    url.searchParams.set('lon', String(location.longitude));
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('accept-language', 'vi');
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(4000), headers: { 'User-Agent': 'StudentTeacherLMS/1.0', ...(process.env.GEOCODING_API_KEY ? { Authorization: `Bearer ${process.env.GEOCODING_API_KEY}` } : {}) } });
    return response.ok ? detailedAddress(await response.json(), location) : null;
  } catch { return null; }
}
async function reverseGeocodeGoogle(location) {
  const key = process.env.GOOGLE_MAPS_GEOCODING_API_KEY?.trim();
  if (!key) return null;

  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('latlng', location.latitude + ',' + location.longitude);
  url.searchParams.set('language', 'vi');
  url.searchParams.set('key', key);
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(4000) });
    if (!response.ok) return null;
    const data = await response.json();
    if (data.status !== 'OK' || !Array.isArray(data.results)) return null;
    for (const result of data.results) {
      const point = result.geometry?.location;
      const types = result.types || [];
      if (!types.some(type => ['street_address', 'premise', 'subpremise', 'route', 'point_of_interest', 'establishment'].includes(type))) continue;
      if (!Number.isFinite(point?.lat) || !Number.isFinite(point?.lng)
          || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) continue;
      if (distanceMeters(location, { latitude: point.lat, longitude: point.lng }) > 10) continue;
      const address = typeof result.formatted_address === 'string' ? result.formatted_address.trim() : '';
      if (address) return address.slice(0, 1000);
    }
  } catch { /* GPS remains available when Google Maps cannot resolve the address. */ }
  return null;
}

module.exports = { reverseGeocode, reverseGeocodeGoogle, ADDRESS_VERSION };
