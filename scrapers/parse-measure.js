// The numbers of 2024 come in another form: a file for each kind of damage, with a column for each kind of disaster and a
// row for each city and regency.
import { keyOf } from './parse.js';

const FIRST = 5;
const HEADINGS = [
  'No',
  'Kode Wilayah Kabupaten / Kota',
  'Nama Kabupaten/Kota',
  'Latitude',
  'Longitude',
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

function numbersIn(row) {
  const texts = HEADINGS.slice(FIRST).map((_, index) => row[FIRST + index] ?? '');
  const wrong = texts.find((text) => !/^\d+$/.test(text)) ?? row.slice(HEADINGS.length).find(Boolean);

  if (wrong !== undefined) {
    throw new Error(`Not a number, or too many: "${wrong}"`);
  }

  return texts.map(Number);
}

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

// Returns the number of each region by its code, all kinds of disaster together.
export function parseMeasure(rows, { title, year, names }) {
  if (rows[0]?.[0] !== `Jumlah ${title} Akibat Bencana Menurut Kabupaten Tahun ${year}`) {
    throw new Error(`Another file than "${title}" of ${year}: "${rows[0]?.[0]}"`);
  }

  const headings = rows.findIndex((row) => row[0] === 'No');

  if (String(rows[headings]?.filter(Boolean)) !== String(HEADINGS)) {
    throw new Error(`Other columns: ${rows[headings]}`);
  }

  const found = new Map();
  const totals = HEADINGS.slice(FIRST).map(() => 0);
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

  return found;
}
