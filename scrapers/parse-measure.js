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

// Each heading in its own place, because the numbers are read by place. Only blank cells may follow.
const hasColumns = (row, expected) =>
  String(row?.slice(0, expected.length)) === String(expected) && !row.slice(expected.length).some(Boolean);

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

// Returns `numbers`, the number of each region by its code with all kinds of disaster together, and `kinds`, the number
// of the whole country for each kind. `names` has the regions of the level by name.
export function parseMeasure(rows, { title, year, names, level = 'kabupaten' }) {
  const { place, headings: expected } = LEVELS[level];

  if (rows[0]?.[0] !== `Jumlah ${title} Akibat Bencana Menurut ${place} Tahun ${year}`) {
    throw new Error(`Another file than "${title}" of ${year}: "${rows[0]?.[0]}"`);
  }

  const headings = rows.findIndex((row) => row[0] === expected[0]);

  if (!hasColumns(rows[headings], expected)) {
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

  return { numbers: found, kinds: totals };
}

// The recap has a row for each kind of disaster in the whole country, and one with their total. `kinds` has for each of our
// columns the numbers of the kinds in the file of that column, which must be the same.
export function checkRecap(rows, { year, kinds }) {
  if (rows[0]?.[0] !== `Rekapitulasi Jumlah Kejadian dan Dampak Bencana Tahun ${year}`) {
    throw new Error(`Another file than the recap of ${year}: "${rows[0]?.[0]}"`);
  }

  const headings = rows.findIndex((row) => row[0] === RECAP_HEADINGS[0]);

  if (!hasColumns(rows[headings], RECAP_HEADINGS)) {
    throw new Error(`Other columns: ${rows[headings]}`);
  }

  const lines = new Map();

  for (const row of rows.slice(headings + 1).filter((cells) => cells.some(Boolean))) {
    if (![...KINDS, 'Total'].includes(row[1]) || lines.has(row[1])) {
      throw new Error(`Not a new row of the recap: "${row[1]}"`);
    }

    if (row.slice(RECAP_HEADINGS.length).some(Boolean)) {
      throw new Error(`Too many numbers for ${row[1]}`);
    }

    lines.set(row[1], row);
  }

  const missing = [...KINDS, 'Total'].filter((name) => !lines.has(name));

  if (missing.length) {
    throw new Error(`No row in the recap for ${missing.join(', ')}`);
  }

  const numberOf = (name, column) => {
    const text = lines.get(name)[RECAP_HEADINGS.indexOf(column)] ?? '';

    if (!/^\d+$/.test(text)) {
      throw new Error(`Not a number: "${text}" for ${column} of ${name}`);
    }

    return Number(text);
  };

  for (const [field, columns] of Object.entries(RECAP_COLUMNS)) {
    KINDS.forEach((kind, index) => {
      const number = sum(columns.map((column) => numberOf(kind, column)));

      if (number !== kinds[field][index]) {
        throw new Error(
          `The recap has ${number} for ${field} of ${kind}, but the other files have ${kinds[field][index]}`,
        );
      }
    });
  }

  // Also the columns that we do not use: a mistake there means that the file is not what we think.
  for (const column of RECAP_HEADINGS.slice(2)) {
    const total = numberOf('Total', column);
    const added = sum(KINDS.map((kind) => numberOf(kind, column)));

    if (total !== added) {
      throw new Error(`The total of ${column} in the recap is ${total}, but its rows add up to ${added}`);
    }
  }
}
