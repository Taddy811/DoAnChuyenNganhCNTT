const fs = require('node:fs/promises');
const path = require('node:path');
const { distanceMeters } = require('../utils/dataSecurity');

const maxDistance = 2000;
const populatedPlaces = new Set(['PPL', 'PPLA', 'PPLA2', 'PPLA3', 'PPLA4', 'PPLC', 'PPLX']);
let directory;

function parsePlaces(text) {
  const provinces = new Map();
  const places = [];
  for (const line of text.split(/\r?\n/)) {
    const [, name, , , latitude, longitude, category, feature, country, , province] = line.split('\t');
    if (country !== 'VN' || !name) continue;
    if (category === 'A' && feature === 'ADM1' && province) provinces.set(province, name);
    if (category !== 'P' || !populatedPlaces.has(feature) || !latitude || !longitude) continue;
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      places.push({ name, latitude: lat, longitude: lng, province });
    }
  }
  return { provinces, places };
}

async function nearbyVietnamPlace(location) {
  directory ??= fs.readFile(path.join(__dirname, '../.cache/geonames/VN.txt'), 'utf8')
    .then(parsePlaces)
    .catch(() => { directory = undefined; return null; });
  const data = await directory;
  if (!data) return null;

  let nearest = null;
  let bestDistance = maxDistance;
  for (const place of data.places) {
    // Two kilometres is less than 0.02 degrees of latitude.
    if (Math.abs(place.latitude - location.latitude) > 0.02) continue;
    const distance = distanceMeters(location, place);
    if (distance > bestDistance) continue;
    bestDistance = distance;
    nearest = place;
  }
  if (!nearest) return null;
  const name = [...new Set([nearest.name, data.provinces.get(nearest.province), 'Việt Nam'].filter(Boolean))].join(', ');
  return { name, distanceMeters: Math.round(bestDistance) };
}

module.exports = { nearbyVietnamPlace };
