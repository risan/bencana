import assert from 'node:assert/strict';
import test from 'node:test';
import { byName } from './parse.js';
import { parseMeasure } from './parse-measure.js';

const names = byName([
  { code: '11.01', name: 'Kab. Aceh Selatan', type: 'kabupaten' },
  { code: '12.77', name: 'Kota Padangsidimpuan', type: 'kota' },
]);
const row = (number, name, ...first) => [
  '1',
  number,
  name,
  '3.16',
  '97.4',
  ...first,
  ...Array(9 - first.length).fill('0'),
];
const HEADINGS = ['No', 'Kode', 'Nama', 'Latitude', 'Longitude', 'BANJIR', ...Array(7).fill('LAIN'), 'TSUNAMI'];
const parse = (rows, title = 'Rumah Rusak') =>
  parseMeasure([['Jumlah Rumah Rusak Akibat Bencana Menurut Kabupaten Tahun 2024'], HEADINGS, ...rows], {
    title,
    year: '2024',
    names,
  });
const first = row('1101', 'ACEH SELATAN', '2', '3');
const second = row('1277', 'KOTA PADANG SIDEMPUAN', '1');

test('a region has the sum of all kinds of disaster', () => {
  assert.deepEqual(
    [...parse([first, second, row('', 'INDONESIA', '3', '3')])],
    [
      ['11.01', 5],
      ['12.77', 1],
    ],
  );
});

test('a file that is not as expected stops the build', () => {
  const total = row('', 'INDONESIA', '3', '3');

  assert.throws(() => parse([first, second, total], 'Korban Hilang'), /Another file/);
  assert.throws(() => parse([first, second]), /national total is null/);
  assert.throws(() => parse([first, total]), /add up to/);
  assert.throws(() => parse([row('1102', 'ACEH SELATAN'), total]), /Not a new region/);
  assert.throws(() => parse([first, first, total]), /Not a new region/);
  assert.throws(() => parse([row('1101', 'ACEH SELATAN', '1.5'), total]), /Not a number/);
});
