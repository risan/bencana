import assert from 'node:assert/strict';
import test from 'node:test';
import { isProvince, regions } from './data.js';
import { regionsNear } from './distance.js';
import { mostFelt, quakes, quakesNear, shakingOf, strongest } from './earthquakes.js';

// The daily run adds new earthquakes, and those must not break a test. It never changes these years.
const until2024 = (code) => quakesNear(code).filter(({ time }) => time.getUTCFullYear() < 2025);

const on = (list, day) => list.filter(({ time }) => time.toISOString().startsWith(day));

test('an earthquake inside a region is at 0 km', () => {
  const [nearest] = regionsNear({ lat: -6.9, lng: 107.6, magnitude: 5 });

  assert.deepEqual(nearest, { code: '32.73', km: 0 });
});

test('only a strong earthquake counts from more than 100 km away', () => {
  // About 180 km south of Garut, where the tsunami of Pangandaran started.
  const place = { lat: -9.28, lng: 107.42 };

  assert.deepEqual(regionsNear({ ...place, magnitude: 6.9 }), []);

  const [nearest] = regionsNear({ ...place, magnitude: 7 });

  assert.ok(nearest.km > 170 && nearest.km < 190, `${nearest.km} km`);
});

test('a province has the earthquakes of its cities and regencies, each once', () => {
  const [palu] = strongest(on(quakesNear('72'), '2018-09-28'), 1);

  assert.equal(palu.magnitude, 7.5);
  assert.equal(palu.km, 0);
  assert.equal(new Set(quakesNear('72').map(({ time }) => Number(time))).size, quakesNear('72').length);
});

test('the big earthquakes are there', () => {
  for (const [day, magnitude] of [
    ['1977-08-19', 8.3],
    ['2004-12-26', 9.1],
    ['2006-05-26', 6.3],
    ['2009-09-30', 7.6],
    ['2022-11-21', 5.6],
  ]) {
    assert.equal(strongest(on(quakes, day), 1)[0]?.magnitude, magnitude, day);
  }
});

test('the most felt earthquake is the one that did the damage, not the strongest or an aftershock', () => {
  for (const [code, day] of [
    ['32.03', '2022-11-21'],
    ['72.71', '2018-09-28'],
    ['11.71', '2004-12-26'],
    ['34.02', '2006-05-26'],
    ['13.71', '2009-09-30'],
  ]) {
    const felt = mostFelt(until2024(code), 10);

    assert.equal(felt[0].time.toISOString().slice(0, 10), day, code);
    assert.equal(felt.length, 10);
  }

  // Lombok had three in one month, and none of them hides another.
  assert.deepEqual(
    mostFelt(until2024('52.08'), 3).map(({ time }) => time.toISOString().slice(0, 10)),
    ['2018-07-28', '2018-08-19', '2018-08-05'],
  );
  assert.equal(mostFelt(until2024('72.71'), 1)[0].magnitude, 7.5);
  assert.equal(strongest(until2024('32.03'), 1)[0].magnitude, 7.7);
});

test('no region loses the earthquake that shook it most', () => {
  for (const { code } of regions.filter((region) => !isProvince(region))) {
    const near = quakesNear(code);

    if (near.length > 0) {
      assert.equal(shakingOf(mostFelt(near, 1)[0]), Math.max(...near.map(shakingOf)), code);
    }
  }
});

test('an aftershock stays in the list only where it shook more', () => {
  const main = { time: new Date('2020-01-01'), lat: 0, lng: 120, depth: 10, magnitude: 6.7 };
  const after = { ...main, time: new Date('2020-01-02'), lng: 120.4, magnitude: 6.4 };
  const listOf = (kmMain, kmAfter) =>
    mostFelt(
      [
        { ...main, km: kmMain },
        { ...after, km: kmAfter },
      ],
      10,
    ).map(({ magnitude }) => magnitude);

  assert.deepEqual(listOf(0, 40), [6.7]);
  assert.deepEqual(listOf(40, 0), [6.4, 6.7]);
});

test('every row of the file is complete, in order and near a region', () => {
  for (const [index, { time, lat, lng, depth, magnitude, near }] of quakes.entries()) {
    assert.ok(time >= (quakes[index - 1]?.time ?? new Date('1973-01-01')), String(time));
    assert.ok([lat, lng, depth].every(Number.isFinite) && magnitude >= 5 && near.length > 0, String(time));
  }
});
