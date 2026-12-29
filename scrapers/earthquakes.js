// Saves the earthquakes of magnitude 5 or more near Indonesia in data/earthquakes.csv, from the catalogue of the
// U.S. Geological Survey (https://earthquake.usgs.gov/fdsnws/event/1/).
//
// Without an option, only this year and the one before are new, because the USGS still changes those. `--all` starts in 1973.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { regionsNear } from '../src/lib/distance.js';

const FILE = 'data/earthquakes.csv';
const API = 'https://earthquake.usgs.gov/fdsnws/event/1/query';
// Its network of stations covers the whole world since then.
const FIRST_YEAR = 1973;
const YEARS_PER_REQUEST = 4;
const HEADER = ['id', 'time', 'lat', 'lng', 'depth_km', 'magnitude', 'source'];
// The data of the USGS itself is in the public domain. For a few earthquakes it shows those of ISC-GEM, which are CC BY-SA 3.0.
const SOURCES = { us: 'usgs', official: 'usgs', iscgem: 'isc-gem', iscgemsup: 'isc-gem' };

export function readQuakes(text) {
  return parseCsv(text)
    .filter(({ net, status }) => SOURCES[net] && status === 'reviewed')
    .map(({ id, time, latitude, longitude, depth, mag, net }) => ({
      id,
      time: `${time.slice(0, 19)}Z`,
      lat: Number(latitude),
      lng: Number(longitude),
      depth_km: Math.round(Number(depth)),
      magnitude: Number(mag),
      source: SOURCES[net],
    }))
    .filter((quake) => regionsNear(quake).length > 0);
}

// The new rows replace the old ones from `year` on. Far fewer than before means that the answer was not complete.
export function mergeQuakes(old, fresh, year) {
  const isKept = ({ time }) => Number(time.slice(0, 4)) < year;
  const replaced = old.filter((quake) => !isKept(quake)).length;

  if (fresh.length === 0 || fresh.length < replaced * 0.9) {
    throw new Error(`Only ${fresh.length} earthquakes since ${year}, and ${replaced} before.`);
  }

  return [...old.filter(isKept), ...fresh].sort((a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
}

async function get(start, end) {
  const query = new URLSearchParams({
    format: 'csv',
    eventtype: 'earthquake',
    minmagnitude: '5',
    minlatitude: '-14',
    maxlatitude: '9',
    minlongitude: '92',
    maxlongitude: '144.5',
    starttime: `${start}-01-01`,
    endtime: `${end}-01-01`,
    orderby: 'time-asc',
  });

  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(`${API}?${query}`, { signal: AbortSignal.timeout(60_000) });
      const text = await response.text();

      if (!response.ok || !text.startsWith('time,latitude,longitude,depth,mag,')) {
        throw new Error(`USGS ${start}: ${response.status}`);
      }

      return text;
    } catch (error) {
      if (attempt === 4) {
        throw error;
      }

      await sleep(attempt * 5000);
    }
  }
}

async function run() {
  const nextYear = new Date().getUTCFullYear() + 1;
  const firstYear = process.argv.includes('--all') ? FIRST_YEAR : nextYear - 2;
  const fresh = [];

  for (let year = firstYear; year < nextYear; year += YEARS_PER_REQUEST) {
    fresh.push(...readQuakes(await get(year, Math.min(year + YEARS_PER_REQUEST, nextYear))));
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
