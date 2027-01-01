// Saves the earthquakes of magnitude 5 or more near Indonesia in data/earthquakes.csv, from the catalogue of the
// U.S. Geological Survey (https://earthquake.usgs.gov/fdsnws/event/1/).
//
// Without an option, only this year and the one before are new, because the USGS still changes those. `--all` starts in 1973.
import './browser.js';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { regionsNear } from '../src/lib/distance.js';

const FILE = 'data/earthquakes.csv';
const API = 'https://earthquake.usgs.gov/fdsnws/event/1';
// Its network of stations covers the whole world since then.
const FIRST_YEAR = 1973;
const YEARS_PER_REQUEST = 4;
const HEADER = ['id', 'time', 'lat', 'lng', 'depth_km', 'magnitude', 'source', 'magnitude_source'];
// The data of the USGS itself is in the public domain. For a few earthquakes it shows those of ISC-GEM, which are CC BY-SA 3.0.
const NETWORKS = ['us', 'official', 'iscgem', 'iscgemsup'];
const MIN_MAGNITUDE = 5;
export const BOX = { south: -14, north: 9, west: 92, east: 144.5 };

const isBetween = (text, low, high) => text?.trim() && Number(text) >= low && Number(text) <= high;

const isValid = ({ id, time, latitude, longitude, depth, mag, net, status, locationSource, magSource }) =>
  /^\w+$/.test(id) &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z$/.test(time) &&
  !Number.isNaN(Date.parse(time)) &&
  isBetween(latitude, BOX.south, BOX.north) &&
  isBetween(longitude, BOX.west, BOX.east) &&
  isBetween(depth, -10, 800) &&
  isBetween(mag, MIN_MAGNITUDE, 10) &&
  [net, status, locationSource, magSource].every(Boolean);

// `count` is what the USGS says that the answer must have. One wrong row means that the whole answer cannot be trusted.
export function readQuakes(text, count) {
  const rows = parseCsv(text);
  const wrong = rows.find((row) => !isValid(row));

  if (wrong) {
    throw new Error(`A row of the USGS is not as expected: ${JSON.stringify(wrong)}`);
  }

  if (rows.length !== count || new Set(rows.map(({ id }) => id)).size !== count) {
    throw new Error(`The USGS has ${count} earthquakes, and its answer ${rows.length}.`);
  }

  return rows
    .filter(({ net, status }) => NETWORKS.includes(net) && status === 'reviewed')
    .map(({ id, time, latitude, longitude, depth, mag, net, locationSource, magSource }) => ({
      id,
      time: `${time.slice(0, 19)}Z`,
      lat: Number(latitude),
      lng: Number(longitude),
      depth_km: Math.round(Number(depth)),
      magnitude: Number(mag),
      // Any part of ISC-GEM keeps its licence.
      source: [net, locationSource, magSource].some((name) => name.startsWith('iscgem')) ? 'isc-gem' : 'usgs',
      magnitude_source: magSource,
    }))
    .filter((quake) => regionsNear(quake).length > 0);
}

// The new rows replace the old ones from `year` on. The USGS removes one now and then, but never many at once.
export function mergeQuakes(old, fresh, year) {
  const isKept = ({ time }) => Number(time.slice(0, 4)) < year;
  const ids = new Set(fresh.map(({ id }) => id));
  const replaced = old.filter((quake) => !isKept(quake));
  const missing = replaced.filter(({ id }) => !ids.has(id)).length;

  if (fresh.length === 0 || missing > Math.max(3, replaced.length * 0.02)) {
    throw new Error(`${missing} of the ${replaced.length} earthquakes since ${year} are not in the new answer.`);
  }

  return [...old.filter(isKept), ...fresh].sort((a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
}

async function ask(method, query) {
  const response = await fetch(`${API}/${method}?${query}`, { signal: AbortSignal.timeout(60_000) });

  if (!response.ok) {
    throw new Error(`USGS ${method}: ${response.status}`);
  }

  return response.text();
}

async function get(start, end) {
  const query = new URLSearchParams({
    eventtype: 'earthquake',
    minmagnitude: MIN_MAGNITUDE,
    minlatitude: BOX.south,
    maxlatitude: BOX.north,
    minlongitude: BOX.west,
    maxlongitude: BOX.east,
    starttime: start,
    endtime: end,
    orderby: 'time-asc',
  });

  for (let attempt = 1; ; attempt += 1) {
    try {
      const count = Number(await ask('count', `format=text&${query}`));

      return readQuakes(await ask('query', `format=csv&${query}`), count);
    } catch (error) {
      if (attempt === 4) {
        throw error;
      }

      await sleep(attempt * 5000);
    }
  }
}

async function run() {
  // Only whole days, so that the count and the answer are about the same time.
  const today = new Date().toISOString().slice(0, 10);
  const nextYear = Number(today.slice(0, 4)) + 1;
  const firstYear = process.argv.includes('--all') ? FIRST_YEAR : nextYear - 2;
  const fresh = [];

  for (let year = firstYear; year < nextYear; year += YEARS_PER_REQUEST) {
    const end = year + YEARS_PER_REQUEST;

    fresh.push(...(await get(`${year}-01-01`, end < nextYear ? `${end}-01-01` : today)));
  }

  const old = existsSync(FILE) ? parseCsv(readFileSync(FILE, 'utf8')) : [];
  const quakes = mergeQuakes(old, fresh, firstYear);

  // A run that stops must not leave half a file.
  writeFileSync(
    `${FILE}.part`,
    toCsv(
      HEADER,
      quakes.map((quake) => HEADER.map((name) => quake[name])),
    ),
  );
  renameSync(`${FILE}.part`, FILE);
  console.log(`${quakes.length} earthquakes, ${fresh.length} of them since ${firstYear}.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await run();
}
