// Turns the Excel files in `raw/` into `data/disasters/<year>.csv`. Nothing is saved when any file looks wrong.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { FIELDS } from '../src/lib/disasters.js';
import { byName, parseProvince } from './parse.js';
import { readSheet } from './xlsx.js';

const regions = parseCsv(readFileSync('data/regions.csv', 'utf8'));
const names = byName(regions);
const provinces = regions.filter(({ type }) => type === 'provinsi').map(({ code }) => code);
const wanted = process.argv.slice(2);
const years = readdirSync('raw').filter((name) => /^\d{4}$/.test(name) && (!wanted.length || wanted.includes(name)));
const problems = [];
const tables = years.map((year) => {
  const rows = provinces.flatMap((province) => {
    const file = path.join('raw', year, `${province}.xlsx`);

    try {
      return parseProvince(readSheet(readFileSync(file)), { province, year, names });
    } catch (error) {
      problems.push(`${file}: ${error.message}`);

      return [];
    }
  });

  const codes = rows.map(([code]) => code);

  if (new Set(codes).size !== codes.length) {
    problems.push(`${year}: a region is in two files`);
  }

  return { year, rows: rows.sort() };
});

if (problems.length || !tables.length) {
  console.error(problems.join('\n') || 'No files in raw/.');
  process.exit(1);
}

mkdirSync('data/disasters', { recursive: true });

for (const { year, rows } of tables) {
  writeFileSync(
    path.join('data/disasters', `${year}.csv`),
    toCsv(
      ['code', ...FIELDS],
      rows.map(([code, numbers]) => [code, ...numbers]),
    ),
  );
  console.log(`${year}: ${rows.length} regions`);
}
