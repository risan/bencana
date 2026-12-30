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

function tableOf(year) {
  const rows = read(`disasters/${year}.csv`);
  const table = new Map(
    rows.map(({ code, ...texts }) => [
      code,
      Object.fromEntries(Object.entries(texts).map(([field, text]) => [field, text === '' ? null : Number(text)])),
    ]),
  );

  // A second row would replace the first, and one city would hide the numbers of every province.
  if (table.size !== rows.length || new Set(rows.map(({ code }) => code.includes('.'))).size > 1) {
    throw new Error(`data/disasters/${year}.csv has a region twice, or both provinces and cities`);
  }

  return table;
}

const tables = new Map(years.map((year) => [year, tableOf(year)]));

// BNPB has some years only by province. The file of such a year has no row for a city or regency.
const yearsWithCities = new Set(
  years.filter((year) => [...tables.get(year).keys()].some((code) => code.includes('.'))),
);
export const CITY_YEARS = years.filter((year) => yearsWithCities.has(year));
export const PROVINCE_YEARS = years.filter((year) => !yearsWithCities.has(year));
export const LAST_CITY_YEAR = CITY_YEARS.at(-1);

// Such a year has every province. A missing one would show as zeros.
for (const year of PROVINCE_YEARS) {
  if (String([...tables.get(year).keys()].sort()) !== String([...provinceNames.keys()].sort())) {
    throw new Error(`data/disasters/${year}.csv does not have exactly one row for each province`);
  }
}

// The years that the site has numbers for. Only a province has those without cities.
export const yearsOf = (code) => (code.includes('.') ? CITY_YEARS : years);
export const lastYearOf = (code) => yearsOf(code).at(-1);

const mapValues = (record, valueOf) =>
  Object.fromEntries(Object.entries(record).map(([field, value]) => [field, valueOf(value, field)]));
// Null is a number that BNPB does not give for that year.
const zeros = new Map(
  years.map((year) => [
    year,
    mapValues(tables.get(year).values().next().value, (value) => (value === null ? null : 0)),
  ]),
);

// As in the files of BNPB. Zeros when they have no row for the region: nothing was recorded there in that year.
export const recordsOf = (code, year) => tables.get(year).get(code) ?? zeros.get(year);

// Since 2024, BNPB does not say how heavy the damage to homes is, so those homes cannot be added to the others.
const hasHomes = (year) => zeros.get(year).homes_heavy !== null;
export const LAST_HOMES_YEAR = years.findLast(hasHomes);

const citiesOf = Map.groupBy(
  regions.filter((region) => !isProvince(region)).map(({ code }) => code),
  (code) => code.slice(0, 2),
);

// Null for a province in a year without cities, because it has its own row then.
const partsOf = (code, year) => (yearsWithCities.has(year) ? citiesOf.get(code) : null);

// The numbers of BNPB without our corrections. A province has the sum of its cities and regencies, or its own row for a
// year without them.
export function recordsIn(code, year) {
  const records = (partsOf(code, year) ?? [code]).map((part) => recordsOf(part, year));

  return mapValues(zeros.get(year), (zero, field) =>
    zero === null ? null : records.reduce((sum, record) => sum + record[field], 0),
  );
}

// What the site shows, with our corrections. `homes` and `light` are null for a year without them.
export function numbersOf(code, year) {
  const cities = partsOf(code, year);

  if (cities) {
    const sums = sumOf(cities.map((city) => numbersOf(city, year)));

    return hasHomes(year) ? sums : { ...sums, homes: null, light: null };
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
    homes: hasHomes(year) ? heavy + medium : null,
    light,
    ...corrections.find((item) => item.code === code && item.year === year)?.counted,
  };
}

// Numbers of injured people that look wrong, without another number to put in their place.
export const doubts = read('doubts.csv').map(({ code, year, id, en }) => ({
  code,
  year: Number(year),
  reason: { id, en },
}));
export const doubtsIn = (code) => doubts.filter((item) => item.code === code || item.code.startsWith(`${code}.`));

// The big disasters with a source for what happened, newest first.
export const events = read('events.csv')
  .map(({ year, codes, id, en, url }) => ({ year: Number(year), codes: codes.split(' '), name: { id, en }, url }))
  .sort((a, b) => b.year - a.year);
export const eventsOf = (code, year) =>
  events.filter(
    (event) => event.year === year && event.codes.some((other) => other === code || other.startsWith(`${code}.`)),
  );
