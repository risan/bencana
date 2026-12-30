// The files to download, at build time.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { DATA_DIR, years } from './data.js';

// BNPB did not say the licence of the files of 2025 when we saved them. ODbL is that of the files of 2024.
export const LICENCE_2025 = { name: 'ODbL', url: 'https://opendatacommons.org/licenses/odbl/1-0/' };

export const FILES = ['regions', 'earthquakes', 'events', 'corrections', 'doubts', ...years.map(String)];

export const csvOf = (name) =>
  readFileSync(path.join(DATA_DIR, /^\d+$/.test(name) ? `disasters/${name}.csv` : `${name}.csv`), 'utf8');

// The same bytes on every build.
export const allZip = () =>
  zipSync(Object.fromEntries(FILES.map((name) => [`bencana/${name}.csv`, strToU8(csvOf(name))])), {
    mtime: new Date('2026-01-01T00:00:00'),
  });
