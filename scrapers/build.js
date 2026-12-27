// Turns the Excel files in `raw/` into `data/disasters/<year>.csv`. Nothing is saved when any file looks wrong.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { FIELDS } from '../src/lib/disasters.js';
import { parseMeasure } from './parse-measure.js';
import { byName, parseProvince } from './parse.js';
import { readSheet } from './xlsx.js';

const regions = parseCsv(readFileSync('data/regions.csv', 'utf8'));
const names = byName(regions);
const provinces = regions.filter(({ type }) => type === 'provinsi').map(({ code }) => code);
const wanted = process.argv.slice(2);
const years = readdirSync('raw').filter((name) => /^\d{4}$/.test(name) && (!wanted.length || wanted.includes(name)));
const problems = [];

// From 2024, a file for each number: its title, and the start of its name. Homes are not split into heavy, medium and
// light damage, and the file with offices is not the same as the public buildings of the years before.
const MEASURES = {
  dead: ['Korban Meninggal Dunia', 'korban-meninggal-dunia'],
  missing: ['Korban Hilang', 'korban-hilang'],
  injured: ['Korban Luka / Sakit', 'korban-luka'],
  affected: ['Korban Terdampak', 'korban-terdampak'],
  displaced: ['Korban Mengungsi', 'korban-mengungsi'],
  schools: ['Satuan Pendidikan Rusak', 'satuan-pendidikan-rusak'],
  clinics: ['Fasilitas Pelayanan Kesehatan yang Rusak', 'fasilitas-pelayanan-kesehatan-yang-rusak'],
  worship: ['Rumah Ibadat yang Rusak', 'rumah-ibadat-yang-rusak'],
  homes_damaged: ['Rumah Rusak', 'rumah-rusak'],
};

function tableByMeasure(year) {
  const columns = [...FIELDS, 'homes_damaged'];
  const found = {};

  for (const [field, [title, name]] of Object.entries(MEASURES)) {
    const file = path.join('raw', year, `jumlah-${name}-akibat-bencana-menurut-kabupaten-${year}.xlsx`);

    try {
      found[field] = parseMeasure(readSheet(readFileSync(file), { sheet: 2, hasPlaces: true }), { title, year, names });
    } catch (error) {
      problems.push(`${file}: ${error.message}`);
    }
  }

  const codes = [...(found.dead?.keys() ?? [])].sort();

  if (Object.values(found).some((numbers) => String([...numbers.keys()].sort()) !== String(codes))) {
    problems.push(`${year}: the files do not have the same regions`);
  }

  return { year, columns, rows: codes.map((code) => [code, columns.map((field) => found[field]?.get(code))]) };
}

const tables = years.map((year) => {
  if (Number(year) >= 2024) {
    return tableByMeasure(year);
  }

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

  return { year, columns: FIELDS, rows: rows.sort() };
});

if (problems.length || !tables.length) {
  console.error(problems.join('\n') || 'No files in raw/.');
  process.exit(1);
}

mkdirSync('data/disasters', { recursive: true });

for (const { year, columns, rows } of tables) {
  writeFileSync(
    path.join('data/disasters', `${year}.csv`),
    toCsv(
      ['code', ...columns],
      rows.map(([code, numbers]) => [code, ...numbers]),
    ),
  );
  console.log(`${year}: ${rows.length} regions`);
}
