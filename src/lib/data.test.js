import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { doorJson, regionJson, totalOf, yearJson } from './api.js';
import { parseCsv } from './csv.js';
import {
  CITY_YEARS,
  corrections,
  doubts,
  events,
  eventsOf,
  isProvince,
  LAST_CITY_YEAR,
  LAST_HOMES_YEAR,
  lastYearOf,
  numbersOf,
  PROVINCE_YEARS,
  recordsIn,
  regions,
  years,
  yearsOf,
} from './data.js';
import { FIELDS } from './disasters.js';
import * as m from '../paraglide/messages.js';

const of = (slug) => regions.find((region) => region.slug === slug);

test('every region has its own page', () => {
  assert.equal(new Set(regions.map(({ slug }) => slug)).size, 552);
});

// Known disasters, as in the reports of their time: see data/events.csv.
test('the big disasters are in the right place', () => {
  assert.equal(numbersOf(of('kab-cianjur').code, 2022).victims > 600, true);
  assert.equal(numbersOf(of('kota-palu').code, 2018).victims > 3000, true);
  assert.equal(numbersOf(of('kab-banjarnegara').code, 2014).victims > 100, true);
});

test('a province has the sum of its cities and regencies', () => {
  for (const year of CITY_YEARS) {
    const sum = (items) => items.reduce((total, { code }) => total + numbersOf(code, year).homes, 0);

    assert.equal(sum(regions.filter(isProvince)), sum(regions.filter((region) => !isProvince(region))));
  }
});

test('a big disaster has its year, its regions and a source', () => {
  for (const { year, codes, name, url } of events) {
    assert.ok(years.includes(year) && name.id && name.en && url.startsWith('https://'), name.id);
    assert.ok(
      codes.every((code) => regions.some((region) => region.code === code) && numbersOf(code, year).victims > 0),
      name.id,
    );
  }

  assert.equal(eventsOf('32', 2022).length, 1);
  assert.equal(eventsOf('32.03', 2022).length, 1);
  assert.equal(eventsOf('32.04', 2022).length, 0);
});

test('the card on Wilayah ID has ready texts', () => {
  const card = doorJson(of('kab-cianjur'));

  assert.equal(card.url.en, 'https://bencana.datatins.com/en/daerah/kab-cianjur/');
  assert.deepEqual(card.note, { id: 'Bencana 2013–2024', en: 'Disasters 2013–2024' });
  assert.deepEqual(
    card.figures.map(({ label }) => label),
    [
      { id: 'Meninggal dan hilang', en: 'Dead and missing' },
      { id: 'Rumah rusak, 2013–2023', en: 'Damaged homes, 2013–2023' },
    ],
  );
  // As on the site before 2024 was added.
  assert.equal(card.figures[1].value.id, '31.289');
  assert.equal(card.figures[0].value.id, new Intl.NumberFormat('id-ID').format(totalOf(card.code).victims));
});

// Copied from the sources of the site, not from the CSV files: a lost row or year must not pass. Dead, missing, injured.
const PEOPLE = {
  2013: [468, 44, 3410], // Indonesia's report to the United Nations, until 2017
  2014: [532, 72, 2104],
  2015: [219, 57, 370],
  2016: [482, 96, 2675],
  2017: [309, 69, 1042],
  2018: [5010, 725, 21171], // the rest of BNPB's total of 2016-2020
  2019: [478, 111, 3421],
  2020: [376, 42, 619], // the rest of BNPB's total of 2016-2020
  2021: [728, 87, 14915], // the sum of 815 dead and missing
  2022: [858, 37, 8733],
  2023: [275, 33, 5795], // the yearbook of BNPB
  2024: [540, 63, 11531], // the dead as in Indonesia's report to the United Nations; that has 65 and 11557
  2025: [1666, 214, 6799], // the recap of BNPB
};
const totalIn = (list, field) =>
  list.reduce(
    (sum, year) => sum + regions.filter(isProvince).reduce((all, { code }) => all + recordsIn(code, year)[field], 0),
    0,
  );

test('every year is here, with the national totals of other sources', () => {
  assert.deepEqual(years.map(String), Object.keys(PEOPLE));

  for (const year of years) {
    assert.deepEqual(
      ['dead', 'missing', 'injured'].map((field) => totalIn([year], field)),
      PEOPLE[year],
      String(year),
    );
  }

  // BNPB in October 2021, about 2016 to 2020.
  const five = [2016, 2017, 2018, 2019, 2020];
  const fields = ['dead', 'missing', 'injured', 'homes_heavy', 'homes_medium', 'homes_light'];

  assert.deepEqual(
    fields.map((field) => totalIn(five, field)),
    [6655, 1043, 28928, 165542, 112412, 318707],
  );
});

test('every row is a known region with good numbers, once', () => {
  for (const year of years) {
    const hasCities = year < 2025;
    const codes = new Set(regions.filter((region) => isProvince(region) !== hasCities).map(({ code }) => code));
    const rows = parseCsv(readFileSync(`data/disasters/${year}.csv`, 'utf8'));

    assert.equal(new Set(rows.map(({ code }) => code)).size, rows.length);
    const isSplit = year < 2024;
    // By province, BNPB has no number of schools, clinics and places of worship.
    const without = hasCities ? ['public_buildings'] : ['public_buildings', 'schools', 'clinics', 'worship'];
    const empty = isSplit ? [] : FIELDS.filter((field) => field.startsWith('homes_') || without.includes(field));

    assert.deepEqual(Object.keys(rows[0]), ['code', ...FIELDS, ...(isSplit ? [] : ['homes_damaged'])]);
    assert.ok(
      rows.every(
        ({ code, ...numbers }) =>
          codes.has(code) &&
          Object.entries(numbers).every(([field, text]) => (empty.includes(field) ? text === '' : /^\d+$/.test(text))),
      ),
    );
  }
});

