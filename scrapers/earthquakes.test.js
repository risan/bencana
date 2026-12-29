import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeQuakes, readQuakes } from './earthquakes.js';

const HEADER = 'time,latitude,longitude,depth,mag,net,id,status';
const PALU = '2018-09-28T10:02:45.250Z,-0.2559,119.8462,20,7.5';

test('keeps reviewed earthquakes near Indonesia, with their source', () => {
  const quakes = readQuakes(
    [
      HEADER,
      `${PALU},us,us1000h3p4,reviewed`,
      `${PALU},iscgem,iscgem1,reviewed`,
      `${PALU},us,automatic1,automatic`,
      `${PALU},xx,other1,reviewed`,
      // Darwin, 450 km from the nearest island of Indonesia.
      '2018-09-28T10:02:45.250Z,-12.46,130.84,10,5.5,us,far1,reviewed',
    ].join('\n'),
  );

  assert.deepEqual(quakes[0], {
    id: 'us1000h3p4',
    time: '2018-09-28T10:02:45Z',
    lat: -0.2559,
    lng: 119.8462,
    depth_km: 20,
    magnitude: 7.5,
    source: 'usgs',
  });
  assert.deepEqual(
    quakes.map(({ source }) => source),
    ['usgs', 'isc-gem'],
  );
});

test('new rows replace those of the same years, and an incomplete answer changes nothing', () => {
  const old = Array.from({ length: 10 }, (_, index) => ({ id: `old${index}`, time: `2025-01-0${index}T00:00:00Z` }));
  const older = { id: 'older', time: '2024-12-31T23:59:59Z' };
  const fresh = old.slice(1).map((quake) => ({ ...quake, id: `new-${quake.id}` }));

  assert.deepEqual(mergeQuakes([older, ...old], fresh, 2025), [older, ...fresh]);
  assert.throws(
    () => mergeQuakes([older, ...old], fresh.slice(1), 2025),
    /Only 8 earthquakes since 2025, and 10 before/,
  );
  assert.throws(() => mergeQuakes([], [], 2025), /Only 0/);
});
