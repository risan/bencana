import assert from 'node:assert/strict';
import test from 'node:test';
import { ranksOf, sumOf } from './disasters.js';

test('equal values share a rank', () => {
  assert.deepEqual(ranksOf([9, 5, 5, 1]), [1, 2, 2, 4]);
});

test('no disasters add up to zeros', () => {
  assert.deepEqual(sumOf([]), { victims: 0, injured: 0, homes: 0, light: 0 });
  assert.equal(sumOf([{ victims: 1 }, { victims: 4 }]).victims, 5);
});
