// The numbers in one Excel file of BNPB: a province in one year, with a row for each city and regency.
import { FIELDS } from '../src/lib/disasters.js';

// The headings of FIELDS, after the number, the name and the number of events. BNPB counts events in another way since
// 2024, and counts one that hits two regencies only once, so we leave that number out.
const HEADINGS = [
  'Meninggal',
  'Hilang',
  'Terluka',
  'Menderita',
  'Mengungsi',
  'Rusak Berat',
  'Rusak Sedang',
  'Rusak Ringan',
  'Terendam',
  'Pendidikan',
  'Kesehatan',
  'Peribadatan',
  'Umum',
];
const FIRST = 3;

// Names in the files that are not only written with other spaces or capitals.
const OTHER_NAMES = {
  KOTAPADANGSIDEMPUAN: 'KOTAPADANGSIDIMPUAN',
  PANGKAJENEKEPULAUAN: 'PANGKAJENEDANKEPULAUAN',
  MAHAKAMHULU: 'MAHAKAMULU',
  KEPULAUANSIAUTAGULANDANGBIARO: 'KEPSIAUTAGULANDANGBIARO',
  DAERAHISTIMEWAYOGYAKARTA: 'DIYOGYAKARTA',
};

export function keyOf(name) {
  const key = name
    .toUpperCase()
    .replace(/^KAB\.? |ADM\. /g, '')
    .replaceAll(/[^A-Z]/g, '');

  return OTHER_NAMES[key] ?? key;
}

// The regions by their name, because the codes are not safe: until 2022, the files have the codes of BPS, the statistics
// office, and later those of the Ministry of Home Affairs. The same number is often another region in the other list:
// 1101 is Simeulue for BPS, and Aceh Selatan for the ministry.
export const byName = (regions) =>
  new Map(regions.filter(({ type }) => type !== 'provinsi').map((region) => [keyOf(region.name), region]));

export const provincesByName = (regions) =>
  new Map(regions.filter(({ type }) => type === 'provinsi').map((region) => [keyOf(region.name), region]));

// Papua had two provinces until 2022, with codes of BPS that are gone today. There, only the name counts.
const isPapua = (code) => code.startsWith('9');

function isRight(region, number, province) {
  if (isPapua(province)) {
    return isPapua(number) && isPapua(region.code);
  }

  return region.province_code === province && [region.code.replace('.', ''), region.bps_code].includes(number);
}

function numberOf(text) {
  if (text === '' || text === '-') {
    return 0;
  }

  // "1,234" or "1.234" is 1234.
  if (!/^\d+$|^\d{1,3}([.,]\d{3})+$/.test(text)) {
    throw new Error(`Not a number: "${text}"`);
  }

  return Number(text.replaceAll(/[.,]/g, ''));
}

const numbersIn = (row) => FIELDS.map((_, index) => numberOf(row[FIRST + index] ?? ''));

// Returns [code, numbers] for each region. `rows` is the sheet, and `names` comes from byName().
export function parseProvince(rows, { province, year, names }) {
  const title = rows.flat().find((text) => text.startsWith('Propinsi'));

  if (!title?.startsWith(`Propinsi : ${province}.`) || !title.endsWith(`, ${year}`)) {
    throw new Error(`Another file than ${province} in ${year}: "${title}"`);
  }

  const headings = rows.findIndex((row) => row[FIRST] === HEADINGS[0]);

  if (HEADINGS.some((name, index) => rows[headings]?.[FIRST + index] !== name)) {
    throw new Error(`Other columns: ${rows[headings]}`);
  }

  const regions = [];
  let total = null;

  for (const row of rows.slice(headings + 1)) {
    const texts = row.filter(Boolean);

    // The row with the numbers of the columns: "(1)", "(2)".
    if (!texts.length || texts.every((text) => /^\(\d+\)$/.test(text))) {
      continue;
    }

    if (texts.some((text) => /^(total|jumlah)$/i.test(text))) {
      if (total) {
        throw new Error(`Two totals for ${province} in ${year}`);
      }

      total = numbersIn(row);
      continue;
    }

    const [, number, name] = row[1].match(/^(\d{4})\. (.+)$/) ?? [];
    const region = name && names.get(keyOf(name));

    if (total || !region || !isRight(region, number, province) || regions.some(([code]) => code === region.code)) {
      throw new Error(`Not a new region of ${province}: "${texts.slice(0, 2).join(' ')}"`);
    }

    regions.push([region.code, numbersIn(row)]);
  }

  const sums = FIELDS.map((_, index) => regions.reduce((sum, [, numbers]) => sum + numbers[index], 0));

  // A province without a disaster has no rows and no total.
  if ((regions.length || total) && String(total) !== String(sums)) {
    throw new Error(`The total of ${province} in ${year} is ${total}, but the regions add up to ${sums}`);
  }

  return regions;
}
