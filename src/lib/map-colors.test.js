import assert from 'node:assert/strict';
import test from 'node:test';
import { rampColor, rampColors } from './map-colors.js';

test('a higher value has a stronger colour', () => {
  const limits = [0.3, 0.4];
  const colors = rampColors(limits, 'light');

  assert.equal(colors.length, 3);
  assert.equal(rampColor(0.29, limits, 'light'), colors[0]);
  assert.equal(rampColor(0.3, limits, 'light'), colors[1]);
  assert.equal(rampColor(0.6, limits, 'light'), colors[2]);
});
