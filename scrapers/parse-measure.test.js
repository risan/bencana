import assert from 'node:assert/strict';
import test from 'node:test';
import { byName, provincesByName } from './parse.js';
import { checkRecap, parseMeasure } from './parse-measure.js';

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
const HEADINGS =
  'No,Kode Wilayah Kabupaten / Kota,Nama Kabupaten/Kota,Latitude,Longitude,BANJIR,CUACA EKSTREM,ERUPSI GUNUNG API,GELOMBANG PASANG DAN ABRASI,GEMPABUMI,KEBAKARAN HUTAN DAN LAHAN,KEKERINGAN,TANAH LONGSOR,TSUNAMI'.split(
    ',',
  );
const parse = (rows, title = 'Rumah Rusak', headings = HEADINGS) =>
  parseMeasure([['Jumlah Rumah Rusak Akibat Bencana Menurut Kabupaten Tahun 2024'], headings, ...rows], {
    title,
    year: '2024',
    names,
  });
const first = row('1101', 'ACEH SELATAN', '2', '3');
const second = row('1277', 'KOTA PADANG SIDEMPUAN', '1');

test('a region has the sum of all kinds of disaster', () => {
  const { numbers, kinds } = parse([first, second, row('', 'INDONESIA', '3', '3')]);

  assert.deepEqual(
    [...numbers],
    [
      ['11.01', 5],
      ['12.77', 1],
    ],
  );
  assert.deepEqual(kinds, [3, 3, 0, 0, 0, 0, 0, 0, 0]);
});

test('a file that is not as expected stops the build', () => {
  const total = row('', 'INDONESIA', '3', '3');

  assert.throws(() => parse([first, second, total], 'Korban Hilang'), /Another file/);
  assert.throws(() => parse([first, second]), /national total is null/);
  assert.throws(() => parse([first, total]), /add up to/);
  assert.throws(() => parse([row('1102', 'ACEH SELATAN'), total]), /Not a new region/);
  assert.throws(() => parse([first, first, total]), /Not a new region/);
  assert.throws(() => parse([row('1101', 'ACEH SELATAN', '1.5'), total]), /Not a number/);
  assert.throws(() => parse([first, second, total, total]), /Not a new region/);
  assert.throws(() => parse([[...first, '4'], second, total]), /too many/);
  assert.throws(() => parse([row('1101', 'ACEH SELATAN', ''), total]), /Not a number/);
  assert.throws(() => parse([first, second, total], 'Rumah Rusak', [...HEADINGS, 'LAIN']), /Other columns/);
  assert.throws(() => parse([first, second, total], 'Rumah Rusak', HEADINGS.with(7, 'LAIN')), /Other columns/);
});

const provinces = provincesByName([
  { code: '11', name: 'Aceh', type: 'provinsi' },
  { code: '34', name: 'DI Yogyakarta', type: 'provinsi' },
]);
const PROVINCE_HEADINGS = HEADINGS.with(0, 'No.').with(1, 'Kode Wilayah Provinsi').with(2, 'Provinsi');
const parseProvinces = (
  rows,
  { title = 'Jumlah Korban Luka/Sakit', year = '2025', headings = PROVINCE_HEADINGS } = {},
) =>
  parseMeasure([[`${title} Akibat Bencana Menurut Provinsi Tahun ${year}`], headings, ...rows], {
    title: 'Korban Luka/Sakit',
    year: '2025',
    names: provinces,
    level: 'provinsi',
  });
const aceh = row('11', 'ACEH', '2', '3');
const jogja = row('34', 'DAERAH ISTIMEWA YOGYAKARTA', '1');
const indonesia = row('', 'INDONESIA', '3', '3');

test('a province has the sum of all kinds of disaster', () => {
  // As in the files, with empty cells at the end of a row.
  assert.deepEqual(
    [...parseProvinces([[...aceh, '', ''], jogja, indonesia]).numbers],
    [
      ['11', 5],
      ['34', 1],
    ],
  );
});

test('a file by province that is not as expected stops the build', () => {
  const all = [aceh, jogja, indonesia];

  assert.throws(() => parseProvinces(all, { title: 'Jumlah Korban Hilang' }), /Another file/);
  assert.throws(() => parseProvinces(all, { year: '2024' }), /Another file/);
  assert.throws(() => parseProvinces(all, { headings: HEADINGS }), /Other columns/);
  assert.throws(() => parseProvinces(all, { headings: PROVINCE_HEADINGS.toSpliced(5, 0, '') }), /Other columns/);
  assert.throws(() => parseProvinces(all, { headings: [...PROVINCE_HEADINGS, 'LAIN'] }), /Other columns/);
  assert.throws(() => parseProvinces([row('11', 'BALI'), jogja, indonesia]), /Not a new region/);
  assert.throws(() => parseProvinces([row('12', 'ACEH'), jogja, indonesia]), /Not a new region/);
  assert.throws(() => parseProvinces([aceh, aceh, indonesia]), /Not a new region/);
  assert.throws(() => parseProvinces([row('11', 'ACEH', ''), indonesia]), /Not a number/);
  assert.throws(() => parseProvinces([aceh, jogja]), /national total is null/);
  assert.throws(() => parseProvinces([aceh, jogja, row('', 'INDONESIA', '3', '4')]), /add up to/);
  assert.throws(() => parseProvinces([aceh, row('', 'INDONESIA', '2', '3')]), /Only 1 of 2 provinces/);
});

