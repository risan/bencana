import assert from 'node:assert/strict';
import test from 'node:test';
import { BOX } from '../../scrapers/earthquakes.js';
import { ASPECT, DEPTH_TEXTS, depthStep, quakeAt, VIEW } from './quake-canvas.js';

const WIDTH = 1200;
const middle = { x: WIDTH / 2, y: WIDTH / ASPECT / 2 };
const center = { lng: (VIEW.west + VIEW.east) / 2, lat: (VIEW.south + VIEW.north) / 2 };
const degrees = (pixels) => (pixels / WIDTH) * (VIEW.east - VIEW.west);

test('every earthquake that the daily run can find is on the map', () => {
  assert.ok(VIEW.west < BOX.west && VIEW.east > BOX.east && VIEW.south < BOX.south && VIEW.north > BOX.north);
});

test('the legend and the colours have the same limits', () => {
  assert.deepEqual([1, 69, 70, 299, 300, 700].map(depthStep), [0, 0, 1, 1, 2, 2]);
  assert.deepEqual(DEPTH_TEXTS, ['< 70 km', '70–299 km', '≥ 300 km']);
});

test('the pointer finds the circle that it is on', () => {
  const great = { ...center, magnitude: 9.1 };
  const beside = { ...center, lng: center.lng + degrees(3.5), magnitude: 5 };
  const right = (pixels) => quakeAt([great, beside], { ...middle, x: middle.x + pixels }, WIDTH)?.quake;

  // The small dot is 3.5 pixels from the centre, and has a radius of 1.4.
  assert.equal(right(0), great);
  assert.equal(right(3.5), beside);
  assert.equal(right(15), great);
  assert.equal(right(200), undefined);
  // A dot alone can be missed by a little.
  assert.equal(quakeAt([beside], middle, WIDTH).quake, beside);
});
