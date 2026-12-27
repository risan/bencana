// The regions and what disasters did there, at build time.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { parseCsv } from './csv.js';
import { FIELDS, sumOf } from './disasters.js';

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

const zero = Object.fromEntries(FIELDS.map((field) => [field, 0]));

// Where BNPB counted one disaster twice, or is wrong in another way: our own number of victims or homes, and why.
export const corrections = read('corrections.csv').map(({ code, year, victims, homes, id, en, url }) => ({
  code,
  year: Number(year),
  counted: {
    ...(victims !== '' && { victims: Number(victims) }),
    ...(homes !== '' && { homes: Number(homes) }),
  },
  reason: { id, en },
  url,
}));

// Those of a region, and for a province those of its cities and regencies.
export const correctionsIn = (code) =>
  corrections.filter((item) => item.code === code || item.code.startsWith(`${code}.`));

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

// The numbers of BNPB without our corrections. A province has the sum of its cities and regencies.
export function recordsIn(code, year) {
  const records = (citiesOf.get(code) ?? [code]).map((city) => recordsOf(city, year));

  return Object.fromEntries(FIELDS.map((field) => [field, records.reduce((sum, record) => sum + record[field], 0)]));
}

// What the site shows, with our corrections.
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

  return {
    victims: dead + missing,
    injured,
    // Without light damage, because that often includes homes that were only flooded.
    homes: heavy + medium,
    light,
    ...corrections.find((item) => item.code === code && item.year === year)?.counted,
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
