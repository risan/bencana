// How far an earthquake was from each city and regency, at build time.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { feature } from 'topojson-client';

export const KM_PER_DEGREE = 111.2;
const NEAR_KM = 100;
// A strong one does damage from further away: the tsunami of Pangandaran in 2006 started 180 km from the coast.
const STRONG = 7;
const STRONG_KM = 300;

const topology = JSON.parse(readFileSync(path.resolve('data/borders/regencies.json'), 'utf8'));
const shapes = feature(topology, topology.objects.regencies).features.map(({ properties, geometry }) => {
  const rings = geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat();
  const lngs = rings.flat().map(([lng]) => lng);
  const lats = rings.flat().map(([, lat]) => lat);

  return {
    code: properties.code,
    rings,
    west: Math.min(...lngs),
    east: Math.max(...lngs),
    south: Math.min(...lats),
    north: Math.max(...lats),
  };
});

// From the epicentre to a line of the border, in degrees of latitude.
function toLine([ax, ay], [bx, by]) {
  const length = (bx - ax) ** 2 + (by - ay) ** 2;
  const part = length ? Math.min(1, Math.max(0, -(ax * (bx - ax) + ay * (by - ay)) / length)) : 0;

  return Math.hypot(ax + part * (bx - ax), ay + part * (by - ay));
}

// 0 inside the region.
function kmTo({ rings }, { lat, lng }) {
  const shrink = Math.cos((lat * Math.PI) / 180);
  let nearest = Infinity;
  let isInside = false;

  for (const ring of rings) {
    const points = ring.map(([x, y]) => [(x - lng) * shrink, y - lat]);

    for (let index = 1; index < points.length; index += 1) {
      const [a, b] = [points[index - 1], points[index]];

      nearest = Math.min(nearest, toLine(a, b));

      if (a[1] > 0 !== b[1] > 0 && a[0] - (a[1] * (b[0] - a[0])) / (b[1] - a[1]) > 0) {
        isInside = !isInside;
      }
    }
  }

  return isInside ? 0 : nearest * KM_PER_DEGREE;
}

// The cities and regencies that an earthquake was near to, the nearest first.
export function regionsNear(quake) {
  const limit = quake.magnitude >= STRONG ? STRONG_KM : NEAR_KM;
  const margin = (limit / KM_PER_DEGREE) * 1.05;

  return shapes
    .filter(
      ({ west, east, south, north }) =>
        quake.lng > west - margin &&
        quake.lng < east + margin &&
        quake.lat > south - margin &&
        quake.lat < north + margin,
    )
    .map((shape) => ({ code: shape.code, km: kmTo(shape, quake) }))
    .filter(({ km }) => km <= limit)
    .sort((a, b) => a.km - b.km);
}
