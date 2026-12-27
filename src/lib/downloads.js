// The files to download, at build time.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { parseCsv, toCsv } from './csv.js';
import { DATA_DIR, FIELDS, years } from './data.js';

export const FILES = ['regions', 'events', 'doubtful', ...years.map(String)];

export function csvOf(name) {
  if (!/^\d+$/.test(name)) {
    return readFileSync(path.join(DATA_DIR, `${name}.csv`), 'utf8');
  }

  const columns = ['code', ...FIELDS];
  const rows = parseCsv(readFileSync(path.join(DATA_DIR, 'disasters', `${name}.csv`), 'utf8'));

  return toCsv(
    columns,
    rows.map((row) => columns.map((column) => row[column])),
  );
}

// The same bytes on every build.
export const allZip = () =>
  zipSync(Object.fromEntries(FILES.map((name) => [`bencana/${name}.csv`, strToU8(csvOf(name))])), {
    mtime: new Date('2026-01-01T00:00:00'),
  });
