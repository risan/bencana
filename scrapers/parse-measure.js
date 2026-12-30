// The numbers from 2024 come in another form: a file for each kind of damage, with a column for each kind of disaster and
// a row for each city and regency, or for each province.
import { keyOf } from './parse.js';

const FIRST = 5;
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
const LEVELS = {
  kabupaten: {
    place: 'Kabupaten',
    headings: ['No', 'Kode Wilayah Kabupaten / Kota', 'Nama Kabupaten/Kota', 'Latitude', 'Longitude', ...KINDS],
  },
  provinsi: {
    place: 'Provinsi',
    headings: ['No.', 'Kode Wilayah Provinsi', 'Provinsi', 'Latitude', 'Longitude', ...KINDS],
  },
};
const RECAP_HEADINGS = [
  'Kode Bencana',
  'Jenis Bencana',
  'Jumlah Kejadian',
  'Meninggal',
  'Hilang',
  'Luka',
  'Terdampak',
  'Mengungsi',
  'Rumah Rusak Berat',
  'Rumah Rusak Sedang',
  'Rumah Rusak Ringan',
  'Satuan Pendidikan Rusak',
  'Rumah Ibadat Rusak',
  'Fasilitas Pelayanan Kesehatan Rusak',
  'Kantor Rusak',
  'Jembatan Rusak',
];
// The columns of the recap that make up each of our columns.
const RECAP_COLUMNS = {
  dead: ['Meninggal'],
  missing: ['Hilang'],
  injured: ['Luka'],
  affected: ['Terdampak'],
  displaced: ['Mengungsi'],
  homes_damaged: ['Rumah Rusak Berat', 'Rumah Rusak Sedang', 'Rumah Rusak Ringan'],
};

function numbersIn(row) {
  const texts = KINDS.map((_, index) => row[FIRST + index] ?? '');
  const wrong = texts.find((text) => !/^\d+$/.test(text)) ?? row.slice(FIRST + KINDS.length).find(Boolean);

  if (wrong !== undefined) {
    throw new Error(`Not a number, or too many: "${wrong}"`);
  }

  return texts.map(Number);
}

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

// Returns the number of each region by its code, all kinds of disaster together.
// `names` has the regions of the level by name.
export function parseMeasure(rows, { title, year, names, level = 'kabupaten' }) {
  const { place, headings: expected } = LEVELS[level];

  if (rows[0]?.[0] !== `Jumlah ${title} Akibat Bencana Menurut ${place} Tahun ${year}`) {
    throw new Error(`Another file than "${title}" of ${year}: "${rows[0]?.[0]}"`);
  }

  const headings = rows.findIndex((row) => row[0] === expected[0]);

  if (String(rows[headings]?.filter(Boolean)) !== String(expected)) {
    throw new Error(`Other columns: ${rows[headings]}`);
  }

  const found = new Map();
  const totals = KINDS.map(() => 0);
  let national = null;

  for (const row of rows.slice(headings + 1).filter((cells) => cells.some(Boolean))) {
    const numbers = numbersIn(row);

    if (row.includes('INDONESIA') && !national) {
      national = numbers;
      continue;
    }

    const [, number, name] = row;
    const region = names.get(keyOf(name));

    if (national || region?.code.replace('.', '') !== number || found.has(region.code)) {
      throw new Error(`Not a new region: "${number} ${name}"`);
    }

    found.set(region.code, sum(numbers));
    numbers.forEach((value, index) => {
      totals[index] += value;
    });
  }

  if (String(national) !== String(totals)) {
    throw new Error(`The national total is ${national}, but the regions add up to ${totals}`);
  }

  // A city or regency without a disaster may have no row, but every province has one.
  if (level === 'provinsi' && found.size !== names.size) {
    throw new Error(`Only ${found.size} of ${names.size} provinces`);
  }

  return found;
}

// The recap has the totals of the whole country for each kind of disaster. `totals` are those of the other files, and they
// must be the same.
export function checkRecap(rows, { year, totals }) {
  if (rows[0]?.[0] !== `Rekapitulasi Jumlah Kejadian dan Dampak Bencana Tahun ${year}`) {
    throw new Error(`Another file than the recap of ${year}: "${rows[0]?.[0]}"`);
  }

  const headings = rows.find((row) => row[0] === RECAP_HEADINGS[0]);

  if (String(headings?.filter(Boolean)) !== String(RECAP_HEADINGS)) {
    throw new Error(`Other columns: ${headings}`);
  }

  const lines = rows.filter((row) => row[1] === 'Total');

  if (lines.length !== 1) {
    throw new Error(`${lines.length} totals in the recap`);
  }

  for (const [field, columns] of Object.entries(RECAP_COLUMNS)) {
    const texts = columns.map((name) => lines[0][RECAP_HEADINGS.indexOf(name)] ?? '');

    if (!texts.every((text) => /^\d+$/.test(text))) {
      throw new Error(`Not a number: "${texts}"`);
    }

    const total = sum(texts.map(Number));

    if (total !== totals[field]) {
      throw new Error(`The recap has ${total} for ${field}, but the other files have ${totals[field]}`);
    }
  }
}
