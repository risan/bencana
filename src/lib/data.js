// The regions and what disasters did there, at build time.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { parseCsv } from './csv.js';
import { sumOf } from './disasters.js';

export const DATA_DIR = path.resolve('data');
const read = (file) => parseCsv(readFileSync(path.join(DATA_DIR, file), 'utf8'));

const slugOf = (name) => name.toLowerCase().replaceAll(/[^a-z]+/g, '-');
const rows = read('regions.csv');
const provinceNames = new Map(rows.filter(({ type }) => type === 'provinsi').map(({ code, name }) => [code, name]));

export const isProvince = ({ type }) => type === 'provinsi';

export const regions = rows.map(({ code, name, type, province_code: provinceCode, population }) => ({
  code,
  name,
  type,
  slug: slugOf(name),
  provinceCode,
  province: provinceNames.get(provinceCode),
  population: Number(population),
}));

export const years = readdirSync(path.join(DATA_DIR, 'disasters'))
  .map((file) => Number(file.slice(0, 4)))
  .sort((a, b) => a - b);
export const FIRST_YEAR = years[0];
export const LAST_YEAR = years.at(-1);

// The columns of the CSV files, which are the parts of every sum on the site.
export const FIELDS = [
  'dead',
  'missing',
  'injured',
  'affected',
  'displaced',
  'homes_heavy',
  'homes_medium',
  'homes_light',
  'schools',
  'clinics',
  'worship',
  'public_buildings',
];

const zero = Object.fromEntries(FIELDS.map((field) => [field, 0]));

// Numbers of BNPB that we do not use, such as a disaster that is there twice. `field` is "victims" or "homes".
export const doubtful = read('doubtful.csv').map(({ code, year, field, id, en, url }) => ({
  code,
  year: Number(year),
  field,
  reason: { id, en },
  url,
}));

// The doubtful numbers of a region, and for a province those of its cities and regencies.
export const doubtfulIn = (code) => doubtful.filter((item) => item.code === code || item.code.startsWith(`${code}.`));

const tables = new Map(
  years.map((year) => [
    year,
    new Map(
      read(`disasters/${year}.csv`).map(({ code, ...texts }) => [
        code,
        Object.fromEntries(FIELDS.map((field) => [field, Number(texts[field])])),
      ]),
    ),
  ]),
);

// As in the files of BNPB. Zeros when they have no row for the region: nothing was recorded there in that year.
export const recordsOf = (code, year) => tables.get(year).get(code) ?? zero;

const citiesOf = Map.groupBy(
  regions.filter((region) => !isProvince(region)).map(({ code }) => code),
  (code) => code.slice(0, 2),
);

// What the site shows. A doubtful number is null, and a province has the sum of the good ones.
export function numbersOf(code, year) {
  const cities = citiesOf.get(code);

  if (cities) {
    return sumOf(cities.map((city) => numbersOf(city, year)));
  }

  const {
    dead,
    missing,
    injured,
    homes_heavy: heavy,
    homes_medium: medium,
    homes_light: light,
  } = recordsOf(code, year);
  const isGood = (field) => !doubtful.some((item) => item.code === code && item.year === year && item.field === field);

  return {
    victims: isGood('victims') ? dead + missing : null,
    injured,
    // Without light damage, because that often includes homes that were only flooded.
    homes: isGood('homes') ? heavy + medium : null,
    light,
  };
}

// The big disasters with a source for what happened, newest first.
export const events = read('events.csv')
  .map(({ year, codes, id, en, url }) => ({ year: Number(year), codes: codes.split(' '), name: { id, en }, url }))
  .sort((a, b) => b.year - a.year);
export const eventsOf = (code, year) =>
  events.filter(
    (event) => event.year === year && event.codes.some((other) => other === code || other.startsWith(`${code}.`)),
  );
