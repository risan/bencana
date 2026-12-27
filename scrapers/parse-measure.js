// The numbers of 2024 come in another form: a file for each kind of damage, with a column for each kind of disaster and a
// row for each city and regency.
import { keyOf } from './parse.js';

const FIRST = 5;
const KINDS = 9;
const numbersIn = (row) =>
  Array.from({ length: KINDS }, (_, index) => {
    const text = row[FIRST + index] || '0';

    if (!/^\d+$/.test(text)) {
      throw new Error(`Not a number: "${text}"`);
    }

    return Number(text);
  });
const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

// Returns the number of each region by its code, all kinds of disaster together.
export function parseMeasure(rows, { title, year, names }) {
  if (rows[0]?.[0] !== `Jumlah ${title} Akibat Bencana Menurut Kabupaten Tahun ${year}`) {
    throw new Error(`Another file than "${title}" of ${year}: "${rows[0]?.[0]}"`);
  }

  const headings = rows.findIndex((row) => row[0] === 'No');

  if (rows[headings]?.[FIRST] !== 'BANJIR' || rows[headings][FIRST + KINDS - 1] !== 'TSUNAMI') {
    throw new Error(`Other columns: ${rows[headings]}`);
  }

  const found = new Map();
  const totals = Array(KINDS).fill(0);
  let national = null;

  for (const row of rows.slice(headings + 1).filter((cells) => cells.some(Boolean))) {
    const numbers = numbersIn(row);

    if (row.includes('INDONESIA')) {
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