test('a correction lowers the number of BNPB, for the region and its province', () => {
  assert.equal(new Set(corrections.map(({ code, year }) => code + year)).size, corrections.length);

  for (const { code, year, counted, reason } of corrections) {
    const { dead, missing, homes_heavy: heavy, homes_medium: medium } = recordsIn(code, year);
    const before = { victims: dead + missing, homes: heavy + medium };

    assert.ok(reason.id && reason.en && Object.keys(counted).length > 0);

    for (const [field, value] of Object.entries(counted)) {
      assert.ok(value >= 0 && value < before[field], `${code} ${year} ${field}`);
      assert.equal(numbersOf(code, year)[field], value);
    }
  }

  // The flood of Sentani in 2019: the last report of BNPB has 105 dead and 17 missing.
  assert.equal(numbersOf('91.03', 2019).victims, 105 + 17);

  // Jawa Timur in 2017: only Pacitan has a correction.
  const raw = recordsIn('35', 2017);

  assert.equal(numbersOf('35', 2017).victims, raw.dead + raw.missing - 25);
  assert.equal(regionJson(of('jawa-timur')).years[2017].victims, numbersOf('35', 2017).victims);
  assert.equal(regionJson(of('jawa-timur')).years[2017].corrected, true);
  assert.equal(yearJson(2017).provinces['35'].dead, raw.dead);
});

test('the homes of 2024 are apart, because BNPB does not split them', () => {
  assert.equal(LAST_HOMES_YEAR, 2023);
  assert.equal(totalIn([2024], 'homes_damaged'), 80304);

  // Kota Metro has no row in 2024.
  for (const { code } of [of('jawa-barat'), of('kab-sukabumi'), of('kota-metro')]) {
    const { homes, light } = numbersOf(code, 2024);
    const until2023 = years.filter((year) => year < 2024).reduce((sum, year) => sum + numbersOf(code, year).homes, 0);

    assert.deepEqual([homes, light, recordsIn(code, 2024).homes_heavy], [null, null, null]);
    assert.equal(totalOf(code).homes, until2023);
  }

  assert.equal(yearJson(2024).regencies['13.01'].homes_damaged, 10181);
  assert.equal(yearJson(2024).regencies['13.01'].homes, null);
});

test('a doubtful number is the one of BNPB', () => {
  assert.equal(yearJson(2024).provinces['32'].doubtful, true);
  assert.equal(yearJson(2024).regencies['32.02'].doubtful, true);
  assert.equal(yearJson(2023).provinces['32'].doubtful, false);

  for (const { code, year, reason } of doubts) {
    const { injured } = recordsIn(code, year);

    assert.ok(['id', 'en'].every((locale) => reason[locale].includes(new Intl.NumberFormat(locale).format(injured))));
  }
});

test('2025 has a number for each province, and none for a city or regency', () => {
  assert.deepEqual([CITY_YEARS.at(-1), PROVINCE_YEARS, LAST_CITY_YEAR], [2024, [2025], 2024]);
  assert.deepEqual([yearsOf('11').at(-1), yearsOf('11.01').at(-1)], [2025, 2024]);
  assert.deepEqual([lastYearOf('11'), lastYearOf('11.01')], [2025, 2024]);

  // Aceh in 2025, from its own row: the floods and landslides of November.
  const { victims, injured, homes, light } = numbersOf('11', 2025);

  assert.deepEqual([victims, injured, homes, light], [596, 5419, null, null]);
  assert.equal(recordsIn('11', 2025).homes_damaged, 198082);
  // Every year of the province with 2025, and of the city without it.
  assert.deepEqual([totalOf('11').victims, totalOf('11.71').victims], [850, 2]);
  assert.equal(eventsOf('11', 2025).length, 1);
});

test('the JSON of 2025 has provinces, and no key for cities and regencies', () => {
  const json = yearJson(2025);

  assert.equal(Object.keys(json.provinces).length, 38);
  assert.equal('regencies' in json, false);
  assert.equal(json.provinces['11'].homes, null);
  assert.equal(json.provinces['11'].schools, null);
  assert.equal('regencies' in yearJson(2024), true);
  assert.equal(regionJson(of('aceh')).years[2025].dead, 566);
  assert.equal(regionJson(of('kota-banda-aceh')).years[2025], undefined);
});

test('the card of a province ends in 2025, and that of a city in 2024', () => {
  assert.equal(doorJson(of('aceh')).note.en, 'Disasters 2013–2025');
  assert.equal(doorJson(of('kota-banda-aceh')).note.en, 'Disasters 2013–2024');

  for (const slug of ['aceh', 'kota-banda-aceh']) {
    const { figures } = doorJson(of(slug));

    assert.deepEqual(
      figures.map(({ label }) => label.en),
      ['Dead and missing', 'Damaged homes, 2013–2023'],
    );
  }
});

// The message is text, so nothing else would notice another number in the data.
test('the text about Sumatra has the numbers of 2025', () => {
  const text = m.source_compared_2025({ link: '' }, { locale: 'en' });

  assert.match(text, /1,213 .*Aceh \(566\), Sumatera Utara \(380\) and Sumatera Barat \(267\)/);

  // All kinds of disaster together have a few more.
  assert.deepEqual(
    ['11', '12', '13'].map((code) => recordsIn(code, 2025).dead),
    [566, 384, 270],
  );
});
