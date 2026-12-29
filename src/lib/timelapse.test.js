import assert from 'node:assert/strict';
import test from 'node:test';
import { FIRST_QUAKE_YEAR, quakes } from './earthquakes.js';
import { countAt, packQuakes, strongestOfYear, unpackQuakes } from './timelapse.js';

const unpacked = unpackQuakes(packQuakes(quakes, FIRST_QUAKE_YEAR));
const december2004 = (2004 - FIRST_QUAKE_YEAR) * 12 + 11;

test('the browser gets every earthquake with its own numbers', () => {
  assert.equal(unpacked.length, quakes.length);

  for (const [index, { date, lat, lng, depth, magnitude, code }] of unpacked.entries()) {
    const quake = quakes[index];

    // Midnight in Jakarta is 17:00 UTC of the day before.
    assert.equal(+date, Math.floor((+quake.time + 7 * 3_600_000) / 86_400_000) * 86_400_000);
    assert.ok(Math.abs(lat - quake.lat) <= 0.00501 && Math.abs(lng - quake.lng) <= 0.00501);
    assert.deepEqual([depth, magnitude, code], [quake.depth, quake.magnitude, quake.near[0].code]);
  }
});

test('a month has the earthquakes until its end, and none of the next', () => {
  assert.equal(countAt(unpacked, 0), 0);
  assert.equal(countAt(unpacked, Infinity), quakes.length);
  assert.equal(unpacked[countAt(unpacked, december2004 + 1)].date.toISOString().slice(0, 7), '2005-01');
  assert.equal(unpacked[countAt(unpacked, december2004 + 1) - 1].date.toISOString().slice(0, 7), '2004-12');
});

test('the strongest is that of the last 12 months only', () => {
  assert.equal(strongestOfYear(unpacked, december2004 + 1).magnitude, 9.1);
  assert.notEqual(strongestOfYear(unpacked, december2004).magnitude, 9.1);
  assert.notEqual(strongestOfYear(unpacked, december2004 + 13).magnitude, 9.1);
  assert.equal(strongestOfYear(unpacked, 0), undefined);
});
