import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeQuakes, readQuakes } from './earthquakes.js';

const PALU = {
  time: '2018-09-28T10:02:45.250Z',
  latitude: '-0.2559',
  longitude: '119.8462',
  depth: '20',
  mag: '7.5',
  net: 'us',
  id: 'us1000h3p4',
  status: 'reviewed',
  locationSource: 'us',
  magSource: 'us',
};
const csvOf = (...rows) =>
  [Object.keys(PALU), ...rows.map((row) => Object.values({ ...PALU, ...row }))]
    .map(
      (cells) => `${cells.join(',')}
`,
    )
    .join('');
const read = (...rows) => readQuakes(csvOf(...rows), rows.length);

test('keeps reviewed earthquakes near Indonesia of the catalogues that may be shared', () => {
  const quakes = read(
    {},
    { id: 'automatic1', status: 'automatic' },
    { id: 'other1', net: 'xx' },
    // Darwin, 450 km from the nearest island of Indonesia.
    { id: 'far1', latitude: '-12.46', longitude: '130.84', mag: '5.5' },
  );

  assert.deepEqual(quakes, [
    {
      id: 'us1000h3p4',
      time: '2018-09-28T10:02:45Z',
      lat: -0.2559,
      lng: 119.8462,
      depth_km: 20,
      magnitude: 7.5,
      source: 'usgs',
      magnitude_source: 'us',
    },
  ]);
});

test('every part of ISC-GEM keeps its licence, and a magnitude the name of who measured it', () => {
  const quakes = read(
    { id: 'a', magSource: 'gcmt' },
    { id: 'b', magSource: 'iscgem' },
    { id: 'c', locationSource: 'iscgem' },
    { id: 'd', net: 'iscgemsup' },
  );

  assert.deepEqual(
    quakes.map(({ source, magnitude_source: by }) => `${source} ${by}`),
    ['usgs gcmt', 'isc-gem iscgem', 'isc-gem us', 'isc-gem us'],
  );
});

test('an answer that is not complete or has a wrong row is not used', () => {
  assert.throws(() => readQuakes(csvOf({}), 2), /has 2 earthquakes, and its answer 1/);
  assert.throws(() => read({}, {}), /has 2 earthquakes/);
  assert.throws(() => readQuakes('<html>Busy</html>', 5), /has 5 earthquakes, and its answer 0/);

  for (const wrong of [
    { id: '' },
    { time: '' },
    { time: '2018-99-28T10:02:45.250Z' },
    { latitude: '' },
    { longitude: 'x' },
    { longitude: '10' },
    { depth: '' },
    { mag: '' },
    { mag: '4.9' },
    { magSource: '' },
  ]) {
    assert.throws(() => read(wrong), /not as expected/, JSON.stringify(wrong));
  }

  // The end of the last row is missing.
  assert.throws(() => readQuakes(csvOf({}).slice(0, -12), 1), /not as expected/);
});

test('new rows replace those of the same years, but many missing ones change nothing', () => {
  const old = Array.from({ length: 10 }, (_, index) => ({ id: `quake${index}`, time: `2025-01-0${index}T00:00:00Z` }));
  const older = { id: 'older', time: '2024-12-31T23:59:59Z' };
  const others = old.map(({ id, time }) => ({ id: `other-${id}`, time }));

  assert.deepEqual(mergeQuakes([older, ...old], old.slice(1), 2025), [older, ...old.slice(1)]);
  assert.throws(() => mergeQuakes([older, ...old], old.slice(4), 2025), /4 of the 10 earthquakes since 2025/);
  assert.throws(() => mergeQuakes([older, ...old], others, 2025), /10 of the 10/);
  assert.throws(() => mergeQuakes([], [], 2025), /0 of the 0/);
});