const RECAP =
  'Kode Bencana,Jenis Bencana,Jumlah Kejadian,Meninggal,Hilang,Luka,Terdampak,Mengungsi,Rumah Rusak Berat,Rumah Rusak Sedang,Rumah Rusak Ringan,Satuan Pendidikan Rusak,Rumah Ibadat Rusak,Fasilitas Pelayanan Kesehatan Rusak,Kantor Rusak,Jembatan Rusak'.split(
    ',',
  );
// In the order of the columns of the other files.
const KINDS = HEADINGS.slice(5);
// The columns of the recap from "Meninggal" to "Rumah Rusak Ringan": floods, earthquakes, and nothing for the others.
const NUMBERS = { BANJIR: [1, 2, 3, 4, 5, 6, 7, 8], GEMPABUMI: [10, 20, 30, 40, 50, 60, 70, 80] };
const lineOf = (name, numbers, events = 1) => [
  '',
  name,
  String(events),
  ...numbers.map(String),
  '0',
  '0',
  '0',
  '0',
  '0',
];
const lines = KINDS.map((kind) => lineOf(kind, NUMBERS[kind] ?? Array(8).fill(0)));
const total = lineOf('Total', [11, 22, 33, 44, 55, 66, 77, 88], 9);
const kindsOf = (floods, quakes) => KINDS.map((kind) => ({ BANJIR: floods, GEMPABUMI: quakes })[kind] ?? 0);
const kinds = {
  dead: kindsOf(1, 10),
  missing: kindsOf(2, 20),
  injured: kindsOf(3, 30),
  affected: kindsOf(4, 40),
  displaced: kindsOf(5, 50),
  homes_damaged: kindsOf(6 + 7 + 8, 60 + 70 + 80),
};
const recap = (rows, { year = '2025', headings = RECAP, expected = kinds } = {}) =>
  checkRecap([[`Rekapitulasi Jumlah Kejadian dan Dampak Bencana Tahun ${year}`], headings, ...rows], {
    year: '2025',
    kinds: expected,
  });
const floods = KINDS.indexOf('BANJIR');
const quakes = KINDS.indexOf('GEMPABUMI');

test('the recap has the same numbers as the other files', () => {
  assert.doesNotThrow(() => recap([...lines.toReversed(), [''], total]));
});

test('a recap that is not as expected stops the build', () => {
  const all = [...lines, total];

  assert.throws(() => recap(all, { year: '2024' }), /Another file/);
  assert.throws(() => recap(all, { headings: RECAP.with(3, 'LAIN') }), /Other columns/);
  assert.throws(() => recap(all, { headings: RECAP.toSpliced(3, 0, '') }), /Other columns/);
  assert.throws(() => recap(all.with(floods, [...lines[floods], '1'])), /Too many numbers for BANJIR/);
  assert.throws(() => recap(all.with(floods, lines[floods].with(11, 'x'))), /Not a number: "x" for Satuan/);
  assert.throws(() => recap(lines), /No row in the recap for Total/);
  assert.throws(() => recap([total]), /No row in the recap for BANJIR, /);
  assert.throws(() => recap(all.toSpliced(quakes, 1)), /No row in the recap for GEMPABUMI/);
  assert.throws(() => recap([...all, total]), /Not a new row of the recap: "Total"/);
  assert.throws(() => recap([...all, lines[floods]]), /Not a new row of the recap: "BANJIR"/);
  assert.throws(() => recap([...all, lineOf('LAIN', Array(8).fill(0))]), /Not a new row of the recap: "LAIN"/);
  assert.throws(() => recap(all.with(floods, lines[floods].with(3, ''))), /Not a number: "" for Meninggal of BANJIR/);
  assert.throws(() => recap([...lines, total.with(10, 'x')]), /Not a number: "x" for Rumah Rusak Ringan of Total/);
});

test('a recap with another number for a kind or for the total stops the build', () => {
  // One more flood death and one less in an earthquake: the total stays the same.
  const moved = lines.with(floods, lines[floods].with(3, '2')).with(quakes, lines[quakes].with(3, '9'));

  assert.throws(() => recap([...moved, total]), /The recap has 2 for dead of BANJIR, but the other files have 1/);

  for (const field of Object.keys(kinds)) {
    const expected = { ...kinds, [field]: kinds[field].with(quakes, 0) };

    assert.throws(() => recap([...lines, total], { expected }), new RegExp(`for ${field} of GEMPABUMI,`));
  }

  // Also the number of events, and the buildings, which we do not use.
  for (let column = 2; column <= 15; column += 1) {
    assert.throws(
      () => recap([...lines, total.with(column, '1')]),
      new RegExp(`total of ${RECAP[column]} in the recap is 1,`),
    );
  }
});
