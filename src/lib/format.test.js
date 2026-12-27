import assert from 'node:assert/strict';
import test from 'node:test';
import { formatNumber, formatShort } from './format.js';

test('a number has the separators of the language, and a big one is short in the legend', () => {
  assert.equal(formatNumber(4340, 'id'), '4.340');
  assert.equal(formatNumber(4340, 'en'), '4,340');
  assert.equal(formatShort(5000, 'id'), '5.000');
  assert.match(formatShort(20_000, 'id'), /^20\srb$/);
  assert.equal(formatShort(20_000, 'en'), '20K');
});
