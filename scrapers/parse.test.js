import assert from 'node:assert/strict';
import test from 'node:test';
import { byName, parseProvince } from './parse.js';

const region = (code, bps, name) => ({
  code,
  bps_code: bps,
  name,
  type: 'kabupaten',
  province_code: code.slice(0, 2),
});
const names = byName([
  region('11.01', '1103', 'Kab. Aceh Selatan'),
  region('11.09', '1101', 'Kab. Simeulue'),
  region('93.01', '9501', 'Kab. Merauke'),
]);
const HEADINGS =
  'Meninggal,Hilang,Terluka,Menderita,Mengungsi,Rusak Berat,Rusak Sedang,Rusak Ringan,Terendam,Pendidikan,Kesehatan,Peribadatan,Umum';
const row = (first, name, dead, homes) => [
  first,
  name,
  '1',
  dead,
  '-',
  '0',
  '',
  '0',
  homes,
  '0',
  '0',
  '0',
  '0',
  '0',
  '0',
  '0',
];
const sheet = (rows, title = 'Propinsi : 11. Aceh, 2018') => [
  [title],
  ['', '', '', ...HEADINGS.split(',')],
  Array.from({ length: 16 }, (_, index) => `(${index + 1})`),
  ...rows,
];
const parse = (rows, province = '11') => parseProvince(rows, { province, year: '2018', names });
const deadIn = (regions) => regions.map(([code, numbers]) => [code, numbers[0]]);

test('the name says which region it is, with a code of either list', () => {
  const old = parse(
    sheet([
      row('1', '1101. SIMEULUE', '2', '1.200'),
      row('2', '1103. ACEH SELATAN', '3', '34'),
      row('Total', '', '5', '1.234'),
    ]),
  );
  const recent = parse(sheet([row('1', '1101. ACEH SELATAN', '2', '0'), row('Total', '', '2', '0')]));

  assert.deepEqual(deadIn(old), [
    ['11.09', 2],
    ['11.01', 3],
  ]);
  assert.equal(old[0][1][5], 1200);
  assert.deepEqual(deadIn(recent), [['11.01', 2]]);
});

test('the old codes of Papua are gone, so only the name counts there', () => {
  const rows = sheet(
    [row('1', '9401. MERAUKE', '1', '0'), row('Total', '', '1', '0')],
    'Propinsi : 94. Papua Tengah, 2018',
  );

  assert.deepEqual(deadIn(parse(rows, '94')), [['93.01', 1]]);
});

test('a province without disasters has no regions', () => {
  assert.deepEqual(parse(sheet([])), []);
});

test('a file with something unexpected stops the build', () => {
  const total = row('Total', '', '2', '0');
  const good = row('1', '1101. SIMEULUE', '2', '0');

  assert.throws(() => parse(sheet([good, row('Total', '', '3', '0')])), /add up to/);
  assert.throws(() => parse(sheet([good])), /add up to/);
  assert.throws(() => parse(sheet([row('1', '1105. SIMEULUE', '2', '0'), total])), /Not a new region/);
  assert.throws(() => parse(sheet([row('1', '1101. ATLANTIS', '2', '0'), total])), /Not a new region/);
  assert.throws(() => parse(sheet([good, good, row('Total', '', '4', '0')])), /Not a new region/);
  assert.throws(() => parse(sheet([row('1', '1101. SIMEULUE', '2,5', '0'), total])), /Not a number/);
  assert.throws(() => parse(sheet([good, total], 'Propinsi : 11. Aceh, 2019')), /Another file/);
  assert.throws(
    () => parse(sheet([good, total]).map((cells) => cells.map((text) => text.replace('Hilang', 'Luka')))),
    /Other columns/,
  );
  assert.throws(() => parse(sheet([row('1', '1101. MERAUKE', '2', '0'), total])), /Not a new region/);
  assert.throws(() => parse(sheet([good, row('Total', '', '3', '0'), total])), /Two totals/);
});
