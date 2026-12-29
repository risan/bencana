import assert from 'node:assert/strict';
import test from 'node:test';
import { regionsNear } from './distance.js';
import { mostFelt, quakes, quakesNear, strongest } from './earthquakes.js';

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
    const felt = mostFelt(quakesNear(code), 10);

    assert.equal(felt[0].time.toISOString().slice(0, 10), day, code);
    assert.equal(felt.length, 10);
  }

  // Lombok had two of the same magnitude in one month.
  assert.deepEqual(
    mostFelt(quakesNear('52.08'), 2).map(({ time }) => time.toISOString().slice(0, 10)),
    ['2018-08-19', '2018-08-05'],
  );
  assert.equal(mostFelt(quakesNear('72.71'), 1)[0].magnitude, 7.5);
  assert.equal(strongest(quakesNear('32.03'), 1)[0].magnitude, 7.7);
});
