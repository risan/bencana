// The earthquakes near each region, at build time.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseCsv } from './csv.js';
import { DATA_DIR } from './data.js';
import { KM_PER_DEGREE, regionsNear } from './distance.js';

// Oldest first. `near` has the cities and regencies close to it, the nearest first.
export const quakes = parseCsv(readFileSync(path.join(DATA_DIR, 'earthquakes.csv'), 'utf8')).map((row) => {
  const quake = {
    time: new Date(row.time),
    lat: Number(row.lat),
    lng: Number(row.lng),
    depth: Number(row.depth_km),
    magnitude: Number(row.magnitude),
  };

  return { ...quake, near: regionsNear(quake) };
});

// In Jakarta, as all dates on the site.
const yearOf = ({ time }) => new Date(time.getTime() + 7 * 60 * 60 * 1000).getUTCFullYear();

export const FIRST_QUAKE_YEAR = yearOf(quakes[0]);
export const LAST_QUAKE_YEAR = yearOf(quakes.at(-1));

// `km` is the distance to the region itself. That of a province is the one to its nearest city or regency.
export const quakesNear = (code) =>
  quakes.flatMap((quake) => {
    const place = quake.near.find((region) => region.code === code || region.code.startsWith(`${code}.`));

    return place ? [{ ...quake, km: place.km }] : [];
  });

// The shaking on the scale of Mercalli, estimated from the distance to the source: Allen, Wald and Worden (2012), "Intensity
// attenuation for active crustal regions", with the numbers of its form for the hypocentre, as in OpenQuake.
export function shakingOf({ magnitude, depth, km }) {
  const distance = Math.hypot(depth, km);
  const size = -0.209 + 2.042 * Math.exp(magnitude - 5);
  const loss = 1.402 * Math.log(Math.hypot(distance, size)) - (distance > 50 ? 0.078 * Math.log(distance / 50) : 0);

  return 2.085 + 1.428 * magnitude - loss;
}

const SERIES_MS = 30 * 24 * 60 * 60 * 1000;

// With the depth: a deep earthquake right below a shallow one is not of the same series.
const kmBetween = (a, b) =>
  Math.hypot(
    (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180) * KM_PER_DEGREE,
    (a.lat - b.lat) * KM_PER_DEGREE,
    a.depth - b.depth,
  );

// Within the distance for aftershocks of Gardner and Knopoff (1974): 53 km for a magnitude of 6, and 82 km for 7.5.
const isAftershock = (quake, main) =>
  main.magnitude > quake.magnitude &&
  Math.abs(main.time - quake.time) <= SERIES_MS &&
  kmBetween(quake, main) <= 10 ** (0.1238 * main.magnitude + 0.983);

// Without the aftershocks that shook the region less than their main earthquake. Those would fill the table.
export function mostFelt(list, count) {
  const felt = [];

  for (const quake of list.toSorted((a, b) => shakingOf(b) - shakingOf(a))) {
    if (felt.length === count) {
      break;
    }

    if (!felt.some((main) => isAftershock(quake, main))) {
      felt.push(quake);
    }
  }

  return felt;
}

// With the same magnitude, the newest first.
export const strongest = (list, count) =>
  list.toSorted((a, b) => b.magnitude - a.magnitude || b.time - a.time).slice(0, count);
