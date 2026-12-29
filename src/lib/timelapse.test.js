import assert from 'node:assert/strict';
import test from 'node:test';
import { FIRST_QUAKE_YEAR, quakes } from './earthquakes.js';
import { countAt, countsByYear, packQuakes, playTo, strongestOfYear, unpackQuakes } from './timelapse.js';

const unpacked = unpackQuakes(packQuakes(quakes, FIRST_QUAKE_YEAR, (code) => `Region ${code}`));
const december2004 = (2004 - FIRST_QUAKE_YEAR) * 12 + 11;

test('the browser gets every earthquake with its own numbers', () => {
  assert.equal(unpacked.length, quakes.length);

  for (const [index, { date, lat, lng, depth, magnitude, place }] of unpacked.entries()) {
    const quake = quakes[index];

    // Midnight in Jakarta is 17:00 UTC of the day before.
    assert.equal(+date, Math.floor((+quake.time + 7 * 3_600_000) / 86_400_000) * 86_400_000);
    assert.ok(Math.abs(lat - quake.lat) <= 0.00501 && Math.abs(lng - quake.lng) <= 0.00501);
    assert.deepEqual([depth, magnitude, place], [quake.depth, quake.magnitude, `Region ${quake.near[0].code}`]);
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

test('a magnitude keeps all its digits, and a night in Jakarta can be in the next year', () => {
  const quake = { time: new Date('2026-12-31T19:00:00Z'), lat: 0, lng: 120, depth: 10, magnitude: 5.125 };
  const [{ magnitude, date, month }] = unpackQuakes(packQuakes([{ ...quake, near: [{ code: '1' }] }], 2026, String));

  assert.deepEqual([magnitude, date.toISOString().slice(0, 10), month], [5.125, '2027-01-01', 12]);
  assert.deepEqual(countsByYear([{ month }]), [0, 1]);
});

test('the map waits after a great earthquake, with all others of that day', () => {
  const next = playTo(unpacked, december2004, december2004 + 1);
  const shown = unpacked.slice(0, countAt(unpacked, next.month));

  assert.equal(next.waits, true);
  assert.equal(shown.at(-1).date.toISOString().slice(0, 10), '2004-12-26');
  assert.equal(unpacked[shown.length].date.toISOString().slice(0, 10), '2004-12-27');
  // It goes on from there, and does not wait for the same earthquake again.
  assert.deepEqual(playTo(unpacked, next.month, december2004 + 1), { month: december2004 + 1, waits: false });
});
