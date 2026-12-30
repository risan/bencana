import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { strToU8, zipSync } from 'fflate';

const BUILD = path.resolve('scrapers/build.js');
const KINDS = [
  'BANJIR',
  'CUACA EKSTREM',
  'ERUPSI GUNUNG API',
  'GELOMBANG PASANG DAN ABRASI',
  'GEMPABUMI',
  'KEBAKARAN HUTAN DAN LAHAN',
  'KEKERINGAN',
  'TANAH LONGSOR',
  'TSUNAMI',
];
// The number of each file of 2025 by province, and the title in it.
const FILES = {
  'korban-meninggal': ['Korban Meninggal', 1],
  'korban-hilang': ['Korban Hilang', 2],
  'korban-luka': ['Korban Luka/Sakit', 3],
  'korban-terdampak': ['Korban Terdampak', 4],
  'korban-mengungsi': ['Korban Mengungsi', 5],
  'rumah-rusak': ['Rumah Rusak', 6],
};

// An Excel file with these rows on its second sheet, as those of BNPB.
function workbook(rows) {
  const texts = [];
  const cells = rows.map(
    (row, line) =>
      `<row r="${line + 1}">${row.map((text, column) => `<c r="${String.fromCharCode(65 + column)}${line + 1}" t="s"><v>${texts.push(text) - 1}</v></c>`).join('')}</row>`,
  );

  return zipSync({
    'xl/sharedStrings.xml': strToU8(`<sst>${texts.map((text) => `<si><t>${text}</t></si>`).join('')}</sst>`),
    'xl/worksheets/sheet2.xml': strToU8(`<sheetData>${cells.join('')}</sheetData>`),
  });
}

const recapLine = (name, dead) => ['', name, '9', dead, '2', '3', '4', '5', '1', '2', '3', '0', '0', '0', '0', '0'];
const emptyLine = (name) => ['', name, ...Array(14).fill('0')];

// Runs the build for 2025 in a folder of its own, with one province and only floods.
function build({ floodDead = '1', totalDead = floodDead } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'bencana-'));

  mkdirSync(path.join(dir, 'data'));
  mkdirSync(path.join(dir, 'raw/2025'), { recursive: true });
  writeFileSync(
    path.join(dir, 'data/regions.csv'),
    'code,bps_code,name,type,province_code,population\n11,11,Aceh,provinsi,11,1\n',
  );

  for (const [name, [title, number]] of Object.entries(FILES)) {
    const numbers = [String(number), ...Array(KINDS.length - 1).fill('0')];

    writeFileSync(
      path.join(dir, `raw/2025/jumlah-${name}-akibat-bencana-menurut-provinsi-2025.xlsx`),
      workbook([
        [`Jumlah ${title} Akibat Bencana Menurut Provinsi Tahun 2025`],
        ['No.', 'Kode Wilayah Provinsi', 'Provinsi', 'Latitude', 'Longitude', ...KINDS],
        ['1', '11', 'ACEH', '4.69', '96.91', ...numbers],
        ['', '', 'INDONESIA', '', '', ...numbers],
      ]),
    );
  }

  writeFileSync(
    path.join(dir, 'raw/2025/rekapitulasi-jumlah-kejadian-dan-dampak-bencana-menurut-provinsi-2025.xlsx'),
    workbook([
      ['Rekapitulasi Jumlah Kejadian dan Dampak Bencana Tahun 2025'],
      'Kode Bencana,Jenis Bencana,Jumlah Kejadian,Meninggal,Hilang,Luka,Terdampak,Mengungsi,Rumah Rusak Berat,Rumah Rusak Sedang,Rumah Rusak Ringan,Satuan Pendidikan Rusak,Rumah Ibadat Rusak,Fasilitas Pelayanan Kesehatan Rusak,Kantor Rusak,Jembatan Rusak'.split(
        ',',
      ),
      recapLine('BANJIR', floodDead),
      ...KINDS.slice(1).map(emptyLine),
      recapLine('Total', totalDead),
    ]),
  );

  const { status, stderr } = spawnSync(process.execPath, [BUILD, '2025'], { cwd: dir, encoding: 'utf8' });
  const file = path.join(dir, 'data/disasters/2025.csv');
  const csv = existsSync(file) ? readFileSync(file, 'utf8') : null;

  rmSync(dir, { recursive: true });

  return { status, stderr, csv };
}

test('a year with files by province only has a row for each province', () => {
  const { status, stderr, csv } = build();

  assert.equal(status, 0, stderr);
  assert.equal(csv.split('\n')[1], '11,1,2,3,4,5,,,,,,,,,6');
});

test('nothing is saved when the recap has another number', () => {
  for (const [numbers, message] of [
    [{ floodDead: '7' }, /The recap has 7 for dead of BANJIR, but the other files have 1/],
    [{ totalDead: '7' }, /The total of Meninggal in the recap is 7, but its rows add up to 1/],
  ]) {
    const { status, stderr, csv } = build(numbers);

    assert.equal(status, 1);
    assert.match(stderr, message);
    assert.equal(csv, null);
  }
});
