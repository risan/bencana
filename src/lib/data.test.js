import assert from 'node:assert/strict';
import test from 'node:test';
import { doorJson, totalOf } from './api.js';
import { doubtful, events, eventsOf, isProvince, numbersOf, recordsOf, regions, years } from './data.js';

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
      codes.every(
        (code) =>
          regions.some((region) => region.code === code) &&
          recordsOf(code, year).dead + recordsOf(code, year).missing > 0,
      ),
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

test('a doubtful number is not shown and not in the sum of its province', () => {
  for (const { code, year, field, reason } of doubtful) {
    const province = code.slice(0, 2);
    const good = regions
      .filter((region) => region.code.startsWith(`${province}.`))
      .map((region) => numbersOf(region.code, year)[field] ?? 0);

    assert.equal(numbersOf(code, year)[field], null);
    assert.equal(
      numbersOf(province, year)[field],
      good.reduce((sum, value) => sum + value, 0),
    );
    assert.ok(reason.id && reason.en && recordsOf(code, year).dead + recordsOf(code, year).homes_heavy > 0);
  }
});
