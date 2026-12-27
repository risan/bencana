import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { doorJson, regionJson, totalOf, yearJson } from './api.js';
import { parseCsv } from './csv.js';
import { corrections, events, eventsOf, isProvince, numbersOf, recordsIn, regions, years } from './data.js';
import { FIELDS } from './disasters.js';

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
  for (const year of years) {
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

  assert.equal(card.url.en, 'https://bencana.risanb.com/en/daerah/kab-cianjur/');
  assert.equal(card.figures.length, 2);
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
  const codes = new Set(regions.filter((region) => !isProvince(region)).map(({ code }) => code));

  for (const year of years) {
    const rows = parseCsv(readFileSync(`data/disasters/${year}.csv`, 'utf8'));

    assert.equal(new Set(rows.map(({ code }) => code)).size, rows.length);
    assert.deepEqual(Object.keys(rows[0]), ['code', ...FIELDS]);
    assert.ok(
      rows.every(
        ({ code, ...numbers }) => codes.has(code) && Object.values(numbers).every((text) => /^\d+$/.test(text)),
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

  // Jawa Timur in 2017: only Pacitan has a correction.
  const raw = recordsIn('35', 2017);

  assert.equal(numbersOf('35', 2017).victims, raw.dead + raw.missing - 25);
  assert.equal(regionJson(of('jawa-timur')).years[2017].victims, numbersOf('35', 2017).victims);
  assert.equal(regionJson(of('jawa-timur')).years[2017].corrected, true);
  assert.equal(yearJson(2017).provinces['35'].dead, raw.dead);
});
